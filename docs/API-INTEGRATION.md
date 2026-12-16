# ChatCore API integration notes

## Base URL

`https://chatcore-api.leonidzarenko325.workers.dev/`

Change it in `ChatCoreApiClient.DefaultBaseUri` if the Worker URL changes.

## REST paths used by the desktop client

All paths are centralized in `Services/ApiRoutes.cs`:

| Operation | Default path | Method |
|---|---|---|
| Login | `/api/v1/auth/login` | POST |
| Register | `/api/v1/auth/register` | POST |
| Verify email | `/api/v1/auth/verify-email` | POST |
| Resend verification | `/api/v1/auth/resend-verification` | POST |
| Current user | `/api/v1/users/me` (fallback: `/api/v1/me`, `/api/v1/profile`) | GET |
| List chats | `/api/v1/chats` | GET |
| Create direct chat | `/api/v1/chats` | POST |
| Search users | `/api/v1/users/search?q={query}` | GET |
| Chat messages | `/api/v1/chats/{chatId}/messages` | GET / POST |

Authenticated requests send `Authorization: Bearer <JWT>`.

## Request fields sent by the client

- Login: `login`, `password`.
- Register: `email`, `username`, `password`, `display_name`.
- Verify email: `email`, `code` (exactly six digits).
- Resend verification: `email`.

The Worker normalizes username and email to lowercase. Username must match `[a-z0-9_]{3,24}` and password length must be 10–128 characters. Registration sends a verification email and does not issue a session token until the email is verified.

Email delivery must be configured in Worker environment variables: `EMAIL_API_URL`, `EMAIL_API_KEY`, `EMAIL_FROM` and `EMAIL_CODE_SECRET` (at least 32 bytes). Without these settings, registration returns HTTP 503; no credentials should be hard-coded in the desktop app.
- Send message: `content`, `text`, `message`, `body` (same text value).
- Create direct chat: `userId`, `recipientId`, `type: "direct"`.

## Expected response data

Registration responds with `email_verification_required: true` and a user object, but no access token. Email verification returns `tokens.access_token` and the user object. The client reads the nested `access_token` and opens the session only after verification. Login returns tokens in the same nested `tokens` object. The response reader accepts common aliases for session tokens and user fields.

## Realtime

The realtime paths used by the client are the paths present in the ChatCore Worker implementation previously discussed:

- Chat: `/api/v1/chats/{chatId}/realtime`
- Presence: `/api/v1/realtime/presence`

The client opens WSS and sends the JWT through the `Authorization` header. Incoming JSON frames are interpreted as message events when the event type contains `message` or `chat`; message data can be nested under `message`, `data` or `payload`.

## Contract verification

The desktop source archive includes `worker.js`. The authentication routes and request fields above were compared directly with its route handler definitions. Other non-authenticated client features still require live integration testing against the deployed Worker and configured D1/email services.
