/**
 * Shared input validation and URL safety utilities for API routes and UI link rendering.
 */

const YOUTUBE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const YOUTUBE_CHANNEL_ID_RE = /^UC[a-zA-Z0-9_-]{22}$/;
const SAFE_HANDLE_RE = /^[a-zA-Z0-9_.-]{1,64}$/;

/**
 * Strips NextTube internal prefixes (yt-, short-yt-) and validates a canonical 11-char YouTube video ID.
 * Returns the clean ID or null if invalid.
 */
export function parseValidYouTubeVideoId(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .replace(/^short-yt-/, '')
    .replace(/^yt-/, '')
    .trim();
  if (!YOUTUBE_VIDEO_ID_RE.test(cleaned)) {
    return null;
  }
  return cleaned;
}

/**
 * Sanitizes free-text search/query input: trims, strips control characters, caps length.
 */
export function sanitizeSearchQuery(raw: string | null | undefined, maxLength = 200): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Parses an integer query parameter with safe lower and upper bounds.
 */
export function parseBoundedInt(
  raw: string | null | undefined,
  defaultValue: number,
  min: number,
  max: number
): number {
  if (!raw) return defaultValue;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || Number.isNaN(n)) return defaultValue;
  return Math.min(max, Math.max(min, n));
}

/**
 * Builds a safe YouTube channel URL for scraping/fetching, rejecting path traversal or injection characters.
 */
export function buildSafeYouTubeChannelUrl(rawQuery: string): string | null {
  const trimmed = sanitizeSearchQuery(rawQuery, 100);
  if (!trimmed) return null;

  if (YOUTUBE_CHANNEL_ID_RE.test(trimmed)) {
    return `https://www.youtube.com/channel/${trimmed}`;
  }

  const handleCandidate = trimmed
    .replace(/^@/, '')
    .replace(/^c-/, '')
    .replace(/\s+/g, '');

  if (SAFE_HANDLE_RE.test(handleCandidate)) {
    return `https://www.youtube.com/@${encodeURIComponent(handleCandidate)}`;
  }

  return null;
}

/**
 * Validates that an external URL uses strictly http: or https: protocol (blocks javascript:, data:, vbscript:).
 */
export function isSafeHttpUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Validates a YouTube playlist ID (e.g., PL..., UU..., OLAK5uy_..., RD...).
 */
const YOUTUBE_PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,64}$/;

export function parseValidYouTubePlaylistId(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^VL/, '');
  if (!YOUTUBE_PLAYLIST_ID_RE.test(cleaned)) return null;
  return cleaned;
}

/**
 * Lightweight bounded sliding-window rate limiter for public NextTube API routes.
 * Enforces memory bounds via LRU eviction so traffic spikes cannot exhaust serverless RAM.
 */
export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  headers: Record<string, string>;
}

export class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();
  private readonly maxKeys: number;

  constructor(maxKeys = 1000) {
    this.maxKeys = Math.max(10, maxKeys);
  }

  check(key: string, maxRequests: number, windowMs: number, now = Date.now()): RateLimitResult {
    const cutoff = now - windowMs;
    const existing = this.buckets.get(key) || [];
    const recent = existing.filter((ts) => ts > cutoff);

    let allowed = true;
    let retryAfterSeconds = 0;

    if (recent.length >= maxRequests) {
      allowed = false;
      const oldestInWindow = recent[0] ?? now;
      retryAfterSeconds = Math.max(1, Math.ceil((oldestInWindow + windowMs - now) / 1000));
    } else {
      recent.push(now);
    }

    // Refresh LRU order
    if (this.buckets.has(key)) {
      this.buckets.delete(key);
    } else if (this.buckets.size >= this.maxKeys) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey !== undefined) {
        this.buckets.delete(oldestKey);
      }
    }
    this.buckets.set(key, recent);

    const remaining = Math.max(0, maxRequests - recent.length);
    const headers: Record<string, string> = {
      'X-RateLimit-Limit': String(maxRequests),
      'X-RateLimit-Remaining': String(remaining),
      ...(allowed ? {} : { 'Retry-After': String(retryAfterSeconds) }),
    };

    return {
      allowed,
      limit: maxRequests,
      remaining,
      retryAfterSeconds,
      headers,
    };
  }

  clear(): void {
    this.buckets.clear();
  }
}

const globalApiLimiter = new SlidingWindowRateLimiter(1500);

/**
 * Extracts a normalized client identifier from Next.js / Vercel request headers.
 */
export function getClientIdentifier(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const cfIp = headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  return 'anonymous';
}

/**
 * Checks per-IP rate limit for a named API route bucket (default: 90 req / 60s).
 */
export function checkApiRateLimit(
  headers: Headers,
  routeBucket: string,
  maxRequests = 90,
  windowMs = 60_000
): RateLimitResult {
  const clientId = getClientIdentifier(headers);
  return globalApiLimiter.check(`${routeBucket}:${clientId}`, maxRequests, windowMs);
}
