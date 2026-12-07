import type { Video } from '@/types';

const PLACEHOLDER_CHANNEL_TITLES = new Set([
  '',
  'youtube creator',
  'trending creator',
  'kreator youtube',
  'youtube',
  'unknown',
  'channel',
]);

const PLACEHOLDER_VIDEO_TITLES = new Set(['', 'youtube video', 'trending short']);

const REAL_CHANNEL_ID_RE = /^UC[a-zA-Z0-9_-]{22}$/;
const HANDLE_RE = /^@[a-zA-Z0-9_.-]{1,64}$/;

export function isPlaceholderChannelTitle(title?: string | null): boolean {
  if (!title) return true;
  return PLACEHOLDER_CHANNEL_TITLES.has(title.trim().toLowerCase());
}

export function isPlaceholderVideoTitle(title?: string | null): boolean {
  if (!title) return true;
  return PLACEHOLDER_VIDEO_TITLES.has(title.trim().toLowerCase());
}

export function isRealYouTubeChannelId(channelId?: string | null): boolean {
  return Boolean(channelId && REAL_CHANNEL_ID_RE.test(channelId.trim()));
}

export function normalizeChannelHandle(handle?: string | null): string | undefined {
  if (!handle) return undefined;
  const cleaned = handle.trim().replace(/^\/+/, '');
  if (!cleaned) return undefined;
  const withAt = cleaned.startsWith('@') ? cleaned : `@${cleaned}`;
  return HANDLE_RE.test(withAt) ? withAt : undefined;
}

/**
 * Extracts canonical YouTube channel ID, @handle, and HTTPS profile URL
 * from any YouTube channel URL or canonicalBaseUrl (e.g. "/@Fireship",
 * "http://www.youtube.com/@RickAstleyYT", "https://www.youtube.com/channel/UC...").
 */
export function extractChannelIdentityFromUrl(rawUrl?: string | null): {
  channelId?: string;
  channelHandle?: string;
  channelUrl?: string;
} {
  if (!rawUrl || typeof rawUrl !== 'string') return {};
  const trimmed = rawUrl.trim();
  if (!trimmed) return {};

  // Normalize relative YouTube canonicalBaseUrl like "/@Fireship" or "/channel/UC..."
  const normalizedUrl = trimmed.startsWith('http://')
    ? trimmed.replace(/^http:\/\//, 'https://')
    : trimmed.startsWith('https://')
    ? trimmed
    : trimmed.startsWith('/')
    ? `https://www.youtube.com${trimmed}`
    : trimmed.startsWith('@')
    ? `https://www.youtube.com/${trimmed}`
    : '';

  if (!normalizedUrl) return {};

  let parsed: URL;
  try {
    parsed = new URL(normalizedUrl);
  } catch {
    return {};
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'www.youtube.com' && host !== 'youtube.com' && host !== 'm.youtube.com') {
    return {};
  }

  const path = parsed.pathname.replace(/\/+$/, '');
  const handleMatch = path.match(/^\/(@[a-zA-Z0-9_.-]{1,64})(?:\/|$)/);
  if (handleMatch && handleMatch[1]) {
    const channelHandle = handleMatch[1];
    return {
      channelHandle,
      channelUrl: `https://www.youtube.com/${channelHandle}`,
    };
  }

  const channelMatch = path.match(/^\/channel\/(UC[a-zA-Z0-9_-]{22})(?:\/|$)/);
  if (channelMatch && channelMatch[1]) {
    const channelId = channelMatch[1];
    return {
      channelId,
      channelUrl: `https://www.youtube.com/channel/${channelId}`,
    };
  }

  const legacyMatch = path.match(/^\/(?:c|user)\/([a-zA-Z0-9_.-]{1,64})(?:\/|$)/);
  if (legacyMatch && legacyMatch[1]) {
    return {
      channelUrl: `https://www.youtube.com${path}`,
    };
  }

  return {};
}

/**
 * Builds the best direct HTTPS link to the authentic YouTube channel.
 */
export function buildCanonicalYouTubeChannelUrl(input: {
  channelUrl?: string | null;
  channelHandle?: string | null;
  channelId?: string | null;
}): string | null {
  const fromUrl = extractChannelIdentityFromUrl(input.channelUrl);
  if (fromUrl.channelUrl) return fromUrl.channelUrl;

  const handle = normalizeChannelHandle(input.channelHandle);
  if (handle) return `https://www.youtube.com/${handle}`;

  if (isRealYouTubeChannelId(input.channelId)) {
    return `https://www.youtube.com/channel/${input.channelId!.trim()}`;
  }

  return null;
}

/**
 * Resolves the most authentic channel owner identity by preferring live YouTube
 * details over cached/placeholder card metadata.
 */
export function resolveAuthenticVideoOwner(
  baseVideo: Pick<
    Video,
    'channelTitle' | 'channelId' | 'channelAvatar' | 'channelHandle' | 'channelUrl' | 'verified'
  >,
  liveDetails?: Partial<Video> | null
): {
  channelTitle: string;
  channelId: string;
  channelHandle?: string;
  channelUrl: string | null;
  verified: boolean;
} {
  const channelTitle =
    liveDetails?.channelTitle && !isPlaceholderChannelTitle(liveDetails.channelTitle)
      ? liveDetails.channelTitle
      : !isPlaceholderChannelTitle(baseVideo.channelTitle)
      ? baseVideo.channelTitle
      : liveDetails?.channelTitle || baseVideo.channelTitle || 'YouTube Creator';

  const channelId = isRealYouTubeChannelId(liveDetails?.channelId)
    ? liveDetails!.channelId!
    : isRealYouTubeChannelId(baseVideo.channelId)
    ? baseVideo.channelId
    : liveDetails?.channelId || baseVideo.channelId;

  const liveUrlIdentity = extractChannelIdentityFromUrl(liveDetails?.channelUrl);
  const baseUrlIdentity = extractChannelIdentityFromUrl(baseVideo.channelUrl);

  const channelHandle =
    normalizeChannelHandle(liveDetails?.channelHandle) ||
    liveUrlIdentity.channelHandle ||
    normalizeChannelHandle(baseVideo.channelHandle) ||
    baseUrlIdentity.channelHandle;

  const channelUrl = buildCanonicalYouTubeChannelUrl({
    channelUrl: liveDetails?.channelUrl || baseVideo.channelUrl,
    channelHandle,
    channelId,
  });

  const verified =
    typeof liveDetails?.verified === 'boolean' ? liveDetails.verified : Boolean(baseVideo.verified);

  return {
    channelTitle,
    channelId,
    channelHandle,
    channelUrl,
    verified,
  };
}
