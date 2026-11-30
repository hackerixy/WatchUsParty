# API and realtime protocol

Default local API: `http://localhost:3000`. Mobile builds must set `EXPO_PUBLIC_API_URL` to the deployed API origin. Production requires `DATABASE_URL`, a random `JWT_SECRET` of at least 32 characters, and an explicit `CORS_ORIGIN`.

## Health
- `GET /health` — database readiness probe.
- `GET /health/live` — process liveness probe.

## Authentication
- `POST /auth/register` — `{ "username": "name", "password": "at-least-10-chars", "acceptedTerms": true }`
- `POST /auth/login` — `{ "username": "name", "password": "..." }`
- `GET /auth/me` — requires bearer token.
- `POST /auth/logout` — revokes the current server-side session.
- `POST /auth/blocks` — `{ "blockedUserId": "..." }`.
- `DELETE /auth/blocks/:userId` — remove a block.
- `DELETE /auth/account` — permanently delete the authenticated account and cascading data.

Usernames are lowercase and limited to 3–20 letters, digits, and underscores. Passwords are 10–128 characters and are hashed with scrypt and a random salt. Access tokens expire after seven days and are backed by revocable database sessions. Auth endpoints have tighter rate limits; the API also applies a global request limit and DTO validation.

## Parties
All routes except public discovery require `Authorization: Bearer <token>`.
- `GET /parties/public`
- `POST /parties` — `{ "name": "Movie night", "visibility": "PRIVATE" }`
- `POST /parties/:id/join` — `{ "inviteCode": "..." }`; the path accepts a party ID or invite code.
- `DELETE /parties/:id/leave`
- `POST /parties/:id/lock` — `{ "locked": true }`

Party membership is stored in PostgreSQL. A serializable transaction enforces the four-person capacity. Private invite codes are only returned in private-party responses.

## Socket.IO
Connect to the API origin with `auth: { token }`. Complete the REST join first, then emit:
- `clock:ping` — returns `{ serverTimeMs }` as an acknowledgement.
- `party:join` — `{ partyId }`; server sends `party:state`, `chat:history`, and current `playback:state` / `media:source` if available.
- `media:select` — host/admin only; `{ partyId, url, title? }`. Only public HTTPS URLs without embedded credentials are accepted; direct MP4/HLS playback is supported by the native player.
- `media:select-local` — host/admin only; `{ partyId, title }`. The server stores only the local filename/title and prompts each other member to choose their own matching local copy; files are never uploaded.
- `reaction:send` — any joined member; `{ partyId, emoji }` from the server allowlist.
- `member:kick` — host/admin only; `{ partyId, userId }`.
- `member:ban` — host only; `{ partyId, userId, reason? }`.
- `member:role` — host only; `{ partyId, userId, role: "ADMIN"|"MEMBER" }`.
- `playback:command` — host/admin only; `{ partyId, action: "PLAY"|"PAUSE"|"SEEK"|"SET_RATE", positionMs?, playbackRate? }`.
- `chat:send` — `{ partyId, message }`; 1–500 characters.

Server broadcasts `party:state`, `chat:history`, `chat:message`, `media:source`, `playback:state`, and `server:error`. Chat and playback state are persisted. Media URLs are persisted so a reconnecting member can restore the selected source; do not share URLs containing secrets or credentials.

## Known limitations
No refresh-token flow, email verification/recovery, self-service account deletion, moderation/report/block system, multi-instance Redis Socket.IO adapter, provider-specific playlist/addon integrations, DRM OTT playback, or host-local-file streaming exists yet. The current four-person transaction, basic rate limiting, and server-authoritative relay are an MVP baseline, not a substitute for security review and load testing.
