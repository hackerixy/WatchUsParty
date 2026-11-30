# Security baseline

## Implemented in the current MVP
- Passwords are salted and hashed with Node.js scrypt; plaintext passwords are not stored.
- Users can delete their own account; related sessions, parties, memberships, and messages cascade through database relations.
- HMAC-SHA256 bearer tokens expire after seven days and are backed by revocable PostgreSQL sessions.
- Production startup requires a strong `JWT_SECRET`, `DATABASE_URL`, and explicit `CORS_ORIGIN`.
- Private parties require invite codes; socket commands require an authenticated, joined member.
- Playback commands and media selection are restricted to host/admin roles.
- Party capacity is enforced with a serializable PostgreSQL transaction.
- Hosts/admins can kick; hosts can ban and delegate admin role. User blocks prevent future joins to rooms containing either blocked party. Reports are stored for moderation review. Socket chat/reaction/playback/media/moderation events have per-connection throttles.
- Request DTO validation, global/route-specific HTTP throttling, Helmet headers, and production dependency audit are enabled.
- Chat, media selection, playback state, parties, and sessions are persisted in PostgreSQL.

## Required before public deployment
- Replace the prototype's scrypt configuration with a reviewed password-hashing scheme such as Argon2id; add refresh-token rotation, email verification/recovery, device/session management, and self-service account deletion.
- Add socket-event rate limits and message flood controls; the HTTP throttler does not cover WebSocket events.
- Add moderation tools: reports, blocks, kick/ban, role delegation, audit history, abuse response, and retention workflows.
- Add Redis-backed Socket.IO adapter/presence and load-test multi-instance behavior. Redis is present in local infrastructure but is not yet integrated by the API.
- Add database backups/restore drills, monitoring, alerting, secret management, TLS termination, and a tested production deployment pipeline.
- Validate any future server-side URL fetch/proxy against DNS rebinding, redirects, private/loopback/link-local/metadata IP ranges, and content-type/size limits. Current media URLs are played directly by clients and are not fetched by the API.
- Complete a threat model, dependency review, penetration test, privacy assessment, and legal review before accepting real users.

This remains an experimental MVP, not a public production service. The controls above do not replace a security audit or operational readiness review. Never log passwords, tokens, provider credentials, or private invite codes.
