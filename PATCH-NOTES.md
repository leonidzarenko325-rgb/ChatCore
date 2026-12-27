# ChatCore 0.3.0 --- Patch Notes

**Status:** Unreleased development notes\
**Target platform:** Windows 10/11 x64\
**Framework:** .NET 10\
**UI:** WPF

## Overview

This development update documents work planned or associated with the
ChatCore 0.3.0 codebase. It is not a statement that all changes have
been built, deployed or verified in production.

## Channels

The 0.3.0 development scope covers:

-   Creating channels.
-   Subscribing to channels.
-   Publishing channel posts.
-   Reacting to publications.
-   Commenting on publications.
-   Connecting channel operations to the Cloudflare Worker backend.

The client and server implementations must use matching API routes and
data contracts. Backend functionality must be deployed and tested
separately.

## Build and dependency corrections

### CS0191 --- readonly field assignment

`ChannelsWindow.cs` previously reported assignments to `_subscribe` and
`_publish` where the fields were declared `readonly`.

If these fields are assigned outside the constructor or field
initializer, remove the `readonly` modifier. Keep them `readonly` only
if all assignments occur in an allowed initialization location.

### NU1510 --- ProtectedData package reference

The explicit `System.Security.Cryptography.ProtectedData` package
reference may be unnecessary for the target framework and can trigger
NU1510.

Remove the redundant package reference when the target framework
provides the required API. Do not remove DPAPI functionality from the
application code merely to silence the warning.

## Installer

The installer build script should:

-   Use a single application version value (`0.3.0`).
-   Search for `ISCC.exe` in PATH.
-   Check standard Inno Setup 7 installation directories first.
-   Fall back to Inno Setup 6 when available.
-   Verify required project and installer script files before building.
-   Check the published executable before invoking the installer
    compiler.
-   Return a non-zero exit code when a required step fails.

The installer script must reference the actual executable name produced
by the project publish configuration. Confirm that name from the project
file and publish output rather than assuming it.

## Backend and deployment

The Windows application and Cloudflare Worker are deployed separately.

Before treating channel functionality as production-ready, verify:

1.  Worker routes and request/response contracts.
2.  Required D1 schema and migrations, if D1 is used.
3.  Authentication and authorization for channel operations.
4.  Subscription and publication persistence.
5.  Reactions and comments.
6.  WebSocket or other real-time updates, where applicable.
7.  Error handling for unavailable or unauthorized operations.

## Verification status

Do not mark a build or test as successful unless it has actually been
run.

Recommended checks:

``` bash
dotnet restore
dotnet build -c Release
dotnet publish -c Release -r win-x64 --self-contained true
```

Then test the installer on a clean Windows 10/11 x64 environment and
verify the client against the deployed Worker backend.

## Compatibility

-   Windows 10/11 x64.
-   .NET 10.
-   WPF.
-   Inno Setup 7 preferred; Inno Setup 6 fallback where supported by the
    installer script.

## Important

These notes are documentation for the 0.3.0 development target. Confirm
the current repository state, build output and deployed backend before
publishing a release.
