
# ChatCore API Integration

This document describes the API routes implemented by the ChatCore Cloudflare Worker and the integration requirements for ChatCore clients.

## Project information

| Property | Value |
|---|---|
| Desktop client | ChatCore Windows 0.3.1 |
| Backend source version | 0.4.0 |
| Desktop framework | .NET 10 |
| Desktop UI | WPF |
| Backend runtime | Cloudflare Workers |
| Database | Cloudflare D1 |
| Real-time services | Cloudflare Durable Objects |

**API base URL:**

```text
https://chatcore-api.leonidzarenko325.workers.dev
```

All API paths in this document are relative to this URL.

> This document describes the checked-in Worker source. The production deployment may run a different version.

## 1. General conventions

- API routes use the `/api/v1/` prefix.
- Requests and responses use JSON unless otherwise specified.
- JSON requests should include `Content-Type: application/json`.
- Protected endpoints require a valid access token.
- The Worker handles CORS preflight requests using `OPTIONS`.
- The maximum request body size is 16 KiB.
- Unknown routes return HTTP 404.

### Authentication

Protected requests use:

```http
Authorization: Bearer ACCESS_TOKEN
```

Access tokens have a source-level lifetime of 15 minutes. Refresh tokens have a source-level lifetime of 30 days.

Clients should securely store refresh tokens and avoid logging authentication credentials.

## 2. Health endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Basic Worker information and version |
| GET | `/api/v1/health` | API health status |
| GET | `/api/v1/database/health` | D1 binding availability |

The database health endpoint checks whether the `DB` binding exists. It does not verify that every required table or column is present.

## 3. Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/auth/register` | Register an account |
| POST | `/api/v1/auth/login` | Authenticate a user |
| POST | `/api/v1/auth/refresh` | Refresh an authentication session |
| POST | `/api/v1/auth/logout` | End the current session |
| POST | `/api/v1/auth/verify-email` | Verify an email address |
| POST | `/api/v1/auth/resend-verification` | Request another verification code |
| POST | `/api/v1/auth/password/forgot` | Start password recovery |
| POST | `/api/v1/auth/password/reset` | Complete password recovery |

Email verification and password recovery depend on a correctly configured email provider and `EMAIL_CODE_SECRET`.

## 4. Users and profiles

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/users/me` | Retrieve the authenticated user's profile |
| PATCH | `/api/v1/users/me` | Update the authenticated user's profile |
| GET | `/api/v1/users/me/privacy` | Retrieve privacy settings |
| PATCH | `/api/v1/users/me/privacy` | Update privacy settings |
| GET | `/api/v1/users/search` | Search for users |
| GET | `/api/v1/users/{userId}/presence` | Retrieve a user's presence |

The checked-in Worker does not define a general `GET /api/v1/users/{userId}` profile route.

Privacy settings support the following visibility values:

- `everyone`
- `contacts`
- `nobody`

The available privacy fields are:

- `online_visibility`
- `last_seen_visibility`
- `avatar_visibility`
- `bio_visibility`
- `message_permissions`

## 5. Contacts, friend requests and blocks

### Contacts

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/contacts` | Retrieve contacts |
| POST | `/api/v1/contacts` | Legacy contact-add operation |
| DELETE | `/api/v1/contacts/{userId}` | Remove a contact |

### Friend requests

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/friend-requests` | Retrieve friend requests |
| POST | `/api/v1/friend-requests` | Create a friend request |
| POST | `/api/v1/friend-requests/{requestId}/accept` | Accept a request |
| POST | `/api/v1/friend-requests/{requestId}/reject` | Reject a request |
| DELETE | `/api/v1/friend-requests/{requestId}` | Cancel a request |

### Blocks

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/blocks` | Retrieve blocked users |
| POST | `/api/v1/blocks` | Block a user |
| DELETE | `/api/v1/blocks/{userId}` | Unblock a user |

The block operation uses the collection endpoint. Do not assume that `POST /api/v1/blocks/{userId}` is supported.

## 6. Chats

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/chats` | Retrieve chats |
| POST | `/api/v1/chats` | Create a group chat |
| POST | `/api/v1/chats/private` | Create a private chat |
| GET | `/api/v1/chats/{chatId}` | Retrieve chat details |
| POST | `/api/v1/chats/{chatId}/members` | Add a chat member |
| DELETE | `/api/v1/chats/{chatId}/members/{userId}` | Remove a chat member |

Private chat creation uses:

```http
POST /api/v1/chats/private
```

Group chat creation uses:

```http
POST /api/v1/chats
```

These are separate operations.

## 7. Messages

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/chats/{chatId}/messages` | Retrieve messages |
| POST | `/api/v1/chats/{chatId}/messages` | Send a message |
| PATCH | `/api/v1/messages/{messageId}` | Edit a message |
| DELETE | `/api/v1/messages/{messageId}` | Delete a message |
| GET | `/api/v1/messages/{messageId}/reactions` | Retrieve message reactions |
| POST | `/api/v1/messages/{messageId}/reactions` | Add a reaction |
| DELETE | `/api/v1/messages/{messageId}/reactions` | Remove a reaction |
| GET | `/api/v1/chats/{chatId}/read-states` | Retrieve read states |
| PUT | `/api/v1/chats/{chatId}/read-state` | Update a read state |

The source-level maximum message text length is 8,000 characters.

The reaction collection endpoint handles GET, POST and DELETE requests. The Worker does not define a separate `{reactionId}` route in this section.

## 8. Channels

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/channels` | Retrieve channels |
| POST | `/api/v1/channels` | Create a channel |
| GET | `/api/v1/channels/{channelId}/posts` | Retrieve channel posts |
| POST | `/api/v1/channels/{channelId}/posts` | Publish a post |
| POST | `/api/v1/channels/{channelId}/subscribe` | Subscribe to a channel |
| DELETE | `/api/v1/channels/{channelId}/subscribe` | Unsubscribe from a channel |
| POST | `/api/v1/channels/{channelId}/posts/{postId}/reactions` | Add a post reaction |
| POST | `/api/v1/channels/{channelId}/posts/{postId}/comments` | Add a comment |

The channel collection route is handled separately from routes containing channel and post IDs.

Check the channel handler implementation for the exact authorization and request-body requirements before implementing new clients.

## 9. Devices and sessions

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/devices` | Retrieve registered devices |
| DELETE | `/api/v1/devices` | Log out all devices |
| DELETE | `/api/v1/devices/{deviceId}` | Revoke a device |

These routes are intended for device and session management.

## 10. Real-time communication

The Worker uses WebSockets and Durable Objects.

### Chat WebSocket

```text
GET /api/v1/realtime/chats/{chatId}
```

### Presence WebSocket

```text
GET /api/v1/realtime/presence
```

The corresponding Durable Object classes are:

| Class | Binding | Responsibility |
|---|---|---|
| `ChatRoom` | `CHAT_ROOMS` | Chat room coordination |
| `UserConnection` | `USER_CONNECTIONS` | User connections and presence |

Clients should handle:

- Connection failures.
- Unexpected disconnections.
- Reconnection attempts.
- Authentication failures.
- Duplicate events.
- Network interruptions.

A WebSocket connection should not be assumed to remain active indefinitely.

## 11. Storage status

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/storage/status` | Retrieve storage status |

This endpoint reports the storage status exposed by the Worker. Its existence does not establish that file uploads, downloads or object storage are fully implemented.

## 12. Source-level limits

| Limit | Value |
|---|---:|
| Maximum request body | 16 KiB |
| Maximum message text | 8,000 characters |
| Maximum group size | 50 members |
| Email code lifetime | 15 minutes |
| Maximum email code attempts | 5 |
| Access token lifetime | 15 minutes |
| Refresh token lifetime | 30 days |
| Password hashing iterations | 100,000 |

These values describe the checked-in source. Production behavior depends on the deployed Worker version and environment.

## 13. Error handling

The Worker uses JSON error responses.

Common HTTP status codes include:

| Status | Meaning |
|---|---|
| 200 | Request successful |
| 201 | Resource created, where returned by the handler |
| 400 | Invalid request |
| 401 | Authentication required or invalid |
| 403 | Operation forbidden |
| 404 | Resource or endpoint not found |
| 409 | Conflict |
| 413 | Request body too large |
| 503 | Required backend configuration unavailable |
| 500 | Internal server error |

The exact response body depends on the handler.

Clients should display understandable error messages and must not expose internal exception details or credentials.

## 14. Windows client integration

The Worker source is the reference for currently implemented backend routes.

The Windows client source paths previously checked were not available at the expected GitHub locations. Therefore, client-side route compatibility has not been independently verified in this revision.

In particular, verify these operations in the actual desktop source before release:

- Private chat creation.
- Group chat creation.
- Chat WebSocket connection.
- Presence WebSocket connection.
- Message reactions.
- Read-state updates.
- Device management.

The canonical Worker routes are listed in this document. Do not add compatibility aliases to the API documentation unless those aliases exist in the Worker source.

## 15. Integration checklist

- [ ] API base URL is configured.
- [ ] Registration works.
- [ ] Login works.
- [ ] Token refresh works.
- [ ] Logout works.
- [ ] Email verification works when configured.
- [ ] Password recovery works when configured.
- [ ] Profile retrieval and updates work.
- [ ] Privacy settings work.
- [ ] User search works.
- [ ] Contacts work.
- [ ] Friend requests work.
- [ ] Blocking and unblocking work.
- [ ] Private chat creation uses the supported route.
- [ ] Group chat creation works.
- [ ] Messages can be sent and retrieved.
- [ ] Message editing and deletion work.
- [ ] Reactions work.
- [ ] Read states work.
- [ ] Channel listing and subscriptions work.
- [ ] Channel posts and comments work.
- [ ] Device management works.
- [ ] Chat WebSocket uses the correct route.
- [ ] Presence WebSocket works.
- [ ] Reconnection behavior is tested.
- [ ] Error responses are handled correctly.

## 16. Keeping this document current

Whenever the Worker API changes:

1. Update this document.
2. Check the desktop client integration.
3. Update client routes where necessary.
4. Test the affected REST endpoints.
5. Test WebSocket behavior separately.
6. Update backend deployment documentation if configuration changes.
7. Verify the deployed Worker independently from the source.

Documentation must describe implemented behavior, not planned features.

---

## Related documentation

- [Backend README](../Backend/README.md)
- [Backend Deployment Guide](../Backend/DEPLOYMENT.md)
