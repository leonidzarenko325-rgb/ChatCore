
# ChatCore for Windows 💜

**ChatCore** is a modern desktop messaging application for Windows, built with C#, Windows Presentation Foundation (WPF) and .NET 10.

**Version:** 0.2.0  
**Platform:** Windows 10 / Windows 11 (x64)

[Русская версия](README_RU.md)

## ✨ Features

- User registration and authentication.
- Optional email verification.
- Persistent sessions with Windows DPAPI token protection.
- Chat list and message history.
- Private text conversations.
- User search and direct conversations.
- Real-time messaging via WebSocket.
- Online presence indicators.
- Light and dark themes.
- English and Russian interface.
- Network and authentication error handling.

## 📥 Installation

1. Visit the [GitHub Releases](https://github.com/leonidzarenko325-rgb/ChatCore/releases) page.
2. Download `ChatCoreInstaller.exe` from the latest release.
3. Run the installer.
4. Follow the installation wizard.
5. Launch ChatCore.

## 💻 System Requirements

- Windows 10 version 1809 or newer.
- Windows 11.
- 64-bit x64 processor.

## 🛠️ Technologies

- C# / .NET 10
- Windows Presentation Foundation (WPF)
- HttpClient
- System.Text.Json
- ClientWebSocket
- Windows DPAPI

## 🌐 Backend and API

ChatCore uses a Cloudflare Worker backend for authentication, messaging and real-time communication.

The API client is located at:

`ChatCore.App/Services/ChatCoreApiClient.cs`

API routes are defined in:

`ChatCore.App/Services/ApiRoutes.cs`

The Cloudflare Worker backend is deployed separately from this repository.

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

## 🐛 Feedback and Support

Found a bug or have an idea?

[Open an issue on GitHub](https://github.com/leonidzarenko325-rgb/ChatCore/issues).

Follow ChatCore on X: [@ChatCoreProject](https://x.com/ChatCoreProject).

## ❤️ Support ChatCore

If you enjoy ChatCore and want to support its development, you can find the project's support link below:

[Support ChatCore via DonationAlerts](https://www.donationalerts.com/r/iphone11core)

## 📄 License

See [LICENSE.md](LICENSE.md) for license information.

## 📋 Changelog

See [CHANGELOG.md](CHANGELOG.md) for the full version history.

---

**ChatCore — Your conversations, your space.** 💜
