using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace ChatCore.App;

internal sealed class ChannelsWindow : Window
{
    private readonly Services.ChatCoreApiClient _api;
    private readonly StackPanel _channelList = new();
    private readonly StackPanel _feed = new();
    private readonly TextBlock _title = new();
    private readonly TextBlock _subtitle = new();
    private readonly TextBox _postInput = new();
    private Button _subscribe = new();
    private Button _publish = new();
    private readonly List<ChannelEntry> _channels = new();
    private ChannelEntry? _active;

    private sealed record ChannelEntry(string Id, string Name, string Description, bool Subscribed, int Subscribers, string Owner);

    public ChannelsWindow(Services.ChatCoreApiClient api)
    {
        _api = api;
        Title = "ChatCore · Каналы";
        Width = 1040; Height = 720; MinWidth = 820; MinHeight = 560;
        WindowStartupLocation = WindowStartupLocation.CenterOwner;
        Background = Brush("#10121B");
        Foreground = Brush("#F3F1F8");
        FontFamily = new FontFamily("Segoe UI");
        BuildLayout();
        Loaded += async (_, _) => await LoadChannelsAsync();
    }

    private void BuildLayout()
    {
        var root = new Grid { Margin = new Thickness(18) };
        root.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(280) });
        root.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        var left = Panel();
        Grid.SetColumn(left, 0);
        var leftGrid = new Grid();
        leftGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        leftGrid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        var head = new DockPanel { Margin = new Thickness(4, 4, 4, 16) };
        var create = Button("+ Создать", true);
        create.Click += async (_, _) => await CreateChannelAsync();
        DockPanel.SetDock(create, Dock.Right); head.Children.Add(create);
        head.Children.Add(new TextBlock { Text = "Каналы", FontSize = 21, FontWeight = FontWeights.SemiBold, VerticalAlignment = VerticalAlignment.Center });
        leftGrid.Children.Add(head);
        var scroll = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = _channelList };
        Grid.SetRow(scroll, 1); leftGrid.Children.Add(scroll); left.Child = leftGrid;
        root.Children.Add(left);

        var right = Panel(); Grid.SetColumn(right, 1); right.Margin = new Thickness(12, 0, 0, 0);
        var rightGrid = new Grid();
        rightGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        rightGrid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        rightGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        var header = new DockPanel { Margin = new Thickness(8, 6, 8, 16) };
        _subscribe = Button("Подписаться", true); _subscribe.Click += async (_, _) => await ToggleSubscriptionAsync();
        DockPanel.SetDock(_subscribe, Dock.Right); header.Children.Add(_subscribe);
        var headerText = new StackPanel();
        _title.Text = "Выберите канал"; _title.FontSize = 20; _title.FontWeight = FontWeights.SemiBold;
        _subtitle.Text = "Публикации, обсуждения и реакции"; _subtitle.Foreground = Brush("#9B9AAF"); _subtitle.Margin = new Thickness(0, 4, 0, 0);
        headerText.Children.Add(_title); headerText.Children.Add(_subtitle); header.Children.Add(headerText);
        rightGrid.Children.Add(header);
        var feedScroll = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = _feed };
        Grid.SetRow(feedScroll, 1); rightGrid.Children.Add(feedScroll);
        var composer = new Grid { Margin = new Thickness(4, 14, 4, 2) };
        composer.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        composer.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
        _postInput.Height = 76; _postInput.AcceptsReturn = true; _postInput.TextWrapping = TextWrapping.Wrap;
        _postInput.VerticalContentAlignment = VerticalAlignment.Center;
        _postInput.Padding = new Thickness(12); _postInput.Background = Brush("#191C29"); _postInput.Foreground = Foreground;
        _postInput.BorderBrush = Brush("#35384A"); _postInput.BorderThickness = new Thickness(1);
        _postInput.ToolTip = "Напишите публикацию";
        composer.Children.Add(_postInput);
        _publish = Button("Опубликовать", true); _publish.Margin = new Thickness(10, 0, 0, 0);
        _publish.Click += async (_, _) => await PublishAsync();
        Grid.SetColumn(_publish, 1); composer.Children.Add(_publish);
        Grid.SetRow(composer, 2); rightGrid.Children.Add(composer);
        right.Child = rightGrid; root.Children.Add(right);
        Content = root;
    }

    private async Task LoadChannelsAsync()
    {
        try
        {
            using var doc = await _api.GetChannelsAsync();
            _channels.Clear();
            if (doc.RootElement.TryGetProperty("channels", out var arr) && arr.ValueKind == JsonValueKind.Array)
                foreach (var e in arr.EnumerateArray())
                    _channels.Add(new ChannelEntry(S(e,"id"),S(e,"name"),S(e,"description"),B(e,"subscribed"),I(e,"subscribers"),S(e,"owner_username")));
            _channelList.Children.Clear();
            foreach (var channel in _channels)
            {
                var button = new Button { HorizontalContentAlignment = HorizontalAlignment.Stretch, Padding = new Thickness(12), Margin = new Thickness(2,2,2,7),
                    Background = Brush(channel.Id == _active?.Id ? "#302746" : "#191C29"), BorderBrush = Brush("#303344"), BorderThickness = new Thickness(1), Foreground = Foreground };
                var stack = new StackPanel();
                stack.Children.Add(new TextBlock { Text = channel.Name, FontWeight = FontWeights.SemiBold, FontSize = 13 });
                stack.Children.Add(new TextBlock { Text = $"{channel.Subscribers} подписчиков · {(channel.Subscribed ? "Вы подписаны" : "Открытый канал")}", FontSize = 10, Foreground = Brush("#A7A5B8"), Margin = new Thickness(0,4,0,0) });
                button.Content = stack; button.Click += async (_, _) => await SelectChannelAsync(channel);
                _channelList.Children.Add(button);
            }
            if (_active is null && _channels.Count > 0) await SelectChannelAsync(_channels[0]);
            else if (_active is not null)
            {
                var refreshed = _channels.FirstOrDefault(c => c.Id == _active.Id);
                if (refreshed is not null) { _active = refreshed; await LoadPostsAsync(); }
            }
        }
        catch (Exception ex) { MessageBox.Show(this, ex.Message, "Не удалось загрузить каналы", MessageBoxButton.OK, MessageBoxImage.Error); }
    }

    private async Task SelectChannelAsync(ChannelEntry channel)
    {
        _active = channel;
        _title.Text = channel.Name;
        _subtitle.Text = string.IsNullOrWhiteSpace(channel.Description) ? $"@{channel.Owner} · {channel.Subscribers} подписчиков" : channel.Description;
        _subscribe.Content = channel.Subscribed ? "Отписаться" : "Подписаться";
        _subscribe.IsEnabled = true; _publish.IsEnabled = channel.Subscribed;
        await LoadPostsAsync();
        await LoadChannelsListOnlyAsync();
    }

    private async Task LoadChannelsListOnlyAsync()
    {
        // Refresh subscription counts and state from the Worker after selection.
        using var doc = await _api.GetChannelsAsync();
        if (doc.RootElement.TryGetProperty("channels", out var arr))
        {
            _channels.Clear();
            foreach (var e in arr.EnumerateArray())
                _channels.Add(new ChannelEntry(S(e,"id"),S(e,"name"),S(e,"description"),B(e,"subscribed"),I(e,"subscribers"),S(e,"owner_username")));
        }
        _channelList.Children.Clear();
        foreach (var c in _channels)
        {
            var b = Button(c.Name + Environment.NewLine + $"{c.Subscribers} подписчиков", false);
            b.HorizontalContentAlignment = HorizontalAlignment.Left;
            b.Background = Brush(c.Id == _active?.Id ? "#302746" : "#191C29");
            b.Click += async (_, _) => await SelectChannelAsync(c);
            _channelList.Children.Add(b);
        }
        if (_active is not null) _active = _channels.FirstOrDefault(c => c.Id == _active.Id) ?? _active;
        if (_active is not null) { _subscribe.Content = _active.Subscribed ? "Отписаться" : "Подписаться"; _publish.IsEnabled = _active.Subscribed; }
    }

    private async Task LoadPostsAsync()
    {
        _feed.Children.Clear();
        if (_active is null) return;
        try
        {
            using var doc = await _api.GetChannelPostsAsync(_active.Id);
            if (!doc.RootElement.TryGetProperty("posts", out var posts) || posts.GetArrayLength() == 0)
            {
                _feed.Children.Add(new TextBlock { Text = "Пока нет публикаций. Станьте первым автором!", Foreground = Brush("#A7A5B8"), Margin = new Thickness(16,30,16,30), FontSize = 13 });
                return;
            }
            foreach (var post in posts.EnumerateArray())
            {
                var id = S(post,"id"); var content = S(post,"text");
                var card = Panel(); card.Margin = new Thickness(3,3,3,10); card.Padding = new Thickness(16);
                var stack = new StackPanel();
                var meta = new DockPanel();
                var author = new TextBlock { Text = "@" + S(post,"author_username"), FontWeight = FontWeights.SemiBold, Foreground = Brush("#C6A8FF") };
                meta.Children.Add(author);
                var time = new TextBlock { Text = S(post,"created_at"), Foreground = Brush("#85869B"), FontSize = 10, HorizontalAlignment = HorizontalAlignment.Right };
                DockPanel.SetDock(time,Dock.Right); meta.Children.Add(time); stack.Children.Add(meta);
                stack.Children.Add(new TextBlock { Text = content, TextWrapping = TextWrapping.Wrap, FontSize = 14, Margin = new Thickness(0,12,0,14) });
                var actions = new StackPanel { Orientation = Orientation.Horizontal };
                var react = Button($"♥  {I(post,"reaction_count")}", false);
                react.Click += async (_, _) => { await _api.ReactToChannelPostAsync(_active!.Id,id,"❤️",true); await LoadPostsAsync(); };
                var comments = Button($"Комментарии · {I(post,"comment_count")}", false);
                comments.Click += async (_, _) => await OpenCommentsAsync(id);
                actions.Children.Add(react); actions.Children.Add(comments); stack.Children.Add(actions);
                card.Child = stack; _feed.Children.Add(card);
            }
        }
        catch (Exception ex) { _feed.Children.Add(new TextBlock { Text = ex.Message, Foreground = Brush("#FF9292"), TextWrapping = TextWrapping.Wrap }); }
    }

    private async Task ToggleSubscriptionAsync()
    {
        if (_active is null) return;
        try
        {
            using var _ = await _api.SubscribeChannelAsync(_active.Id, !_active.Subscribed);
            _active = _active with { Subscribed = !_active.Subscribed, Subscribers = Math.Max(0,_active.Subscribers + (_active.Subscribed ? -1 : 1)) };
            _publish.IsEnabled = _active.Subscribed;
            _subscribe.Content = _active.Subscribed ? "Отписаться" : "Подписаться";
            await LoadChannelsListOnlyAsync();
        }
        catch (Exception ex) { MessageBox.Show(this,ex.Message,"Каналы",MessageBoxButton.OK,MessageBoxImage.Warning); }
    }

    private async Task PublishAsync()
    {
        if (_active is null || string.IsNullOrWhiteSpace(_postInput.Text)) return;
        try { using var _ = await _api.PublishChannelPostAsync(_active.Id,_postInput.Text.Trim()); _postInput.Clear(); await LoadPostsAsync(); }
        catch (Exception ex) { MessageBox.Show(this,ex.Message,"Публикация",MessageBoxButton.OK,MessageBoxImage.Warning); }
    }

    private async Task OpenCommentsAsync(string postId)
    {
        if (_active is null) return;
        var dialog = new Window { Title="Комментарии", Width=540, Height=560, Owner=this, WindowStartupLocation=WindowStartupLocation.CenterOwner, Background=Brush("#10121B"), Foreground=Foreground, FontFamily=FontFamily };
        var grid = new Grid { Margin=new Thickness(18) };
        grid.RowDefinitions.Add(new RowDefinition { Height=new GridLength(1,GridUnitType.Star) });
        grid.RowDefinitions.Add(new RowDefinition { Height=GridLength.Auto });
        var list = new StackPanel();
        var scroll = new ScrollViewer { Content=list, VerticalScrollBarVisibility=ScrollBarVisibility.Auto };
        grid.Children.Add(scroll);
        var composer = new DockPanel { Margin=new Thickness(0,12,0,0) };
        var send = Button("Отправить",true); DockPanel.SetDock(send,Dock.Right); composer.Children.Add(send);
        var input = new TextBox { MinHeight=48, AcceptsReturn=true, TextWrapping=TextWrapping.Wrap, Padding=new Thickness(10), Background=Brush("#191C29"), Foreground=Foreground, BorderBrush=Brush("#35384A") };
        composer.Children.Add(input); Grid.SetRow(composer,1); grid.Children.Add(composer); dialog.Content=grid;
        async Task Refresh()
        {
            list.Children.Clear();
            using var doc = await _api.GetChannelCommentsAsync(_active.Id,postId);
            if (doc.RootElement.TryGetProperty("comments",out var comments))
                foreach (var c in comments.EnumerateArray())
                {
                    var item = Panel(); item.Margin=new Thickness(0,0,0,8); item.Padding=new Thickness(11);
                    var st=new StackPanel(); st.Children.Add(new TextBlock { Text="@"+S(c,"author_username"), Foreground=Brush("#C6A8FF"), FontWeight=FontWeights.SemiBold });
                    st.Children.Add(new TextBlock { Text=S(c,"text"), TextWrapping=TextWrapping.Wrap, Margin=new Thickness(0,5,0,0) });
                    item.Child=st; list.Children.Add(item);
                }
        }
        send.Click += async (_,_) => { if (!string.IsNullOrWhiteSpace(input.Text)) { try { using var _=await _api.AddChannelCommentAsync(_active.Id,postId,input.Text.Trim()); input.Clear(); await Refresh(); } catch(Exception ex) { MessageBox.Show(dialog,ex.Message); } } };
        await Refresh(); dialog.ShowDialog(); await LoadPostsAsync();
    }

    private async Task CreateChannelAsync()
    {
        var form = new StackPanel { Margin=new Thickness(4) };
        form.Children.Add(new TextBlock { Text="Название канала", Foreground=Foreground, Margin=new Thickness(0,0,0,6) });
        var name = new TextBox { Height=38, Padding=new Thickness(9), Background=Brush("#191C29"), Foreground=Foreground, BorderBrush=Brush("#35384A") };
        form.Children.Add(name);
        form.Children.Add(new TextBlock { Text="Описание", Foreground=Foreground, Margin=new Thickness(0,12,0,6) });
        var desc = new TextBox { Height=76, Padding=new Thickness(9), AcceptsReturn=true, TextWrapping=TextWrapping.Wrap, Background=Brush("#191C29"), Foreground=Foreground, BorderBrush=Brush("#35384A") };
        form.Children.Add(desc);
        var dialog = new Window { Title="Новый канал", Width=420, Height=330, Owner=this, WindowStartupLocation=WindowStartupLocation.CenterOwner, Background=Brush("#10121B"), Foreground=Foreground, Content=form };
        var buttons = new StackPanel { Orientation=Orientation.Horizontal, HorizontalAlignment=HorizontalAlignment.Right, Margin=new Thickness(0,14,0,0) };
        var create=Button("Создать",true); var cancel=Button("Отмена",false); cancel.Click+=(_,_)=>dialog.Close();
        create.Click+=async (_,_)=> { if (name.Text.Trim().Length<2) { MessageBox.Show(dialog,"Введите название (минимум 2 символа)."); return; } try { using var _=await _api.CreateChannelAsync(name.Text.Trim(),desc.Text.Trim()); dialog.DialogResult=true; dialog.Close(); } catch(Exception ex) { MessageBox.Show(dialog,ex.Message,"Создание канала"); } };
        buttons.Children.Add(cancel); buttons.Children.Add(create); form.Children.Add(buttons);
        if (dialog.ShowDialog()==true) { _active=null; await LoadChannelsAsync(); }
    }

    private Border Panel() => new() { Background=Brush("#151824"), BorderBrush=Brush("#2D3040"), BorderThickness=new Thickness(1), CornerRadius=new CornerRadius(14), Padding=new Thickness(12) };
    private Button Button(string text,bool accent) => new() { Content=text, Padding=new Thickness(13,9,13,9), Margin=new Thickness(0,0,7,0), Foreground=Brush("#F4F1FA"), Background=Brush(accent ? "#7652C8" : "#25293A"), BorderBrush=Brush(accent ? "#7652C8" : "#36394B"), BorderThickness=new Thickness(1), Cursor=System.Windows.Input.Cursors.Hand };
    private static SolidColorBrush Brush(string hex) => new((Color)ColorConverter.ConvertFromString(hex));
    private static string S(JsonElement e,string key) => e.TryGetProperty(key,out var v) && v.ValueKind==JsonValueKind.String ? v.GetString() ?? "" : "";
    private static int I(JsonElement e,string key) => e.TryGetProperty(key,out var v) && v.TryGetInt32(out var n) ? n : 0;
    private static bool B(JsonElement e,string key) => e.TryGetProperty(key,out var v) && (v.ValueKind==JsonValueKind.True || (v.ValueKind==JsonValueKind.Number && v.GetInt32()!=0));
}
