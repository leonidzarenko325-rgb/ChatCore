# ChatCore Installer 0.3.1

`Build-Installer.bat` publishes `ChatCore` as a self-contained Windows x64 WPF application and creates `installer-output\ChatCoreInstaller.exe`.

## Requirements

- Windows 10 version 1809 or newer, or Windows 11.
- .NET 10 SDK with WPF targeting pack (Visual Studio 2026 or compatible).
- Inno Setup 7 or 6.

## Build

1. Open `ChatCore.sln` and restore NuGet packages, or ensure the .NET SDK can restore them.
2. Install Inno Setup 7 or 6.
3. Run `Build-Installer.bat` from the project root.
4. Find the installer at `installer-output\ChatCoreInstaller.exe`.

The installer installs the self-contained WPF application to Program Files, creates a Start menu shortcut, offers an optional desktop shortcut, and registers an uninstaller. The installer itself is not code-signed, so Windows SmartScreen may show a reputation warning until the publisher signs it with a trusted code-signing certificate.


## Application icon

The installer setup executable, installed application, Start Menu shortcut and optional desktop shortcut use the ChatCore icon from `ChatCore.App/Assets/ChatCore.ico`.
