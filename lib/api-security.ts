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
