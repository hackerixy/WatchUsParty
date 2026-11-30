# Content-source compatibility and limitations

WatchUsParty synchronizes playback and chat. It does not host media, grant subscriptions, bypass DRM, capture protected video, or redistribute third-party content.

## Current MVP
- The host can share a public HTTPS URL for an MP4 or HLS playlist (.m3u8).
- Each participant's native iOS/Android player opens the URL directly on their own device.
- The URL is stored with the party so reconnecting members can restore the selected source. Do not share URLs containing credentials, expiring private tokens, or other secrets.
- The mobile client can also parse an authorized HTTPS M3U playlist (up to 5 MB / 300 channels) and share a selected public HTTPS channel URL. URLs with obvious credential parameters are skipped.
- The host can select a local video file; each participant must choose their own matching copy. Files are never uploaded or streamed by the server.
- The API does not download, proxy, rewrite, or inspect media bytes.

## Planned adapters and constraints
- **OTT services:** use official APIs/SDKs, approved second-screen capabilities, or deep links only. DRM-protected content cannot be extracted or relayed by this app.
- **Stremio-style addons:** compatibility varies by addon manifest, auth model, catalog metadata, and stream type. Review each adapter independently; never fetch arbitrary addon URLs from the server without SSRF controls.
- **IPTV M3U/Xtream:** users may enter sources they are authorized to access. Live channels often cannot seek; provider credentials require secure storage and provider-specific testing.
- **Local files:** a file URI on one participant's phone is not available to other participants. Each viewer needs their own authorized copy unless a separate lawful host-streaming architecture is designed.
- **External player apps:** handoff can be useful, but precise synchronization may not be available.

Basic M3U playlist parsing and per-device local file selection are implemented. Xtream, Stremio/Nuvio addon catalogs, OTT provider adapters, and remote local-file streaming are not implemented.
