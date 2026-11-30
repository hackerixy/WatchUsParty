# WatchUsParty

Watch together, wherever you are.

WatchUsParty is a cross-platform watch-party application project. The initial repository establishes the monorepo, shared event contracts, backend foundation, mobile shell, local infrastructure, and delivery documentation.

> **Status: early foundation / not production-ready.** Authentication, parties, real-time synchronization, chat, provider integrations, moderation, and native playback are planned in stages. Do not use this scaffold with real user data.

## Product goals
- iOS and Android clients.
- Public/private rooms with invite codes and a maximum of four participants.
- Host, admin, and member permissions.
- Server-authoritative playback state and real-time room events.
- Text chat, reactions, moderation, and reconnection.
- User-provided media sources and lawful provider integrations.

## Repository layout
- `apps/mobile` — Expo + React Native client.
- `services/api` — NestJS API and Socket.IO gateway.
- `packages/contracts` — shared TypeScript event and domain contracts.
- `infra` — local PostgreSQL and Redis services.
- `docs` — architecture, security, source limitations, roadmap.

## Prerequisites
- Node.js 20 LTS or newer
- npm 10+
- Docker Desktop / Docker Engine (for local services)
- Expo Go for an initial mobile preview; native builds require platform tooling

## Getting started
1. Copy `.env.example` to `.env` and set non-production secrets.
2. Start infrastructure: `docker compose -f infra/docker-compose.yml up -d`.
3. Install workspace dependencies: `npm install`.
4. Start the API: `npm run dev:api`.
5. Start the mobile app: `npm run dev:mobile`.

The current commit is a structural foundation. Run the validation checklist in [docs/ROADMAP.md](docs/ROADMAP.md) before treating any capability as implemented.

## Content and legal boundaries
WatchUsParty does not bypass DRM, extract protected streams, or redistribute third-party content. OTT services must be integrated only through official APIs/SDKs or approved second-screen/deep-link flows. Users must have rights to any local files or streams they share.

## License
No license has been selected yet. All rights reserved by default until a license is added.
