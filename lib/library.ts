import type {
  CustomPlaylist,
  DuplicateGroup,
  DuplicateReport,
  DurationFilter,
  LibrarySortOption,
  SmartCollection,
  Video,
  WatchedFilter,
  WatchProgressEntry,
} from '@/types';

/**
 * Parses YouTube duration strings like "4:12", "1:05:30", "LIVE", "Shorts" into seconds.
 * Returns -1 for live streams and 0 for unknown.
 */
export function parseDurationToSeconds(duration?: string): number {
  if (!duration) return 0;
  const trimmed = duration.trim().toUpperCase();
  if (trimmed === 'LIVE') return -1;
  if (trimmed === 'SHORTS') return 45;

  const parts = trimmed.split(':').map((p) => parseInt(p, 10));
  if (parts.some((n) => isNaN(n) || n < 0)) return 0;

  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 1) {
    return parts[0];
  }
  return 0;
}

export function isVideoLive(video: Video): boolean {
  return Boolean(
    video.isLive ||
      video.duration?.toUpperCase() === 'LIVE'
  );
}

export interface LibraryFilterOptions {
  query?: string;
  sortBy?: LibrarySortOption;
  durationFilter?: DurationFilter;
  categoryFilter?: string;
  watchedFilter?: WatchedFilter;
  historyIds?: Set<string>;
}

export function sortAndFilterVideos(
  videos: Video[],
  options: LibraryFilterOptions = {}
): Video[] {
  const {
    query = '',
    sortBy = 'recent',
    durationFilter = 'all',
    categoryFilter = 'all',
    watchedFilter = 'all',
    historyIds,
  } = options;

  const q = query.trim().toLowerCase();

  let result = videos.filter((v) => {
    if (!v) return false;

    if (q) {
      const inTitle = v.title.toLowerCase().includes(q);
      const inChannel = v.channelTitle.toLowerCase().includes(q);
      const inCategory = (v.category || '').toLowerCase().includes(q);
      const inTags = (v.tags || []).some((t) => t.toLowerCase().includes(q));
      if (!inTitle && !inChannel && !inCategory && !inTags) return false;
    }

    if (categoryFilter && categoryFilter !== 'all') {
      if ((v.category || '').toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }
    }

    if (durationFilter !== 'all') {
      const live = isVideoLive(v);
      const secs = parseDurationToSeconds(v.duration);
      if (durationFilter === 'live' && !live) return false;
      if (durationFilter === 'short' && (live || secs <= 0 || secs > 300)) return false;
      if (durationFilter === 'medium' && (live || secs <= 300 || secs > 1200)) return false;
      if (durationFilter === 'long' && (live || secs <= 1200)) return false;
    }

    if (watchedFilter !== 'all' && historyIds) {
      const isWatched = historyIds.has(v.id);
      if (watchedFilter === 'watched' && !isWatched) return false;
      if (watchedFilter === 'unwatched' && isWatched) return false;
    }

    return true;
  });

  if (sortBy === 'recent') {
    return result;
  }

  result = [...result];
  switch (sortBy) {
    case 'title-asc':
      result.sort((a, b) => a.title.localeCompare(b.title));
      break;
    case 'title-desc':
      result.sort((a, b) => b.title.localeCompare(a.title));
      break;
    case 'views-desc':
      result.sort((a, b) => (b.views || 0) - (a.views || 0));
      break;
    case 'duration-asc':
      result.sort((a, b) => parseDurationToSeconds(a.duration) - parseDurationToSeconds(b.duration));
      break;
    case 'duration-desc':
      result.sort((a, b) => parseDurationToSeconds(b.duration) - parseDurationToSeconds(a.duration));
      break;
    case 'channel-asc':
      result.sort((a, b) => a.channelTitle.localeCompare(b.channelTitle));
      break;
  }

  return result;
}

/**
 * Generates local Smart Collections derived strictly from real local metadata.
 */
export function computeSmartCollections(params: {
  savedVideosMap: Record<string, Video>;
  historyVideoIds: string[];
  likedVideoIds: string[];
  watchLaterIds: string[];
  watchProgressMap: Record<string, WatchProgressEntry>;
}): SmartCollection[] {
  const { savedVideosMap, historyVideoIds, likedVideoIds, watchLaterIds, watchProgressMap } = params;

  const uniqueSavedMap = new Map<string, Video>();
  const orderedIds = Array.from(new Set([...watchLaterIds, ...likedVideoIds, ...historyVideoIds]));
  for (const id of orderedIds) {
    const vid = savedVideosMap[id];
    if (vid && !uniqueSavedMap.has(vid.id)) {
      uniqueSavedMap.set(vid.id, vid);
    }
  }
  const allLocalVideos = Array.from(uniqueSavedMap.values());
  if (allLocalVideos.length === 0) return [];

  const collections: SmartCollection[] = [];

  // 1. In-Progress / Unfinished Videos (between 5% and 90% watched)
  const unfinished = Object.values(watchProgressMap || {})
    .filter((p) => p.duration > 30 && p.currentTime / p.duration >= 0.05 && p.currentTime / p.duration <= 0.9)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((p) => savedVideosMap[p.videoId])
    .filter((v): v is Video => Boolean(v));

  if (unfinished.length > 0) {
    collections.push({
      id: 'smart-unfinished',
      title: 'Continue Watching',
      subtitle: 'Partially watched videos with saved resume points',
      icon: 'history',
      videos: unfinished,
    });
  }

  // 2. Quick Watches (< 5 minutes)
  const quickWatches = allLocalVideos.filter((v) => {
    const secs = parseDurationToSeconds(v.duration);
    return !isVideoLive(v) && secs > 0 && secs <= 300;
  });
  if (quickWatches.length > 0) {
    collections.push({
      id: 'smart-quick',
      title: 'Quick Watches (Under 5 min)',
      subtitle: 'Short saved and watched videos for a fast break',
      icon: 'clock',
      videos: quickWatches,
    });
  }

  // 3. Long-Form Deep Dives (> 20 minutes)
  const deepDives = allLocalVideos.filter((v) => {
    const secs = parseDurationToSeconds(v.duration);
    return !isVideoLive(v) && secs > 1200;
  });
  if (deepDives.length > 0) {
    collections.push({
      id: 'smart-long',
      title: 'Deep Dives (20+ min)',
      subtitle: 'Long-form tutorials, podcasts, and documentaries in your library',
      icon: 'sparkles',
      videos: deepDives,
    });
  }

  // 4. Unwatched Watch Later
  const historySet = new Set(historyVideoIds);
  const unwatchedLater = watchLaterIds
    .filter((id) => !historySet.has(id))
    .map((id) => savedVideosMap[id])
    .filter((v): v is Video => Boolean(v));
  if (unwatchedLater.length > 0) {
    collections.push({
      id: 'smart-unwatched-later',
      title: 'Unwatched Queue',
      subtitle: 'Saved in Watch Later and not yet watched',
      icon: 'bookmark',
      videos: unwatchedLater,
    });
  }

  // 5. Live & Replays
  const liveAndReplays = allLocalVideos.filter(
    (v) => isVideoLive(v) || v.category === 'Live Replay' || (v.tags || []).some((t) => t.toLowerCase() === 'replay')
  );
  if (liveAndReplays.length > 0) {
    collections.push({
      id: 'smart-live',
      title: 'Live & Replays',
      subtitle: 'Livestreams and broadcast replays in your library',
      icon: 'radio',
      videos: liveAndReplays,
    });
  }

  // 6. Top Creator Collection (creator with >= 2 videos in local library)
  const channelGroups = new Map<string, Video[]>();
  for (const v of allLocalVideos) {
    const key = v.channelTitle.trim();
    if (!key) continue;
    const arr = channelGroups.get(key) || [];
    arr.push(v);
    channelGroups.set(key, arr);
  }
  const topChannel = Array.from(channelGroups.entries())
    .filter(([, vids]) => vids.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)[0];

  if (topChannel) {
    collections.push({
      id: `smart-creator-${topChannel[0].toLowerCase().replace(/\s+/g, '-')}`,
      title: `More from ${topChannel[0]}`,
      subtitle: `${topChannel[1].length} videos in your local library`,
      icon: 'tv',
      videos: topChannel[1],
    });
  }

  return collections;
}

export function extractYoutubeKey(videoId: string, savedVideosMap: Record<string, Video>): string {
  const vid = savedVideosMap[videoId];
  if (vid?.youtubeId) return vid.youtubeId.trim();
  if (videoId.startsWith('yt-')) return videoId.slice(3);
  return videoId;
}

/**
 * Detects duplicate video entries both within individual lists (same ID or same YouTube ID)
 * and across custom playlists / Watch Later.
 */
export function detectDuplicates(params: {
  historyVideoIds: string[];
  watchLaterIds: string[];
  likedVideoIds: string[];
  playlists: CustomPlaylist[];
  savedVideosMap: Record<string, Video>;
}): DuplicateReport {
  const { historyVideoIds, watchLaterIds, likedVideoIds, playlists, savedVideosMap } = params;

  const lists: { id: string; name: string; ids: string[] }[] = [
    { id: 'watchLater', name: 'Watch Later', ids: watchLaterIds },
    { id: 'liked', name: 'Liked Videos', ids: likedVideoIds },
    { id: 'history', name: 'Watch History', ids: historyVideoIds },
    ...playlists.map((pl) => ({ id: pl.id, name: `Playlist: ${pl.title}`, ids: pl.videoIds })),
  ];

  // Track per youtubeId: all list occurrences
  const ytMap = new Map<
    string,
    {
      title: string;
      thumbnailUrl: string;
      perList: Map<string, { listId: string; listName: string; videoId: string; count: number }>;
    }
  >();

  for (const list of lists) {
    for (const vidId of list.ids) {
      const ytKey = extractYoutubeKey(vidId, savedVideosMap);
      const vidObj = savedVideosMap[vidId];
      if (!ytMap.has(ytKey)) {
        ytMap.set(ytKey, {
          title: vidObj?.title || `Video (${ytKey})`,
          thumbnailUrl: vidObj?.thumbnailUrl || `https://i.ytimg.com/vi/${ytKey}/hqdefault.jpg`,
          perList: new Map(),
        });
      }
      const entry = ytMap.get(ytKey)!;
      const existingListRec = entry.perList.get(list.id);
      if (existingListRec) {
        existingListRec.count += 1;
      } else {
        entry.perList.set(list.id, {
          listId: list.id,
          listName: list.name,
          videoId: vidId,
          count: 1,
        });
      }
    }
  }

  const groups: DuplicateGroup[] = [];
  let totalDuplicates = 0;

  for (const [youtubeId, data] of ytMap.entries()) {
    const occurrences = Array.from(data.perList.values());
    const intraListDupes = occurrences.reduce((acc, o) => acc + Math.max(0, o.count - 1), 0);
    const playlistOccurrences = occurrences.filter(
      (o) => o.listId === 'watchLater' || o.listId.startsWith('pl-')
    );
    const crossPlaylistDupes = playlistOccurrences.length > 1 ? playlistOccurrences.length - 1 : 0;

    if (intraListDupes > 0 || crossPlaylistDupes > 0) {
      totalDuplicates += intraListDupes + crossPlaylistDupes;
      groups.push({
        youtubeId,
        title: data.title,
        thumbnailUrl: data.thumbnailUrl,
        occurrences,
      });
    }
  }

  return {
    totalDuplicates,
    groups,
  };
}

/**
 * Removes duplicate entries from a list of video IDs using canonical YouTube IDs,
 * preserving first-seen order.
 */
export function deduplicateListByYoutubeId(
  ids: string[],
  savedVideosMap: Record<string, Video>
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    const ytKey = extractYoutubeKey(id, savedVideosMap);
    if (!seen.has(ytKey)) {
      seen.add(ytKey);
      result.push(id);
    }
  }
  return result;
}
