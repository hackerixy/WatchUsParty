# Security baseline

## Implemented in the current prototype
- Passwords are salted and hashed with Node.js scrypt; plaintext passwords are not stored.
- Bearer tokens are HMAC-SHA256 signed, expire after seven days, and use a production-only required `JWT_SECRET` check.
- Private parties require an invite code; socket access requires an authenticated member.
- Playback commands are restricted to host/admin roles; chat messages are limited to 500 characters.
- Dependency audit for production dependencies runs in CI.

## Required before public deployment
- Move users, parties, playback state, and chat to durable storage; enforce room capacity transactionally across instances.
- Migrate to Argon2id (or another reviewed password-hashing scheme), short-lived access tokens, rotating refresh tokens, token revocation, session/device management, and account recovery.
- Add DTO/schema validation, brute-force and socket rate limits, request throttling, abuse reporting, blocking, moderation audit logs, and privileged-action history.
- Add TLS-only deployment, secure headers, secret management, database backups, retention/deletion workflows, monitoring, and an independent security review.
- Validate all URLs and block private, loopback, link-local, and metadata IP ranges on every redirect before implementing any URL-fetching or addon-proxy service (SSRF protection).
- Never log passwords, tokens, provider credentials, or private invite codes.

This project remains an experimental in-memory prototype. It is not safe for real accounts, private user data, or public deployment. The security controls above are not a substitute for a full threat model and penetration test.
