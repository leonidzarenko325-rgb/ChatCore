# ChatCore API Integration

**Desktop version:** 0.3.1  
**Backend Worker version:** 2.1.0  
**Framework:** .NET 10 / WPF  
**Backend:** Cloudflare Workers  
**Database:** Cloudflare D1  
**Realtime:** WebSockets / Durable Objects

## Overview

This document describes the API contracts implemented by the ChatCore Windows client and Cloudflare Worker.

It distinguishes between server-supported endpoints and client integration. The presence of an endpoint in the source code does not guarantee that it has been deployed or verified in production.

## Base URL

```text
https://chatcore-api.leonidzarenko325.workers.dev/
```

Configured in `ChatCoreApiClient.DefaultBaseUri`.

The Windows client uses the `ChatCore-Windows/0.3.1` User-Agent.

## Authentication

Authenticated requests use:

```http
Authorization: Bearer <access_token>
Content-Type: application/json
```

### Authentication endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/auth/register` | Register an account |
| POST | `/api/v1/auth/login` | Authenticate a user |
| POST | `/api/v1/auth/refresh` | Refresh authentication tokens |
| POST | `/api/v1/auth/verify-email` | Verify an email address |
| POST | `/api/v1/auth/resend-verification` | Resend verification code |
| POST | `/api/v1/auth/password/forgot` | Start password recovery |
| POST | `/api/v1/auth/password/reset` | Reset password |
| POST | `/api/v1/auth/logout` | Revoke the current session |

### Registration

The desktop client sends:

- `email`
- `username`
- `password`
- `display_name`

Email and username are normalized to lowercase.

Email verification is optional in the current Worker implementation.

Registration returns:

- `email_verification_required: false`
- `email_verification_sent`
- A user object
- A `tokens` object

The token object contains:

- `access_token`
- `refresh_token`
- `token_type`

The user can verify their email after registration.

### Token lifetime

- Access token: 15 minutes.
- Refresh token: 30 days.

The Worker implements token refresh. The current desktop API client does not yet automatically refresh expired access tokens.

## User API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/users/me` | Get current user |
| PATCH | `/api/v1/users/me` | Update profile |
| GET | `/api/v1/users/me/privacy` | Get privacy settings |
| PATCH | `/api/v1/users/me/privacy` | Update privacy settings |
| GET | `/api/v1/users/search?q={query}` | Search users |

## Chats API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/chats` | List chats |
| POST | `/api/v1/chats` | Create group chat |
| POST | `/api/v1/chats/private` | Create private chat |
| GET | `/api/v1/chats/{chatId}` | Get chat details |
| POST | `/api/v1/chats/{chatId}/members` | Add member |
| DELETE | `/api/v1/chats/{chatId}/members/{userId}` | Remove member |

## Messages API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/chats/{chatId}/messages` | Get messages |
| POST | `/api/v1/chats/{chatId}/messages` | Send message |
| PATCH | `/api/v1/messages/{messageId}` | Edit message |
| DELETE | `/api/v1/messages/{messageId}` | Delete message |
| GET / POST / DELETE | `/api/v1/messages/{messageId}/reactions` | Manage reactions |

The Windows client sends message text through `content`, `text`, `message`, and `body` fields.

The Worker validates message content and enforces an 8,000-character message limit.

## Channels API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/channels` | List channels |
| POST | `/api/v1/channels` | Create channel |
| GET | `/api/v1/channels/subscriptions` | List subscriptions |
| GET | `/api/v1/channels/{channelId}` | Get channel details |
| PATCH | `/api/v1/channels/{channelId}` | Update channel |
| DELETE | `/api/v1/channels/{channelId}` | Delete channel |
| POST | `/api/v1/channels/{channelId}/subscribe` | Subscribe |
| DELETE | `/api/v1/channels/{channelId}/subscribe` | Unsubscribe |
| GET / POST | `/api/v1/channels/{channelId}/posts` | List or publish posts |
| PATCH / DELETE | `/api/v1/channel-posts/{postId}` | Update or delete post |
| GET / POST / DELETE | `/api/v1/channel-posts/{postId}/reactions` | Manage post reactions |
| GET / POST | `/api/v1/channel-posts/{postId}/comments` | Manage comments |
| POST | `/api/v1/channels/{channelId}/admins` | Add administrator |
| DELETE | `/api/v1/channels/{channelId}/admins/{userId}` | Remove administrator |

### Channel request examples

Create a channel:

```json
{
  "name": "announcements",
  "description": "Official announcements",
  "is_public": true
}
```

Publish a post:

```json
{
  "text": "Welcome to ChatCore!"
}
```

Add a reaction:

```json
{
  "reaction": "👍"
}
```

Add a comment:

```json
{
  "text": "Great update!"
}
```

**Integration note:** The current Windows client constructs different paths for post reactions and comments than the Worker. These routes must be aligned before those operations can be considered fully integrated.

## Realtime API

The Worker implements:

| Method | Endpoint | Description |
|---|---|---|
| GET + WebSocket upgrade | `/api/v1/realtime/chats/{chatId}` | Chat connection |
| GET + WebSocket upgrade | `/api/v1/realtime/presence` | Presence connection |

WebSocket connections use:

```http
Authorization: Bearer <access_token>
```

The Worker supports events including:

- `connected`
- `typing`
- `presence.joined`
- `presence.left`
- `ping`
- `pong`
- `error`

The desktop client currently recognizes message-related frames and converts them into message models.

**Known integration issue:** The Windows client currently uses `/api/v1/chats/{chatId}/realtime`, while the Worker expects `/api/v1/realtime/chats/{chatId}`.

These routes must be synchronized.

## Error Handling

The Worker returns JSON errors in this format:

```json
{
  "success": false,
  "error": "Error description"
}
```

Common HTTP statuses:

| Status | Meaning |
|---|---|
| 400 | Invalid request |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Endpoint or resource not found |
| 405 | Method not allowed |
| 500 | Internal server error |

The desktop client retries alternative routes only for HTTP 404 and 405 responses.

## Backend Configuration

Required Cloudflare bindings:

| Binding | Purpose |
|---|---|
| `DB` | D1 database |
| `CHAT_ROOMS` | Chat Durable Objects |
| `USER_CONNECTIONS` | User connection Durable Objects |

Required secrets include:

- `JWT_SECRET`
- `REALTIME_INTERNAL_SECRET`
- `EMAIL_CODE_SECRET`
- `EMAIL_API_KEY`

Email configuration:

- `EMAIL_API_URL`
- `EMAIL_FROM`

Secrets must never be hard-coded into the desktop application or committed to the repository.

## Verification

Before considering an API feature production-ready, verify:

1. The deployed Worker matches the repository source.
2. Authentication and token refresh work correctly.
3. D1 bindings and required tables are configured.
4. Direct chat creation uses matching client and server routes.
5. Channel reactions and comments use matching routes.
6. Chat WebSocket connections use matching routes.
7. Error handling works correctly.
8. Integration tests pass against the deployed backend.

## Source Files

- `ChatCore.App/Services/ApiRoutes.cs`
- `ChatCore.App/Services/ChatCoreApiClient.cs`
- `ChatCore.App/Services/ChatCoreRealtimeClient.cs`
- `Backend/worker.js`
- `Backend/README.md`

This document describes repository-level implementation details. It does not certify that every endpoint has been deployed or tested in production.
