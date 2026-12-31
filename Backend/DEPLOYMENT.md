# ChatCore Backend Deployment

This guide covers deployment of the ChatCore API Worker from the `Backend/` directory.

**Worker:** `chatcore-api`  
**Worker implementation:** `worker.js`  
**Backend API version in source:** `2.1.0`  
**Database:** Cloudflare D1  
**Realtime:** Cloudflare Durable Objects

> This guide describes the repository configuration. A successful `wrangler deploy` does not by itself prove that the API, database schema, email delivery, or WebSocket flows are operational.

## Prerequisites

- A Cloudflare account with Workers, D1, and Durable Objects available.
- Node.js and npm.
- Wrangler CLI.
- Access to the ChatCore Cloudflare account and its production resources.

From the repository root:

```bash
cd Backend
npm install --global wrangler
wrangler login
wrangler whoami
wrangler --version
```

Use a Wrangler version compatible with the configuration and current Cloudflare platform.

## 1. Create or identify the D1 database

The production database is named `chatcore-db`.

If it does not already exist, create it:

```bash
wrangler d1 create chatcore-db
```

Copy the returned database ID into `wrangler.toml`, replacing:

```toml
database_id = "REPLACE_WITH_YOUR_D1_DATABASE_ID"
```

If the database already exists, do not create another one. Find its existing ID in the Cloudflare dashboard or with Wrangler and use that ID.

**Important:** Never point a test deployment at the production database unintentionally.

## 2. Configure Worker bindings

The checked-in `wrangler.toml` declares these bindings:

| Binding | Type | Purpose |
|---|---|---|
| `DB` | D1 | Application database |
| `CHAT_ROOMS` | Durable Object | Realtime chat rooms |
| `USER_CONNECTIONS` | Durable Object | User connections and presence |

The Durable Object classes exported by `worker.js` are `ChatRoom` and `UserConnection`. The configuration declares their initial SQLite-backed Durable Object migration.

Review the Cloudflare dashboard and Wrangler output to ensure the deployed Worker uses these exact binding names.

## 3. Configure secrets

Set secrets interactively from the `Backend/` directory:

```bash
wrangler secret put JWT_SECRET
wrangler secret put REALTIME_INTERNAL_SECRET
wrangler secret put EMAIL_CODE_SECRET
wrangler secret put EMAIL_API_KEY
```

Use strong, independently generated secret values. The Worker expects `EMAIL_CODE_SECRET` to contain at least 32 bytes.

The email provider also requires these non-secret environment variables:

- `EMAIL_API_URL`
- `EMAIL_FROM`

Set them through the Cloudflare Worker environment-variable settings or add appropriate non-secret `[vars]` values to `wrangler.toml`. Do not commit API keys, JWT secrets, internal secrets, or other credentials.

The optional `LOCAL_STORAGE_URL` and `LOCAL_STORAGE_API_KEY` variables are referenced by the Worker storage-status functionality. File uploads are currently disabled; configuring these values does not enable upload support.

## 4. D1 schema and migrations

The current repository revision does not yet contain a verified, complete D1 migration history. The Worker source references tables including users, profiles, sessions, devices, contacts, chats, messages, channels, channel posts, reactions, comments, privacy settings, and verification/reset codes.

**Do not deploy this Worker against an empty D1 database and do not run guessed SQL.** The database schema must be recovered and checked against every SQL statement in `worker.js` and, where available, the existing production schema.

Once reviewed migration files have been added under `Backend/migrations/`, use Wrangler's migration workflow.

Check the migration status:

```bash
wrangler d1 migrations list chatcore-db --local
wrangler d1 migrations list chatcore-db --remote
```

Apply migrations to a local database first:

```bash
wrangler d1 migrations apply chatcore-db --local
```

After validating the local schema and application behavior, apply the reviewed migrations to the remote database:

```bash
wrangler d1 migrations apply chatcore-db --remote
```

Do not run the remote command until the migration files have been reviewed, a production backup/restore plan exists, and the target database has been positively identified.

### Migration conventions

- Store schema changes as numbered SQL files in `Backend/migrations/`.
- Never rewrite a migration that has already been applied to a shared or production database.
- Add a new migration for each subsequent schema change.
- Prefer additive, backwards-compatible changes when possible.
- Test migrations against a disposable local or staging database.
- Document any data backfill and destructive operation.
- Keep the migration history in version control.

## 5. Deploy the Worker

After the D1 ID, bindings, Durable Object configuration, secrets, and required schema are ready:

```bash
wrangler deploy
```

Inspect deployments:

```bash
wrangler deployments list
```

Follow runtime logs:

```bash
wrangler tail
```

The expected Worker name is `chatcore-api`. Confirm the deployed URL in the Wrangler output and Cloudflare dashboard. The Windows client currently uses:

```text
https://chatcore-api.leonidzarenko325.workers.dev/
```

## 6. Post-deployment verification

A deployment is not considered verified until the following checks have been performed against the deployed environment:

- The Worker hostname resolves and responds over HTTPS.
- Authentication endpoints can reach D1.
- Registration, login, logout, and refresh behavior work as expected.
- Email verification and password recovery work when email configuration is enabled.
- User, chat, message, and channel operations use the expected schema.
- Chat and presence Durable Object connections can be established.
- WebSocket authentication and event handling work.
- Unauthorized requests are rejected.
- Runtime logs contain no unexpected database, binding, or Durable Object errors.

Run tests against a staging database and test accounts wherever possible. Never use real users' data for routine integration testing.

## 7. Updating the Worker

For a routine Worker-only update:

1. Review the code and configuration changes.
2. Check whether the update requires a D1 schema migration.
3. Test the change locally or in staging.
4. Apply any reviewed migration using the safe migration process above.
5. Deploy with `wrangler deploy`.
6. Verify critical API and realtime flows.
7. Monitor logs with `wrangler tail`.

A rollback of Worker code does not automatically roll back D1 schema changes. Database rollback must be planned separately.

## Troubleshooting

### D1 database not found

Check the `DB` binding, database name, database ID, and selected Cloudflare account.

### Missing secret or environment variable

Verify the production Worker environment has the required secret or variable. Secrets are not read from a local `.env` file automatically.

### Durable Object binding or migration error

Check the binding names and class names in `wrangler.toml` against the exports in `worker.js`. Confirm that the Durable Object migration has been applied to the intended environment.

### SQL errors or missing tables

Check the applied migration history and confirm that the deployed Worker is compatible with the database schema. Do not fix production errors by manually guessing SQL statements.

### WebSocket connection failure

Check the Worker route, Durable Object bindings, authentication, and `REALTIME_INTERNAL_SECRET`. Review the Worker logs while reproducing the issue.

## Related files

- `worker.js` — API and Durable Object implementation.
- `wrangler.toml` — Worker deployment configuration.
- `migrations/` — versioned D1 schema migrations (to be added after schema verification).
- `README.md` — backend overview.
