# Delivery roadmap

## Stage 0 — repository foundation
- [x] Monorepo, Expo SDK 58 / React Native 0.88, NestJS API, shared contracts, Docker infrastructure, and CI.

## Stage 1 — identity
- [x] Username registration/login with scrypt hashes and required Terms/Privacy acceptance.
- [x] Seven-day signed access token backed by revocable PostgreSQL sessions.
- [x] Authenticated self-service account deletion with cascading related-data deletion.
- [x] SecureStore token storage and mobile sign-in/register UI.
- [x] DTO validation, Helmet, production secret checks, and HTTP rate limiting.
- [ ] Email verification/recovery, refresh-token rotation, profile management, and security review.

## Stage 2 — party lifecycle
- [x] Public/private rooms, invite codes, host lock, join/leave, and four-person transactional capacity.
- [x] Persistent party/member records and mobile lobby/discovery UI.
- [x] Admin delegation, kick/ban, participant reports, user blocks, and socket member removal.
- [x] Custom-scheme invite deep links and room invite sharing.
- [ ] Host transfer, persistent moderation audit history, and richer reconnect presence.

## Stage 3 — synchronized playback
- [x] Native AVPlayer/Media3 playback via Expo Video for direct HTTPS MP4/HLS sources.
- [x] Authenticated Socket.IO clock ping, room membership, host/admin media selection, and revisioned playback relay.
- [x] Persisted selected source and playback state, clock-offset estimation, seek, playback speed, and bounded drift correction.
- [x] Audio/subtitle track selection UI, buffering status, socket reconnect/rejoin, and drift correction.
- [ ] Quality controls, source validation matrix, and device/network synchronization tests.
- [x] Basic authorized HTTPS M3U playlist parsing and local per-device file selection.
- [ ] Xtream integration, Stremio-style addon adapters, lawful OTT deep-link/second-screen integrations, and optional host streaming of local media.

## Stage 4 — social
- [x] Persistent chat history, authenticated room chat, and mobile chat UI.
- [x] Reactions, participant reporting, and user blocks.
- [ ] Message deletion, notification controls, and moderation review dashboard.

## Stage 5 — operations and release
- [x] PostgreSQL schema and migrations, Docker API stack, health probes, API smoke-test workflow, and EAS iOS build profiles.
- [x] GitHub Actions workflow configured to build and upload a signed iOS IPA when Expo/Apple credentials are configured.
- [ ] Redis Socket.IO adapter, production deployment, backups, monitoring, retention/deletion jobs, load/security testing.
- [ ] Signed IPA build and real-device testing; Android APK/AAB build and device testing.
- [ ] Complete privacy/terms review and publish support/contact details.

## Validation policy
A checked item means source code/configuration exists. It does not mean the feature passed device or production validation. CI must pass and signed builds must be tested on real devices before release. No EAS project ID, Expo token, Apple signing credentials, or deployed API endpoint has been supplied in this repository context, so no signed IPA has been generated.
