import type { Video } from '@/types';

export interface ContentFilterSettings {
  enabled: boolean;
  blockedKeywords: string[];
  blockedChannelIds: string[];
  hideShortsFromHome: boolean;
}

export const CONTENT_FILTER_STORAGE_KEY = 'nexttube_content_filter';

export const DEFAULT_CONTENT_FILTER_SETTINGS: ContentFilterSettings = {
  enabled: true,
  blockedKeywords: [],
  blockedChannelIds: [],
  hideShortsFromHome: false,
};

export function normalizeKeyword(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 64);
}

export function normalizeContentFilterSettings(raw: unknown): ContentFilterSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return DEFAULT_CONTENT_FILTER_SETTINGS;
  }
  const obj = raw as Record<string, unknown>;
  const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : true;
  const hideShortsFromHome =
    typeof obj.hideShortsFromHome === 'boolean' ? obj.hideShortsFromHome : false;

  const rawKeywords = Array.isArray(obj.blockedKeywords) ? obj.blockedKeywords : [];
  const keywordSeen = new Set<string>();
  const blockedKeywords: string[] = [];
  for (const item of rawKeywords) {
    if (typeof item !== 'string') continue;
    const clean = normalizeKeyword(item);
    const lower = clean.toLowerCase();
    if (clean && !keywordSeen.has(lower)) {
      keywordSeen.add(lower);
      blockedKeywords.push(clean);
    }
    if (blockedKeywords.length >= 100) break;
  }

  const rawChannels = Array.isArray(obj.blockedChannelIds) ? obj.blockedChannelIds : [];
  const blockedChannelIds = Array.from(
    new Set(
      rawChannels
        .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
        .map((c) => c.trim().slice(0, 80))
    )
  ).slice(0, 100);

  return {
    enabled,
    blockedKeywords,
    blockedChannelIds,
    hideShortsFromHome,
  };
}

export function shouldHideVideo(video: Video, settings: ContentFilterSettings): boolean {
  if (!settings.enabled) return false;

  if (
    settings.blockedChannelIds.length > 0 &&
    (settings.blockedChannelIds.includes(video.channelId) ||
      settings.blockedChannelIds.some(
        (c) => c.toLowerCase() === (video.channelTitle || '').toLowerCase()
      ))
  ) {
    return true;
  }

  if (settings.blockedKeywords.length > 0) {
    const haystack = [
      video.title || '',
      video.channelTitle || '',
      ...(Array.isArray(video.tags) ? video.tags : []),
    ]
      .join(' ')
      .toLowerCase();

    for (const kw of settings.blockedKeywords) {
      if (kw && haystack.includes(kw.toLowerCase())) {
        return true;
      }
    }
  }

  return false;
}

export function filterBlockedVideos(
  videos: Video[],
  settings: ContentFilterSettings
): { visible: Video[]; hiddenCount: number } {
  if (
    !settings.enabled ||
    (settings.blockedKeywords.length === 0 && settings.blockedChannelIds.length === 0)
  ) {
    return { visible: videos, hiddenCount: 0 };
  }
  const visible: Video[] = [];
  let hiddenCount = 0;
  for (const v of videos) {
    if (shouldHideVideo(v, settings)) {
      hiddenCount += 1;
    } else {
      visible.push(v);
    }
  }
  return { visible, hiddenCount };
}
