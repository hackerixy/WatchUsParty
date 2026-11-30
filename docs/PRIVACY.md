# WatchUsParty Privacy Notice (draft)

**Effective date:** To be set before public launch.

This draft is a development placeholder, not legal advice or a completed privacy compliance assessment. The operator must identify the data controller, hosting regions, processors, retention periods, lawful bases, user rights process, and contact details before public release.

## Data processed by the current prototype
The API prototype accepts a username and password during registration/login. Passwords are salted and hashed using Node.js scrypt; plaintext passwords are not intentionally stored. The prototype issues bearer tokens. Party records and membership data currently live in process memory and are lost when the API restarts. Do not enter real personal information or reuse passwords.

## Future product data
A production release may process account identifiers, usernames, room membership, playback coordination events, chat messages, moderation reports, device diagnostics, and security logs. Each category must have a documented purpose, retention period, access controls, and deletion procedure before it is enabled.

## Local storage
The mobile prototype stores the session token in Expo SecureStore. Users can sign out to remove the locally stored token. Server-side token revocation and account deletion are not yet implemented.

## Third-party content providers
When a user chooses an external provider or media source, that provider may receive data under its own privacy policy. WatchUsParty must not proxy or extract DRM-protected content.

## Security and contact
Transport security, production secrets, persistent storage encryption, backups, access logging, breach response, and independent security review remain launch requirements. Add the operator's privacy contact and a verified data-rights request channel before public release.
