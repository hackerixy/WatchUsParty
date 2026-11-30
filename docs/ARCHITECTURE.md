# Architecture

## Components
- **Mobile:** React Native + Expo SDK 58. Expo Video provides native AVPlayer on iOS and Media3/ExoPlayer on Android.
- **API:** NestJS REST endpoints for identity and party lifecycle; Socket.IO gateway for room events, chat, source selection, and playback commands.
- **Persistence:** PostgreSQL via Prisma for users, sessions, parties, members, chat history, selected media URLs, and playback state.
- **Infrastructure:** Docker Compose for PostgreSQL, Redis, and API. Redis is provisioned locally but the API does not yet use it for distributed presence or Socket.IO scaling.

## Authentication and authorization
Passwords are salted scrypt hashes. Signed seven-day HMAC access tokens contain a session ID. Every authenticated REST/socket operation checks the backing session so logout revokes it. Private party access and host/admin actions are checked on the server. Party capacity is enforced in a serializable transaction.

## Playback synchronization
The server is authoritative. Each accepted playback command increments a persistent room revision and stores a server timestamp. Clients estimate clock offset with a ping/ack exchange and extrapolate the expected playback position. The client seeks when drift exceeds a threshold and uses a small bounded playback-rate correction for lesser drift. A sub-500ms experience is a design target, not a guarantee across networks, devices, codecs, and media providers.

## Media-source boundaries
The MVP shares direct public HTTPS MP4/HLS URLs to party members and persists the selected URL for reconnect. The API does not proxy media. URLs must not contain private credentials. DRM-protected OTT playback, IPTV playlist catalogs, addon manifests, and local-file streaming are not implemented. Local file URIs are device-local and cannot be assumed to work for guests.

## Capacity
A party is capped at four active members. The database transaction prevents concurrent joins from exceeding the cap. Multi-instance presence and socket delivery still need Redis adapter integration and load testing.
