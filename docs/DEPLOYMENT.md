# NextTube Deployment & Rollback Runbook

## 1. Branching & Release Workflow

1. **Develop on a feature/optimization branch** (never push untested changes directly to `main` or production):
   ```bash
   git checkout -b feat/<short-description>
   ```
2. **Run all mandatory quality gates locally**:
   ```bash
   npm run lint
   npx tsc --noEmit
   npm test
   npm run build
   ```
3. **Review the deployment diff** before pushing:
   ```bash
   git diff --stat origin/main...HEAD
   ```
4. **Push branch and deploy to Preview / Staging first**:
   - Open a Pull Request targeting the production branch (`main` or `nndz865`).
   - Verify the platform preview URL (e.g., Vercel / Cloudflare / Firebase Preview) before merging.

## 2. Post-Deployment Verification Checklist

Replace `https://your-domain.example` with your live custom domain:

1. **Health & Security Headers**:
   ```bash
   curl -i https://your-domain.example/api/health
   ```
   Verify:
   - HTTP `200 OK` with `{ "status": "ok", "app": "NextTube", ... }`
   - `X-Content-Type-Options: nosniff`
   - `X-Frame-Options: SAMEORIGIN`
   - `Referrer-Policy: strict-origin-when-cross-origin`
   - `Strict-Transport-Security` header present over HTTPS
   - `X-Powered-By` header is **absent**
2. **Service Worker Freshness**:
   ```bash
   curl -I https://your-domain.example/sw.js
   ```
   Verify `Cache-Control: no-cache, no-store, must-revalidate`.
3. **Critical User Journeys**:
   - Home feed loads with category bar and lazy-loaded thumbnails.
   - Search autocomplete (`/api/youtube/suggest?q=nextjs`) and search results (`/api/youtube/search?q=nextjs`) return results cleanly.
   - Clicking a video opens WatchPage, plays via `youtube-nocookie.com`, persists Theater Mode (`T`), and recovers cleanly on embed errors.
   - Navigating away opens Floating Mini Player without reloading the iframe on pause/resume.
   - Library creates a folder/playlist, detects duplicates, and exports/imports a validated Schema v2 JSON backup.
   - `/privacy` and `/terms` pages load cleanly with HTTP `200`.

## 3. Rollback Instructions

### Option A — Instant Hosting Rollback (Recommended for Urgent Incidents)
- **Vercel / Netlify / Cloudflare Pages**: Open the Deployments dashboard, select the last verified green production deployment, and click **Promote to Production / Rollback**. Takes < 30 seconds and requires no rebuild.

### Option B — Git Revert Rollback (Permanent Source Rollback)
```bash
# Identify the faulty merge or commit SHA
git log -n 5 --oneline

# Create a clean revert commit (safe for shared branches; never force-push production)
git revert <commit-sha>
# Or for a merge commit:
git revert -m 1 <merge-commit-sha>

# Verify revert builds cleanly, then push
npm run lint && npm test && npm run build
git push origin <production-branch>
```

### Option C — Client Service Worker Cache Recovery
If a faulty Service Worker version was shipped:
1. Bump `STATIC_CACHE` and `RUNTIME_CACHE` constants in `public/sw.js` (e.g. `v3` → `v4`).
2. Deploy; because `/sw.js` is served with `Cache-Control: no-cache, no-store, must-revalidate`, browsers will fetch the fixed worker on next visit and users will see the **Update Available → Refresh** prompt.
