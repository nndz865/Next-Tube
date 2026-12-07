# Security & Privacy Architecture — NextTube

## 1. Security Headers (`next.config.ts`)
All application responses include:
- `Strict-Transport-Security: max-age=63072000; includeSubDomains` (enforces HTTPS)
- `X-Content-Type-Options: nosniff` (prevents MIME sniffing)
- `X-Frame-Options: SAMEORIGIN` (prevents clickjacking)
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), geolocation=(), payment=(), usb=(), microphone=(self), picture-in-picture=*`
- `X-Powered-By` disabled (`poweredByHeader: false`)
- `/sw.js` served with `Cache-Control: no-cache, no-store, must-revalidate`

## 2. API Input Validation & Memory Safety (`lib/api-security.ts`, `lib/lru-cache.ts`)
- **Video ID Validation**: `/api/sponsorblock`, `/api/dearrow/branding`, and `/api/youtube/details` validate canonical 11-character YouTube video IDs (`/^[a-zA-Z0-9_-]{11}$/`), rejecting malformed input with HTTP `400`.
- **Query & Limit Sanitization**: `/api/youtube/search`, `/api/youtube/suggest`, `/api/youtube/trending`, and `/api/youtube/channel` strip control characters, cap string lengths, bound numeric limits (`1..50`) and page indices (`1..20`), and construct channel URLs strictly via `buildSafeYouTubeChannelUrl()` to prevent path injection.
- **Bounded Server Caches**: In-memory caches in `/api/youtube/search` (max 200 entries) and `/api/youtube/trending` (max 60 entries) use `BoundedTTLCache` (LRU + TTL eviction) to prevent memory exhaustion.
- **Backup Import Sanitization (`lib/backup.ts`)**: Enforces a 10 MB file cap, validates JSON & schema versions (v1/v2), strips prototype-polluting keys (`__proto__`, `constructor`, `prototype`), and clamps array lengths & field sizes.

## 3. Dependency Audit Summary (`npm audit`, Dec 2026)
- **Production runtime (`npm audit --omit=dev`)**: 0 critical, 1 high (`postcss` — build-time CSS parser, never parses untrusted runtime input), 1 moderate.
- **Full tree including devDependencies**: 0 critical, 2 high (`postcss`, `tar` via dev/CLI tooling), 16 moderate (primarily inside `firebase-tools` devDependency).
- No secrets, private API keys, or `.env` credentials are bundled in client code or checked into git.

## 4. Reporting a Vulnerability
Please report security or privacy issues via the repository issue tracker or directly to the maintainers at `https://github.com/sannnproject/Next-Tube/issues` without publicly posting exploit details for active vulnerabilities.
