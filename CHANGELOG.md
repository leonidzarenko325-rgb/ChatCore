# Changelog

All notable changes to ChatCore are documented in this file.

The format is based on Keep a Changelog. Version entries describe
project development and should not be interpreted as confirmation that
every feature is deployed in production.

## [0.3.1] — 2026-12-31

### Changed
- Updated the ChatCore application icon.
- Replaced the PNG and ICO icon assets.
- Updated the installer icon.
- Updated application version information to 0.3.1.

### Notes
- No backend or API changes.
- No new features in this patch release.

## \[0.3.0\] - 27.12.26

### Added

-   Development scope for channels.
-   Channel creation and subscription workflows.
-   Channel publications, reactions and comments.
-   Documentation for contributor recruitment areas.
-   Installer build-script compatibility work targeting Inno Setup 7,
    with Inno Setup 6 fallback.

### Changed

-   Documentation updated for the 0.3.0 development target.
-   Build and setup guidance clarified for Windows x64 and .NET 10.

### Fixed

-   Documented correction for `CS0191` assignments to `_subscribe` and
    `_publish` in `ChannelsWindow.cs`: fields assigned outside their
    constructor/initializer must not be `readonly`.
-   Documented removal of the unnecessary
    `System.Security.Cryptography.ProtectedData` package reference
    (`NU1510`) while retaining use of the Windows DPAPI API where
    required.

### Notes

-   Backend-dependent channel functionality requires matching Cloudflare
    Worker configuration and deployment.
-   A successful Windows build and end-to-end backend verification must
    be confirmed in the target development environment.

## \[0.2.0\] - Previous development version

### Included

-   User registration and authentication.
-   Optional email verification.
-   Persistent sessions using Windows DPAPI.
-   Private conversations and chat history.
-   User search and direct conversations.
-   WebSocket-based real-time communication.
-   Online presence.
-   Light and dark themes.
-   English and Russian localization.
-   Cloudflare Worker backend integration.

## \[0.1.0\] - Initial development

### Included

-   Initial application structure and user interface.
-   Authentication flow development.
-   Initial backend communication.
-   Early project branding and navigation work.
