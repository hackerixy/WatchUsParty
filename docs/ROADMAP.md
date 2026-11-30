# Delivery roadmap

## Stage 0 — repository foundation (current)
- [x] Monorepo folders, initial mobile shell, API health endpoint, shared event types, local PostgreSQL/Redis compose file, architecture/security notes.
- [ ] Verify dependency compatibility and clean API/mobile builds in CI.

## Stage 1 — identity and profiles
- [ ] Registration/login with unique username, password hashing, required Terms/Privacy acceptance, validation, and rate limits.
- [ ] Access/refresh token lifecycle, logout, account deletion, profile settings.

## Stage 2 — party lifecycle
- [ ] Public/private parties, invite codes, four-person transactional cap, host/admin/member permissions.
- [ ] Lobby, deep links, reconnect, and membership recovery.

## Stage 3 — synchronized player
- [ ] Native iOS AVPlayer and Android Media3 integration.
- [ ] Server-authoritative playback revisions, clock-offset estimation, drift correction, buffering/rejoin state.
- [ ] Seek controls, speed, audio and subtitle selection where supported by the source.

## Stage 4 — social and safety
- [ ] Real-time chat, reactions, mute/kick/ban, report/block, host transfer.
- [ ] Rate limits, moderation audit trail, abuse handling.

## Stage 5 — integrations and release
- [ ] Source adapters reviewed individually for lawful access and security.
- [ ] Device testing, accessibility, privacy/terms review, observability, backups.
- [ ] Signed iOS TestFlight build and Android AAB after credentials and release configuration are supplied.

## Validation policy
Do not mark a feature complete until its tests pass. This scaffold does not currently provide working login, parties, chat, playback synchronization, or media-source integrations.
