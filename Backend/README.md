# ChatCore Backend

The ChatCore backend provides the REST API and real-time services used by ChatCore clients. It is implemented with **Cloudflare Workers**, **Cloudflare D1**, and **Durable Objects**.

## Current implementation

| Component | Technology |
|---|---|
| Worker runtime | Cloudflare Workers |
| API version in source | 0.4.0 |
| Database | Cloudflare D1 |
| Real-time transport | WebSockets |
| Stateful real-time services | Durable Objects |
| Desktop client | WPF / .NET 10 |

The version above is the version declared by `Backend/worker.js`. It does not independently identify the version currently deployed to Cloudflare.

## Features

### Authentication and accounts

- Account registration and login.
- JWT access tokens and refresh tokens.
- Session and device tracking.
- Password hashing with PBKDF2-SHA256.
- Optional email verification, when an email provider is configured.
- Password recovery.
- Profile and privacy settings.

### Messaging and social features

- Private and group chats.
- Message creation, retrieval, editing, and deletion.
- Message reactions.
- Chat read states.
- Contacts and friend requests.
- User blocking.
- Device and session management.

### Channels

- Channel listing and creation.
- Subscriptions.
- Channel posts.
- Post reactions and comments.

### Real-time services

- Chat WebSocket connections.
- Presence WebSocket connections.
- User presence lookups.
- Durable Object coordination for chat rooms and user connections.

## Implementation limits

| Limit | Value |
|---|---:|
| Maximum request body | 16 KiB |
| Maximum message text | 8,000 characters |
| Maximum group size | 50 members, including the owner |
| Email verification/reset code lifetime | 15 minutes |
| Maximum code verification attempts | 5 |
| Access token lifetime | 15 minutes |
| Refresh token lifetime | 30 days |

These are source-level configuration values. Actual production behavior also depends on the deployed Worker and its environment.

## Architecture

| Component | Responsibility |
|---|---|
| Cloudflare Worker | HTTP routing, authentication, API handlers |
| D1 database (`DB`) | Persistent application data |
| `ChatRoom` Durable Object | Real-time chat room coordination |
| `UserConnection` Durable Object | User connections and presence |

The Worker expects the bindings declared in `wrangler.toml`:

- `DB`
- `CHAT_ROOMS`
- `USER_CONNECTIONS`

The Durable Object classes are `ChatRoom` and `UserConnection`.

## Repository structure

```text
Backend/
├── worker.js
├── README.md
├── DEPLOYMENT.md
└── wrangler.toml
```

- `worker.js` — Worker routes, API handlers, and Durable Object implementations.
- `wrangler.toml` — Cloudflare Worker configuration.
- `DEPLOYMENT.md` — setup, configuration, deployment, and verification guide.

There is currently no checked-in `Backend/migrations/` directory. Do not assume that the repository contains a complete D1 schema or migration history.

## API documentation

The API uses the `/api/v1/` prefix. For the implemented route list, authentication requirements, known desktop-client integration differences, and verification notes, see:

**[API Integration Documentation](../docs/API-INTEGRATION.md)**

## Configuration overview

### Required bindings

| Binding | Type |
|---|---|
| `DB` | D1 database |
| `CHAT_ROOMS` | Durable Object namespace |
| `USER_CONNECTIONS` | Durable Object namespace |

### Required secrets

Configure these in the Cloudflare Worker environment:

- `JWT_SECRET` — signing key for access tokens; use at least 32 bytes.
- `REALTIME_INTERNAL_SECRET` — protects internal Durable Object requests; use at least 32 bytes.
- `EMAIL_CODE_SECRET` — HMAC key for email codes; required for email verification and password recovery, at least 32 bytes.

For email delivery, the Worker supports either:

- **Resend:** `RESEND_API_KEY` and optionally `RESEND_FROM`.
- **Generic provider adapter:** `EMAIL_API_URL`, `EMAIL_API_KEY`, and `EMAIL_FROM`.

Never commit secrets, credentials, or private configuration values.

## Local development

Install Wrangler and authenticate:

```bash
npm install --global wrangler
wrangler login
wrangler whoami
```

From this directory, start the local Worker:

```bash
cd Backend
wrangler dev
```

Use a dedicated test database and test credentials. Do not point local development at production resources unintentionally.

## Database considerations

The Worker expects an existing D1 schema. The repository currently does not include a verified migration directory, so the schema must be managed and checked separately.

Before running the Worker against a database:

1. Confirm that the database contains every table and column used by the current Worker.
2. Compare the schema with the SQL statements in `worker.js`.
3. Test schema changes against a disposable local or staging database.
4. Back up production data before applying any production schema change.

Do not generate or apply guessed SQL based only on table names.

## Deployment

Deploy from this directory after reviewing the configuration and confirming the database schema:

```bash
wrangler deploy
```

Inspect deployments and logs:

```bash
wrangler deployments list
wrangler tail
```

See **[DEPLOYMENT.md](DEPLOYMENT.md)** for the full procedure.

The configured desktop API base URL is:

```text
https://chatcore-api.leonidzarenko325.workers.dev/
```

A successful deployment command does not prove that every API route, database operation, email flow, or WebSocket connection works in production. Verify those flows separately.

## Security and maintenance

- Keep secrets in Cloudflare's secret store, not in source control.
- Validate authentication and authorization for every protected operation.
- Keep client and Worker API paths synchronized.
- Test database changes before production rollout.
- Test REST and WebSocket functionality independently.
- Treat production deployment and production verification as separate steps.

For vulnerability reporting, use the repository's [SECURITY.md](../SECURITY.md).

## License

ChatCore is distributed under the GNU General Public License v3.0. See the repository's `LICENSE` file.
