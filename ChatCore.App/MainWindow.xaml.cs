using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Linq;
using System.Net.Mail;
using System.Threading.Tasks;
using ChatCore.App.Models;
using ChatCore.App.Services;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using ChatCore.App.Controls;
using System.IO;

namespace ChatCore.App;

public partial class MainWindow : Window
{
    private readonly ChatCoreApiClient _api = new();
    private readonly TokenStore _tokenStore = new();
    private readonly ChatCoreRealtimeClient _chatRealtime = new();
    private readonly ChatCoreRealtimeClient _presenceRealtime = new();

    private readonly ObservableCollection<ChatSummary> _allChats = new();
    private readonly ObservableCollection<ChatSummary> _visibleChats = new();
    public ObservableCollection<MessageItem> Messages { get; } = new();

    private ApiSession? _session;
    private ChatSummary? _activeChat;
    private bool _isEnglish;
    private bool _isLight;
    private Button? _selectedNavigationButton;
    private string? _pendingVerificationEmail;

    public MainWindow()
    {
        InitializeComponent();
        ApplyWindowIcon();

        ChatListView.ItemsSource = _visibleChats;
        MessageListView.ItemsSource = Messages;

        _chatRealtime.MessageReceived += OnRealtimeMessage;
        _chatRealtime.StatusChanged += OnRealtimeStatusChanged;
        _presenceRealtime.StatusChanged += OnPresenceStatusChanged;

        RootGrid.Loaded += MainWindow_Loaded;
        Closed += async (_, _) =>
        {
            await _chatRealtime.DisposeAsync();
            await _presenceRealtime.DisposeAsync();
            _api.Dispose();
        };
        ApplyTheme();
        UpdateLanguage();
        SetNavigationSelection(ChatsButton);
    }

    private async void MainWindow_Loaded(object sender, RoutedEventArgs e)
    {
        var savedToken = _tokenStore.Load();
        if (string.IsNullOrWhiteSpace(savedToken))
        {
            ShowAuthView();
            return;
        }

        _api.SetAccessToken(savedToken);
        try
        {
            UserProfile user;
            try
            {
                user = await _api.GetCurrentUserAsync();
            }
            catch (ChatCoreApiException ex) when (ex.StatusCode == System.Net.HttpStatusCode.Unauthorized)
            {
                throw;
            }
            catch
            {
                // Some Worker revisions may not expose a separate profile route.
                user = new UserProfile { DisplayName = "ChatCore user", Username = "user" };
            }

            _session = new ApiSession { AccessToken = savedToken, User = user };
            ShowAppView();
            await LoadChatsAsync();
            _ = TryConnectPresenceAsync();
        }
        catch
        {
            _tokenStore.Delete();
            _api.SetAccessToken(null);
            ShowAuthView();
        }
    }

    // ---------------------------------------------------------------------
    // AUTHENTICATION
    // ---------------------------------------------------------------------

    private async void LoginButton_Click(object sender, RoutedEventArgs e)
    {
        var identifier = LoginIdentifierBox.Text.Trim();
        var password = LoginPasswordBox.Password;
        if (string.IsNullOrWhiteSpace(identifier) || string.IsNullOrWhiteSpace(password))
        {
            SetAuthStatus(_isEnglish ? "Enter your account and password." : "Введите логин и пароль.");
            return;
        }

        SetAuthBusy(true);
        try
        {
            var session = await _api.LoginAsync(identifier, password);
            CompleteAuthentication(session);
            PersistSessionIfRequested(session.AccessToken);
            await LoadChatsAsync();
            _ = TryConnectPresenceAsync();
        }
        catch (Exception ex)
        {
            SetAuthStatus(FormatError(ex));
        }
        finally
        {
            SetAuthBusy(false);
        }
    }

    private async void RegisterButton_Click(object sender, RoutedEventArgs e)
    {
        var username = RegisterUsernameBox.Text.Trim().ToLowerInvariant();
        var email = RegisterEmailBox.Text.Trim().ToLowerInvariant();
        var password = RegisterPasswordBox.Password;
        var confirmation = RegisterConfirmBox.Password;

        if (username.Length is < 3 or > 24 || !username.All(c => (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_'))
        {
            SetAuthStatus(_isEnglish
                ? "Username must be 3–24 characters: a-z, 0-9 or underscore."
                : "Имя пользователя: 3–24 символа, только a-z, 0-9 и подчёркивание.");
            return;
        }
        if (email.Length > 254 || !MailAddress.TryCreate(email, out _) || !System.Text.RegularExpressions.Regex.IsMatch(email, @"^[^\s@]+@[^\s@]+\.[^\s@]+$"))
        {
            SetAuthStatus(_isEnglish ? "Enter a valid email address." : "Введите корректный адрес email.");
            return;
        }
        if (password.Length is < 10 or > 128)
        {
            SetAuthStatus(_isEnglish ? "Password must contain 10–128 characters." : "Пароль должен содержать 10–128 символов.");
            return;
        }
        if (!string.Equals(password, confirmation, StringComparison.Ordinal))
        {
            SetAuthStatus(_isEnglish ? "Passwords do not match." : "Пароли не совпадают.");
            return;
        }

        SetAuthBusy(true);
        try
        {
            var session = await _api.RegisterAsync(email, username, password);
            _pendingVerificationEmail = email;
            RegisterPasswordBox.Password = string.Empty;
            RegisterConfirmBox.Password = string.Empty;
            CompleteAuthentication(session);
            PersistSessionIfRequested(session.AccessToken);
            ShowInfo(_isEnglish
                ? "Your ChatCore account is ready. Email verification is optional and can be completed later."
                : "Аккаунт ChatCore готов! Подтверждение почты необязательно — его можно пройти позже.", InfoBarSeverity.Success);
            await LoadChatsAsync();
            _ = TryConnectPresenceAsync();
        }
        catch (Exception ex)
        {
            SetAuthStatus(FormatError(ex));
        }
        finally
        {
            SetAuthBusy(false);
        }
    }

    private async void VerifyEmailButton_Click(object sender, RoutedEventArgs e)
    {
        var email = _pendingVerificationEmail;
        var code = VerifyCodeBox.Text.Trim();
        if (string.IsNullOrWhiteSpace(email))
        {
            SetAuthStatus(_isEnglish ? "Start registration again." : "Начните регистрацию заново.");
            return;
        }
        if (code.Length != 6 || !code.All(char.IsAsciiDigit))
        {
            SetAuthStatus(_isEnglish ? "Enter the 6-digit code from your email." : "Введите шестизначный код из письма.");
            return;
        }

        SetAuthBusy(true);
        try
        {
            var session = await _api.VerifyEmailAsync(email, code);
            if (session is null)
            {
                LoginIdentifierBox.Text = email;
                VerifyForm.Visibility = Visibility.Collapsed;
                LoginForm.Visibility = Visibility.Visible;
                AuthHeading.Text = _isEnglish ? "Email already verified" : "Email уже подтверждён";
                AuthSubheading.Text = _isEnglish ? "Sign in to continue." : "Теперь войдите в аккаунт.";
                SetAuthStatus(_isEnglish ? "Your email is verified. Sign in with your password." : "Email подтверждён. Войдите с паролем.", true);
                return;
            }

            CompleteAuthentication(session);
            PersistSessionIfRequested(session.AccessToken);
            await LoadChatsAsync();
            _ = TryConnectPresenceAsync();
        }
        catch (Exception ex)
        {
            SetAuthStatus(FormatError(ex));
        }
        finally
        {
            SetAuthBusy(false);
        }
    }

    private async void ResendCodeButton_Click(object sender, RoutedEventArgs e)
    {
        if (string.IsNullOrWhiteSpace(_pendingVerificationEmail))
        {
            SetAuthStatus(_isEnglish ? "Start registration again." : "Начните регистрацию заново.");
            return;
        }

        SetAuthBusy(true);
        try
        {
            await _api.ResendVerificationAsync(_pendingVerificationEmail);
            SetAuthStatus(_isEnglish
                ? "If the account still needs verification, a new code has been requested."
                : "Если аккаунт ещё не подтверждён, для него запрошен новый код.", true);
        }
        catch (Exception ex)
        {
            SetAuthStatus(FormatError(ex));
        }
        finally
        {
            SetAuthBusy(false);
        }
    }

    private void BackToLoginButton_Click(object sender, RoutedEventArgs e)
    {
        LoginIdentifierBox.Text = _pendingVerificationEmail ?? string.Empty;
        VerifyForm.Visibility = Visibility.Collapsed;
        RegisterForm.Visibility = Visibility.Collapsed;
        LoginForm.Visibility = Visibility.Visible;
        AuthHeading.Text = _isEnglish ? "Welcome back" : "С возвращением";
        AuthSubheading.Text = _isEnglish ? "Sign in to continue your conversations." : "Войдите, чтобы продолжить общение.";
        SetAuthStatus(string.Empty);
    }

    private void CompleteAuthentication(ApiSession session)
    {
        _session = session;
        _api.SetAccessToken(session.AccessToken);
        ShowAppView();
    }

    private void ShowAuthView()
    {
        AuthView.Visibility = Visibility.Visible;
        AppShell.Visibility = Visibility.Collapsed;
        LoginPasswordBox.Password = string.Empty;
        SetAuthBusy(false);
    }

    private void ShowAppView()
    {
        AuthView.Visibility = Visibility.Collapsed;
        AppShell.Visibility = Visibility.Visible;
        var name = _session?.User.DisplayName;
        if (string.IsNullOrWhiteSpace(name)) name = _session?.User.Username;
        if (string.IsNullOrWhiteSpace(name)) name = "ChatCore";
        AccountInitial.Text = name[..1].ToUpperInvariant();
        SignedInText.Text = _isEnglish ? $"Signed in as {name}" : $"Вы вошли как {name}";
        ConnectionStatusText.Text = _isEnglish ? "● Connecting…" : "● Подключение…";
        ConnectionStatusText.Foreground = Brush("#D8B66A");
    }

    private void PersistSessionIfRequested(string token)
    {
        try
        {
            if (RememberMeCheckBox.IsChecked == true)
                _tokenStore.Save(token);
            else
                _tokenStore.Delete();
        }
        catch (Exception ex)
        {
            ShowInfo(_isEnglish
                ? $"Signed in, but Windows could not save the session: {ex.Message}"
                : $"Вход выполнен, но Windows не смогла сохранить сессию: {ex.Message}", InfoBarSeverity.Warning);
        }
    }

    private void SetAuthBusy(bool busy)
    {
        AuthProgressRing.IsIndeterminate = busy;
        AuthProgressRing.Visibility = busy ? Visibility.Visible : Visibility.Collapsed;
        LoginButton.IsEnabled = !busy;
        RegisterButton.IsEnabled = !busy;
        ShowRegisterButton.IsEnabled = !busy;
        ShowLoginButton.IsEnabled = !busy;
        VerifyEmailButton.IsEnabled = !busy;
        ResendCodeButton.IsEnabled = !busy;
        BackToLoginButton.IsEnabled = !busy;
    }

    private void SetAuthStatus(string message, bool success = false)
    {
        AuthStatusText.Text = message;
        AuthStatusText.Foreground = Brush(success ? "#8DDBA5" : "#E5A0A0");
        AuthStatusText.Visibility = string.IsNullOrWhiteSpace(message)
            ? Visibility.Collapsed
            : Visibility.Visible;
    }

    private void ShowRegisterButton_Click(object sender, RoutedEventArgs e)
    {
        LoginForm.Visibility = Visibility.Collapsed;
        VerifyForm.Visibility = Visibility.Collapsed;
        RegisterForm.Visibility = Visibility.Visible;
        AuthHeading.Text = _isEnglish ? "Create your account" : "Создать аккаунт";
        AuthSubheading.Text = _isEnglish ? "A few details and you're ready to go." : "Заполните данные, чтобы начать общение.";
        SetAuthStatus(string.Empty);
    }

    private void ShowLoginButton_Click(object sender, RoutedEventArgs e)
    {
        RegisterForm.Visibility = Visibility.Collapsed;
        VerifyForm.Visibility = Visibility.Collapsed;
        LoginForm.Visibility = Visibility.Visible;
        AuthHeading.Text = _isEnglish ? "Welcome back" : "С возвращением";
        AuthSubheading.Text = _isEnglish ? "Sign in to continue your conversations." : "Войдите, чтобы продолжить общение.";
        SetAuthStatus(string.Empty);
    }

    // ---------------------------------------------------------------------
    // CHATS AND MESSAGES
    // ---------------------------------------------------------------------

    private async Task LoadChatsAsync()
    {
        try
        {
            var chats = await _api.GetChatsAsync();
            _allChats.Clear();
            foreach (var chat in chats.OrderByDescending(c => c.UpdatedAtText, StringComparer.Ordinal))
                _allChats.Add(chat);
            RefreshVisibleChats();
            ChatListEmptyText.Visibility = _allChats.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
            ConnectionStatusText.Text = _isEnglish ? "● API online" : "● API доступен";
            ConnectionStatusText.Foreground = Brush("#8DDBA5");

            if (_allChats.Count > 0 && _activeChat is null)
                ChatListView.SelectedIndex = 0;
        }
        catch (Exception ex)
        {
            if (ex is ChatCoreApiException apiError && apiError.StatusCode == System.Net.HttpStatusCode.Unauthorized)
            {
                await LogoutAsync();
                SetAuthStatus(_isEnglish ? "Your session expired. Please sign in again." : "Сессия истекла. Войдите снова.");
                return;
            }
            ConnectionStatusText.Text = _isEnglish ? "● API unavailable" : "● API недоступен";
            ConnectionStatusText.Foreground = Brush("#E5A0A0");
            ShowInfo(FormatError(ex), InfoBarSeverity.Warning);
        }
    }

    private void RefreshVisibleChats()
    {
        var query = ChatSearchBox.Text?.Trim() ?? string.Empty;
        var filtered = string.IsNullOrWhiteSpace(query)
            ? _allChats.ToList()
            : _allChats.Where(c => c.Title.Contains(query, StringComparison.OrdinalIgnoreCase) ||
                                   c.LastMessage.Contains(query, StringComparison.OrdinalIgnoreCase)).ToList();
        _visibleChats.Clear();
        foreach (var chat in filtered)
            _visibleChats.Add(chat);
        ChatListEmptyText.Visibility = _visibleChats.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
    }

    private async void ChatListView_SelectionChanged(object sender, SelectionChangedEventArgs e)
    {
        if (ChatListView.SelectedItem is not ChatSummary chat || _activeChat?.Id == chat.Id)
            return;

        _activeChat = chat;
        ConversationTitle.Text = chat.Title;
        ConversationAvatar.Text = chat.AvatarLetter;
        ConversationStatus.Text = _isEnglish ? "Loading conversation…" : "Загрузка диалога…";
        MessageInput.IsEnabled = true;
        SendButton.IsEnabled = true;
        ConversationEmptyState.Visibility = Visibility.Collapsed;
        Messages.Clear();

        await _chatRealtime.DisconnectAsync();
        try
        {
            var messages = await _api.GetMessagesAsync(chat.Id);
            foreach (var message in messages)
            {
                if (!string.IsNullOrWhiteSpace(message.SenderId) && !string.IsNullOrWhiteSpace(_session?.User.Id))
                    message.IsMine = string.Equals(message.SenderId, _session.User.Id, StringComparison.OrdinalIgnoreCase);
                else if (!string.IsNullOrWhiteSpace(_session?.User.Username))
                    message.IsMine = string.Equals(message.Sender, _session.User.Username, StringComparison.OrdinalIgnoreCase);
                Messages.Add(message);
            }
            ConversationStatus.Text = _isEnglish ? "ChatCore conversation" : "Диалог ChatCore";
            if (Messages.Count == 0)
            {
                ConversationEmptyState.Visibility = Visibility.Visible;
                EmptyConversationTitle.Text = _isEnglish ? "Start the conversation" : "Начните общение";
                EmptyConversationDescription.Text = _isEnglish ? "Send the first message below." : "Отправьте первое сообщение ниже.";
            }
            ScrollMessagesToBottom();

            if (_session is not null)
                await _chatRealtime.ConnectChatAsync(chat.Id, _session.AccessToken);
        }
        catch (Exception ex)
        {
            ConversationStatus.Text = _isEnglish ? "Connection problem" : "Проблема подключения";
            ShowInfo(FormatError(ex), InfoBarSeverity.Warning);
        }
    }

    private async void SendButton_Click(object sender, RoutedEventArgs e) => await SendCurrentMessageAsync();

    private async void MessageInput_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Enter)
        {
            e.Handled = true;
            await SendCurrentMessageAsync();
        }
    }

    private async Task SendCurrentMessageAsync()
    {
        if (_activeChat is null)
        {
            ShowInfo(_isEnglish ? "Select a conversation first." : "Сначала выберите диалог.");
            return;
        }
        var text = MessageInput.Text.Trim();
        if (string.IsNullOrWhiteSpace(text)) return;

        SendButton.IsEnabled = false;
        MessageInput.IsEnabled = false;
        try
        {
            var message = await _api.SendMessageAsync(_activeChat.Id, text);
            message.IsMine = true;
            message.Text = text;
            if (string.IsNullOrWhiteSpace(message.Sender))
                message.Sender = _session?.User.DisplayName ?? (_isEnglish ? "You" : "Вы");
            if (!Messages.Any(existing => existing.Id == message.Id))
                Messages.Add(message);
            _activeChat.LastMessage = text;
            _activeChat.UpdatedAtText = DateTime.Now.ToString("HH:mm");
            RefreshVisibleChats();
            ScrollMessagesToBottom();
            MessageInput.Text = string.Empty;
            ConversationEmptyState.Visibility = Visibility.Collapsed;
        }
        catch (Exception ex)
        {
            ShowInfo(FormatError(ex), InfoBarSeverity.Error);
        }
        finally
        {
            MessageInput.IsEnabled = true;
            SendButton.IsEnabled = true;
            MessageInput.Focus();
        }
    }

    private void ScrollMessagesToBottom()
    {
        if (Messages.Count > 0)
            MessageListView.ScrollIntoView(Messages[^1]);
    }

    private void OnRealtimeMessage(MessageItem message)
    {
        this.Dispatcher.BeginInvoke(new Action(() =>
        {
            if (_activeChat is null || Messages.Any(existing => existing.Id == message.Id)) return;
            message.IsMine = !string.IsNullOrWhiteSpace(message.SenderId) &&
                !string.IsNullOrWhiteSpace(_session?.User.Id) &&
                string.Equals(message.SenderId, _session.User.Id, StringComparison.OrdinalIgnoreCase);
            Messages.Add(message);
            ConversationEmptyState.Visibility = Visibility.Collapsed;
            ScrollMessagesToBottom();
        }));
    }

    private void OnRealtimeStatusChanged(string status)
    {
        this.Dispatcher.BeginInvoke(new Action(() =>
        {
            if (_activeChat is null) return;
            ConversationStatus.Text = status == "connected"
                ? (_isEnglish ? "Live connection" : "Подключение в реальном времени")
                : (_isEnglish ? "Chat loaded • live connection unavailable" : "Чат загружен • realtime недоступен");
        }));
    }

    private void OnPresenceStatusChanged(string status)
    {
        this.Dispatcher.BeginInvoke(new Action(() =>
        {
            if (status == "connected")
                ConnectionStatusText.Text = _isEnglish ? "● Online" : "● В сети";
        }));
    }

    private async Task TryConnectPresenceAsync()
    {
        if (_session is null) return;
        try { await _presenceRealtime.ConnectPresenceAsync(_session.AccessToken); }
        catch
        {
            // REST remains usable if the optional realtime/presence socket is unavailable.
        }
    }

    private async void RefreshChatsButton_Click(object sender, RoutedEventArgs e)
        => await LoadChatsAsync();

    private void ChatSearchBox_TextChanged(object sender, TextChangedEventArgs e)
        => RefreshVisibleChats();

    // ---------------------------------------------------------------------
    // PEOPLE SEARCH / NEW CHAT
    // ---------------------------------------------------------------------

    private async void GlobalSearchBox_KeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key != Key.Enter) return;
        e.Handled = true;
        await ShowPeopleSearchAsync(GlobalSearchBox.Text.Trim());
    }

    private async void NewChatButton_Click(object sender, RoutedEventArgs e)
        => await ShowPeopleSearchAsync(string.Empty);

    private async void ContactsButton_Click(object sender, RoutedEventArgs e)
    {
        SetNavigationSelection(ContactsButton);
        await ShowPeopleSearchAsync(GlobalSearchBox.Text.Trim());
    }

    private async Task ShowPeopleSearchAsync(string initialQuery)
    {
        var queryBox = new TextBox
        {
            Text = initialQuery,
            MinWidth = 340,
            Margin = new Thickness(0, 0, 0, 10)
        };
        var resultPanel = new StackPanel { };
        var scroll = new ScrollViewer { Content = resultPanel, MaxHeight = 310, VerticalScrollBarVisibility = ScrollBarVisibility.Auto };
        var searchButton = new Button
        {
            Content = _isEnglish ? "Search" : "Найти",
            Background = Brush("#8052D9"),
            Foreground = Brush("#FFFFFF"),
            BorderThickness = new Thickness(0),
            Padding = new Thickness(18, 8, 18, 8),
            HorizontalAlignment = HorizontalAlignment.Right
        };
        var dialogContent = new StackPanel { };
        dialogContent.Children.Add(queryBox);
        dialogContent.Children.Add(searchButton);
        dialogContent.Children.Add(scroll);

        var dialog = new ContentDialog
        {
            Owner = this,
            Title = _isEnglish ? "Find people" : "Найти пользователя",
            Content = dialogContent,
            CloseButtonText = _isEnglish ? "Close" : "Закрыть",
            DefaultButton = ContentDialogButton.Close
        };

        searchButton.Click += async (_, _) =>
        {
            if (string.IsNullOrWhiteSpace(queryBox.Text)) return;
            searchButton.IsEnabled = false;
            resultPanel.Children.Clear();
            resultPanel.Children.Add(new TextBlock
            {
                Text = _isEnglish ? "Searching…" : "Поиск…",
                Foreground = Brush("#A99CBF")
            });
            try
            {
                var users = await _api.SearchUsersAsync(queryBox.Text.Trim());
                resultPanel.Children.Clear();
                if (users.Count == 0)
                {
                    resultPanel.Children.Add(new TextBlock
                    {
                        Text = _isEnglish ? "No users found." : "Пользователи не найдены.",
                        Foreground = Brush("#A99CBF")
                    });
                }
                foreach (var user in users)
                {
                    var display = string.IsNullOrWhiteSpace(user.DisplayName) ? user.Username : user.DisplayName;
                    var userButton = new Button
                    {
                        Content = $"{display}   @{user.Username}",
                        HorizontalContentAlignment = HorizontalAlignment.Left,
                        Background = Brush("#292333"),
                        Foreground = Brush("#F4F0FA"),
                        BorderBrush = Brush("#453A54"),
                        BorderThickness = new Thickness(1),
                        Padding = new Thickness(12, 10, 12, 10)
                    };
                    userButton.Click += async (_, _) =>
                    {
                        try
                        {
                            var chatId = await _api.CreateDirectChatAsync(user.Id);
                            dialog.Close();
                            await LoadChatsAsync();
                            var target = _allChats.FirstOrDefault(c => c.Id == chatId);
                            if (target is null)
                            {
                                target = new ChatSummary { Id = chatId, Title = display, LastMessage = string.Empty };
                                _allChats.Insert(0, target);
                                RefreshVisibleChats();
                            }
                            ChatListView.SelectedItem = _visibleChats.FirstOrDefault(c => c.Id == chatId);
                        }
                        catch (Exception ex)
                        {
                            ShowInfo(FormatError(ex), InfoBarSeverity.Error);
                        }
                    };
                    resultPanel.Children.Add(userButton);
                }
            }
            catch (Exception ex)
            {
                resultPanel.Children.Clear();
                resultPanel.Children.Add(new TextBlock { Text = FormatError(ex), TextWrapping = TextWrapping.Wrap, Foreground = Brush("#E5A0A0") });
            }
            finally { searchButton.IsEnabled = true; }
        };

        await dialog.ShowAsync();
    }

    // ---------------------------------------------------------------------
    // NAVIGATION, SETTINGS, LANGUAGE AND THEME
    // ---------------------------------------------------------------------

    private void ChatsButton_Click(object sender, RoutedEventArgs e)
    {
        SetNavigationSelection(ChatsButton);
        ChatListTitle.Text = _isEnglish ? "Messages" : "Сообщения";
        ChatListSubtitle.Text = _isEnglish ? "Your conversations" : "Ваши диалоги";
        ChatSearchBox.Visibility = Visibility.Visible;
        ChatListView.Visibility = Visibility.Visible;
        ChatListEmptyText.Visibility = _visibleChats.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
    }

    private async void VerifyEmailFromSettings_Click(object sender, RoutedEventArgs e)
    {
        var email = _session?.User.Email;
        if (string.IsNullOrWhiteSpace(email))
        {
            ShowInfo(_isEnglish ? "No email address is associated with this account." : "У аккаунта не указан адрес email.", InfoBarSeverity.Warning);
            return;
        }

        try
        {
            await _api.ResendVerificationAsync(email);
            var codeBox = new TextBox
            {
                MaxLength = 6,
                TextAlignment = TextAlignment.Center,
                FontSize = 20,
                Margin = new Thickness(0, 8, 0, 0)
            };
            var content = new StackPanel { };
            content.Children.Add(new TextBlock
            {
                Text = _isEnglish
                    ? $"Enter the 6-digit code sent to {email}. Email verification is optional."
                    : $"Введите шестизначный код, отправленный на {email}. Подтверждение почты необязательно.",
                TextWrapping = TextWrapping.Wrap
            });
            content.Children.Add(codeBox);

            var dialog = new ContentDialog
            {
                Owner = this,
                Title = _isEnglish ? "Verify email" : "Подтверждение email",
                Content = content,
                PrimaryButtonText = _isEnglish ? "Verify" : "Подтвердить",
                CloseButtonText = _isEnglish ? "Cancel" : "Отмена",
                DefaultButton = ContentDialogButton.Primary,
            };
            var result = await dialog.ShowAsync();
            if (result != ContentDialogResult.Primary)
                return;

            var code = codeBox.Text.Trim();
            if (code.Length != 6 || !code.All(char.IsAsciiDigit))
            {
                ShowInfo(_isEnglish ? "Enter the 6-digit code from your email." : "Введите шестизначный код из письма.", InfoBarSeverity.Warning);
                return;
            }

            var verifiedSession = await _api.VerifyEmailAsync(email, code);
            if (verifiedSession is not null)
            {
                _session = verifiedSession;
                _api.SetAccessToken(verifiedSession.AccessToken);
                PersistSessionIfRequested(verifiedSession.AccessToken);
            }
            ShowInfo(_isEnglish ? "Email verified successfully." : "Email успешно подтверждён.", InfoBarSeverity.Success);
        }
        catch (Exception ex)
        {
            ShowInfo(FormatError(ex), InfoBarSeverity.Error);
        }
    }

    private async void SettingsButton_Click(object sender, RoutedEventArgs e)
    {
        var description = new TextBlock
        {
            Text = _isEnglish
                ? "Your session is stored encrypted for this Windows account."
                : "Сессия хранится в зашифрованном виде для текущего пользователя Windows.",
            TextWrapping = TextWrapping.Wrap,
            Foreground = Brush(_isLight ? "#655873" : "#B8ADC9"),
            Margin = new Thickness(0, 0, 0, 12)
        };
        var verifyEmailButton = new Button
        {
            Content = _isEnglish ? "Verify email (optional)" : "Подтвердить email (необязательно)",
            Background = Brush(_isLight ? "#EEE7FA" : "#342844"),
            Foreground = Brush(_isLight ? "#56358A" : "#E8DFFF"),
            BorderBrush = Brush(_isLight ? "#D3C4EB" : "#634B83"),
            BorderThickness = new Thickness(1),
            Padding = new Thickness(14, 9, 14, 9),
            HorizontalAlignment = HorizontalAlignment.Stretch,
            Margin = new Thickness(0, 0, 0, 8)
        };
        verifyEmailButton.Click += VerifyEmailFromSettings_Click;

        var languageToggle = new ToggleSwitch
        {
            Header = _isEnglish ? "English interface" : "Английский интерфейс",
            IsOn = _isEnglish,
            OnContent = "EN",
            OffContent = "RU",
            Margin = new Thickness(0, 0, 0, 6)
        };
        var themeToggle = new ToggleSwitch
        {
            Header = _isEnglish ? "Light theme" : "Светлая тема",
            IsOn = _isLight,
            OnContent = _isEnglish ? "Light" : "Светлая",
            OffContent = _isEnglish ? "Dark" : "Тёмная"
        };
        var logoutButton = new Button
        {
            Content = _isEnglish ? "Sign out" : "Выйти из аккаунта",
            Background = Brush("#4C2933"),
            Foreground = Brush("#FFDDE2"),
            BorderThickness = new Thickness(0),
            Padding = new Thickness(14, 8, 14, 8),
            HorizontalAlignment = HorizontalAlignment.Stretch,
            Margin = new Thickness(0, 15, 0, 0)
        };
        var panel = new StackPanel { MinWidth = 330 };
        panel.Children.Add(description);
        panel.Children.Add(verifyEmailButton);
        panel.Children.Add(languageToggle);
        panel.Children.Add(themeToggle);
        panel.Children.Add(logoutButton);
        var dialog = new ContentDialog
        {
            Owner = this,
            Title = _isEnglish ? "Settings" : "Настройки",
            Content = panel,
            CloseButtonText = _isEnglish ? "Done" : "Готово",
            DefaultButton = ContentDialogButton.Close
        };
        languageToggle.Toggled += (_, _) =>
        {
            _isEnglish = languageToggle.IsOn;
            UpdateLanguage();
        };
        themeToggle.Toggled += (_, _) =>
        {
            _isLight = themeToggle.IsOn;
            ApplyTheme();
        };
        logoutButton.Click += async (_, _) =>
        {
            dialog.Close();
            await LogoutAsync();
        };
        await dialog.ShowAsync();
    }

    private void ChannelsButton_Click(object sender, RoutedEventArgs e)
    {
        SetNavigationSelection(ChannelsButton);
        var window = new ChannelsWindow(_api) { Owner = this };
        window.ShowDialog();
        SetNavigationSelection(ChatsButton);
    }

    private void SetNavigationSelection(Button selected)
    {
        _selectedNavigationButton = selected;
        var buttons = new[] { ChatsButton, ContactsButton, ChannelsButton };
        var accent = _isLight ? "#7659D6" : "#8B78F0";
        var accentBorder = _isLight ? "#8D73E3" : "#A394FF";
        foreach (var button in buttons)
        {
            var isSelected = ReferenceEquals(button, selected);
            button.Background = Brush(isSelected ? accent : "Transparent");
            button.Foreground = Brush(isSelected ? "#FFFFFF" : (_isLight ? "#777D8E" : "#A0A9BA"));
            button.BorderBrush = Brush(isSelected ? accentBorder : "Transparent");
            button.BorderThickness = new Thickness(isSelected ? 1 : 0);
        }
    }

    private void ThemeButton_Click(object sender, RoutedEventArgs e)
    {
        _isLight = !_isLight;
        ApplyTheme();
    }

    private void ApplyTheme()
    {
        // Update shared DynamicResource brushes first so templates and item cards
        // follow the theme as well as the named panels below.
        var palette = _isLight
            ? new Dictionary<string, string>
            {
                ["AppBackgroundBrush"] = "#EEF0F6",
                ["HeaderBackgroundBrush"] = "#FFFFFF",
                ["SidebarBackgroundBrush"] = "#F7F7FB",
                ["ChatListBackgroundBrush"] = "#FFFFFF",
                ["WorkspaceBackgroundBrush"] = "#F3F4F9",
                ["SurfaceBrush"] = "#FFFFFF",
                ["SurfaceAltBrush"] = "#F5F5FA",
                ["InputBackgroundBrush"] = "#F6F6FB",
                ["BorderBrush"] = "#E4E5EE",
                ["TextPrimaryBrush"] = "#202334",
                ["TextSecondaryBrush"] = "#70778A",
                ["TextMutedBrush"] = "#9298A8",
                ["AccentBrush"] = "#7659D6",
                ["AccentHoverBrush"] = "#6748C7",
                ["AccentSoftBrush"] = "#F0ECFF",
                ["IncomingMessageBrush"] = "#FFFFFF",
                ["OutgoingMessageBrush"] = "#7659D6"
            }
            : new Dictionary<string, string>
            {
                ["AppBackgroundBrush"] = "#0E1017",
                ["HeaderBackgroundBrush"] = "#171A24",
                ["SidebarBackgroundBrush"] = "#141720",
                ["ChatListBackgroundBrush"] = "#171A24",
                ["WorkspaceBackgroundBrush"] = "#10131B",
                ["SurfaceBrush"] = "#1D2230",
                ["SurfaceAltBrush"] = "#242A3A",
                ["InputBackgroundBrush"] = "#171C28",
                ["BorderBrush"] = "#2B3242",
                ["TextPrimaryBrush"] = "#F4F6FC",
                ["TextSecondaryBrush"] = "#A0A9BA",
                ["TextMutedBrush"] = "#737E91",
                ["AccentBrush"] = "#8B78F0",
                ["AccentHoverBrush"] = "#9D8BFF",
                ["AccentSoftBrush"] = "#2B2644",
                ["IncomingMessageBrush"] = "#202635",
                ["OutgoingMessageBrush"] = "#5142A2"
            };

        foreach (var (key, color) in palette)
            Application.Current.Resources[key] = Brush(color);

        var appBackground = Brush(palette["AppBackgroundBrush"]);
        var headerBackground = Brush(palette["HeaderBackgroundBrush"]);
        var sidebarBackground = Brush(palette["SidebarBackgroundBrush"]);
        var chatListBackground = Brush(palette["ChatListBackgroundBrush"]);
        var workspaceBackground = Brush(palette["WorkspaceBackgroundBrush"]);
        var primaryText = Brush(palette["TextPrimaryBrush"]);
        var secondaryText = Brush(palette["TextSecondaryBrush"]);

        RootGrid.Background = appBackground;
        AppShell.Background = appBackground;
        HeaderPanel.Background = headerBackground;
        SidebarPanel.Background = sidebarBackground;
        ChatListPanel.Background = chatListBackground;
        WorkspacePanel.Background = workspaceBackground;
        ConversationHeaderPanel.Background = headerBackground;
        InputPanel.Background = Brush(palette["InputBackgroundBrush"]);

        BrandTitle.Foreground = primaryText;
        BrandSubtitle.Foreground = secondaryText;
        ChatListTitle.Foreground = primaryText;
        ChatListSubtitle.Foreground = secondaryText;
        ConversationTitle.Foreground = primaryText;
        ConversationStatus.Foreground = secondaryText;
        EmptyConversationTitle.Foreground = primaryText;
        EmptyConversationDescription.Foreground = secondaryText;
        SignedInText.Foreground = secondaryText;
        GlobalSearchBox.Foreground = primaryText;
        GlobalSearchBox.Background = Brushes.Transparent;
        ChatSearchBox.Foreground = primaryText;
        ChatSearchBox.Background = Brush(palette["InputBackgroundBrush"]);
        MessageInput.Foreground = primaryText;
        MessageInput.Background = Brushes.Transparent;
        MessageListView.Items.Refresh();
        ThemeButton.Content = _isLight ? "\uE706" : "\uE708";
        ThemeButton.Background = Brush(palette["AccentSoftBrush"]);
        ThemeButton.Foreground = Brush(_isLight ? "#4B356C" : "#E8DFFF");

        SetNavigationSelection(_selectedNavigationButton ?? ChatsButton);
    }

    private void LanguageButton_Click(object sender, RoutedEventArgs e)
    {
        _isEnglish = !_isEnglish;
        UpdateLanguage();
    }

    private void UpdateLanguage()
    {
        var language = _isEnglish ? "EN" : "RU";
        LanguageButton.Content = language;
        AuthLanguageButton.Content = language;
        if (AuthHeading is not null)
        {
            AuthHeroTitle.Text = _isEnglish ? "Conversations without the noise." : "Общение без лишнего шума.";
            AuthHeroDescription.Text = _isEnglish
                ? "Private conversations, friends and your chats — in one calm space."
                : "Личные диалоги, друзья и ваши разговоры — в одном спокойном пространстве.";
            AuthFeatureOne.Text = _isEnglish ? "Fast personal and group chats" : "Быстрые личные и групповые чаты";
            AuthFeatureTwo.Text = _isEnglish ? "Powered by the ChatCore API" : "Синхронизация через ChatCore API";
            AuthFeatureThree.Text = _isEnglish ? "Session protected by Windows" : "Приватное хранение сессии Windows";
            if (VerifyForm.Visibility == Visibility.Visible)
            {
                AuthHeading.Text = _isEnglish ? "Verify your email" : "Подтвердите email";
                AuthSubheading.Text = _isEnglish ? "One quick step before you can sign in." : "Остался один шаг перед входом в ChatCore.";
                VerifyEmailDescription.Text = string.IsNullOrWhiteSpace(_pendingVerificationEmail)
                    ? (_isEnglish ? "Enter the 6-digit code from your email." : "Введите шестизначный код из письма.")
                    : (_isEnglish ? $"Enter the 6-digit code sent to {_pendingVerificationEmail}." : $"Введите шестизначный код, отправленный на {_pendingVerificationEmail}.");
            }
            else if (RegisterForm.Visibility == Visibility.Visible)
            {
                AuthHeading.Text = _isEnglish ? "Create your account" : "Создать аккаунт";
                AuthSubheading.Text = _isEnglish ? "A few details and you're ready to go." : "Заполните данные, чтобы начать общение.";
            }
            else
            {
                AuthHeading.Text = _isEnglish ? "Welcome back" : "С возвращением";
                AuthSubheading.Text = _isEnglish ? "Sign in to continue your conversations." : "Войдите, чтобы продолжить общение.";
            }
            LoginIdentifierLabel.Text = _isEnglish ? "Email or username" : "Email или имя пользователя";
            LoginIdentifierBox.ToolTip = _isEnglish ? "you@example.com or username" : "you@example.com или username";
            LoginPasswordLabel.Text = _isEnglish ? "Password" : "Пароль";
            LoginPasswordBox.ToolTip = _isEnglish ? "Enter your password" : "Введите пароль";
            RememberMeCheckBox.Content = _isEnglish ? "Keep me signed in" : "Оставаться в системе";
            LoginButton.Content = _isEnglish ? "Sign in" : "Войти";
            ShowRegisterButton.Content = _isEnglish ? "Create an account" : "Создать аккаунт";
            RegisterNameLabel.Text = _isEnglish ? "Username" : "Имя пользователя";
            RegisterUsernameBox.ToolTip = _isEnglish ? "3–24: a-z, 0-9, _" : "3–24: латиница, цифры, _";
            RegisterEmailLabel.Text = "Email";
            RegisterPasswordLabel.Text = _isEnglish ? "Password (10–128 characters)" : "Пароль (10–128 символов)";
            RegisterPasswordBox.ToolTip = _isEnglish ? "At least 10 characters" : "Не менее 10 символов";
            RegisterConfirmLabel.Text = _isEnglish ? "Confirm password" : "Повторите пароль";
            OptionalEmailHint.Text = _isEnglish
                ? "Email verification is optional — you can do it later."
                : "Подтверждение email необязательно — можно сделать это позже.";
            VerifyCodeBox.ToolTip = _isEnglish ? "000000" : "000000";
            VerifyEmailButton.Content = _isEnglish ? "Verify email" : "Подтвердить email";
            ResendCodeButton.Content = _isEnglish ? "Resend code" : "Отправить код повторно";
            BackToLoginButton.Content = _isEnglish ? "Back to sign in" : "Вернуться ко входу";
            RegisterButton.Content = _isEnglish ? "Create account" : "Создать аккаунт";
            ShowLoginButton.Content = _isEnglish ? "I already have an account" : "У меня уже есть аккаунт";
            AuthFooterText.Text = _isEnglish ? "By continuing, you use your ChatCore account." : "Продолжая, вы используете свой аккаунт ChatCore.";
        }

        GlobalSearchBox.ToolTip = _isEnglish ? "Search for people..." : "Поиск пользователей...";
        ChatListTitle.Text = _isEnglish ? "Messages" : "Сообщения";
        ChatListSubtitle.Text = _isEnglish ? "Your conversations" : "Ваши диалоги";
        ChatSearchBox.ToolTip = _isEnglish ? "Find a conversation..." : "Найти диалог...";
        ToolTipService.SetToolTip(NewChatButton, _isEnglish ? "New chat" : "Новый чат");
        MessageInput.ToolTip = _isEnglish ? "Write a message..." : "Написать сообщение...";
        SignedInText.Text = _isEnglish ? "Signed in to ChatCore" : "Вы вошли в ChatCore";
        if (_activeChat is null)
        {
            ConversationTitle.Text = _isEnglish ? "Welcome to ChatCore" : "Добро пожаловать в ChatCore";
            ConversationStatus.Text = _isEnglish ? "Choose a conversation" : "Выберите диалог слева";
            EmptyConversationTitle.Text = _isEnglish ? "Your space for conversations" : "Ваше пространство для общения";
            EmptyConversationDescription.Text = _isEnglish ? "Select a conversation or start a new one." : "Выберите существующий диалог или начните новый.";
        }
    }

    private async Task LogoutAsync()
    {
        await _chatRealtime.DisconnectAsync();
        await _presenceRealtime.DisconnectAsync();
        _tokenStore.Delete();
        _api.SetAccessToken(null);
        _session = null;
        _activeChat = null;
        _allChats.Clear();
        _visibleChats.Clear();
        Messages.Clear();
        MessageInput.IsEnabled = false;
        SendButton.IsEnabled = false;
        LoginIdentifierBox.Text = string.Empty;
        LoginPasswordBox.Password = string.Empty;
        RegisterPasswordBox.Password = string.Empty;
        RegisterConfirmBox.Password = string.Empty;
        VerifyCodeBox.Text = string.Empty;
        _pendingVerificationEmail = null;
        LoginForm.Visibility = Visibility.Visible;
        RegisterForm.Visibility = Visibility.Collapsed;
        VerifyForm.Visibility = Visibility.Collapsed;
        SetAuthStatus(string.Empty);
        ShowAuthView();
    }

    // ---------------------------------------------------------------------
    // HELPERS
    // ---------------------------------------------------------------------

    private void ApplyWindowIcon()
    {
        try
        {
            var iconPath = Path.Combine(AppContext.BaseDirectory, "Assets", "ChatCore.ico");
            if (File.Exists(iconPath))
                Icon = new BitmapImage(new Uri(iconPath, UriKind.Absolute));
        }
        catch { }
    }

    private void ShowInfo(string message, InfoBarSeverity severity = InfoBarSeverity.Informational)
    {
        AppInfoBarText.Text = message;
        AppInfoBar.Background = Brush(severity switch
        {
            InfoBarSeverity.Error => "#48242D",
            InfoBarSeverity.Warning => "#49391F",
            InfoBarSeverity.Success => "#203D31",
            _ => _isLight ? "#EEE8F7" : "#30283B"
        });
        AppInfoBar.Visibility = Visibility.Visible;
    }

    private static string FormatError(Exception ex)
    {
        if (ex is ChatCoreApiException apiError)
        {
            if (apiError.StatusCode == System.Net.HttpStatusCode.Unauthorized)
                return "Неверный логин/пароль или сессия истекла.";
            if (apiError.StatusCode == System.Net.HttpStatusCode.NotFound)
                return "API-маршрут не найден. Проверьте соответствие маршрутов Worker.";
            if (apiError.StatusCode == System.Net.HttpStatusCode.Conflict)
                return "Такой пользователь уже существует.";
            return apiError.Message;
        }
        if (ex is System.Net.Http.HttpRequestException)
            return "Не удалось подключиться к ChatCore API. Проверьте интернет-соединение.";
        if (ex is TaskCanceledException)
            return "Сервер не ответил вовремя. Попробуйте ещё раз.";
        return ex.Message;
    }

    private static SolidColorBrush Brush(string hex)
    {
        if (string.IsNullOrWhiteSpace(hex))
            throw new ArgumentException("Color cannot be empty", nameof(hex));
        var color = (Color)ColorConverter.ConvertFromString(hex)!;
        return new SolidColorBrush(color);
    }
}
