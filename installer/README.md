# ChatCoreInstaller

`Build-Installer.bat` creates `installer-output\ChatCoreInstaller.exe`.

## Requirements

- Windows x64, Windows 10 version 1809 or newer, or Windows 11.
- Visual Studio 2026 with the Windows app development workload and .NET 10 SDK.
- Inno Setup 6.

## Build

1. Open `ChatCore.sln` once in Visual Studio and restore NuGet packages, or ensure the .NET SDK can restore them.
2. Install Inno Setup 6.
3. Run `Build-Installer.bat` from the project root.
4. Find the installer at `installer-output\ChatCoreInstaller.exe`.

The script publishes the WinUI app as x64 self-contained, including the Windows App SDK runtime, then wraps the publish folder in a standard Windows setup executable. The installer installs to Program Files, creates a Start menu shortcut, offers an optional desktop shortcut, and registers an uninstaller.

The installer itself is not code-signed. Windows SmartScreen may show a reputation warning until the publisher signs the installer with a trusted code-signing certificate.
