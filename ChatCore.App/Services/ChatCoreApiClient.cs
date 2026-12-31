using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using ChatCore.App.Models;

namespace ChatCore.App.Services;

internal sealed class ChatCoreApiClient : IDisposable
{
    public static readonly Uri DefaultBaseUri = new("https://chatcore-api.leonidzarenko325.workers.dev/");

    private readonly HttpClient _http;
    private string? _accessToken;

    public ChatCoreApiClient(Uri? baseUri = null)
    {
        _http = new HttpClient
        {
            BaseAddress = baseUri ?? DefaultBaseUri,
            Timeout = TimeSpan.FromSeconds(25)
        };
        _http.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        _http.DefaultRequestHeaders.UserAgent.ParseAdd("ChatCore-Windows/0.3.1");
    }

    public void SetAccessToken(string? token) => _accessToken = token;

    public async Task<ApiSession> LoginAsync(string identifier, string password, CancellationToken cancellationToken = default)
    {
        var payload = new
        {
            login = identifier.Trim(),
            password
        };

        using var document = await SendWithFallbackAsync(HttpMethod.Post, ApiRoutes.Login, payload, false, cancellationToken);
        var token = JsonValueReader.FindString(document.RootElement, "accessToken", "access_token", "token", "jwt", "jwtToken");
        if (string.IsNullOrWhiteSpace(token))
            throw new ChatCoreApiException("Сервер ответил без токена авторизации. Проверьте контракт ответа Worker.");

        SetAccessToken(token);
        var user = JsonValueReader.ReadUser(document.RootElement);
        if (string.IsNullOrWhiteSpace(user.DisplayName) && string.IsNullOrWhiteSpace(user.Username))
        {
            try { user = await GetCurrentUserAsync(cancellationToken); }
            catch { user = new UserProfile { Username = identifier, DisplayName = identifier }; }
        }

        return new ApiSession { AccessToken = token, User = user };
    }

    public async Task<ApiSession> RegisterAsync(string email, string username, string password, CancellationToken cancellationToken = default)
    {
        // Registration immediately creates an authenticated session. Email
        // verification is optional and can be completed later from account settings.
        var payload = new
        {
            email = email.Trim().ToLowerInvariant(),
            username = username.Trim().ToLowerInvariant(),
            password,
            display_name = username.Trim()
        };

        using var document = await SendWithFallbackAsync(HttpMethod.Post, ApiRoutes.Register, payload, false, cancellationToken);
        var token = JsonValueReader.FindString(document.RootElement, "accessToken", "access_token", "token", "jwt", "jwtToken");
        if (string.IsNullOrWhiteSpace(token))
            throw new ChatCoreApiException("Сервер создал аккаунт, но не вернул токен авторизации. Обновите Worker.");

        SetAccessToken(token);
        var user = JsonValueReader.ReadUser(document.RootElement);
        if (string.IsNullOrWhiteSpace(user.Email)) user.Email = email;
        if (string.IsNullOrWhiteSpace(user.Username)) user.Username = username;
        if (string.IsNullOrWhiteSpace(user.DisplayName)) user.DisplayName = username;
        return new ApiSession { AccessToken = token, User = user };
    }

    public async Task<ApiSession?> VerifyEmailAsync(string email, string code, CancellationToken cancellationToken = default)
    {
        var payload = new { email = email.Trim().ToLowerInvariant(), code = code.Trim() };
        using var document = await SendJsonAsync(HttpMethod.Post, ApiRoutes.VerifyEmail, payload, false, cancellationToken);

        var token = JsonValueReader.FindString(document.RootElement, "accessToken", "access_token", "token", "jwt", "jwtToken");
        if (string.IsNullOrWhiteSpace(token))
            return null; // Worker also returns success without tokens when the email was already verified.

        SetAccessToken(token);
        var user = JsonValueReader.ReadUser(document.RootElement);
        if (string.IsNullOrWhiteSpace(user.Email)) user.Email = email;
        return new ApiSession { AccessToken = token, User = user };
    }

    public async Task ResendVerificationAsync(string email, CancellationToken cancellationToken = default)
    {
        var payload = new { email = email.Trim().ToLowerInvariant() };
        using var document = await SendJsonAsync(HttpMethod.Post, ApiRoutes.ResendVerification, payload, false, cancellationToken);
    }

    public async Task<UserProfile> GetCurrentUserAsync(CancellationToken cancellationToken = default)
    {
        using var document = await SendWithFallbackAsync(HttpMethod.Get, ApiRoutes.CurrentUser, null, true, cancellationToken);
        return JsonValueReader.ReadUser(document.RootElement);
    }

    public async Task<IReadOnlyList<ChatSummary>> GetChatsAsync(CancellationToken cancellationToken = default)
    {
        using var document = await SendJsonAsync(HttpMethod.Get, ApiRoutes.Chats, null, true, cancellationToken);
        return JsonValueReader.ReadChats(document.RootElement);
    }

    public async Task<IReadOnlyList<MessageItem>> GetMessagesAsync(string chatId, CancellationToken cancellationToken = default)
    {
        var paths = new[]
        {
            string.Format(CultureInfo.InvariantCulture, ApiRoutes.Messages, Uri.EscapeDataString(chatId)),
            string.Format(CultureInfo.InvariantCulture, ApiRoutes.MessagesByQuery, Uri.EscapeDataString(chatId))
        };
        using var document = await SendWithFallbackAsync(HttpMethod.Get, paths, null, true, cancellationToken);
        return JsonValueReader.ReadMessages(document.RootElement);
    }

    public async Task<MessageItem> SendMessageAsync(string chatId, string text, CancellationToken cancellationToken = default)
    {
        var paths = new[]
        {
            string.Format(CultureInfo.InvariantCulture, ApiRoutes.Messages, Uri.EscapeDataString(chatId)),
            string.Format(CultureInfo.InvariantCulture, ApiRoutes.MessagesByQuery, Uri.EscapeDataString(chatId))
        };
        var payload = new { content = text, text, message = text, body = text };
        using var document = await SendWithFallbackAsync(HttpMethod.Post, paths, payload, true, cancellationToken);
        var parsed = JsonValueReader.ReadMessage(document.RootElement);
        parsed.Text = text;
        parsed.IsMine = true;
        if (string.IsNullOrWhiteSpace(parsed.TimeText))
            parsed.TimeText = DateTime.Now.ToString("HH:mm", CultureInfo.CurrentCulture);
        return parsed;
    }

    public async Task<IReadOnlyList<UserSearchResult>> SearchUsersAsync(string query, CancellationToken cancellationToken = default)
    {
        var encoded = Uri.EscapeDataString(query);
        var paths = ApiRoutes.SearchUsers
            .Select(route => $"{route}?q={encoded}&query={encoded}")
            .ToArray();
        using var document = await SendWithFallbackAsync(HttpMethod.Get, paths, null, true, cancellationToken);
        return JsonValueReader.ReadUsers(document.RootElement);
    }

    public async Task<string> CreateDirectChatAsync(string userId, CancellationToken cancellationToken = default)
    {
        var payload = new { userId, recipientId = userId, recipient_id = userId, participants = new[] { userId }, type = "direct" };
        using var document = await SendWithFallbackAsync(HttpMethod.Post, ApiRoutes.CreateChat, payload, true, cancellationToken);
        var id = JsonValueReader.FindString(document.RootElement, "chatId", "chat_id", "id");
        if (string.IsNullOrWhiteSpace(id))
            throw new ChatCoreApiException("Сервер не вернул идентификатор чата.");
        return id;
    }


    public async Task<JsonDocument> GetChannelsAsync(CancellationToken ct = default) =>
        await SendJsonAsync(HttpMethod.Get, "/api/v1/channels", null, true, ct);

    public async Task<JsonDocument> CreateChannelAsync(string name, string description, CancellationToken ct = default) =>
        await SendJsonAsync(HttpMethod.Post, "/api/v1/channels", new { name, description, is_public = true }, true, ct);

    public async Task<JsonDocument> SubscribeChannelAsync(string channelId, bool subscribe, CancellationToken ct = default) =>
        await SendJsonAsync(subscribe ? HttpMethod.Post : HttpMethod.Delete,
            $"/api/v1/channels/{Uri.EscapeDataString(channelId)}/subscribe", null, true, ct);

    public async Task<JsonDocument> GetChannelPostsAsync(string channelId, CancellationToken ct = default) =>
        await SendJsonAsync(HttpMethod.Get, $"/api/v1/channels/{Uri.EscapeDataString(channelId)}/posts", null, true, ct);

    public async Task<JsonDocument> PublishChannelPostAsync(string channelId, string text, CancellationToken ct = default) =>
        await SendJsonAsync(HttpMethod.Post, $"/api/v1/channels/{Uri.EscapeDataString(channelId)}/posts", new { text }, true, ct);

    public async Task<JsonDocument> ReactToChannelPostAsync(string channelId, string postId, string reaction, bool add, CancellationToken ct = default) =>
        await SendJsonAsync(add ? HttpMethod.Post : HttpMethod.Delete,
            $"/api/v1/channels/{Uri.EscapeDataString(channelId)}/posts/{Uri.EscapeDataString(postId)}/reactions",
            new { reaction }, true, ct);

    public async Task<JsonDocument> GetChannelCommentsAsync(string channelId, string postId, CancellationToken ct = default) =>
        await SendJsonAsync(HttpMethod.Get,
            $"/api/v1/channels/{Uri.EscapeDataString(channelId)}/posts/{Uri.EscapeDataString(postId)}/comments", null, true, ct);

    public async Task<JsonDocument> AddChannelCommentAsync(string channelId, string postId, string text, CancellationToken ct = default) =>
        await SendJsonAsync(HttpMethod.Post,
            $"/api/v1/channels/{Uri.EscapeDataString(channelId)}/posts/{Uri.EscapeDataString(postId)}/comments", new { text }, true, ct);

    private async Task<JsonDocument> SendWithFallbackAsync(
        HttpMethod method,
        IReadOnlyList<string> paths,
        object? payload,
        bool authenticated,
        CancellationToken cancellationToken)
    {
        ChatCoreApiException? last = null;
        foreach (var path in paths)
        {
            try
            {
                return await SendJsonAsync(method, path, payload, authenticated, cancellationToken);
            }
            catch (ChatCoreApiException ex) when (ex.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.MethodNotAllowed)
            {
                last = ex;
            }
        }
        throw last ?? new ChatCoreApiException("Не удалось найти API-маршрут.");
    }

    private async Task<JsonDocument> SendJsonAsync(
        HttpMethod method,
        string path,
        object? payload,
        bool authenticated,
        CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(method, path);
        if (payload is not null)
        {
            var json = JsonSerializer.Serialize(payload);
            request.Content = new StringContent(json, Encoding.UTF8, "application/json");
        }

        if (authenticated)
        {
            if (string.IsNullOrWhiteSpace(_accessToken))
                throw new ChatCoreApiException("Сессия истекла. Войдите в ChatCore снова.", HttpStatusCode.Unauthorized);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _accessToken);
        }

        using var response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        var body = await response.Content.ReadAsStringAsync(cancellationToken);

        if (!response.IsSuccessStatusCode)
        {
            var message = JsonValueReader.ReadError(body);
            throw new ChatCoreApiException(message, response.StatusCode);
        }

        if (string.IsNullOrWhiteSpace(body))
            return JsonDocument.Parse("{}");

        try { return JsonDocument.Parse(body); }
        catch (JsonException)
        {
            throw new ChatCoreApiException("Сервер вернул некорректный JSON.", response.StatusCode);
        }
    }

    public void Dispose() => _http.Dispose();
}

internal sealed class ChatCoreApiException : Exception
{
    public HttpStatusCode? StatusCode { get; }

    public ChatCoreApiException(string message, HttpStatusCode? statusCode = null) : base(message)
        => StatusCode = statusCode;
}

internal static class JsonValueReader
{
    public static string FindString(JsonElement root, params string[] names)
    {
        foreach (var element in WalkObjects(root))
        {
            foreach (var name in names)
            {
                if (TryGet(element, name, out var value) && value.ValueKind == JsonValueKind.String)
                    return value.GetString() ?? string.Empty;
            }
        }
        return string.Empty;
    }

    public static UserProfile ReadUser(JsonElement root)
    {
        var element = FindObject(root, "user", "profile", "account") ?? root;
        return new UserProfile
        {
            Id = FindString(element, "id", "userId", "user_id", "_id"),
            Username = FindString(element, "username", "userName", "handle"),
            DisplayName = FindString(element, "displayName", "display_name", "name", "fullName"),
            Email = FindString(element, "email")
        };
    }

    public static IReadOnlyList<ChatSummary> ReadChats(JsonElement root)
    {
        var array = FindArray(root, "chats", "items", "results", "data");
        if (array is null)
            return Array.Empty<ChatSummary>();

        var result = new List<ChatSummary>();
        foreach (var item in array.Value.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object) continue;
            var chat = new ChatSummary
            {
                Id = FindString(item, "id", "chatId", "chat_id", "_id"),
                Title = FindString(item, "title", "name", "displayName", "username"),
                LastMessage = FindString(item, "lastMessage", "last_message", "preview", "lastMessageText"),
                IsGroup = FindBool(item, "isGroup", "is_group", "group"),
                UnreadCount = FindInt(item, "unreadCount", "unread_count")
            };
            if (string.IsNullOrWhiteSpace(chat.Title)) chat.Title = "Chat";
            if (string.IsNullOrWhiteSpace(chat.Id)) continue;
            chat.UpdatedAtText = FindTime(item, "updatedAt", "updated_at", "lastMessageAt", "last_message_at");
            result.Add(chat);
        }
        return result;
    }

    public static IReadOnlyList<MessageItem> ReadMessages(JsonElement root)
    {
        var array = FindArray(root, "messages", "items", "results", "data");
        if (array is null) return Array.Empty<MessageItem>();
        return array.Value.EnumerateArray()
            .Where(x => x.ValueKind == JsonValueKind.Object)
            .Select(ReadMessage)
            .Where(x => !string.IsNullOrWhiteSpace(x.Text))
            .ToList();
    }

    public static MessageItem ReadMessage(JsonElement element)
    {
        var sender = FindString(element, "senderName", "sender_name", "username", "authorName", "sender");
        var text = FindString(element, "content", "text", "message", "body");
        var time = FindTime(element, "createdAt", "created_at", "timestamp", "sentAt");
        var mine = FindBool(element, "isMine", "is_mine", "mine", "outgoing");
        return new MessageItem
        {
            Id = FindString(element, "id", "messageId", "message_id") is { Length: > 0 } id ? id : Guid.NewGuid().ToString("N"),
            Sender = string.IsNullOrWhiteSpace(sender) ? (mine ? "Вы" : "ChatCore") : sender,
            SenderId = FindString(element, "senderId", "sender_id", "userId", "user_id", "authorId"),
            Text = text,
            TimeText = time,
            IsMine = mine
        };
    }

    public static IReadOnlyList<UserSearchResult> ReadUsers(JsonElement root)
    {
        var array = FindArray(root, "users", "items", "results", "data");
        if (array is null) return Array.Empty<UserSearchResult>();
        return array.Value.EnumerateArray()
            .Where(x => x.ValueKind == JsonValueKind.Object)
            .Select(x => new UserSearchResult
            {
                Id = FindString(x, "id", "userId", "user_id", "_id"),
                Username = FindString(x, "username", "handle"),
                DisplayName = FindString(x, "displayName", "display_name", "name")
            })
            .Where(x => !string.IsNullOrWhiteSpace(x.Id))
            .ToList();
    }

    public static string ReadError(string body)
    {
        if (string.IsNullOrWhiteSpace(body)) return "Запрос не выполнен.";
        try
        {
            using var document = JsonDocument.Parse(body);
            return FindString(document.RootElement, "message", "error", "detail", "description") is { Length: > 0 } message
                ? message
                : body.Length > 240 ? body[..240] : body;
        }
        catch { return body.Length > 240 ? body[..240] : body; }
    }

    private static JsonElement? FindObject(JsonElement root, params string[] names)
    {
        foreach (var element in WalkObjects(root))
            foreach (var name in names)
                if (TryGet(element, name, out var value) && value.ValueKind == JsonValueKind.Object)
                    return value;
        return null;
    }

    private static JsonElement? FindArray(JsonElement root, params string[] names)
    {
        if (root.ValueKind == JsonValueKind.Array)
            return root;
        foreach (var element in WalkObjects(root))
            foreach (var name in names)
                if (TryGet(element, name, out var value) && value.ValueKind == JsonValueKind.Array)
                    return value;
        return null;
    }

    private static IEnumerable<JsonElement> WalkObjects(JsonElement root)
    {
        if (root.ValueKind != JsonValueKind.Object) yield break;
        yield return root;
        foreach (var property in root.EnumerateObject())
            if (property.Value.ValueKind == JsonValueKind.Object)
                foreach (var nested in WalkObjects(property.Value))
                    yield return nested;
    }

    private static bool TryGet(JsonElement element, string name, out JsonElement value)
    {
        foreach (var property in element.EnumerateObject())
        {
            if (string.Equals(property.Name, name, StringComparison.OrdinalIgnoreCase))
            {
                value = property.Value;
                return true;
            }
        }
        value = default;
        return false;
    }

    private static bool FindBool(JsonElement element, params string[] names)
    {
        foreach (var name in names)
            if (TryGet(element, name, out var value))
            {
                if (value.ValueKind == JsonValueKind.True) return true;
                if (value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var n)) return n != 0;
                if (value.ValueKind == JsonValueKind.String && bool.TryParse(value.GetString(), out var parsed)) return parsed;
            }
        return false;
    }

    private static int FindInt(JsonElement element, params string[] names)
    {
        foreach (var name in names)
            if (TryGet(element, name, out var value))
            {
                if (value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var n)) return n;
                if (value.ValueKind == JsonValueKind.String && int.TryParse(value.GetString(), out n)) return n;
            }
        return 0;
    }

    private static string FindTime(JsonElement element, params string[] names)
    {
        var raw = FindString(element, names);
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
        if (DateTimeOffset.TryParse(raw, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var date))
            return date.LocalDateTime.ToString("HH:mm", CultureInfo.CurrentCulture);
        return raw.Length > 16 ? raw[..16] : raw;
    }
}
