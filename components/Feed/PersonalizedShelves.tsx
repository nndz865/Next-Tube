'use client';

import React, { useMemo } from 'react';
import { Sparkles, History, Tv, Play, X, ChevronRight } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { computeLocalRecommendations } from '@/lib/recommendations';
import { SmoothThumbnail } from './SmoothThumbnail';
import { formatCompactViews } from '@/lib/youtube-views';
import { Video } from '@/types';

function formatSeconds(secs: number): string {
  if (!Number.isFinite(secs) || secs <= 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const ContinueWatchingShelf: React.FC = React.memo(() => {
  const { watchProgressMap, savedVideosMap, videos, playVideoById, clearWatchProgress } = useApp();

  const items = useMemo(() => {
    const byId = new Map<string, Video>();
    videos.forEach((v) => byId.set(v.id, v));
    Object.values(savedVideosMap).forEach((v) => byId.set(v.id, v));

    return Object.values(watchProgressMap)
      .filter((entry) => entry.currentTime >= 5 && (entry.duration <= 0 || entry.currentTime < entry.duration - 15))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 8)
      .map((entry) => {
        const video = byId.get(entry.videoId);
        return video ? { entry, video } : null;
      })
      .filter((x): x is { entry: typeof watchProgressMap[string]; video: Video } => Boolean(x));
  }, [watchProgressMap, savedVideosMap, videos]);

  if (items.length === 0) return null;

  return (
    <section
      id="home-continue-watching-shelf"
      aria-label="Continue Watching"
      className="w-full py-2 border-b border-[var(--border-default)] pb-5"
    >
      <div className="flex items-center justify-between mb-3 px-0.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center accent-soft-bg accent-text">
            <History className="w-4 h-4" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white tracking-tight">
            Continue Watching
          </h2>
          <span className="text-xs text-gray-500 dark:text-gray-400">({items.length})</span>
        </div>
      </div>

      <div className="flex gap-3.5 overflow-x-auto overscroll-x-contain pb-1 scrollbar-none snap-x scroll-smooth">
        {items.map(({ entry, video }) => {
          const pct =
            entry.duration > 0 ? Math.min(98, Math.max(4, (entry.currentTime / entry.duration) * 100)) : 20;

          return (
            <div
              key={`cw-${video.id}`}
              className="group relative w-60 sm:w-64 shrink-0 snap-start cursor-pointer active:scale-[0.985] transition-transform duration-150"
              onClick={() => playVideoById(video.id, video)}
            >
              <div className="relative aspect-video rounded-[var(--radius-card)] overflow-hidden bg-black border border-[var(--border-default)] mb-2">
                <SmoothThumbnail
                  src={video.thumbnailUrl}
                  alt={video.title}
                  youtubeId={video.youtubeId}
                  className="group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                  <div className="w-10 h-10 rounded-full bg-black/70 text-white flex items-center justify-center">
                    <Play className="w-4 h-4 ml-0.5 fill-white" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    clearWatchProgress(video.id);
                  }}
                  title="Remove from Continue Watching"
                  aria-label={`Remove ${video.title} from Continue Watching`}
                  className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/70 text-white/80 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
                <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-mono">
                  Resume {formatSeconds(entry.currentTime)}
                </div>
                {/* Progress bar */}
                <div className="absolute bottom-0 inset-x-0 h-1 bg-white/25">
                  <div
                    className="h-full"
                    style={{ width: `${pct}%`, backgroundColor: 'var(--accent)' }}
                  />
                </div>
              </div>
              <h3 className="text-xs font-semibold text-gray-900 dark:text-gray-100 line-clamp-2 leading-snug">
                {video.title}
              </h3>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                {video.channelTitle}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
});

ContinueWatchingShelf.displayName = 'ContinueWatchingShelf';

export const ForYouShelf: React.FC = React.memo(() => {
  const {
    videos,
    savedVideosMap,
    historyVideoIds,
    likedVideoIds,
    watchLaterIds,
    subscribedChannelIds,
    searchHistory,
    playVideoById,
    setSelectedCategory,
  } = useApp();

  const recommendation = useMemo(
    () =>
      computeLocalRecommendations({
        candidateVideos: videos,
        savedVideosMap,
        historyVideoIds,
        likedVideoIds,
        watchLaterIds,
        subscribedChannelIds,
        searchHistory,
        limit: 8,
      }),
    [
      videos,
      savedVideosMap,
      historyVideoIds,
      likedVideoIds,
      watchLaterIds,
      subscribedChannelIds,
      searchHistory,
    ]
  );

  if (!recommendation.hasSignals || recommendation.videos.length < 2) {
    return null;
  }

  return (
    <section
      id="home-for-you-shelf"
      aria-label="Recommended For You"
      className="w-full py-2 border-b border-[var(--border-default)] pb-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-0.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center accent-soft-bg accent-text">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white tracking-tight leading-tight">
              Recommended For You
            </h2>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Ranked locally from your subscriptions, history, likes, and searches
            </p>
          </div>
        </div>

        {recommendation.topTopics.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {recommendation.topTopics.map((topic) => (
              <button
                key={`topic-${topic}`}
                type="button"
                onClick={() => setSelectedCategory(topic)}
                className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-600 dark:text-gray-300 hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
              >
                {topic}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex gap-3.5 overflow-x-auto overscroll-x-contain pb-1 scrollbar-none snap-x scroll-smooth">
        {recommendation.videos.map((video) => (
          <div
            key={`foryou-${video.id}`}
            onClick={() => playVideoById(video.id, video)}
            className="group w-60 sm:w-64 shrink-0 snap-start cursor-pointer active:scale-[0.985] transition-transform duration-150"
          >
            <div className="relative aspect-video rounded-[var(--radius-card)] overflow-hidden bg-black border border-[var(--border-default)] mb-2">
              <SmoothThumbnail
                src={video.thumbnailUrl}
                alt={video.title}
                youtubeId={video.youtubeId}
                className="group-hover:scale-105 transition-transform duration-300"
              />
              {video.duration && (
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-semibold">
                  {video.duration}
                </span>
              )}
              {recommendation.reasons[video.id] && (
                <span className="absolute top-2 left-2 max-w-[85%] truncate px-2 py-0.5 rounded-full bg-black/75 backdrop-blur-xs text-[10px] font-medium text-white border border-white/10">
                  {recommendation.reasons[video.id]}
                </span>
              )}
            </div>
            <h3 className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-gray-100 line-clamp-2 leading-snug">
              {video.title}
            </h3>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
              {video.channelTitle} &bull; {formatCompactViews(video.views)} views
            </p>
          </div>
        ))}
      </div>
    </section>
  );
});

ForYouShelf.displayName = 'ForYouShelf';

export const SubscribedHighlightsShelf: React.FC = React.memo(() => {
  const { videos, subscribedChannelIds, channels, playVideoById, setCurrentView } = useApp();

  const subVideos = useMemo(() => {
    if (subscribedChannelIds.length === 0) return [];
    const subSet = new Set(subscribedChannelIds.map((id) => id.toLowerCase()));
    const subNames = new Set(
      channels
        .filter((c) => subscribedChannelIds.includes(c.id))
        .map((c) => c.title.toLowerCase())
    );
    return videos
      .filter(
        (v) =>
          subSet.has(v.channelId.toLowerCase()) ||
          subNames.has(v.channelTitle.toLowerCase())
      )
      .slice(0, 8);
  }, [videos, subscribedChannelIds, channels]);

  if (subVideos.length === 0) return null;

  return (
    <section
      id="home-subscriptions-shelf"
      aria-label="From Your Subscriptions"
      className="w-full py-2 border-b border-[var(--border-default)] pb-5"
    >
      <div className="flex items-center justify-between mb-3 px-0.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-blue-500/15 text-blue-500">
            <Tv className="w-4 h-4" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white tracking-tight">
            From Your Subscriptions
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setCurrentView('subscriptions')}
          className="inline-flex items-center gap-1 text-xs font-semibold accent-text hover:underline cursor-pointer"
        >
          <span>View all</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex gap-3.5 overflow-x-auto overscroll-x-contain pb-1 scrollbar-none snap-x scroll-smooth">
        {subVideos.map((video) => (
          <div
            key={`sub-hi-${video.id}`}
            onClick={() => playVideoById(video.id, video)}
            className="group w-56 sm:w-60 shrink-0 snap-start cursor-pointer active:scale-[0.985] transition-transform duration-150"
          >
            <div className="relative aspect-video rounded-[var(--radius-card)] overflow-hidden bg-black border border-[var(--border-default)] mb-2">
              <SmoothThumbnail
                src={video.thumbnailUrl}
                alt={video.title}
                youtubeId={video.youtubeId}
                className="group-hover:scale-105 transition-transform duration-300"
              />
              {video.duration && (
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-semibold">
                  {video.duration}
                </span>
              )}
            </div>
            <h3 className="text-xs font-semibold text-gray-900 dark:text-gray-100 line-clamp-2 leading-snug">
              {video.title}
            </h3>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
              {video.channelTitle}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
});

SubscribedHighlightsShelf.displayName = 'SubscribedHighlightsShelf';
