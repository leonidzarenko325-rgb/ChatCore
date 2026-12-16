using System;
using Microsoft.UI;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Media;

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
    public SolidColorBrush BubbleBrush => new(
        IsMine
            ? ColorHelper.FromArgb(255, 91, 61, 143)
            : ColorHelper.FromArgb(255, 43, 38, 53));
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
