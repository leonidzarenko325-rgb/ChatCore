# ChatCore Backend

Backend service for **ChatCore**, powered by Cloudflare Workers.

## Overview

- **Runtime:** Cloudflare Workers
- **API version:** 2.0.0
- **Database:** Cloudflare D1
- **Real-time:** WebSockets and Durable Objects
- **Authentication:** JWT

## Features

- User registration and authentication
- Email verification and password recovery
- User profiles and privacy settings
- Contacts, friend requests, and blocking
- Private and group chats
- Messaging, editing, deletion, and reactions
- Read states and online presence
- Device and session management

## Configuration

The Worker requires the following Cloudflare bindings:

| Binding | Description |
|---|---|
| `DB` | D1 database |
| `CHAT_ROOMS` | Chat connections |
| `USER_CONNECTIONS` | User connections and presence |

### Secrets

- `JWT_SECRET`
- `REALTIME_INTERNAL_SECRET`
- `EMAIL_CODE_SECRET`
- `EMAIL_API_KEY`

### Environment Variables

- `EMAIL_API_URL`
- `EMAIL_FROM`
- `LOCAL_STORAGE_URL` (optional)
- `LOCAL_STORAGE_API_KEY` (optional)

Never commit secrets or API keys to the repository.

## Deployment

1. Create a Cloudflare Worker.
2. Configure the D1 database.
3. Set up Durable Objects.
4. Configure secrets and environment variables.
5. Prepare the database schema.
6. Deploy the Worker.

**Note:** Database migrations and deployment configuration are not included yet.

## Storage

File uploads are currently disabled. The storage endpoint only reports configuration status.

## Project Structure

    Backend/
    ├── worker.js
    └── README.md

## Contributing

Contributions are welcome! Please read the repository's `CONTRIBUTING.md`.

## License

See the root `LICENSE.md`.

---

Part of [ChatCore](https://github.com/leonidzarenko325-rgb/ChatCore).
