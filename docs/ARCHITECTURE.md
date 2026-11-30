# Architecture

## High-level design
- React Native / Expo clients for iOS and Android.
- NestJS REST API for identity, party lifecycle, membership, and moderation.
- Socket.IO gateway for room presence, playback commands, and chat.
- PostgreSQL for durable users, parties, memberships, and message history.
- Redis for ephemeral presence, distributed room coordination, and socket adapter scaling.

## Playback synchronization
The server is authoritative. Every accepted playback command increments a monotonically increasing room revision and broadcasts a server timestamp. Clients estimate server clock offset and extrapolate position from that timestamp. Small drift can be corrected with a bounded playback-rate adjustment; large drift should seek. A sub-500ms experience is a design target, not a guarantee across networks, devices, and sources.

## Capacity and roles
A party is capped at four active members. Enforce capacity and role authorization on the server in a database transaction; never trust client-supplied role values.
