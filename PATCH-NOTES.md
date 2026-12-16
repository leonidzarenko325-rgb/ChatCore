# ChatCore Windows 0.1.0 — project update

## Registration and authentication

- Aligned the registration request with `worker.js`: `email`, `username`, `password`, `display_name`.
- Matched the Worker validation rules: username `3–24` characters (`a-z`, `0-9`, `_`) and password `10–128` characters.
- Added the email verification screen for the six-digit code returned by the Worker flow.
- Added resend-code support using `/api/v1/auth/resend-verification`.
- The client now opens a session only after email verification, using the nested `tokens.access_token` response.

## Branding and packaging

- Added the two-overlapping-speech-bubbles icon as `ChatCore.App/Assets/ChatCore.ico` in multiple resolutions.
- Connected the icon to the executable, window title bar, taskbar and Inno Setup shortcuts; added the matching in-app image asset.
- Kept the project unpackaged: `WindowsPackageType=None`. MSIX tooling is not enabled; the optional installer remains an Inno Setup EXE.
- Preserved the existing WinUI 3 / .NET 10 solution and dark-purple design.

## Validation performed

- Checked the Worker authentication routes and request/response fields against the included `worker.js`.
- Checked XAML and project XML well-formedness, XAML event-handler names, icon resources and `worker.js` syntax.
- A Windows/.NET build was not run in this environment because the .NET SDK and Windows App SDK build environment are not installed here. Build and live email/API tests remain to be run in Visual Studio on Windows.

## Optional email verification and auth UI refresh

- Registration no longer fails when an email provider is absent.
- When a provider is configured, sending the verification code is best-effort; delivery failure does not block account creation.
- Registration now creates a session and returns access/refresh tokens immediately.
- Login accepts accounts with unverified email addresses.
- Existing email verification and resend endpoints remain available.
- Windows client signs in immediately after registration and explains that email verification is optional.
- Refreshed the authentication panel spacing, typography, contrast, controls, and added a bilingual optional-verification note.

Validation: `node --check worker.js` passed; XAML XML parsing passed. A .NET/WinUI build was not run because the packaging environment does not have the .NET SDK installed.


## Main interface and icon refresh

- Replaced text-symbol navigation and action icons with Segoe MDL2 Assets glyphs, available on supported Windows 10 and Windows 11 versions.
- Added tooltips to the icon-only navigation rail.
- Added a clear selected state for Chats, Contacts, and Channels navigation.
- Refined the application shell proportions, header/search field, chat list spacing, message bubbles, and composer surface.
- Kept the existing event handlers, API flows, bilingual strings, and optional email-verification behavior.

Validation: XAML XML parsing passed. A full WinUI build still needs to be run in Visual Studio on Windows.
