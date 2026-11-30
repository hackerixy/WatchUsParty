# API preview

Base URL defaults to `http://localhost:3000`. Set `EXPO_PUBLIC_API_URL` in the mobile build and `JWT_SECRET` on the API server. The development fallback secret must never be used in production.

## Authentication
- `POST /auth/register` — JSON: `{ "username": "name", "password": "at-least-10-chars", "acceptedTerms": true }`
- `POST /auth/login` — JSON: `{ "username": "name", "password": "..." }`\n- `GET /auth/me` — returns the current token subject.
- Successful responses include `accessToken` and a minimal user object.

Usernames are normalized to lowercase and limited to 3–20 ASCII letters, digits, and underscores. Passwords are hashed with scrypt and a random salt. Tokens currently expire after seven days.

## Parties
Authenticated endpoints require `Authorization: Bearer <token>`.
- `GET /parties/public`
- `POST /parties` — JSON: `{ "name": "Movie night", "visibility": "PRIVATE" }`
- `POST /parties/:id/join` — JSON: `{ "inviteCode": "..." }`; the path parameter accepts a party ID or private invite code.
- `DELETE /parties/:id/leave`
- `POST /parties/:id/lock` — JSON: `{ "locked": true }`

## Prototype limitations
This is an in-memory MVP implementation, not a production backend. Accounts, tokens, parties, and memberships are not persisted; multiple API instances do not share state; refresh/revocation, rate limits, transactional capacity enforcement, robust DTO validation, audit logs, moderation, durable chat/playback history, and multi-instance state are not implemented. Socket.IO chat and playback relay exist, but are in-memory and are not a native media player. Do not expose this API publicly or use real user data until these controls are implemented and tested.

## Socket.IO preview

Connect to the same API origin with Socket.IO and pass the access token in `auth: { token }`. After the REST join succeeds, emit:
- `party:join` with `{ partyId }`
- `playback:command` with `{ partyId, action, positionMs?, playbackRate?, mediaId? }`
- `chat:send` with `{ partyId, message }`

The server broadcasts `party:state`, `playback:state`, `chat:message`, and `server:error`. Playback revisions and chat currently live in process memory. The server relay is not yet a complete player: no media URLs are shared, no DRM is handled, and no AVPlayer/Media3 client exists. Do not assume frame-accurate or sub-500ms synchronization.
