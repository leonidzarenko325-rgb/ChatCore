namespace ChatCore.App.Services;

/// <summary>
/// All REST paths live in one place. Keep these paths aligned with the deployed Worker.
/// Realtime paths are the routes already used by the ChatCore Worker.
/// </summary>
internal static class ApiRoutes
{
    public static readonly string[] Login =
    [
        "/api/v1/auth/login",
        "/api/v1/login",
        "/api/v1/auth/signin",
        "/api/v1/authenticate"
    ];

    public static readonly string[] Register =
    [
        "/api/v1/auth/register",
        "/api/v1/register",
        "/api/v1/users/register",
        "/api/v1/auth/signup"
    ];

    public const string VerifyEmail = "/api/v1/auth/verify-email";
    public const string ResendVerification = "/api/v1/auth/resend-verification";

    public static readonly string[] CurrentUser =
    [
        "/api/v1/users/me",
        "/api/v1/me",
        "/api/v1/profile",
        "/api/v1/auth/me"
    ];

    public const string Chats = "/api/v1/chats";
    public const string Channels = "/api/v1/channels";
    public static readonly string[] SearchUsers =
    [
        "/api/v1/users/search",
        "/api/v1/search/users"
    ];

    public static readonly string[] CreateChat =
    [
        "/api/v1/chats",
        "/api/v1/chats/direct"
    ];

    public const string Messages = "/api/v1/chats/{0}/messages";
    public const string MessagesByQuery = "/api/v1/messages?chatId={0}";

    public const string ChatRealtime = "/api/v1/chats/{0}/realtime";
    public const string PresenceRealtime = "/api/v1/realtime/presence";
}
