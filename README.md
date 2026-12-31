# ChatCore

**ChatCore** is a modern Windows messenger built with C#, WPF and .NET
10.

The project aims to provide a clean, reliable and extensible messaging
experience with private conversations, real-time communication and a
Cloudflare Worker backend.

-   Website: https://chatcore.pages.dev/
-   GitHub: https://github.com/leonidzarenko325-rgb/ChatCore
-   X: https://x.com/ChatCoreProject
-   Discord: https://discord.gg/4YUgqFg7v

## Project status

-   Version: 0.3.0
-   Platform: Windows 10/11 x64
-   Framework: .NET 10
-   UI: WPF
-   Status: Development

> Version 0.3.0 documentation describes the development target.
> Backend-dependent features require the corresponding Cloudflare Worker
> configuration and deployment.

## Features

The project includes or is being developed with:

-   User registration and authentication.
-   Optional email verification.
-   Persistent sessions with Windows DPAPI protection.
-   Private conversations.
-   Chat list and message history.
-   User search and direct conversations.
-   Real-time communication through WebSockets.
-   Online presence.
-   Light and dark themes.
-   English and Russian localization.
-   Error handling and API communication.

### Channels

The 0.3.0 development scope includes channel functionality:

-   Channel creation.
-   Channel subscriptions.
-   Channel publications.
-   Reactions.
-   Comments.
-   Cloudflare Worker integration.

Channel functionality depends on the corresponding backend
implementation and deployment.

## Technology stack

### Windows application

-   C#
-   WPF
-   .NET 10
-   HttpClient
-   System.Text.Json
-   ClientWebSocket
-   Windows DPAPI

### Backend

-   Cloudflare Workers
-   Cloudflare D1 (where configured)
-   HTTP API
-   WebSocket communication

The backend is deployed separately from the Windows application.

## Requirements

-   Windows 10 (version 1809 or later) or Windows 11.
-   x64 processor.
-   .NET 10 runtime, if not included in the published application.

## Building from source

1.  Install the .NET 10 SDK.

2.  Clone the repository:

    ``` bash
    git clone https://github.com/leonidzarenko325-rgb/ChatCore.git
    ```

3.  Open the solution in Visual Studio or use the .NET CLI.

4.  Restore dependencies:

    ``` bash
    dotnet restore
    ```

5.  Build the project:

    ``` bash
    dotnet build
    ```

6.  Publish for Windows x64:

    ``` bash
    dotnet publish -c Release -r win-x64 --self-contained true
    ```

## Installer

The repository includes an installer build script. The script is
intended to locate Inno Setup Compiler (`ISCC.exe`) through the system
PATH and standard installation directories.

Inno Setup 7 is preferred. Inno Setup 6 may also be used if available.

Run:

``` bat
Build-Installer.bat
```

## Contributors

ChatCore welcomes contributors interested in developing the project.

Current contribution areas include:

-   C# / WPF development.
-   Rust development.
-   Android development.
-   iOS development.
-   macOS development.
-   Quality assurance and testing.

See the contributors discussion:

https://github.com/leonidzarenko325-rgb/ChatCore/discussions/8

## Contributing

Contributions, bug reports and feature suggestions are welcome.

Before submitting changes:

1.  Check existing issues and discussions.
2.  Keep the existing application architecture intact.
3.  Avoid replacing working functionality with placeholders.
4.  Test your changes where possible.
5.  Describe the changes clearly in your pull request.

## Roadmap

Planned and ongoing development areas include:

-   Further channel improvements.
-   Group conversations and administration.
-   File attachments.
-   Voice and video communication.
-   Extended contacts and friends system.
-   Bots and integrations.
-   Additional platform support.

## License

See the repository for license information.

------------------------------------------------------------------------

**ChatCore --- messaging without unnecessary complexity.**
