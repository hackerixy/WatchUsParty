# Security baseline

Before public deployment:
- Hash passwords with Argon2id and use short-lived access tokens plus rotating refresh tokens.
- Store refresh-token hashes; support revocation and device/session management.
- Validate all DTOs, enforce request and socket rate limits, and audit privileged actions.
- Enforce party membership, room capacity, and host/admin permissions server-side and transactionally.
- Validate URLs and block private, loopback, link-local, and metadata IP ranges on every redirect to prevent SSRF in any future URL-fetching service.
- Use TLS, secure headers, secret management, dependency scanning, and database backups.
- Do not log passwords, tokens, provider credentials, or private invite codes.
- Add abuse reporting, blocking, retention rules, and a privacy policy before launch.

The current scaffold does not yet implement these controls. Never deploy it as-is.
