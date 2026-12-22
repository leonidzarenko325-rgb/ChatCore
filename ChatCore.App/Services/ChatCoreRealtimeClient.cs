using System;
using System.IO;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using ChatCore.App.Models;

namespace ChatCore.App.Services;

internal sealed class ChatCoreRealtimeClient : IAsyncDisposable
{
    private ClientWebSocket? _socket;
    private CancellationTokenSource? _cancellation;
    private Task? _receiveTask;

    public event Action<MessageItem>? MessageReceived;
    public event Action<string>? StatusChanged;

    public async Task ConnectChatAsync(string chatId, string token, CancellationToken cancellationToken = default)
    {
        await DisconnectAsync();
        var path = string.Format(ApiRoutes.ChatRealtime, Uri.EscapeDataString(chatId));
        await ConnectAsync(path, token, cancellationToken);
    }

    public async Task ConnectPresenceAsync(string token, CancellationToken cancellationToken = default)
    {
        // Presence is a separate socket; this lightweight client can be instantiated separately for it.
        await DisconnectAsync();
        await ConnectAsync(ApiRoutes.PresenceRealtime, token, cancellationToken);
    }

    private async Task ConnectAsync(string path, string token, CancellationToken cancellationToken)
    {
        var baseUri = ChatCoreApiClient.DefaultBaseUri;
        var builder = new UriBuilder(baseUri)
        {
            Scheme = "wss",
            Port = -1,
            Path = path
        };

        _socket = new ClientWebSocket();
        _socket.Options.SetRequestHeader("Authorization", $"Bearer {token}");
        _cancellation = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);

        try
        {
            await _socket.ConnectAsync(builder.Uri, _cancellation.Token);
            StatusChanged?.Invoke("connected");
            _receiveTask = ReceiveLoopAsync(_socket, _cancellation.Token);
        }
        catch
        {
            StatusChanged?.Invoke("disconnected");
            await DisconnectAsync();
            throw;
        }
    }

    private async Task ReceiveLoopAsync(ClientWebSocket socket, CancellationToken cancellationToken)
    {
        var buffer = new byte[16 * 1024];
        try
        {
            while (socket.State == WebSocketState.Open && !cancellationToken.IsCancellationRequested)
            {
                using var stream = new MemoryStream();
                WebSocketReceiveResult result;
                do
                {
                    result = await socket.ReceiveAsync(new ArraySegment<byte>(buffer), cancellationToken);
                    if (result.MessageType == WebSocketMessageType.Close)
                    {
                        StatusChanged?.Invoke("disconnected");
                        return;
                    }
                    if (result.MessageType == WebSocketMessageType.Text)
                        stream.Write(buffer, 0, result.Count);
                }
                while (!result.EndOfMessage);

                if (stream.Length == 0) continue;
                var json = Encoding.UTF8.GetString(stream.ToArray());
                var message = TryReadMessage(json);
                if (message is not null)
                    MessageReceived?.Invoke(message);
            }
        }
        catch (OperationCanceledException) { }
        catch (WebSocketException) { StatusChanged?.Invoke("disconnected"); }
        catch (IOException) { StatusChanged?.Invoke("disconnected"); }
    }

    private static MessageItem? TryReadMessage(string json)
    {
        try
        {
            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;
            var type = JsonValueReader.FindString(root, "type", "event", "eventType");
            if (!string.IsNullOrWhiteSpace(type) &&
                !type.Contains("message", StringComparison.OrdinalIgnoreCase) &&
                !type.Contains("chat", StringComparison.OrdinalIgnoreCase))
                return null;

            var messageElement = root;
            if (root.ValueKind == JsonValueKind.Object)
            {
                foreach (var name in new[] { "message", "data", "payload" })
                    if (root.TryGetProperty(name, out var nested) && nested.ValueKind == JsonValueKind.Object)
                    {
                        messageElement = nested;
                        break;
                    }
            }

            var item = JsonValueReader.ReadMessage(messageElement);
            return string.IsNullOrWhiteSpace(item.Text) ? null : item;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    public async Task DisconnectAsync()
    {
        var socket = _socket;
        var cancellation = _cancellation;
        _socket = null;
        _cancellation = null;

        try
        {
            cancellation?.Cancel();
            if (socket is not null)
            {
                if (socket.State == WebSocketState.Open || socket.State == WebSocketState.CloseReceived)
                {
                    using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(2));
                    await socket.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, "Client closing", timeout.Token);
                }
                socket.Dispose();
            }
            if (_receiveTask is not null)
            {
                try { await _receiveTask.WaitAsync(TimeSpan.FromSeconds(2)); }
                catch { }
            }
        }
        catch { }
        finally
        {
            cancellation?.Dispose();
            _receiveTask = null;
            StatusChanged?.Invoke("disconnected");
        }
    }

    public async ValueTask DisposeAsync() => await DisconnectAsync();
}
