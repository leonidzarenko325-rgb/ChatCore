# ChatCore Backend

The ChatCore backend powers authentication, messaging, channels, user management, and real-time communication.

It is built using **Cloudflare Workers**, **Cloudflare D1**, and **Durable Objects**.

## Overview

| Component | Technology |
|---|---|
| Backend runtime | Cloudflare Workers |
| Database | Cloudflare D1 |
| Real-time communication | WebSockets |
| Stateful connections | Durable Objects |
| Desktop client | WPF / .NET 10 |
| API version | 2.1.0 |

## Features

### Authentication and Security

- User registration and login.
- JWT-based authentication.
- Short-lived access tokens.
- Refresh token support.
- Password hashing using PBKDF2-SHA256.
- Email verification support.
- Password recovery.
- Session management.
- Privacy settings.

### Messaging

- Private chats.
- Group chats.
- Message sending and retrieval.
- Message editing and deletion.
- Message reactions.
- Real-time communication.

### Channels

- Channel creation and management.
- Channel subscriptions.
- Channel publications.
- Publication reactions.
- Comments.
- Channel administration.

### Real-time Infrastructure

- WebSocket connections.
- Chat room management.
- User connection tracking.
- Presence events.
- Typing indicators.

## Architecture

The backend consists of the following components:

| Component | Description |
|---|---|
| Cloudflare Worker | Handles HTTP API requests and routing |
| D1 | Stores application data |
| ChatRoom | Manages real-time chat rooms |
| UserConnection | Manages user connections and presence |

Durable Objects provide stateful coordination for real-time communication.

## Repository Structure

```text
Backend/
├── worker.js
├── README.md
├── DEPLOYMENT.md
├── wrangler.toml
└── migrations/
    └── (versioned SQL migrations)
```

- `worker.js` — backend implementation.
- `wrangler.toml` — Cloudflare Worker configuration.
- `DEPLOYMENT.md` — deployment and database setup instructions.
- `migrations/` — versioned D1 schema migrations.

## API

The backend exposes versioned REST API endpoints under:

```text
/api/v1/
```

The API covers:

- Authentication.
- User profiles.
- Privacy settings.
- Chats and messages.
- Reactions.
- Channels and subscriptions.
- Comments.
- Real-time communication.

For endpoint details, request formats, authentication requirements, and response examples, see:

**[API Integration Documentation](../docs/API-INTEGRATION.md)**

## Configuration

The Worker requires Cloudflare bindings and environment configuration.

### Required bindings

| Binding | Type |
|---|---|
| `DB` | D1 Database |
| `CHAT_ROOMS` | Durable Object |
| `USER_CONNECTIONS` | Durable Object |

### Secrets

The following secrets must be configured in the Cloudflare environment:

- `JWT_SECRET`
- `REALTIME_INTERNAL_SECRET`
- `EMAIL_CODE_SECRET`
- `EMAIL_API_KEY`

Email configuration also uses:

- `EMAIL_API_URL`
- `EMAIL_FROM`

Never commit secrets, credentials, or private configuration values to the repository.

## Local Development

Install Wrangler:

```bash
npm install --global wrangler
```

Authenticate with Cloudflare:

```bash
wrangler login
```

Navigate to the backend directory:

```bash
cd Backend
```

Run the Worker locally:

```bash
wrangler dev
```

Local development should use a separate test database and test credentials.

## Database Migrations

ChatCore uses Cloudflare D1 for persistent application data.

Schema changes must be maintained as versioned SQL migration files.

Check migration status:

```bash
wrangler d1 migrations list chatcore-db --local
```

Apply local migrations:

```bash
wrangler d1 migrations apply chatcore-db --local
```

Apply reviewed migrations to the remote database:

```bash
wrangler d1 migrations apply chatcore-db --remote
```

**Important:** Do not apply migrations to production until they have been reviewed and tested against a separate database.

The migration directory must contain the actual SQL schema required by the current Worker implementation. Do not assume that an empty database can run the Worker without the required schema.

See [DEPLOYMENT.md](DEPLOYMENT.md) for the complete deployment and migration procedure.

## Deployment

The backend is deployed independently from the Windows desktop application.

Deploy the Worker using:

```bash
wrangler deploy
```

Monitor runtime logs:

```bash
wrangler tail
```

Production deployment requires correctly configured D1 bindings, Durable Objects, secrets, and database schema.

A successful deployment command does not automatically guarantee that all API endpoints and real-time features are operational.

See **[Backend Deployment Guide](DEPLOYMENT.md)** for detailed instructions.

## Production API

The current configured API endpoint is:

```text
https://chatcore-api.leonidzarenko325.workers.dev/
```

The production endpoint and its availability should be verified independently.

## Security

Security is an important part of ChatCore's backend architecture.

Security-related functionality includes:

- Password hashing.
- JWT authentication.
- Refresh token handling.
- Session management.
- Email verification.
- Request authentication and authorization.

For vulnerability reporting and supported versions, see the repository's [SECURITY.md](../SECURITY.md).

## Development Notes

- The backend and Windows client are maintained separately.
- API contracts must remain compatible between the Worker and desktop application.
- Database schema changes must be accompanied by migrations.
- New endpoints should include appropriate authentication and authorization checks.
- Real-time functionality should be tested independently from REST API operations.
- Production changes should be verified before being considered stable.

## License

ChatCore is licensed under the GNU General Public License v3.0 (GPL-3.0).

See the repository's `LICENSE` file for details.
