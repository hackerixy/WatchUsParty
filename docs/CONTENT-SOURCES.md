# Content-source compatibility and limitations

WatchUsParty synchronizes playback controls and metadata; it must not become a DRM circumvention or unauthorized redistribution service.

- **OTT services:** integrate only through official APIs/SDKs, approved second-screen capabilities, or deep links. Protected video cannot be captured, extracted, or relayed by this app.
- **Stremio-style addons:** compatibility varies by addon, manifest, authentication model, and stream type. Treat each adapter as a separately reviewed integration.
- **IPTV:** users may enter sources they are authorized to access. Live streams often cannot seek; Xtream/M3U support requires careful credential storage and provider-specific testing.
- **Local files:** a file URI on one participant's phone is not available to other participants. Each viewer needs their own authorized copy unless a separate lawful host-streaming design is implemented.
- **External player apps:** handoff can be useful, but precise synchronization may be unavailable.

Provider adapters are not implemented in this initial repository.
