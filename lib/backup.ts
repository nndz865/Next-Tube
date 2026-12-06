import type {
  Channel,
  CustomPlaylist,
  DeArrowSettings,
  PersonalizationSettings,
  PlaybackPreferences,
  PlaylistFolder,
  SearchHistoryEntry,
  SponsorBlockSettings,
  Video,
  WatchProgressEntry,
} from '@/types';
import { DEFAULT_SPONSORBLOCK_SETTINGS } from './sponsorblock';
import { DEFAULT_DEARROW_SETTINGS } from './dearrow';
import {
  normalizePersonalizationSettings,
  normalizePlaybackPreferences,
} from './preferences';

export const BACKUP_SCHEMA_VERSION = 2;
export const MAX_BACKUP_FILE_BYTES = 10 * 1024 * 1024; // 10 MB safety cap

export interface BackupPayloadV2 {
  app: 'NextTube';
  schemaVersion: 2;
  version: string;
  exportedAt: string;
  data: {
    subscribedChannelIds: string[];
    channels: Channel[];
    likedVideoIds: string[];
    dislikedVideoIds: string[];
    watchLaterIds: string[];
    historyVideoIds: string[];
    searchHistoryEntries: SearchHistoryEntry[];
    savedVideosMap: Record<string, Video>;
    playlists: CustomPlaylist[];
    playlistFolders: PlaylistFolder[];
    watchProgressMap: Record<string, WatchProgressEntry>;
    isDarkMode: boolean;
    sponsorBlock: SponsorBlockSettings;
    deArrow: DeArrowSettings;
    personalization: PersonalizationSettings;
    playback: PlaybackPreferences;
  };
}

export interface BackupSummary {
  schemaVersion: number;
  exportedAt: string;
  subscriptionsCount: number;
  playlistsCount: number;
  foldersCount: number;
  watchLaterCount: number;
  likedCount: number;
  historyCount: number;
  searchHistoryCount: number;
  savedVideosCount: number;
  hasSettings: boolean;
}

export type BackupValidationResult =
  | {
      ok: true;
      data: Partial<BackupPayloadV2['data']>;
      summary: BackupSummary;
    }
  | {
      ok: false;
      error: string;
      details?: string[];
    };

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function sanitizeStringArray(val: unknown, maxLen = 5000): string[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0 && trimmed.length <= 300 && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
        if (out.length >= maxLen) break;
      }
    }
  }
  return out;
}

function sanitizeVideo(raw: unknown): Video | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.title !== 'string' || !raw.title.trim()) return null;

  const youtubeId =
    typeof raw.youtubeId === 'string' && raw.youtubeId.trim()
      ? raw.youtubeId.trim()
      : raw.id.replace(/^yt-/, '');

  return {
    id: raw.id.trim().slice(0, 128),
    youtubeId: youtubeId.slice(0, 64),
    title: raw.title.trim().slice(0, 300),
    description: typeof raw.description === 'string' ? raw.description.slice(0, 5000) : '',
    channelTitle: typeof raw.channelTitle === 'string' && raw.channelTitle.trim() ? raw.channelTitle.trim().slice(0, 200) : 'YouTube Creator',
    channelId: typeof raw.channelId === 'string' && raw.channelId.trim() ? raw.channelId.trim().slice(0, 128) : `c-${youtubeId}`,
    channelAvatar: typeof raw.channelAvatar === 'string' ? raw.channelAvatar.slice(0, 500) : '',
    subscriberCount: typeof raw.subscriberCount === 'string' ? raw.subscriberCount.slice(0, 64) : '',
    verified: Boolean(raw.verified),
    thumbnailUrl:
      typeof raw.thumbnailUrl === 'string' && raw.thumbnailUrl.trim()
        ? raw.thumbnailUrl.trim().slice(0, 500)
        : `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
    views: typeof raw.views === 'number' && Number.isFinite(raw.views) && raw.views >= 0 ? raw.views : 0,
    likes: typeof raw.likes === 'number' && Number.isFinite(raw.likes) && raw.likes >= 0 ? raw.likes : 0,
    dislikes: typeof raw.dislikes === 'number' && Number.isFinite(raw.dislikes) && raw.dislikes >= 0 ? raw.dislikes : 0,
    uploadedAt: typeof raw.uploadedAt === 'string' ? raw.uploadedAt.slice(0, 100) : 'Recently',
    duration: typeof raw.duration === 'string' ? raw.duration.slice(0, 32) : '0:00',
    category: typeof raw.category === 'string' ? raw.category.slice(0, 80) : 'YouTube',
    tags: sanitizeStringArray(raw.tags, 30),
    commentsCount:
      typeof raw.commentsCount === 'number' && Number.isFinite(raw.commentsCount) && raw.commentsCount >= 0
        ? raw.commentsCount
        : 0,
    isLive: Boolean(raw.isLive),
  };
}

function sanitizePlaylist(raw: unknown): CustomPlaylist | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.title !== 'string' || !raw.title.trim()) return null;

  const now = Date.now();
  return {
    id: raw.id.trim().slice(0, 100),
    title: raw.title.trim().slice(0, 120),
    description: typeof raw.description === 'string' ? raw.description.slice(0, 500) : undefined,
    folderId: typeof raw.folderId === 'string' && raw.folderId.trim() ? raw.folderId.trim().slice(0, 100) : null,
    videoIds: sanitizeStringArray(raw.videoIds, 2000),
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
  };
}

function sanitizeFolder(raw: unknown): PlaylistFolder | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null;

  const now = Date.now();
  return {
    id: raw.id.trim().slice(0, 100),
    name: raw.name.trim().slice(0, 80),
    color: typeof raw.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(raw.color) ? raw.color : '#3b82f6',
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now,
  };
}

function sanitizeChannel(raw: unknown): Channel | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.title !== 'string' || !raw.title.trim()) return null;
  return {
    id: raw.id.trim().slice(0, 128),
    title: raw.title.trim().slice(0, 200),
    avatar: typeof raw.avatar === 'string' ? raw.avatar.slice(0, 500) : '',
    banner: typeof raw.banner === 'string' ? raw.banner.slice(0, 500) : undefined,
    handle: typeof raw.handle === 'string' ? raw.handle.slice(0, 120) : undefined,
    subscribers: typeof raw.subscribers === 'string' ? raw.subscribers.slice(0, 64) : '',
    verified: Boolean(raw.verified),
    isSubscribed: Boolean(raw.isSubscribed),
    videosCount: typeof raw.videosCount === 'number' && Number.isFinite(raw.videosCount) ? raw.videosCount : 0,
    description: typeof raw.description === 'string' ? raw.description.slice(0, 2000) : '',
    joinedDate: typeof raw.joinedDate === 'string' ? raw.joinedDate.slice(0, 100) : undefined,
    viewsCount: typeof raw.viewsCount === 'string' ? raw.viewsCount.slice(0, 100) : undefined,
  };
}

export function createBackupPayload(data: BackupPayloadV2['data'], appVersion = '2.6.0'): BackupPayloadV2 {
  return {
    app: 'NextTube',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    version: appVersion,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function validateAndParseBackup(rawJson: string): BackupValidationResult {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    return { ok: false, error: 'Backup file is empty.' };
  }

  if (rawJson.length > MAX_BACKUP_FILE_BYTES) {
    return { ok: false, error: 'Backup file exceeds the 10 MB size limit.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please select a valid NextTube backup file.' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  // Detect Legacy V1 backup format (from NextTube V2.5.0)
  const isV2 = parsed.schemaVersion === 2 && isPlainObject(parsed.data);
  const isLegacyV1 =
    !isV2 &&
    (isPlainObject(parsed.sponsorBlock) || isPlainObject(parsed.deArrow)) &&
    typeof parsed.exportedAt === 'string';

  if (!isV2 && !isLegacyV1) {
    return {
      ok: false,
      error: 'Unrecognized backup format. Expected a NextTube backup JSON file.',
      details: ['Missing valid schemaVersion (2) and data object, or legacy NextTube settings fields.'],
    };
  }

  const source = isV2 ? (parsed.data as Record<string, unknown>) : parsed;
  const validated: Partial<BackupPayloadV2['data']> = {};

  if (Array.isArray(source.subscribedChannelIds)) {
    validated.subscribedChannelIds = sanitizeStringArray(source.subscribedChannelIds, 2000);
  }
  if (Array.isArray(source.likedVideoIds)) {
    validated.likedVideoIds = sanitizeStringArray(source.likedVideoIds, 5000);
  }
  if (Array.isArray(source.dislikedVideoIds)) {
    validated.dislikedVideoIds = sanitizeStringArray(source.dislikedVideoIds, 5000);
  }
  if (Array.isArray(source.watchLaterIds)) {
    validated.watchLaterIds = sanitizeStringArray(source.watchLaterIds, 5000);
  }
  if (Array.isArray(source.historyVideoIds)) {
    validated.historyVideoIds = sanitizeStringArray(source.historyVideoIds, 5000);
  }

  if (Array.isArray(source.channels)) {
    validated.channels = source.channels
      .map(sanitizeChannel)
      .filter((c): c is Channel => Boolean(c));
  }

  if (Array.isArray(source.playlistFolders)) {
    validated.playlistFolders = source.playlistFolders
      .map(sanitizeFolder)
      .filter((f): f is PlaylistFolder => Boolean(f));
  }

  const validFolderIds = new Set((validated.playlistFolders || []).map((f) => f.id));

  if (Array.isArray(source.playlists)) {
    validated.playlists = source.playlists
      .map(sanitizePlaylist)
      .filter((p): p is CustomPlaylist => Boolean(p))
      .map((p) => ({
        ...p,
        folderId: p.folderId && validFolderIds.has(p.folderId) ? p.folderId : null,
      }));
  }

  if (Array.isArray(source.searchHistoryEntries)) {
    const entries: SearchHistoryEntry[] = [];
    const seenQ = new Set<string>();
    for (const item of source.searchHistoryEntries) {
      if (isPlainObject(item) && typeof item.query === 'string' && item.query.trim()) {
        const q = item.query.trim().slice(0, 200);
        const key = q.toLowerCase();
        if (!seenQ.has(key)) {
          seenQ.add(key);
          entries.push({
            query: q,
            searchedAt: typeof item.searchedAt === 'number' && Number.isFinite(item.searchedAt) ? item.searchedAt : Date.now(),
            count: typeof item.count === 'number' && item.count > 0 ? Math.floor(item.count) : 1,
            pinned: Boolean(item.pinned),
          });
        }
      }
    }
    validated.searchHistoryEntries = entries.slice(0, 100);
  } else if (Array.isArray(source.searchHistory)) {
    const clean = sanitizeStringArray(source.searchHistory, 100);
    validated.searchHistoryEntries = clean.map((q, idx) => ({
      query: q,
      searchedAt: Date.now() - idx * 1000,
      count: 1,
      pinned: false,
    }));
  }

  if (isPlainObject(source.savedVideosMap)) {
    const cleanMap: Record<string, Video> = {};
    let count = 0;
    for (const [key, val] of Object.entries(source.savedVideosMap)) {
      if (DANGEROUS_KEYS.has(key)) continue;
      const cleanVid = sanitizeVideo(val);
      if (cleanVid) {
        cleanMap[key] = cleanVid;
        count += 1;
        if (count >= 5000) break;
      }
    }
    validated.savedVideosMap = cleanMap;
  }

  if (isPlainObject(source.watchProgressMap)) {
    const cleanProgress: Record<string, WatchProgressEntry> = {};
    for (const [key, val] of Object.entries(source.watchProgressMap)) {
      if (DANGEROUS_KEYS.has(key) || !isPlainObject(val)) continue;
      if (
        typeof val.currentTime === 'number' &&
        Number.isFinite(val.currentTime) &&
        val.currentTime >= 0 &&
        typeof val.duration === 'number' &&
        Number.isFinite(val.duration) &&
        val.duration >= 0
      ) {
        cleanProgress[key] = {
          videoId: typeof val.videoId === 'string' ? val.videoId : key,
          currentTime: val.currentTime,
          duration: val.duration,
          updatedAt: typeof val.updatedAt === 'number' && Number.isFinite(val.updatedAt) ? val.updatedAt : Date.now(),
        };
      }
    }
    validated.watchProgressMap = cleanProgress;
  }

  if (typeof source.isDarkMode === 'boolean') {
    validated.isDarkMode = source.isDarkMode;
  }

  if (isPlainObject(source.sponsorBlock)) {
    const sb = source.sponsorBlock;
    const rawCats = isPlainObject(sb.categories) ? sb.categories : {};
    validated.sponsorBlock = {
      enabled: typeof sb.enabled === 'boolean' ? sb.enabled : DEFAULT_SPONSORBLOCK_SETTINGS.enabled,
      showSkipNotice:
        typeof sb.showSkipNotice === 'boolean'
          ? sb.showSkipNotice
          : DEFAULT_SPONSORBLOCK_SETTINGS.showSkipNotice,
      autoSkip: typeof sb.autoSkip === 'boolean' ? sb.autoSkip : DEFAULT_SPONSORBLOCK_SETTINGS.autoSkip,
      categories: {
        sponsor: typeof rawCats.sponsor === 'boolean' ? rawCats.sponsor : DEFAULT_SPONSORBLOCK_SETTINGS.categories.sponsor,
        intro: typeof rawCats.intro === 'boolean' ? rawCats.intro : DEFAULT_SPONSORBLOCK_SETTINGS.categories.intro,
        outro: typeof rawCats.outro === 'boolean' ? rawCats.outro : DEFAULT_SPONSORBLOCK_SETTINGS.categories.outro,
        selfpromo:
          typeof rawCats.selfpromo === 'boolean' ? rawCats.selfpromo : DEFAULT_SPONSORBLOCK_SETTINGS.categories.selfpromo,
        interaction:
          typeof rawCats.interaction === 'boolean'
            ? rawCats.interaction
            : DEFAULT_SPONSORBLOCK_SETTINGS.categories.interaction,
        music_offtopic:
          typeof rawCats.music_offtopic === 'boolean'
            ? rawCats.music_offtopic
            : DEFAULT_SPONSORBLOCK_SETTINGS.categories.music_offtopic,
        preview: typeof rawCats.preview === 'boolean' ? rawCats.preview : DEFAULT_SPONSORBLOCK_SETTINGS.categories.preview,
        filler: typeof rawCats.filler === 'boolean' ? rawCats.filler : DEFAULT_SPONSORBLOCK_SETTINGS.categories.filler,
      },
    };
  }

  if (isPlainObject(source.deArrow)) {
    const da = source.deArrow;
    validated.deArrow = {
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

  if (isPlainObject(source.personalization)) {
    validated.personalization = normalizePersonalizationSettings(source.personalization);
  }

  if (isPlainObject(source.playback)) {
    validated.playback = normalizePlaybackPreferences(source.playback);
  }

  const summary: BackupSummary = {
    schemaVersion: isV2 ? 2 : 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : 'Unknown',
    subscriptionsCount: validated.subscribedChannelIds?.length || 0,
    playlistsCount: validated.playlists?.length || 0,
    foldersCount: validated.playlistFolders?.length || 0,
    watchLaterCount: validated.watchLaterIds?.length || 0,
    likedCount: validated.likedVideoIds?.length || 0,
    historyCount: validated.historyVideoIds?.length || 0,
    searchHistoryCount: validated.searchHistoryEntries?.length || 0,
    savedVideosCount: validated.savedVideosMap ? Object.keys(validated.savedVideosMap).length : 0,
    hasSettings: Boolean(
      validated.sponsorBlock ||
        validated.deArrow ||
        validated.personalization ||
        validated.playback ||
        typeof validated.isDarkMode === 'boolean'
    ),
  };

  return { ok: true, data: validated, summary };
}
