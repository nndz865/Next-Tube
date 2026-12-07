# Changelog

All notable changes to NextTube are documented in this file.

## [2.6.1] — Post-Launch Optimization & Hardening (Development Branch)
### Performance
- Code-split non-initial views (`WatchPage`, `ShortsView`, `SubscriptionsView`, `LibraryView`, `SettingsView`, `ChannelView`) and on-demand modals (`LoginModal`, `ShareModal`, `UploadModal`, `VoiceSearchModal`, `AddToPlaylistModal`, `FloatingMiniPlayer`) via `next/dynamic` in `app/page.tsx`.
- Memoized `VideoCard` with `React.memo` and added above-the-fold priority loading (`loading="eager"`, `fetchPriority="high"`) for initial feed thumbnails plus `decoding="async"` and bounded error fallback in `SmoothThumbnail`.
- Replaced unbounded in-memory `Map` caches in `/api/youtube/search` and `/api/youtube/trending` with `BoundedTTLCache` (LRU + TTL eviction).

### Security & Privacy
- Added production HTTP security headers (`HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) and disabled `X-Powered-By` in `next.config.ts`.
- Added strict input validation and URL sanitization (`lib/api-security.ts`) across `/api/sponsorblock`, `/api/dearrow/branding`, `/api/youtube/details`, `/api/youtube/channel`, `/api/youtube/search`, `/api/youtube/suggest`, and `/api/youtube/trending`.
- Added `/api/health` non-sensitive uptime healthcheck endpoint.
- Published transparent `/privacy` and `/terms` pages linked from the Sidebar footer.

### Product Growth & Operations
- Added dismissible first-time user `OnboardingBanner` highlighting local-first privacy, Library, SponsorBlock/DeArrow, and Keyboard Shortcuts (`?`).
- Added operational runbooks (`docs/DEPLOYMENT.md`, `docs/ROADMAP.md`, `docs/SECURITY.md`) and GitHub issue templates for bug reports and feature requests.

## [2.6.0] — Feature Maturity & Local-First Library
- Added Library & Collections view with Playlist Folders, Custom Playlists, Smart Collections, 7-way sorting & filtering, Duplicate Detection, IndexedDB Storage Management, and validated Schema v2 Backup & Restore.
- Added Personalization settings: 6 custom accent colors, Comfortable/Compact density, Reduced Motion modes, Sidebar customization, Category preferences, and reorderable Homepage shelves.
- Added Global Keyboard Shortcuts (`/`, `?`, `K`/`Space`, `J`/`L`, `←`/`→`, `M`, `T`, `I`, `F`, `<`/`>`) with cheat-sheet modal.
- Upgraded Video Player with persisted Theater Mode, speed/volume/mute/loop/resume playback, playback error recovery, Document PiP where supported, and zero-reload `postMessage` Floating Mini Player.
- Upgraded PWA to Service Worker v3 with `/offline.html` fallback, controlled update toast, bounded runtime cache, and platform-specific install guidance.
