# ChatCore for Windows 💜

**ChatCore** is a modern Windows desktop messaging application built with C#, WinUI 3 and .NET 10.

**Version:** 0.1.0 Pre-release  
**Platform:** Windows 10 / Windows 11 (x64)

## ✨ Features

- Account registration and authentication.
- Optional email verification.
- Persistent sessions with Windows DPAPI token protection.
- Chat list and message history.
- Text messaging.
- User search and direct conversations.
- Realtime messaging and online presence via WebSocket.
- Light and dark themes.
- Russian and English interface.
- Network and authentication error handling.

## 📥 Installation

1. Open the [Releases](https://github.com/leonidzarenko325-rgb/ChatCore/releases) page.
2. Download `ChatCoreInstaller.exe`.
3. Run the installer.
4. Follow the installation instructions.
5. Launch ChatCore.

## 💻 System Requirements

- Windows 10 version 1809 or newer.
- Windows 11.
- 64-bit x64 processor.

## 🛠️ Technologies

- C# / .NET 10
- WinUI 3
- Windows App SDK 1.8
- HttpClient
- System.Text.Json
- ClientWebSocket
- Windows DPAPI

## 🌐 API

ChatCore uses a Cloudflare Worker backend for authentication, messaging and realtime communication.

The API endpoint is configured in:

`ChatCore.App/Services/ChatCoreApiClient.cs`

API routes are defined in:

`ChatCore.App/Services/ApiRoutes.cs`

The Worker is deployed separately from this repository.

## 🔒 Security

- Session tokens are protected using Windows DPAPI.
- HTTPS/WSS certificate validation remains enabled.
- Never commit API secrets, private tokens or signing keys.

## 🚧 Planned Features

- File attachments.
- Voice and video calls.
- Group administration.
- Channels and bots.
- Extended friends system.

## 🐛 Feedback

Found a bug or have an idea?

[Open an issue on GitHub](https://github.com/leonidzarenko325-rgb/ChatCore/issues).

## ❤️ Support ChatCore

If you like ChatCore and want to support its development, you can make a voluntary donation:

[Donate via DonationAlerts](https://www.donationalerts.com/r/iphone11core)

Every contribution helps support the project and its future development. Thank you!

## 📄 License

See the `LICENSE` file.

---

**ChatCore — Your conversations, your space.** 💜
