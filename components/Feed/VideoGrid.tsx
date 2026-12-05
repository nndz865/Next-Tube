'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Flame,
  Tv,
  Film,
  Youtube,
  Sparkles,
  Link2,
  Loader2,
  Eye,
} from 'lucide-react';
import { VideoCard } from './VideoCard';
import { VideoCardSkeleton } from './VideoCardSkeleton';
import { ShortsShelf } from './ShortsShelf';
import { useApp } from '@/context/AppContext';
import { Video } from '@/types';
import { filterFreshVideos } from '@/lib/video-freshness';
import { Button, EmptyState, ErrorState } from '@/components/common';

interface VideoGridProps {
  isLoading?: boolean;
  skeletonCount?: number;
}

export const VideoGrid: React.FC<VideoGridProps> = ({
  isLoading: propLoading,
  skeletonCount = 12,
}) => {
  const {
    videos,
    shorts,
    searchResults,
    currentView,
    selectedCategory,
    searchQuery,
    subscribedChannelIds,
    hiddenVideoIds,
    unhideAllVideos,
    setCurrentView,
    setSelectedCategory,
    setSearchQuery,
    isLoadingVideos,
    videoError,
    clearVideoError,
    playDirectYouTubeVideo,
    fetchTrendingVideos,
    loadMoreVideos,
    isFetchingMore,
    appSettings,
  } = useApp();

  const [directUrlInput, setDirectUrlInput] = useState<string>('');
  const [isDirectLoading, setIsDirectLoading] = useState<boolean>(false);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);

  const isCompact = appSettings.appearance.density === 'compact';

  // Infinite scroll observer on Home / Trending
  useEffect(() => {
    if ((currentView !== 'home' && currentView !== 'trending') || searchQuery.trim()) return;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingMore && !isLoadingVideos) {
          loadMoreVideos();
        }
      },
      { rootMargin: '250px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [currentView, searchQuery, isFetchingMore, isLoadingVideos, loadMoreVideos]);

  const hiddenSet = new Set(hiddenVideoIds);
  let displayedVideos: Video[] = videos.filter((v) => !hiddenSet.has(v.id));
  let pageTitle = '';
  let pageIcon: React.ReactNode = null;

  const isSearchActive = Boolean(searchQuery.trim());

  if (isSearchActive) {
    const q = searchQuery.toLowerCase();
    if (searchResults && searchResults.length > 0) {
      const ids = new Set<string>();
      const combined: Video[] = [];
      for (const v of searchResults) {
        if (!ids.has(v.id) && !hiddenSet.has(v.id)) {
          ids.add(v.id);
          combined.push(v);
        }
      }
      for (const v of videos) {
        if (
          !ids.has(v.id) &&
          !hiddenSet.has(v.id) &&
          (v.title.toLowerCase().includes(q) ||
            v.channelTitle.toLowerCase().includes(q) ||
            v.description.toLowerCase().includes(q) ||
            v.tags.some((tag) => tag.toLowerCase().includes(q)))
        ) {
          ids.add(v.id);
          combined.push(v);
        }
      }
      displayedVideos = combined;
    } else {
      displayedVideos = displayedVideos.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          v.channelTitle.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q) ||
          v.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    }

    pageTitle = `Results for "${searchQuery}"`;
    pageIcon = <Youtube className="w-6 h-6 text-[#FF0033]" />;
  } else if (currentView === 'trending') {
    displayedVideos = [...displayedVideos].sort((a, b) => (b.views || 0) - (a.views || 0));
    pageTitle = 'Trending';
    pageIcon = <Flame className="w-6 h-6 text-[#FF0033]" />;
  } else if (currentView === 'shorts') {
    const shortsFiltered = displayedVideos.filter(
      (v) =>
        v.tags.some((t) => t.toLowerCase().includes('short')) ||
        v.category === 'Shorts' ||
        v.duration.startsWith('0:')
    );
    displayedVideos = shortsFiltered.length > 0 ? shortsFiltered : displayedVideos.slice(0, 10);
    pageTitle = 'Shorts';
    pageIcon = <Film className="w-6 h-6 text-[#FF0033]" />;
  } else if (currentView === 'subscriptions') {
    displayedVideos = displayedVideos.filter((v) => subscribedChannelIds.includes(v.channelId));
    pageTitle = 'Subscriptions Feed';
    pageIcon = <Tv className="w-6 h-6 text-blue-500" />;
  } else {
    if (selectedCategory && selectedCategory !== 'All') {
      const cleanCategory = selectedCategory.replace(/^[^\w\s]+/, '').trim().toLowerCase();
      const filtered = displayedVideos.filter((v) => {
        if (v.category === selectedCategory) return true;
        const lowerTitle = v.title.toLowerCase();
        const tags = v.tags ? v.tags.map((t) => t.toLowerCase()) : [];
        const channel = v.channelTitle.toLowerCase();

        if (selectedCategory.includes('Rame') || selectedCategory.includes('Viral')) {
          return (
            tags.includes('viral') ||
            tags.includes('trending') ||
            lowerTitle.includes('viral') ||
            lowerTitle.includes('trending') ||
            v.views > 300000
          );
        }
        if (selectedCategory === 'TikTok Hits') {
          return tags.includes('tiktok') || tags.includes('viral') || lowerTitle.includes('tiktok') || v.category === 'Music';
        }
        if (selectedCategory === 'Live Replay') {
          return v.category === 'Live Replay' || v.isLive || tags.includes('live') || lowerTitle.includes('live');
        }
        return (
          tags.some((t) => t.includes(cleanCategory)) ||
          lowerTitle.includes(cleanCategory) ||
          channel.includes(cleanCategory) ||
          (v.category && v.category.toLowerCase().includes(cleanCategory))
        );
      });

      displayedVideos = filtered.length > 0 ? filtered : displayedVideos;
    }

    if (!searchQuery.trim()) {
      const freshOnly = filterFreshVideos(displayedVideos);
      if (freshOnly.length >= 6) {
        displayedVideos = freshOnly;
      }
    }
  }

  const shouldShowLoading =
    propLoading !== undefined
      ? propLoading
      : isLoadingVideos && (currentView === 'home' || displayedVideos.length === 0 || isSearchActive);

  const handleDirectPlay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directUrlInput.trim()) return;
    setIsDirectLoading(true);
    await playDirectYouTubeVideo(directUrlInput.trim());
    setIsDirectLoading(false);
    setDirectUrlInput('');
  };

  const gridClass = isCompact
    ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-x-3.5 gap-y-6'
    : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-x-4 gap-y-8';

  return (
    <div className="p-3 sm:p-5 lg:p-6 w-full max-w-[1920px] mx-auto min-h-[calc(100vh-8rem)]">
      {pageTitle && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-5 border-b border-[var(--border-default)] gap-3">
          <div className="flex items-center gap-3">
            {pageIcon}
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">{pageTitle}</h1>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {shouldShowLoading ? (
                  <span className="inline-flex items-center gap-1.5 text-blue-500 font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{isSearchActive ? `Searching for "${searchQuery}"...` : 'Loading videos...'}</span>
                  </span>
                ) : (
                  `${displayedVideos.length} ${displayedVideos.length === 1 ? 'video' : 'videos'}`
                )}
              </p>
            </div>
          </div>

          {hiddenVideoIds.length > 0 && (
            <Button variant="ghost" size="xs" onClick={unhideAllVideos}>
              <Eye className="w-3.5 h-3.5" />
              <span>Restore {hiddenVideoIds.length} hidden</span>
            </Button>
          )}
        </div>
      )}

      {videoError && (
        <ErrorState
          title="Feed sync notice"
          message={videoError}
          onRetry={() => {
            clearVideoError();
            fetchTrendingVideos(false, selectedCategory, true);
          }}
        />
      )}

      {shouldShowLoading ? (
        <div id="video-grid-skeletons" aria-label="Loading videos" className={gridClass}>
          {Array.from({ length: skeletonCount }).map((_, index) => (
            <VideoCardSkeleton key={`skeleton-${index}`} id={`video-skeleton-${index}`} />
          ))}
        </div>
      ) : displayedVideos.length > 0 ? (
        <div className="flex flex-col gap-8">
          {currentView === 'home' && !searchQuery && shorts && shorts.length > 0 ? (
            <div className="flex flex-col gap-6">
              <div id="video-grid-list-top" className={gridClass}>
                {displayedVideos.slice(0, Math.min(displayedVideos.length, 8)).map((video, index) => (
                  <VideoCard key={`grid-top-${video.id}-${index}`} video={video} />
                ))}
              </div>

              <ShortsShelf shorts={shorts} />

              {displayedVideos.length > 8 && (
                <div id="video-grid-list-bottom" className={gridClass}>
                  {displayedVideos.slice(8).map((video, index) => (
                    <VideoCard key={`grid-bottom-${video.id}-${index + 8}`} video={video} />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div id="video-grid-list" className={gridClass}>
              {displayedVideos.map((video, index) => (
                <VideoCard key={`grid-${video.id}-${index}`} video={video} />
              ))}
            </div>
          )}

          {(currentView === 'home' || currentView === 'trending') && !searchQuery && (
            <div ref={loadMoreSentinelRef} className="flex flex-col items-center justify-center pt-4 pb-10">
              <Button
                id="load-more-recommendations-btn"
                variant="secondary"
                size="lg"
                isLoading={isFetchingMore}
                onClick={() => loadMoreVideos()}
              >
                {!isFetchingMore && <Sparkles className="w-4 h-4 text-amber-500" />}
                <span>{isFetchingMore ? 'Loading more videos...' : 'Load More Videos'}</span>
              </Button>
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          icon={<Youtube className="w-7 h-7 text-[#FF0033]" />}
          title={searchQuery ? `No results for "${searchQuery}"` : 'No videos available'}
          description={
            searchQuery
              ? 'Try another search term or paste any YouTube video URL below to play it directly.'
              : 'No videos are currently displayed in this view.'
          }
          actionLabel="Back to Home"
          onAction={() => {
            setCurrentView('home');
            setSelectedCategory('All');
            setSearchQuery('');
          }}
        >
          <form onSubmit={handleDirectPlay} className="w-full">
            <div className="flex items-center bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-xl p-1.5 focus-within:border-[var(--focus-ring)]">
              <Link2 className="w-4 h-4 text-[var(--text-secondary)] ml-2 shrink-0" />
              <input
                type="text"
                value={directUrlInput}
                onChange={(e) => setDirectUrlInput(e.target.value)}
                placeholder="Paste YouTube URL or Video ID..."
                className="w-full px-3 py-1.5 text-xs bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
              />
              <Button type="submit" variant="primary" size="xs" isLoading={isDirectLoading} disabled={!directUrlInput.trim()}>
                Play
              </Button>
            </div>
          </form>
        </EmptyState>
      )}
    </div>
  );
};
