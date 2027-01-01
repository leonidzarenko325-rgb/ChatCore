
# ChatCore Backend Deployment Guide

This document explains how to configure, develop, deploy and verify the ChatCore Cloudflare Worker.

## Project information

| Property | Value |
|---|---|
| Worker name | `chatcore-api` |
| Source version | `0.4.0` |
| Runtime | Cloudflare Workers |
| Database | Cloudflare D1 |
| Real-time services | Cloudflare Durable Objects |
| Entry point | `worker.js` |
| Configuration | `wrangler.toml` |

> This guide describes the checked-in backend source. It does not confirm which version is currently deployed to production.

## 1. Prerequisites

Before deployment, make sure you have:

- A Cloudflare account.
- Node.js and npm installed.
- Wrangler CLI installed.
- Access to the ChatCore Cloudflare project.
- A configured D1 database.
- The required Durable Object bindings.
- The required Worker secrets.

Install Wrangler:

```bash
npm install --global wrangler
```

Authenticate:

```bash
wrangler login
```

Check the active account:

```bash
wrangler whoami
```

Navigate to the backend directory:

```bash
cd Backend
```

## 2. Repository structure

The backend directory contains:

```text
Backend/
├── worker.js
├── wrangler.toml
├── README.md
└── DEPLOYMENT.md
```

- `worker.js` contains API handlers, authentication, database operations and Durable Object implementations.
- `wrangler.toml` contains Worker configuration, bindings and Durable Object migration declarations.
- `README.md` describes backend architecture and features.
- `DEPLOYMENT.md` describes configuration and deployment.

The repository currently does not contain a verified D1 SQL migration directory.

## 3. Worker configuration

The checked-in `wrangler.toml` declares:

```toml
name = "chatcore-api"
main = "worker.js"
compatibility_date = "2026-12-31"
```

The Worker uses the following bindings:

| Binding | Type | Purpose |
|---|---|---|
| `DB` | D1 database | Persistent application data |
| `CHAT_ROOMS` | Durable Object namespace | Chat room coordination |
| `USER_CONNECTIONS` | Durable Object namespace | User connections and presence |

The D1 configuration contains a placeholder:

```toml
database_id = "REPLACE_WITH_YOUR_D1_DATABASE_ID"
```

Replace it with the actual database ID from your Cloudflare account.

Do not deploy with the placeholder still configured.

## 4. Create or select a D1 database

If the ChatCore database does not exist, create it:

```bash
wrangler d1 create chatcore-db
```

Wrangler returns a database ID.

Copy that ID into the `database_id` field in `wrangler.toml`.

If the database already exists, verify that it is the correct database before changing configuration.

Inspect database information:

```bash
wrangler d1 info chatcore-db
```

Do not create a second production database accidentally.

## 5. Durable Objects

The Worker uses two Durable Object classes:

| Class | Binding |
|---|---|
| `ChatRoom` | `CHAT_ROOMS` |
| `UserConnection` | `USER_CONNECTIONS` |

The current configuration declares the initial migration:

```toml
[[migrations]]
tag = "v1"
new_sqlite_classes = ["ChatRoom", "UserConnection"]
```

This migration registers the Durable Object classes.

It is not a D1 SQL schema migration.

Do not rename, remove or replace existing Durable Object classes without planning a migration. Changes to Durable Object migrations can affect existing production state.

## 6. Configure Worker secrets

The Worker requires secrets for authentication and protected operations.

| Secret | Purpose |
|---|---|
| `JWT_SECRET` | Signs access tokens |
| `REALTIME_INTERNAL_SECRET` | Authenticates internal real-time requests |
| `EMAIL_CODE_SECRET` | Protects email verification and password recovery codes |

Use cryptographically secure random values of at least 32 bytes.

Configure them through Wrangler:

```bash
wrangler secret put JWT_SECRET
wrangler secret put REALTIME_INTERNAL_SECRET
wrangler secret put EMAIL_CODE_SECRET
```

Wrangler prompts for each value.

Never commit secret values to Git.

Do not put secrets directly into `wrangler.toml`, source files, README files or deployment scripts.

## 7. Email provider configuration

The Worker supports Resend and a generic email provider adapter.

Email functionality also requires a valid `EMAIL_CODE_SECRET`.

### 7.1 Resend

Configure the API key:

```bash
wrangler secret put RESEND_API_KEY
```

The sender address can be configured through `RESEND_FROM`.

The Worker also accepts `EMAIL_FROM` as a fallback sender value.

For example, a non-secret configuration value can be placed in `wrangler.toml`:

```toml
[vars]
RESEND_FROM = "ChatCore <noreply@example.com>"
```

Use a sender address supported and verified by your Resend account.

The Worker uses the Resend email API when `RESEND_API_KEY` is configured.

### 7.2 Generic email provider

The generic adapter uses:

| Variable | Purpose |
|---|---|
| `EMAIL_API_URL` | Provider API endpoint |
| `EMAIL_API_KEY` | Provider API key |
| `EMAIL_FROM` | Sender address |

Configure the provider endpoint and sender address as non-secret Worker variables.

Store the API key as a secret:

```bash
wrangler secret put EMAIL_API_KEY
```

The provider must accept the request format implemented by the Worker.

Do not assume every email service is compatible with the generic adapter without checking its API requirements.

### 7.3 Provider selection

The Worker prefers Resend when `RESEND_API_KEY` is configured.

The generic provider is used as a fallback when the Resend configuration is not present and the generic provider settings are available.

Keep the email configuration consistent across development, staging and production.

## 8. Verify the D1 schema

**Important:** The repository currently does not contain a verified `Backend/migrations/` directory or a complete checked-in D1 migration history.

The Worker expects database tables and columns to exist. Do not deploy it against an empty D1 database expecting the Worker to create the entire schema automatically.

Before deployment:

1. Inspect SQL queries and database operations in `worker.js`.
2. Identify all required tables and columns.
3. Inspect the target D1 database.
4. Compare the existing schema with the Worker source.
5. Test schema changes against a disposable database.
6. Back up production data before applying production changes.

Inspect database information:

```bash
wrangler d1 info chatcore-db
```

List tables in a local database:

```bash
wrangler d1 execute chatcore-db --local --command "SELECT name FROM sqlite_master WHERE type='table';"
```

List tables in the remote database:

```bash
wrangler d1 execute chatcore-db --remote --command "SELECT name FROM sqlite_master WHERE type='table';"
```

Do not execute guessed SQL against production.

Do not treat a successful database binding health check as proof that the schema is complete.

## 9. Local development

Start the Worker locally:

```bash
wrangler dev
```

Use a dedicated test database and test credentials.

Before testing, make sure that local bindings and secrets are configured appropriately.

Test the following areas:

- Worker startup.
- D1 connectivity.
- Registration and login.
- Token refresh and logout.
- User profile operations.
- Contacts and friend requests.
- Chats and messages.
- Channels.
- Email provider integration.
- WebSocket connections.
- Durable Object behavior.

Do not point local development at production resources unintentionally.

## 10. Deploy the Worker

Before deployment, verify:

- The D1 database ID is correct.
- All required bindings are configured.
- Durable Object migrations are valid.
- Required secrets are present.
- Email provider settings are correct if email functionality is enabled.
- The D1 schema matches the Worker source.
- Local tests have passed.

Deploy:

```bash
wrangler deploy
```

Wait for Wrangler to confirm the deployment.

A successful deployment means Cloudflare accepted the deployment. It does not prove that every API operation or database query works correctly.

## 11. Inspect deployments and logs

List deployments:

```bash
wrangler deployments list
```

Follow Worker logs:

```bash
wrangler tail
```

Use logs to investigate:

- Database errors.
- Authentication failures.
- Email provider errors.
- WebSocket connection problems.
- Durable Object errors.
- Unexpected HTTP 500 responses.

Do not log passwords, access tokens, refresh tokens, API keys or other secrets.

## 12. Health checks

The Worker exposes the following health endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | Basic Worker information |
| GET | `/api/v1/health` | API health |
| GET | `/api/v1/database/health` | D1 binding availability |

Example:

```bash
curl https://chatcore-api.leonidzarenko325.workers.dev/api/v1/health
```

The API health endpoint returns the version declared by the Worker source currently running.

The database health endpoint checks whether the `DB` binding is available. It does not verify all database tables, columns or application queries.

## 13. Post-deployment verification

After deployment, test the application using dedicated test accounts.

### Authentication

- [ ] Register a test account.
- [ ] Log in.
- [ ] Refresh an access token.
- [ ] Log out.
- [ ] Verify email when configured.
- [ ] Test password recovery when configured.

### User functionality

- [ ] Retrieve the current user's profile.
- [ ] Update profile information.
- [ ] Retrieve privacy settings.
- [ ] Update privacy settings.
- [ ] Search for users.
- [ ] Retrieve user presence.

### Social functionality

- [ ] Retrieve contacts.
- [ ] Send a friend request.
- [ ] Accept a friend request.
- [ ] Reject a friend request.
- [ ] Cancel a friend request.
- [ ] Block a user.
- [ ] Unblock a user.

### Messaging

- [ ] Retrieve chats.
- [ ] Create a private chat.
- [ ] Create a group chat.
- [ ] Retrieve chat details.
- [ ] Add a chat member.
- [ ] Remove a chat member.
- [ ] Send a message.
- [ ] Retrieve messages.
- [ ] Edit a message.
- [ ] Delete a message.
- [ ] Add and remove reactions.
- [ ] Retrieve and update read states.

### Channels

- [ ] Retrieve channels.
- [ ] Create a channel.
- [ ] Subscribe to a channel.
- [ ] Unsubscribe from a channel.
- [ ] Retrieve channel posts.
- [ ] Publish a post.
- [ ] Add a post reaction.
- [ ] Add a comment.

### Devices and sessions

- [ ] Retrieve registered devices.
- [ ] Revoke a device.
- [ ] Log out all devices.

### Real-time functionality

- [ ] Connect to a chat WebSocket.
- [ ] Connect to the presence WebSocket.
- [ ] Verify authentication.
- [ ] Test message delivery.
- [ ] Test disconnection handling.
- [ ] Test reconnection.
- [ ] Inspect Durable Object logs.

## 14. Troubleshooting

### Worker returns a database error

Possible causes:

- Incorrect D1 database ID.
- Missing `DB` binding.
- Missing tables or columns.
- Schema mismatch.
- Database access problems.

Inspect the database and compare its schema with the current Worker source.

### Authentication returns HTTP 503

Check:

- `JWT_SECRET` exists.
- The secret contains at least 32 bytes.
- The Worker has been deployed with the intended environment configuration.

### Authentication returns HTTP 401

Check:

- The access token is valid and not expired.
- The request includes the `Authorization` header.
- The session exists and has not expired.
- The client uses the correct API base URL.

### Email verification does not work

Check:

- `EMAIL_CODE_SECRET` is configured.
- The email provider is configured.
- The API key is valid.
- The sender address is supported.
- The provider accepts the request format.
- Worker logs do not contain provider errors.

### WebSocket connections fail

Check:

- `CHAT_ROOMS` and `USER_CONNECTIONS` bindings.
- Durable Object migration history.
- The endpoint path used by the client.
- Authentication.
- Network and proxy behavior.
- Worker and Durable Object logs.

### API returns HTTP 404

Check:

- The HTTP method.
- The API path.
- The `/api/v1/` prefix.
- Whether the requested route exists in the deployed Worker version.

Compare the deployed Worker with the checked-in source before changing client code.

## 15. Rollback considerations

Worker code and D1 schema changes must be treated separately.

Rolling back a Worker deployment does not automatically roll back D1 schema changes.

Before changing production database structures:

- Back up important data.
- Test schema changes.
- Plan compatibility with the currently deployed Worker.
- Avoid destructive changes without a recovery plan.
- Keep track of the Worker version associated with the database schema.

Do not assume that restoring an older Worker version restores the previous database state.

## 16. Production deployment checklist

### Configuration

- [ ] Correct Worker name.
- [ ] Correct entry point.
- [ ] Correct D1 database ID.
- [ ] `DB` binding configured.
- [ ] `CHAT_ROOMS` binding configured.
- [ ] `USER_CONNECTIONS` binding configured.
- [ ] Durable Object migration configured.
- [ ] `JWT_SECRET` configured.
- [ ] `REALTIME_INTERNAL_SECRET` configured.
- [ ] `EMAIL_CODE_SECRET` configured.
- [ ] Email provider configured if required.

### Database

- [ ] D1 database exists.
- [ ] Required tables exist.
- [ ] Required columns exist.
- [ ] Schema matches the Worker source.
- [ ] Schema changes tested.
- [ ] Production backup available.

### Deployment and verification

- [ ] Local tests passed.
- [ ] Worker deployed.
- [ ] Deployment history checked.
- [ ] API health endpoint checked.
- [ ] Database binding health checked.
- [ ] Authentication tested.
- [ ] Messaging tested.
- [ ] Channels tested.
- [ ] Device management tested.
- [ ] WebSockets tested.
- [ ] Logs checked for errors.

## 17. Maintaining the backend

When changing the backend:

1. Update `worker.js`.
2. Review affected API routes.
3. Review database queries and schema requirements.
4. Update `wrangler.toml` if bindings or configuration change.
5. Update this deployment guide when deployment requirements change.
6. Update `Backend/README.md` when architecture or features change.
7. Update `docs/API-INTEGRATION.md` when API routes change.
8. Test locally.
9. Deploy to the intended environment.
10. Verify the deployed Worker independently.

Do not document planned functionality as implemented functionality.

---

## Related documentation

- [Backend README](README.md)
- [API Integration](../docs/API-INTEGRATION.md)
- [Security Policy](../SECURITY.md)
