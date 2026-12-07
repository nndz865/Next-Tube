import {
  AppSettings,
  DeArrowSettings,
  LocalProfile,
  Playlist,
  SponsorBlockSettings,
  Video,
} from '@/types';
import { DEFAULT_SPONSORBLOCK_SETTINGS } from '@/lib/sponsorblock';
import { DEFAULT_DEARROW_SETTINGS } from '@/lib/dearrow';

export interface NextTubeExportPayload {
  schemaVersion: number;
  exportedAt: string;
  profile?: LocalProfile | null;
  profiles?: LocalProfile[];
  settings?: Partial<AppSettings>;
  sponsorBlock?: Partial<SponsorBlockSettings>;
  deArrow?: Partial<DeArrowSettings>;
  subscribedChannelIds?: string[];
  likedVideoIds?: string[];
  watchLaterIds?: string[];
  historyVideoIds?: string[];
  playlists?: Playlist[];
  savedVideosMap?: Record<string, Video>;
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,120}$/;

function sanitizeStringArray(arr: unknown, max = 500): string[] {
  if (!Array.isArray(arr)) return [];
  const out: string[] = [];
  for (const item of arr) {
    if (typeof item === 'string' && item.trim().length > 0 && item.length <= 200) {
      out.push(item.trim());
    }
    if (out.length >= max) break;
  }
  return Array.from(new Set(out));
}

export function sanitizeImageUrl(url: unknown, fallback = ''): string {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  // Allow relative local assets and safe https URLs only (prevent javascript: / data:text/html)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export function sanitizeExternalUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function validateProfile(raw: unknown): LocalProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 60) : '';
  if (!name) return null;
  const id =
    typeof obj.id === 'string' && SAFE_ID_REGEX.test(obj.id)
      ? obj.id
      : `profile-${Date.now()}`;
  const handleRaw = typeof obj.handle === 'string' ? obj.handle.trim().slice(0, 40) : '';
  const handle = handleRaw
    ? handleRaw.startsWith('@')
      ? handleRaw
      : `@${handleRaw}`
    : `@${name.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'user'}`;

  return {
    id,
    name,
    email: typeof obj.email === 'string' ? obj.email.trim().slice(0, 100) : '',
    avatar: sanitizeImageUrl(obj.avatar, '/friends/saddam.jpg'),
    handle,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
  };
}

export function validatePlaylists(raw: unknown): Playlist[] {
  if (!Array.isArray(raw)) return [];
  const valid: Playlist[] = [];
  for (const item of raw.slice(0, 100)) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    const title = typeof p.title === 'string' ? p.title.trim().slice(0, 100) : '';
    const id = typeof p.id === 'string' && SAFE_ID_REGEX.test(p.id) ? p.id : `pl-${Date.now()}-${valid.length}`;
    if (!title) continue;
    const videoIds = sanitizeStringArray(p.videoIds, 500);
    valid.push({
      id,
      title,
      description: typeof p.description === 'string' ? p.description.trim().slice(0, 300) : undefined,
      thumbnailUrl: sanitizeImageUrl(p.thumbnailUrl, ''),
      videoCount: videoIds.length,
      videoIds,
      channelTitle: typeof p.channelTitle === 'string' ? p.channelTitle.slice(0, 80) : 'Local Library',
      updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : new Date().toISOString(),
    });
  }
  return valid;
}

export function validateImportPayload(jsonText: string): {
  ok: true;
  data: NextTubeExportPayload;
} | {
  ok: false;
  error: string;
} {
  if (!jsonText || jsonText.length > 5 * 1024 * 1024) {
    return { ok: false, error: 'File is empty or exceeds the 5 MB safety limit.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;

  // Validate SponsorBlock
  let sponsorBlock: Partial<SponsorBlockSettings> | undefined;
  if (obj.sponsorBlock && typeof obj.sponsorBlock === 'object') {
    const sb = obj.sponsorBlock as Record<string, unknown>;
    const cats = (sb.categories && typeof sb.categories === 'object'
      ? sb.categories
      : {}) as Record<string, unknown>;
    sponsorBlock = {
      enabled: typeof sb.enabled === 'boolean' ? sb.enabled : DEFAULT_SPONSORBLOCK_SETTINGS.enabled,
      showSkipNotice:
        typeof sb.showSkipNotice === 'boolean'
          ? sb.showSkipNotice
          : DEFAULT_SPONSORBLOCK_SETTINGS.showSkipNotice,
      autoSkip:
        typeof sb.autoSkip === 'boolean' ? sb.autoSkip : DEFAULT_SPONSORBLOCK_SETTINGS.autoSkip,
      categories: {
        sponsor: typeof cats.sponsor === 'boolean' ? cats.sponsor : DEFAULT_SPONSORBLOCK_SETTINGS.categories.sponsor,
        intro: typeof cats.intro === 'boolean' ? cats.intro : DEFAULT_SPONSORBLOCK_SETTINGS.categories.intro,
        outro: typeof cats.outro === 'boolean' ? cats.outro : DEFAULT_SPONSORBLOCK_SETTINGS.categories.outro,
        selfpromo: typeof cats.selfpromo === 'boolean' ? cats.selfpromo : DEFAULT_SPONSORBLOCK_SETTINGS.categories.selfpromo,
        interaction: typeof cats.interaction === 'boolean' ? cats.interaction : DEFAULT_SPONSORBLOCK_SETTINGS.categories.interaction,
        music_offtopic: typeof cats.music_offtopic === 'boolean' ? cats.music_offtopic : DEFAULT_SPONSORBLOCK_SETTINGS.categories.music_offtopic,
        preview: typeof cats.preview === 'boolean' ? cats.preview : DEFAULT_SPONSORBLOCK_SETTINGS.categories.preview,
        filler: typeof cats.filler === 'boolean' ? cats.filler : DEFAULT_SPONSORBLOCK_SETTINGS.categories.filler,
      },
    };
  }

  // Validate DeArrow
  let deArrow: Partial<DeArrowSettings> | undefined;
  if (obj.deArrow && typeof obj.deArrow === 'object') {
    const da = obj.deArrow as Record<string, unknown>;
    deArrow = {
      enabled: typeof da.enabled === 'boolean' ? da.enabled : DEFAULT_DEARROW_SETTINGS.enabled,
      alternativeTitles:
        typeof da.alternativeTitles === 'boolean'
          ? da.alternativeTitles
          : DEFAULT_DEARROW_SETTINGS.alternativeTitles,
      alternativeThumbnails:
        typeof da.alternativeThumbnails === 'boolean'
          ? da.alternativeThumbnails
          : DEFAULT_DEARROW_SETTINGS.alternativeThumbnails,
    };
  }

  // Validate savedVideosMap safely
  const savedVideosMap: Record<string, Video> = {};
  if (obj.savedVideosMap && typeof obj.savedVideosMap === 'object' && !Array.isArray(obj.savedVideosMap)) {
    const entries = Object.entries(obj.savedVideosMap as Record<string, unknown>).slice(0, 500);
    for (const [k, val] of entries) {
      if (!val || typeof val !== 'object') continue;
      const v = val as Record<string, unknown>;
      if (typeof v.id !== 'string' || typeof v.youtubeId !== 'string' || typeof v.title !== 'string') continue;
      savedVideosMap[k] = {
        id: v.id.slice(0, 80),
        youtubeId: v.youtubeId.slice(0, 32),
        title: v.title.slice(0, 200),
        description: typeof v.description === 'string' ? v.description.slice(0, 2000) : '',
        channelTitle: typeof v.channelTitle === 'string' ? v.channelTitle.slice(0, 120) : 'Creator',
        channelId: typeof v.channelId === 'string' ? v.channelId.slice(0, 80) : '',
        channelAvatar: sanitizeImageUrl(v.channelAvatar, ''),
        subscriberCount: typeof v.subscriberCount === 'string' ? v.subscriberCount.slice(0, 40) : '',
        verified: Boolean(v.verified),
        thumbnailUrl: sanitizeImageUrl(v.thumbnailUrl, `https://i.ytimg.com/vi/${encodeURIComponent(v.youtubeId)}/hqdefault.jpg`),
        views: typeof v.views === 'number' && Number.isFinite(v.views) ? Math.max(0, v.views) : 0,
        likes: typeof v.likes === 'number' && Number.isFinite(v.likes) ? Math.max(0, v.likes) : 0,
        dislikes: 0,
        uploadedAt: typeof v.uploadedAt === 'string' ? v.uploadedAt.slice(0, 60) : '',
        duration: typeof v.duration === 'string' ? v.duration.slice(0, 20) : '',
        category: typeof v.category === 'string' ? v.category.slice(0, 50) : 'YouTube',
        tags: sanitizeStringArray(v.tags, 20),
        commentsCount: typeof v.commentsCount === 'number' && Number.isFinite(v.commentsCount) ? Math.max(0, v.commentsCount) : 0,
        isLive: Boolean(v.isLive),
      };
    }
  }

  const profile = validateProfile(obj.profile);
  const profiles = Array.isArray(obj.profiles)
    ? obj.profiles.map(validateProfile).filter((p): p is LocalProfile => Boolean(p)).slice(0, 10)
    : undefined;

  return {
    ok: true,
    data: {
      schemaVersion: typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 2,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      profile,
      profiles,
      settings: obj.settings && typeof obj.settings === 'object' ? (obj.settings as Partial<AppSettings>) : undefined,
      sponsorBlock,
      deArrow,
      subscribedChannelIds: sanitizeStringArray(obj.subscribedChannelIds, 500),
      likedVideoIds: sanitizeStringArray(obj.likedVideoIds, 1000),
      watchLaterIds: sanitizeStringArray(obj.watchLaterIds, 1000),
      historyVideoIds: sanitizeStringArray(obj.historyVideoIds, 1000),
      playlists: validatePlaylists(obj.playlists),
      savedVideosMap,
    },
  };
}
