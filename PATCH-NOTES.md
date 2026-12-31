# ChatCore — Patch Notes

**Latest version:** 0.3.1  
**Target platform:** Windows 10/11 x64  
**Framework:** .NET 10  
**UI:** WPF

---

## ChatCore 0.3.1

**Status:** Released

### Visual updates

- Updated the ChatCore application icon.
- Refreshed application branding.
- Updated installer branding.
- Improved the overall visual consistency of the application.

### Fixes

- Updated the Windows installer package.
- Addressed issues identified during the previous release review.

### Backend

- No backend or API changes in this release.

---

## ChatCore 0.3.0

**Status:** Released

### Channels

The 0.3.0 development scope included work on the channel system:

- Creating channels.
- Subscribing to channels.
- Publishing channel posts.
- Reacting to publications.
- Commenting on publications.
- Connecting channel operations to the Cloudflare Worker backend.

Client and server implementations must use matching API routes and data contracts.

### Build and dependency corrections

#### CS0191 — readonly field assignment

Assignments to `_subscribe` and `_publish` in `ChannelsWindow.cs` required checking the field declarations.

Fields assigned outside their allowed initialization locations must not be declared `readonly`.

#### NU1510 — ProtectedData package reference

The explicit `System.Security.Cryptography.ProtectedData` package reference may be redundant when the target framework already provides the required API.

Removing an unnecessary package reference must not remove DPAPI functionality from the application.

---

## Installer

The installer build process should:

- Use a single application version value.
- Search for `ISCC.exe` in PATH.
- Check standard Inno Setup 7 installation directories first.
- Fall back to Inno Setup 6 where supported.
- Verify required project and installer files before building.
- Check the published executable before invoking the installer compiler.
- Return a non-zero exit code when a required step fails.

The installer script must reference the actual executable produced by the project publish configuration.

---

## Backend and deployment

The Windows application and Cloudflare Worker are deployed separately.

Before considering backend functionality production-ready, verify:

1. Worker routes and request/response contracts.
2. Required D1 schema and migrations.
3. Authentication and authorization.
4. Subscription and publication persistence.
5. Reactions and comments
