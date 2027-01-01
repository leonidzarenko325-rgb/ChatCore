# ChatCore Backend Deployment Guide

This document describes how to configure, deploy, and verify the ChatCore Cloudflare Worker.

**Worker:** `chatcore-api`  
**Source version:** 0.4.0  
**Runtime:** Cloudflare Workers  
**Database:** Cloudflare D1  
**Real-time services:** Durable Objects

> This guide describes deployment of the Worker source. It does not guarantee that the currently deployed production Worker uses the same version.

## 1. Prerequisites

Before starting, make sure you have:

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
wrangler whoami
```

Navigate to the backend directory:

```bash
cd Backend
```

## 2. Configure the Worker

The repository includes `wrangler.toml`.

The configuration declares:

- Worker name: `chatcore-api`
- Entry point: `worker.js`
- D1 binding: `DB`
- Durable Object bindings: `CHAT_ROOMS` and `USER_CONNECTIONS`

The D1 database configuration contains a placeholder:

```toml
database_id = "REPLACE_WITH_YOUR_D1_DATABASE_ID"
```

Replace it with the actual database ID from your Cloudflare account.

Do not commit private account credentials or secrets.

## 3. Create or select a D1 database

If you do not already have the ChatCore database, create one:

```bash
wrangler d1 create chatcore-db
```

Save the returned database ID and put it in `wrangler.toml`.

If the database already exists, verify that it is the correct database before changing the configuration.

Inspect its information:

```bash
wrangler d1 info chatcore-db
```

## 4. Configure Durable Objects

The Worker uses two Durable Object classes:

| Class | Binding |
|---|---|
| `ChatRoom` | `CHAT_ROOMS` |
| `UserConnection` | `USER_CONNECTIONS` |

The initial Durable Object migration is declared in `wrangler.toml`:

```toml
[[migrations]]
tag = "v1"
new_sqlite_classes = ["ChatRoom", "UserConnection"]
```

Do not rename or remove existing Durable Object classes without planning a migration. Durable Object migrations can affect existing production state.

## 5. Configure secrets

The following secrets are required by the corresponding backend functionality:

| Secret | Purpose |
|---|---|
| `JWT_SECRET` | JWT signing |
| `REALTIME_INTERNAL_SECRET` | Internal real-time service authentication |
| `EMAIL_CODE_SECRET` | Email verification and password recovery codes |

Use strong, randomly generated values of at least 32 bytes.

Set them using Wrangler:

```bash
wrangler secret put JWT_SECRET
wrangler secret put REALTIME_INTERNAL_SECRET
wrangler secret put EMAIL_CODE_SECRET
```

Wrangler will prompt you to enter each value.

Never put secret values directly into `wrangler.toml`, source files, documentation, or Git commits.

## 6. Configure email delivery

Email delivery requires a supported provider configuration.

### Resend

Configure:

```bash
wrangler secret put RESEND_API_KEY
```

If necessary, configure the sender address using the supported Worker environment variable:

```toml
[vars]
RESEND_FROM = "ChatCore <noreply@example.com>"
```

Use a sender domain that has been properly configured with your email provider.

### Generic email provider

The Worker also supports a generic email provider adapter.

Configure the corresponding environment variables:

- `EMAIL_API_URL`
- `EMAIL_FROM`

Store the API key as a secret:

```bash
wrangler secret put EMAIL_API_KEY
```

Make sure the provider accepts the request format expected by the Worker.

## 7. Verify the D1 schema

**Important:** The repository currently does not contain a verified `Backend/migrations/` directory or a complete checked-in migration history.

Do not deploy against an empty D1 database expecting the Worker to create every required table automatically.

Before deployment:

1. Inspect the SQL statements and database operations in `worker.js`.
2. Identify every table and column required by the current source.
3. Inspect the existing D1 database.
4. Compare the actual schema with the Worker requirements.
5. Test any schema changes against a disposable database first.

Useful commands:

```bash
wrangler d1 info chatcore-db
```

Inspect tables in a local database:

```bash
wrangler d1 execute chatcore-db --local --command "SELECT name FROM sqlite_master WHERE type='table';"
```

Inspect tables in the remote database:

```bash
wrangler d1 execute chatcore-db --remote --command "SELECT name FROM sqlite_master WHERE type='table';"
```

Do not run unverified SQL against production.

## 8. Local development

Start the local Worker:

```bash
wrangler dev
```

Test the API locally before deploying.

Check:

- Worker startup.
- D1 connectivity.
- Authentication.
- User and profile operations.
- Chat and channel endpoints.
- Email provider configuration.
- WebSocket connections.

Use test accounts and test data.

## 9. Deploy the Worker

Once configuration, bindings, secrets, and database schema have been verified:

```bash
wrangler deploy
```

Wait for Wrangler to confirm the deployment.

Inspect deployment history:

```bash
wrangler deployments list
```

Follow live logs:

```bash
wrangler tail
```

A successful deployment confirms that Cloudflare accepted the deployment. It does not prove that all application features are functioning correctly.

## 10. Health checks

The Worker exposes these health endpoints:

| Endpoint | Purpose |
|---|---|
| `/` | Basic Worker response |
| `/api/v1/health` | API health |
| `/api/v1/database/health` | Database binding health |

Test them using your deployed Worker URL.

For example:

```bash
curl https://chatcore-api.leonidzarenko325.workers.dev/api/v1/health
```

The database health endpoint confirms database binding availability; it should not be treated as proof that the complete database schema is correct.

## 11. Post-deployment verification

After deployment, verify the following functionality.

### Authentication

- Register a test account.
- Log in.
- Refresh an access token.
- Log out.
- Test email verification if configured.
- Test password recovery if configured.

### User functionality

- Retrieve the current user's profile.
- Update profile information.
- Check privacy settings.
- Search for users.
- Check presence.

### Social functionality

- Send a friend request.
- Accept or reject a request.
- Remove a contact.
- Test blocking.

### Messaging

- Create a private chat.
- Create a group chat.
- Send and retrieve messages.
- Test reactions.
- Test read states.

### Channels

- Retrieve channels.
- Create a channel if authorized.
- Subscribe to a channel.
- Retrieve posts.
- Test reactions and comments.

### Real-time functionality

- Connect to a chat WebSocket.
- Connect to the presence WebSocket.
- Verify authentication.
- Test message delivery.
- Check reconnection behavior.

## 12. Troubleshooting

### Worker returns database errors

Possible causes:

- Incorrect D1 database ID.
- Missing `DB` binding.
- Missing database tables or columns.
- Schema mismatch between Worker source and D1.

Check the configuration and inspect the database schema.

### Authentication fails

Check:

- `JWT_SECRET` is configured.
- The client uses the correct API base URL.
- The request contains the expected authentication data.
- The deployed Worker matches the intended source version.

### Email verification does not work

Check:

- Email provider configuration.
- API key validity.
- Sender address configuration.
- Provider-side domain verification.
- Worker logs using `wrangler tail`.

### WebSocket connections fail

Check:

- Durable Object bindings.
- Durable Object migration history.
- Authentication headers or parameters.
- The real-time endpoint used by the client.
- Worker logs.

## 13. Rollback considerations

Cloudflare Worker deployments can be rolled back independently of D1 schema changes.

Before changing production database structures:

- Back up important data.
- Test migrations.
- Plan compatibility with the currently deployed Worker.
- Avoid destructive schema changes without a recovery plan.

Rolling back Worker code does not automatically roll back D1 schema changes.

## 14. Production checklist

- [ ] Correct D1 database ID configured.
- [ ] `DB` binding available.
- [ ] `CHAT_ROOMS` binding available.
- [ ] `USER_CONNECTIONS` binding available.
- [ ] Durable Object migration configured.
- [ ] Required secrets configured.
- [ ] Email provider configured if needed.
- [ ] D1 schema verified.
- [ ] Local tests passed.
- [ ] Worker deployed.
- [ ] Health endpoints checked.
- [ ] Authentication tested.
- [ ] Messaging tested.
- [ ] Channels tested.
- [ ] WebSockets tested.
- [ ] Logs checked for errors.

---

**Next:** See [API-INTEGRATION.md](../docs/API-INTEGRATION.md) for API routes and desktop-client integration details.
