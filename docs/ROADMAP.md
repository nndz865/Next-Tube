# NextTube Product Positioning & 90-Day Maintenance Roadmap

## Product Positioning

**NextTube** is a fast, local-first web video streaming client built for viewers who want a distraction-free YouTube experience without mandatory sign-in or platform tracking. It combines privacy-enhanced YouTube playback, community-powered SponsorBlock & DeArrow integrations, local playlists with folders and smart collections, full keyboard shortcuts, customizable appearance, and installable PWA support.

---

## Next 90-Day Maintenance & Growth Roadmap

### Days 1–30: Reliability, Observability & Core Stability
- **Uptime & API Monitoring**: Point an external HTTP monitor (e.g. UptimeRobot / Better Stack) at `GET /api/health` and periodically test `/api/youtube/search?q=music` & `/api/youtube/trending` to catch YouTube InnerTube markup changes early.
- **InnerTube Parser Resilience**: Add automated snapshot tests for `lib/youtube-innertube.ts` and `lib/youtube-views.ts` so upstream YouTube payload changes can be fixed and regression-tested within hours.
- **Build & CI Automation**: Add a GitHub Actions workflow running `npm run lint`, `tsc --noEmit`, `npm test`, and `npm run build` on every pull request.
- **Dependency Hygiene**: Move build-only tools (`postcss`, `autoprefixer`) from `dependencies` to `devDependencies` after staging verification and track upstream Next.js / `postcss` security patches.

### Days 31–60: Playback, Discovery & Mobile UX Polish
- **Queue Management**: Add an explicit local "Up Next Queue" panel (reorder/remove queued videos) synchronized between WatchPage and FloatingMiniPlayer.
- **Channel Notification Refresh**: Allow manual on-demand refresh of subscribed channel uploads in `SubscriptionsView` with clear last-synced timestamps.
- **Keyboard & Screen Reader Audit**: Run Lighthouse Accessibility & Performance audits across mobile and desktop viewports on the production domain; ensure every interactive drawer/dialog restores focus on close.
- **Search Filters**: Add optional server-backed upload-date / video-only filter hints alongside local duration and sort controls.

### Days 61–90: Community, Backup Portability & Sustainable Growth
- **Cross-Tool Import Support**: Support importing standard YouTube Takeout `subscriptions.csv` and NewPipe/FreeTube JSON exports into `lib/backup.ts` with full schema validation.
- **Optional Encrypted Backup**: Allow optional Web Crypto API (AES-GCM + PBKDF2) passphrase protection when exporting backup files—100% client-side.
- **Public Changelog & Release Cadence**: Publish monthly tagged releases (`v2.6.x`, `v2.7.0`) linked from Settings → Updates and community channels, driven by GitHub Issues bug reports and feature requests.
