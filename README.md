# WatchUsParty

Watch together, wherever you are.

WatchUsParty is a cross-platform watch-party application built with React Native/Expo, NestJS, Socket.IO, and PostgreSQL.

> **Status: functional MVP prototype — not yet a public production service.** The API now persists accounts, revocable sessions, parties, chat, and playback state in PostgreSQL. The mobile app includes account screens, party lobby, live chat, and a native cross-platform player using AVPlayer on iOS and Media3 on Android through Expo Video. Hosts can share public HTTPS MP4/HLS URLs and synchronize play, pause, seek, and playback speed. Xtream/Stremio/Nuvio catalogs, approved OTT handoff, host transfer, report-review tooling, account recovery, a deployed backend, and real-device release validation remain incomplete.

## Product features
- Username/password registration and login; Terms/Privacy acceptance.
- Scrypt password hashes and seven-day server-revocable sessions.
- Public/private parties, invite codes, host/admin/member roles, and four-person transactional capacity.
- Persistent chat history and room membership.
- Persistent server-authoritative playback state, clock-offset estimation, and bounded drift correction.
- Native iOS/Android playback for public HTTPS MP4 and HLS URLs.
- Host/admin media selection, playback controls, playback speed, audio/subtitle tracks, and picture-in-picture.
- Authorized HTTPS M3U playlist parsing, local-file selection on each participant device, and custom-scheme party invite links.
- Quick reactions, participant reports/blocks, host kick/ban, and admin delegation.

## Repository layout
- `apps/mobile` — Expo + React Native client and EAS build profiles.
- `services/api` — NestJS REST API, Prisma schema/migrations, and Socket.IO gateway.
- `packages/contracts` — shared TypeScript event and domain contracts.
- `infra` — PostgreSQL/Redis/API Docker Compose stack and API Dockerfile.
- `docs` — architecture, security, API, source limitations, release, draft Terms/Privacy, and roadmap.

## Local development
Requirements: Node.js 22+, npm 10+, and Docker.

1. Copy `.env.example` to `.env`; replace the development secrets.
2. Start the local stack: `docker compose -f infra/docker-compose.yml up --build -d`.
3. API health/readiness: `http://localhost:3000/health`.
4. Start Expo from the repository root: `npm run dev:mobile`.
5. For a physical phone, set `EXPO_PUBLIC_API_URL` to an HTTPS API URL reachable from that phone (not localhost).

To run only the database locally, use Docker Compose and apply migrations with `npm --workspace @watchusparty/api run db:migrate`, then start the API using `npm run dev:api`.

## CI and iOS IPA
- `.github/workflows/ci.yml` runs Prisma validation/migrations, API build/typecheck, PostgreSQL-backed API smoke tests, mobile typecheck, Expo dependency checks, and Expo Doctor.
- `.github/workflows/build-ios.yml` manually builds a signed IPA through EAS and uploads it as a GitHub Actions artifact. Configure `EXPO_TOKEN` and `EAS_PROJECT_ID` in repository Actions secrets, set `EXPO_PUBLIC_API_URL` in the EAS preview/production environments, and configure Apple signing credentials first. See [release instructions](docs/RELEASE.md).

## Content and legal boundaries
WatchUsParty does not host content, bypass DRM, extract protected streams, or redistribute third-party media. The current player accepts direct HTTPS MP4/HLS URLs that the user is authorized to share. OTT services must be integrated only through official APIs/SDKs or approved second-screen/deep-link flows. Local file URIs on one phone are not automatically accessible to other participants.

## Production readiness
Do not deploy publicly or use real user data until the remaining controls in [security notes](docs/SECURITY.md) and [roadmap](docs/ROADMAP.md) are completed, the backend is deployed with HTTPS/managed secrets/backups/monitoring, legal drafts are reviewed, and iOS/Android device testing has passed.

## License
No license has been selected yet. All rights reserved by default until a license is added.
