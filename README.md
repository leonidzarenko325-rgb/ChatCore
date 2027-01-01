# ChatCore

**ChatCore** is a Windows desktop messenger built with C#, WPF and .NET 10.

The project aims to provide a clean, reliable and extensible messaging experience with private conversations, real-time communication and a Cloudflare Worker backend.

- **Website:** https://chatcore.pages.dev/
- **GitHub:** https://github.com/leonidzarenko325-rgb/ChatCore
- **X:** https://x.com/ChatCoreProject
- **Discord:** https://discord.gg/4YUgqFg7v
- **DonationAlerts:** https://www.donationalerts.com/r/iphone11core

## Project status

- **Latest version:** 0.3.1
- **Release:** [GitHub Releases](https://github.com/leonidzarenko325-rgb/ChatCore/releases)
- **Platform:** Windows 10 (version 1809 or later) / Windows 11, x64
- **Framework:** .NET 10
- **UI:** WPF
- **Status:** Active development

## What's new in 0.3.1

ChatCore 0.3.1 is a small visual update focused on the application's branding:

- Updated the ChatCore application icon.
- Updated the ICO and PNG icon assets.
- Updated the installer icon.
- Updated application version information to 0.3.1.

This patch does not introduce backend or API changes.

## Features

The project includes or is being developed with:

- User registration and authentication.
- Optional email verification.
- Persistent sessions with Windows DPAPI protection.
- Private conversations.
- Chat list and message history.
- User search and direct conversations.
- Real-time communication through WebSockets.
- Online presence.
- Light and dark themes.
- English and Russian localization.
- Error handling and API communication.

### Channels

Channel functionality was part of the 0.3.0 development scope:

- Channel creation.
- Channel subscriptions.
- Channel publications.
- Reactions.
- Comments.
- Cloudflare Worker integration.

Channel functionality depends on the matching backend implementation, API routes and deployment. See the project changelog for development and verification notes.

## Technology stack

### Windows application

- C#
- WPF
- .NET 10
- HttpClient
- System.Text.Json
- ClientWebSocket
- Windows DPAPI

### Backend

- Cloudflare Workers
- Cloudflare D1 (where configured)
- HTTP API
- WebSocket communication

The backend is deployed separately from the Windows application.

## Requirements

### Running the installer

- Windows 10 version 1809 or later, or Windows 11.
- x64 processor.

The published installer is intended to install a self-contained application. A separate .NET runtime installation should not be required when using that installer.

### Building from source

- Windows with the .NET 10 SDK and WPF targeting pack.
- Visual Studio 2026 or a compatible .NET development environment.

## Building from source

1. Install the .NET 10 SDK with WPF support.
2. Clone the repository:

   ```bash
   git clone https://github.com/leonidzarenko325-rgb/ChatCore.git
   ```

3. Open `ChatCore.sln` in Visual Studio or use the .NET CLI.
4. Restore dependencies:

   ```bash
   dotnet restore
   ```

5. Build the project:

   ```bash
   dotnet build -c Release
   ```

6. Publish for Windows x64:

   ```bash
   dotnet publish -c Release -r win-x64 --self-contained true
   ```

## Installer

The repository includes an installer build script that publishes the WPF application and creates a Windows installer.

- Inno Setup 7 or 6.
- Run `Build-Installer.bat` from the repository root.
- The installer output is written to `installer-output\ChatCoreInstaller.exe`.

See [installer/README.md](installer/README.md) for details.

## Contributors

ChatCore welcomes contributors interested in developing the project.

Current contribution areas include:

- C# / WPF development.
- Rust development.
- Android development.
- iOS development.
- macOS development.
- Quality assurance and testing.

See the [contributors discussion](https://github.com/leonidzarenko325-rgb/ChatCore/discussions/8).

## Contributing

Contributions, bug reports and feature suggestions are welcome.

Before submitting changes:

1. Check existing issues and discussions.
2. Keep the existing application architecture intact.
3. Avoid replacing working functionality with placeholders.
4. Test your changes where possible.
5. Describe the changes clearly in your pull request.

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Roadmap

Planned and ongoing development areas include:

- Further channel improvements.
- Group conversations and administration.
- File attachments.
- Voice and video communication.
- Extended contacts and friends system.
- Bots and integrations.
- Additional platform support.

## License

See [LICENSE](LICENSE.md) for license information.

---

**ChatCore — messaging without unnecessary complexity.**
