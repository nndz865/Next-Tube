import type { CustomPlaylist, Video, WatchProgressEntry } from '@/types';
import { parseDurationToSeconds } from '@/lib/library';

export interface ChannelWatchStat {
  channelId: string;
  channelTitle: string;
  videosWatched: number;
  estimatedSeconds: number;
}

export interface CategoryWatchStat {
  category: string;
  count: number;
  percentage: number;
}

export interface LocalWatchInsights {
  totalVideosWatched: number;
  completedVideosCount: number;
  completionRatePct: number;
  totalEstimatedSeconds: number;
  totalLiked: number;
  totalWatchLater: number;
  totalSubscriptions: number;
  totalPlaylists: number;
  topChannels: ChannelWatchStat[];
  topCategories: CategoryWatchStat[];
}

export function formatWatchHours(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hrs > 0) {
    return `${hrs}j ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m`;
  }
  return `${safe}d`;
}

export function formatWatchHoursEn(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m`;
  }
  return `${safe}s`;
}

export function computeLocalWatchInsights(params: {
  historyVideoIds: string[];
  likedVideoIds: string[];
  watchLaterIds: string[];
  subscribedChannelIds: string[];
  playlists: CustomPlaylist[];
  savedVideosMap: Record<string, Video>;
  watchProgressMap: Record<string, WatchProgressEntry>;
}): LocalWatchInsights {
  const {
    historyVideoIds,
    likedVideoIds,
    watchLaterIds,
    subscribedChannelIds,
    playlists,
    savedVideosMap,
    watchProgressMap,
  } = params;

  const uniqueHistory = Array.from(new Set(historyVideoIds));
  const channelMap = new Map<string, ChannelWatchStat>();
  const categoryMap = new Map<string, number>();

  let totalEstimatedSeconds = 0;
  let completedVideosCount = 0;
  let categorizedCount = 0;

  for (const id of uniqueHistory) {
    const video = savedVideosMap[id];
    const progress = watchProgressMap[id];

    let watchedSec = 0;
    let durationSec = 0;

    if (progress && Number.isFinite(progress.currentTime) && progress.currentTime > 0) {
      watchedSec = Math.floor(progress.currentTime);
      durationSec = Number.isFinite(progress.duration) ? Math.floor(progress.duration) : 0;
    } else if (video?.duration) {
      const parsed = parseDurationToSeconds(video.duration);
      if (parsed > 0) {
        durationSec = parsed;
        // Conservative estimate when opened without recorded progress
        watchedSec = Math.min(parsed, Math.max(60, Math.floor(parsed * 0.5)));
      }
    }

    totalEstimatedSeconds += watchedSec;

    if (durationSec > 0 && watchedSec / durationSec >= 0.8) {
      completedVideosCount += 1;
    }

    if (video) {
      const chKey = video.channelId || video.channelTitle || 'unknown';
      const chTitle = video.channelTitle || 'YouTube Creator';
      const existing = channelMap.get(chKey);
      if (existing) {
        existing.videosWatched += 1;
        existing.estimatedSeconds += watchedSec;
      } else {
        channelMap.set(chKey, {
          channelId: chKey,
          channelTitle: chTitle,
          videosWatched: 1,
          estimatedSeconds: watchedSec,
        });
      }

      const cat = (video.category || '').trim();
      if (cat && cat.toLowerCase() !== 'youtube') {
        categorizedCount += 1;
        categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);
      }
    }
  }

  const topChannels = Array.from(channelMap.values())
    .sort((a, b) => {
      if (b.videosWatched !== a.videosWatched) return b.videosWatched - a.videosWatched;
      return b.estimatedSeconds - a.estimatedSeconds;
    })
    .slice(0, 5);

  const topCategories: CategoryWatchStat[] = Array.from(categoryMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, count]) => ({
      category,
      count,
      percentage: categorizedCount > 0 ? Math.round((count / categorizedCount) * 100) : 0,
    }));

  const completionRatePct =
    uniqueHistory.length > 0
      ? Math.round((completedVideosCount / uniqueHistory.length) * 100)
      : 0;

  return {
    totalVideosWatched: uniqueHistory.length,
    completedVideosCount,
    completionRatePct,
    totalEstimatedSeconds,
    totalLiked: likedVideoIds.length,
    totalWatchLater: watchLaterIds.length,
    totalSubscriptions: subscribedChannelIds.length,
    totalPlaylists: playlists.length,
    topChannels,
    topCategories,
  };
}
