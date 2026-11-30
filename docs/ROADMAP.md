# Delivery roadmap

## Stage 0 — repository foundation
- [x] Monorepo folders, mobile shell, API health endpoint, shared event contracts, local PostgreSQL/Redis compose file, architecture/security notes.
- [x] Upgrade mobile dependencies to Expo SDK 58 / React Native 0.88 and add API/mobile CI checks.

## Stage 1 — identity and profiles (prototype started)
- [x] Username registration/login API with scrypt password hashing and required Terms/Privacy acceptance.
- [x] Seven-day signed bearer token and mobile SecureStore session storage.
- [x] Mobile sign-in/register screens and legal-notice links.
- [ ] Persistent account storage, refresh/revocation, logout on server, account deletion, profile settings, rate limits, email/identity recovery.
- [ ] Production secret management and security review.

## Stage 2 — party lifecycle (prototype started)
- [x] Public/private party creation, invite codes, four-person in-process cap, host lock control, join/leave API.
- [x] Mobile party creation, public-party discovery, and join UI.
- [ ] Database transactions for capacity, durable memberships, reconnect recovery, role delegation, deep links, moderation, multi-instance state.

## Stage 3 — synchronized player
- [ ] Native iOS AVPlayer and Android Media3 integration.
- [x] Authenticated Socket.IO room gateway, host/admin playback command relay, and revisioned in-memory state.
- [x] Mobile socket integration for room state, chat, and playback relay controls.\n- [ ] Persistent playback state, clock-offset estimation, drift correction, buffering/rejoin state, and native media-player integration.
- [ ] Seek controls, speed, audio and subtitle selection where supported by the source.

## Stage 4 — social and safety
- [x] Authenticated Socket.IO chat send/relay with 500-character message limit.
- [x] Mobile live-chat UI and host playback relay controls.\n- [ ] Reactions, mute/kick/ban, report/block, host transfer.
- [ ] Rate limits, moderation audit trail, abuse handling.

## Stage 5 — integrations and release
- [ ] Source adapters reviewed individually for lawful access and security.
- [ ] Device testing, accessibility, privacy/terms review, observability, backups.
- [ ] Signed iOS TestFlight build and Android AAB after credentials and release configuration are supplied.

## Validation policy
A checked item means the source implementation exists, not that it has passed device or production validation. GitHub Actions must pass before a build is considered validated. This repository is still an experimental prototype: the current API stores users and parties in process memory, so a restart loses data and multiple API instances are not supported. Do not use real user data or deploy publicly yet.
