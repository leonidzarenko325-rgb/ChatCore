using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace ChatCore.App.Controls;

internal enum InfoBarSeverity { Informational, Success, Warning, Error }
internal enum ContentDialogButton { Close, Primary }
internal enum ContentDialogResult { None, Primary }

internal sealed class ToggleSwitch : CheckBox
{
    private string _onContent = "On";
    private string _offContent = "Off";
    private object? _header;
    public object? Header { get => _header; set { _header = value; UpdateContent(); } }
    public string OnContent { get => _onContent; set { _onContent = value; UpdateContent(); } }
    public string OffContent { get => _offContent; set { _offContent = value; UpdateContent(); } }
    public bool IsOn
    {
        get => IsChecked == true;
        set { IsChecked = value; UpdateContent(); }
    }
    private void UpdateContent() => Content = _header is null
        ? (IsOn ? OnContent : OffContent)
        : $"{_header}: {(IsOn ? OnContent : OffContent)}";
    public event RoutedEventHandler? Toggled;

    public ToggleSwitch()
    {
        UpdateContent();
        Checked += (_, e) => { UpdateContent(); Toggled?.Invoke(this, e); };
        Unchecked += (_, e) => { UpdateContent(); Toggled?.Invoke(this, e); };
    }
}

internal sealed class ContentDialog : Window
{
    public new object? Content { get; set; }
    public string CloseButtonText { get; set; } = "Close";
    public string? PrimaryButtonText { get; set; }
    public ContentDialogButton DefaultButton { get; set; }

    public ContentDialog()
    {
        Width = 470;
        SizeToContent = SizeToContent.Height;
        MinHeight = 170;
        MaxHeight = 650;
        WindowStartupLocation = WindowStartupLocation.CenterOwner;
        ResizeMode = ResizeMode.NoResize;
        Background = new SolidColorBrush(Color.FromRgb(29, 25, 38));
        Foreground = new SolidColorBrush(Color.FromRgb(247, 244, 252));
        ShowInTaskbar = false;
    }

    public Task<ContentDialogResult> ShowAsync()
    {
        var root = new DockPanel { Margin = new Thickness(22) };
        var buttons = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 18, 0, 0) };
        var close = new Button { Content = CloseButtonText, MinWidth = 86, Margin = new Thickness(8, 0, 0, 0), IsCancel = true };
        close.Click += (_, _) => { DialogResult = false; };
        buttons.Children.Add(close);
        if (!string.IsNullOrWhiteSpace(PrimaryButtonText))
        {
            var primary = new Button { Content = PrimaryButtonText, MinWidth = 96, Background = new SolidColorBrush(Color.FromRgb(128, 82, 217)), BorderThickness = new Thickness(0), Margin = new Thickness(8, 0, 0, 0), IsDefault = true };
            primary.Click += (_, _) => { DialogResult = true; };
            buttons.Children.Insert(0, primary);
        }
        DockPanel.SetDock(buttons, Dock.Bottom);
        root.Children.Add(buttons);
        if (Content is UIElement element)
            root.Children.Add(element);
        base.Content = root;
        var result = ShowDialog();
        return Task.FromResult(result == true ? ContentDialogResult.Primary : ContentDialogResult.None);
    }
}
