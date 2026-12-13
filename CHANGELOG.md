# Changelog

All notable changes to NextTube are documented in this file.

## [2.12.0] — 1-Click Channel Mute, Timestamp Deep Links & Ambient Cinema Glow
### New Features
- **1-Click Channel Mute (`VideoCard`, `SettingsView`, `useContentFilter`)**: Hide any unwanted channel directly from the video card menu (`Hide Channel`) and manage/unmute muted channels inside `Settings → General → Content Filter`.
- **Timestamp Deep Links (`?v=...&t=...`) & 1-Click Copy Current Time (`WatchPage`, `lib/url-state.ts`)**: Parse integer and `1h2m3s` `?t=` parameters on initial deep-link load, and copy a shareable timestamped NextTube link in 1 click via `#watch-copy-timestamp-link-btn`.
- **Ambient Cinema Glow (`WatchPage`)**: Subtle GPU-accelerated ambient glow behind the video player in Dark Mode (`#watch-ambient-mode-btn`, persisted locally).
- **Expanded Verification**: `28/28` unit tests and `9/9` Playwright Chromium E2E browser tests.

## [2.11.0] — Content Blocker, Watch Focus Mode & Global Video Notes Hub
### New Features
- **Keyword Blocker & Content Filter (`lib/content-filter.ts`, `hooks/useContentFilter.ts`)**: Locally block videos matching custom keywords (anti-spoiler / anti-clickbait) or muted channels across Home, Trending, and Search, plus an option to hide the Shorts shelf on Home (`Settings → General`).
- **Watch Focus Mode (`WatchPage`)**: 1-click distraction-free study/cinema mode (`#watch-focus-mode-btn`, persisted locally) that hides the right recommendation sidebar, channel video grid, and comments while keeping Player, Chapters, Transcript, and Timestamped Notes centered.
- **Global Saved Notes Hub (`WatchStatsPanel`)**: View all timestamped video notes saved across videos inside `Library → Watch Insights` and jump directly to any video.
- **Expanded Verification**: `27/27` unit tests and `9/9` Playwright Chromium E2E browser tests.

## [2.10.0] — A-B Segment Loop, Local Watch Insights & Live Chat Filter
### New Features
- **A-B Segment Loop (`ABLoopControl`, `lib/ab-loop.ts`)**: Mark Point A and Point B directly on `WatchPage` to repeat any video segment seamlessly with cooldown-guarded seek-back in `YouTubePlayer`.
- **Local Watch Insights (`WatchStatsPanel`, `lib/watch-stats.ts`)**: Privacy-first analytics tab in `LibraryView` displaying estimated watch time, videos watched, completion rate, top 5 channels, and top categories computed 100% locally in the browser.
- **Live Chat Replay Search & Filter**: Instant keyword search and `All / Super Chats / Owner-Mod` filter chips inside `LiveChatReplayPanel`.
- **Expanded Verification**: `26/26` unit tests and `8/8` Playwright Chromium E2E browser tests.

## [2.9.0] — Live Chat Replay, Sleep Timer, Timestamped Video Notes & Command Palette
### New Features
- **Live Chat Replay (`/api/youtube/live-chat`, `LiveChatReplayPanel`, `lib/live-chat.ts`)**: Authentic YouTube Live Chat & Live Chat Replay synchronized to video playback time (`O(log n)` binary-search window), with auto-pagination, seek-sync, clickable timestamps, Super Chat & Membership highlights, and Owner/Moderator/Member badges (auto-hides on non-live videos).
- **Sleep Timer (`SleepTimerControl` & `lib/sleep-timer.ts`)**: Countdown presets (`15m`, `30m`, `45m`, `60m`) and *End of Current Video* mode on `WatchPage`, with live countdown badge, `+5m` extend, automatic playback pause, and Autoplay Next / Queue suppression upon expiry.
- **Timestamped Video Notes (`VideoNotesPanel` & `lib/video-notes.ts`)**: Local-first IndexedDB notes attached to exact video timestamps with 1-click seek, inline edit/delete, and clickable YouTube Markdown (`.md`) export.
- **Command Palette (`CommandPalette`, `Ctrl+K` / `Cmd+K`)**: Accessible lazy-loaded quick launcher (`role="dialog"`, focus restoration, keyboard navigation) to jump between views, toggle theme/language, access playlists and recent searches, or search YouTube directly.
- **Expanded Verification**: Added unit tests for Video Notes & Sleep Timer (`23/23` total) and Playwright E2E tests for Command Palette, Sleep Timer, and Timestamped Notes (`7/7` total).

## [2.8.0] — Performance Architecture, Interactive Transcripts, E2EE Device Sync & Full i18n
### Performance & Architecture
- Isolated high-frequency playback tick state (`playerCurrentTime`, `playerDuration`, `isPlayerPlaying`, `livePlayerTimeRef`) out of `AppContext` into a dedicated dual-context `PlayerPlaybackContext`, eliminating 1–4Hz global re-renders across non-player views (`Navbar`, `Sidebar`, `VideoGrid`, `CommentSection`).
- Added modular domain selector hooks (`context/domains.ts`: `useFeedState`, `usePlayerState`, `useLibraryState`, `usePreferencesState`).
- Added per-feature `FeatureErrorBoundary` isolation across `WatchPage`, `ShortsView`, `ChannelView`, `SubscriptionsView`, `LibraryView`, `SettingsView`, and `VideoGrid`.

### New Features
- **Interactive YouTube Transcripts (`/api/youtube/transcript` & `TranscriptPanel`)**: Fetches authentic YouTube captions via InnerTube (`IOS`/`ANDROID`/`ANDROID_VR`), with search-in-video filtering, click-to-seek timestamps, active cue auto-highlighting, language switcher, and copy-all.
- **E2EE Cross-Device Sync (`DeviceSyncModal` & `QrCameraScanner`)**: Zero-account transfer of subscriptions, playlists, folders, Watch Later, and preferences using client-side AES-256-GCM + PBKDF2 encryption, pure-TypeScript ISO QR SVG generation (Versions 1–25 with 8-mask penalty selection), and a built-in zero-dependency Camera & QR Image Scanner (`BarcodeDetector`).
- **OS & Lock-Screen Media Controls (`hooks/useMediaSession.ts`)**: Integrated Media Session API with artwork, metadata, play/pause, seek ±10s, and next-track controls for Watch, Mini Player, and Shorts.
- **Complete ID / EN Localization (`lib/i18n.ts` & `LanguageContext`)**: Instant Indonesian/English interface switching across Navbar, Sidebar, Onboarding, VideoGrid, Subscriptions, Library, Settings, WatchPage, ChannelView, ShortsView, TranscriptPanel, and DeviceSyncModal.
- **Playwright E2E Suite & CI**: Added 5 critical-flow Playwright E2E tests (`tests/e2e/smoke.spec.mjs`) integrated into GitHub Actions CI alongside unit tests, lint, typecheck, and production build.

## [2.7.0] — Native Shorts Player, Authentic Channel & Comments, 60fps UI & Reliability
- **Native 60fps Shorts Experience**: Fixed infinite Shorts skeleton loop on `ChannelView`, added 3-slot warm iframe preloading, zero-reload `postMessage` play/pause/mute, `ShortsScrubberBar` (click/drag/keyboard scrubbing), channel-scoped Shorts feed (`openShortVideo`), and fixed desktop/mobile scroll locking.
- **Authentic YouTube Data**: Added `/api/youtube/comments`, `/api/youtube/channel/videos` (with continuation pagination), `/api/youtube/channel/playlists`, automatic authentic channel owner resolution (`lib/youtube-owner.ts`), interactive Video Chapters from descriptions, and server-backed YouTube Search Filters.
- **Up Next Queue & Migration**: Implemented IndexedDB-persisted Up Next playback queue with Play Next, reorder, and Auto-Advance; added subscription importers for YouTube Takeout (CSV), NewPipe (JSON), and FreeTube (JSON); added AES-256-GCM encrypted backup export/import.
- **Performance & Bundle Cleanup**: Removed unused dependencies (`motion`, `@google/genai`), added idle chunk preloading (`requestIdleCallback`), `content-visibility: auto`, `useDeferredValue`, `React.memo`, and 3-stage embed playback fallback.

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
