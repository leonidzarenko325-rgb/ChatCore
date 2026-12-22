using System;
using System.Windows;
using System.Windows.Media;

namespace ChatCore.App.Models;

public sealed class UserProfile
{
    public string Id { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;

    public string Initials => string.IsNullOrWhiteSpace(DisplayName)
        ? (string.IsNullOrWhiteSpace(Username) ? "?" : Username[..1].ToUpperInvariant())
        : DisplayName[..1].ToUpperInvariant();
}

public sealed class ChatSummary
{
    public string Id { get; set; } = string.Empty;
    public string Title { get; set; } = "Chat";
    public string LastMessage { get; set; } = string.Empty;
    public string UpdatedAtText { get; set; } = string.Empty;
    public string AvatarLetter => string.IsNullOrWhiteSpace(Title) ? "?" : Title[..1].ToUpperInvariant();
    public bool IsGroup { get; set; }
    public int UnreadCount { get; set; }
    public bool IsOnline { get; set; }
}

public sealed class MessageItem
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Sender { get; set; } = string.Empty;
    public string SenderId { get; set; } = string.Empty;
    public string Text { get; set; } = string.Empty;
    public string TimeText { get; set; } = string.Empty;
    public bool IsMine { get; set; }
    public HorizontalAlignment BubbleAlignment => IsMine
        ? HorizontalAlignment.Right
        : HorizontalAlignment.Left;

    public Brush BubbleBrush => ThemeBrush(
        IsMine ? "OutgoingMessageBrush" : "IncomingMessageBrush",
        new SolidColorBrush(IsMine
            ? Color.FromArgb(255, 81, 66, 162)
            : Color.FromArgb(255, 32, 38, 53)));

    public Brush MessageForeground => IsMine ? Brushes.White :
        ThemeBrush("TextPrimaryBrush", Brushes.White);

    public Brush SenderForeground => IsMine
        ? new SolidColorBrush(Color.FromRgb(224, 214, 255))
        : ThemeBrush("AccentBrush", Brushes.MediumPurple);

    public Brush TimeForeground => IsMine
        ? new SolidColorBrush(Color.FromRgb(213, 203, 238))
        : ThemeBrush("TextMutedBrush", Brushes.LightGray);

    private static Brush ThemeBrush(string key, Brush fallback)
    {
        var resources = Application.Current?.Resources;
        return resources is not null && resources.Contains(key) && resources[key] is Brush brush
            ? brush
            : fallback;
    }
}

public sealed class UserSearchResult
{
    public string Id { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string Initials => string.IsNullOrWhiteSpace(DisplayName)
        ? (string.IsNullOrWhiteSpace(Username) ? "?" : Username[..1].ToUpperInvariant())
        : DisplayName[..1].ToUpperInvariant();
}

public sealed class ApiSession
{
    public string AccessToken { get; set; } = string.Empty;
    public UserProfile User { get; set; } = new();
}
