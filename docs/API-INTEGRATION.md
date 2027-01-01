# ChatCore API Integration

This document describes the REST API and real-time integration between the ChatCore desktop client and the ChatCore backend.

## Project information

| Property | Value |
|---|---|
| Desktop client | ChatCore Windows 0.3.1 |
| Backend source | 0.4.0 |
| Desktop framework | .NET 10 |
| Desktop UI | WPF |
| Backend platform | Cloudflare Workers |
| Database | Cloudflare D1 |
| Real-time services | Cloudflare Durable Objects |

**Base URL:**

```text
https://chatcore-api.leonidzarenko325.workers.dev/
```

All API paths below are relative to this base URL.

> This document describes the API implemented by the Worker source. The deployed Worker may differ if it has not been updated.

## 1. General conventions

- API routes use the `/api/v1/` prefix.
- Requests and responses use JSON unless an endpoint specifies otherwise.
- Protected endpoints require authentication.
- The client should handle unsuccessful HTTP responses.
- Do not assume that a successful HTTP response means the requested operation was persisted correctly without checking the response.

### Authentication header

Protected requests use:

```http
Authorization: Bearer ACCESS_TOKEN
```

### Content type

JSON requests should include:

```http
Content-Type: application/json
```

## 2. Authentication

### Register

```http
POST /api/v1/auth/register
```

Creates a new account.

### Login

```http
POST /api/v1/auth/login
```

Authenticates a user and returns authentication data.

### Refresh token

```http
POST /api/v1/auth/refresh
```

Refreshes an authentication session.

### Logout

```http
POST /api/v1/auth/logout
```

Logs out the current session.

### Verify email

```http
POST /api/v1/auth/verify-email
```

Verifies an email address using a verification code.

### Resend verification

```http
POST /api/v1/auth/resend-verification
```

Requests a new verification code.

### Password recovery

```http
POST /api/v1/auth/password/forgot
```

Starts the password recovery process.

```http
POST /api/v1/auth/password/reset
```

Completes password recovery.

## 3. Users and profiles

The Worker provides endpoints for user profiles, privacy settings, searching, and presence.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/users/me` | Retrieve current user |
| PATCH | `/api/v1/users/me` | Update profile |
| GET | `/api/v1/users/{userId}` | Retrieve user information |
| GET | `/api/v1/users/search` | Search users |
| GET | `/api/v1/users/me/privacy` | Retrieve privacy settings |
| PATCH | `/api/v1/users/me/privacy` | Update privacy settings |
| GET | `/api/v1/users/{userId}/presence` | Retrieve user presence |

Protected operations require a valid access token.

## 4. Contacts and friend requests

The backend supports contact management, friend requests, and blocking.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/contacts` | Retrieve contacts |
| POST | `/api/v1/friend-requests` | Send a friend request |
| GET | `/api/v1/friend-requests` | Retrieve friend requests |
| POST | `/api/v1/friend-requests/{requestId}/accept` | Accept a request |
| POST | `/api/v1/friend-requests/{requestId}/reject` | Reject a request |
| DELETE | `/api/v1/contacts/{userId}` | Remove a contact |
| GET | `/api/v1/blocks` | Retrieve blocked users |
| POST | `/api/v1/blocks/{userId}` | Block a user |
| DELETE | `/api/v1/blocks/{userId}` | Unblock a user |

## 5. Chats

### Retrieve chats

```http
GET /api/v1/chats
```

### Create a group chat

```http
POST /api/v1/chats
```

### Create a private chat

```http
POST /api/v1/chats/private
```

### Retrieve a chat

```http
GET /api/v1/chats/{chatId}
```

### Manage members

```http
POST /api/v1/chats/{chatId}/members
```

Adds a member to a chat.

```http
DELETE /api/v1/chats/{chatId}/members/{userId}
```

Removes a member from a chat.

## 6. Messages

Messages belong to a chat.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/chats/{chatId}/messages` | Retrieve chat messages |
| POST | `/api/v1/chats/{chatId}/messages` | Send a message |
| PATCH | `/api/v1/messages/{messageId}` | Edit a message |
| DELETE | `/api/v1/messages/{messageId}` | Delete a message |
| POST | `/api/v1/messages/{messageId}/reactions` | Add a reaction |
| DELETE | `/api/v1/messages/{messageId}/reactions/{reactionId}` | Remove a reaction |
| POST | `/api/v1/chats/{chatId}/read` | Update read state |

The maximum message text length is **8,000 characters**.

## 7. Channels

Channels provide a way to publish posts and allow users to subscribe.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/channels` | Retrieve channels |
| POST | `/api/v1/channels` | Create a channel |
| GET | `/api/v1/channels/{channelId}` | Retrieve channel details |
| POST | `/api/v1/channels/{channelId}/subscribe` | Subscribe to a channel |
| GET | `/api/v1/channels/{channelId}/posts` | Retrieve channel posts |
| POST | `/api/v1/channels/{channelId}/posts` | Publish a post |
| POST | `/api/v1/channels/{channelId}/posts/{postId}/reactions` | React to a post |
| POST | `/api/v1/channels/{channelId}/posts/{postId}/comments` | Comment on a post |

Authorization and ownership rules apply to protected channel operations.

## 8. Devices and sessions

The backend includes device and session management endpoints.

These operations allow clients to register and manage device information and associated sessions.

Check the current Worker route handlers before implementing additional device-management operations in a client.

## 9. Real-time communication

ChatCore uses WebSockets for real-time communication.

### Chat WebSocket

```text
/api/v1/realtime/chats/{chatId}
```

Provides the real-time chat connection for a specific chat.

### Presence WebSocket

```text
/api/v1/realtime/presence
```

Provides real-time presence functionality.

The Worker uses Durable Objects for real-time coordination:

- `ChatRoom`
- `UserConnection`

Clients should handle:

- Connection failures.
- Unexpected disconnections.
- Reconnection.
- Authentication failures.
- Duplicate or repeated events.
- Changes in network availability.

Do not assume that a WebSocket connection remains active indefinitely.

## 10. Storage

The Worker exposes a storage status endpoint:

```http
GET /api/v1/storage/status
```

This endpoint reports storage-related availability. It should not be interpreted as proof that file uploads or every storage operation are implemented.

## 11. API limits

| Limit | Value |
|---|---:|
| Maximum request body | 16 KiB |
| Maximum message text | 8,000 characters |
| Maximum group size | 50 members |
| Email verification/reset code lifetime | 15 minutes |
| Maximum email code attempts | 5 |

The effective limits depend on the deployed Worker version.

## 12. Desktop client integration notes

The Windows client and Worker must use compatible endpoint paths.

The following differences should be considered when maintaining the integration.

### Private chat creation

The Worker exposes:

```text
POST /api/v1/chats/private
```

The Windows client currently has these creation paths:

```text
/api/v1/chats
/api/v1/chats/direct
```

The client should be updated to use the Worker endpoint or the Worker should explicitly support a compatible alias.

### Chat real-time connection

The Worker exposes:

```text
/api/v1/realtime/chats/{chatId}
```

The Windows client's current route constant uses:

```text
/api/v1/chats/{chatId}/realtime
```

These paths are different. Update one side or add a deliberate compatibility route.

### Authentication and profile aliases

The Windows client has fallback routes for login, registration, current-user retrieval, and user search.

The Worker uses canonical `/api/v1/...` routes.

Fallback routes should not be treated as guaranteed Worker endpoints. Keep the client and backend synchronized.

## 13. Error handling

The client should handle common HTTP status codes:

| Status | Meaning |
|---|---|
| 200 | Request successful |
| 201 | Resource created |
| 400 | Invalid request |
| 401 | Authentication required or invalid |
| 403 | Operation forbidden |
| 404 | Resource or route not found |
| 409 | Conflict |
| 413 | Request body too large |
| 429 | Too many requests |
| 500 | Internal server error |

The exact response body depends on the endpoint.

Clients should avoid displaying raw internal exception messages to users.

## 14. Integration checklist

- [ ] API base URL configured.
- [ ] Registration works.
- [ ] Login works.
- [ ] Token refresh works.
- [ ] Logout works.
- [ ] Email verification works when configured.
- [ ] Password recovery works when configured.
- [ ] Profile retrieval and updates work.
- [ ] User search works.
- [ ] Contacts and friend requests work.
- [ ] Private chat creation uses a supported route.
- [ ] Group chat creation works.
- [ ] Messages can be sent and retrieved.
- [ ] Reactions and read states work.
- [ ] Channel listing and subscriptions work.
- [ ] Channel posts and comments work.
- [ ] Chat WebSocket uses the correct path.
- [ ] Presence WebSocket works.
- [ ] Authentication errors are handled.
- [ ] Reconnection behavior is tested.

## 15. Keeping the API documentation up to date

Whenever the Worker API changes:

1. Update this document.
2. Check the corresponding Windows client routes.
3. Update client integration code if necessary.
4. Test the affected endpoints.
5. Verify real-time behavior separately.
6. Update the backend deployment documentation if configuration changes.

The Worker source is the implementation reference. Documentation should describe implemented behavior rather than planned features.

---

**Related documentation:**
- [Backend README](../Backend/README.md)
- [Backend Deployment Guide](../Backend/DEPLOYMENT.md)
