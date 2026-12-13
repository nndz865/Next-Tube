'use client';

import React, { useState, useMemo, useDeferredValue, useCallback } from 'react';
import {
  Video as VideoIcon,
  Search,
  Flame,
  Tv,
  History,
  ThumbsUp,
  Clock,
  Trash2,
  Youtube,
  Sparkles,
  Link2,
  Film,
  Loader2,
  RefreshCw,
  WifiOff,
  AlertTriangle,
  ArrowUpDown,
  Filter,
} from 'lucide-react';
import { VideoCard } from './VideoCard';
import { VideoCardSkeleton } from './VideoCardSkeleton';
import { ShortsShelf } from './ShortsShelf';
import {
  ContinueWatchingShelf,
  ForYouShelf,
  SubscribedHighlightsShelf,
} from './PersonalizedShelves';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useContentFilter } from '@/hooks/useContentFilter';
import { filterBlockedVideos } from '@/lib/content-filter';
import { DurationFilter, LibrarySortOption, Video } from '@/types';
import { filterFreshVideos } from '@/lib/video-freshness';
import { sortAndFilterVideos } from '@/lib/library';

interface VideoGridProps {
  isLoading?: boolean;
  skeletonCount?: number;
}

export const VideoGrid: React.FC<VideoGridProps> = ({
  isLoading: propLoading,
  skeletonCount = 10,
}) => {
  const {
    videos,
    shorts,
    searchResults,
    currentView,
    selectedCategory,
    searchQuery,
    likedVideoIds,
    watchLaterIds,
    historyVideoIds,
    savedVideosMap,
    subscribedChannelIds,
    clearHistory,
    user,
    setCurrentView,
    setSelectedCategory,
    setSearchQuery,
    setIsUploadModalOpen,
    isLoadingVideos,
    playDirectYouTubeVideo,
    fetchTrendingVideos,
    searchYouTube,
    loadMoreVideos,
    isFetchingMore,
    feedError,
    retryCurrentFeed,
    isOnline,
    searchHistory,
    addSearchHistory,
    personalization,
  } = useApp();
  const { t } = useLanguage();
  const { contentFilter } = useContentFilter();

  const [directUrlInput, setDirectUrlInput] = useState<string>('');
  const [isDirectLoading, setIsDirectLoading] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<LibrarySortOption>('recent');
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('all');
  const [localFilterText, setLocalFilterText] = useState<string>('');
  const deferredLocalFilterText = useDeferredValue(localFilterText);

  // Server-backed YouTube search filters (keyed by searchQuery so new queries auto-reset filters)
  const [serverFiltersState, setServerFiltersState] = useState<{
    query: string;
    uploadDate: 'any' | 'hour' | 'today' | 'week' | 'month' | 'year';
    type: 'any' | 'video' | 'shorts' | 'live';
    sort: 'relevance' | 'date' | 'views';
  }>({
    query: '',
    uploadDate: 'any',
    type: 'any',
    sort: 'relevance',
  });

  const activeServerFilters =
    serverFiltersState.query === searchQuery
      ? serverFiltersState
      : { query: searchQuery, uploadDate: 'any' as const, type: 'any' as const, sort: 'relevance' as const };
  const { uploadDate: serverUploadDate, type: serverType, sort: serverSort } = activeServerFilters;

  const applyServerSearchFilters = (next: {
    uploadDate?: 'any' | 'hour' | 'today' | 'week' | 'month' | 'year';
    type?: 'any' | 'video' | 'shorts' | 'live';
    sort?: 'relevance' | 'date' | 'views';
  }) => {
    const uploadDate = next.uploadDate ?? serverUploadDate;
    const type = next.type ?? serverType;
    const sort = next.sort ?? serverSort;
    setServerFiltersState({ query: searchQuery, uploadDate, type, sort });
    if (searchQuery.trim()) {
      void searchYouTube(searchQuery.trim(), { uploadDate, type, sort });
    }
  };

  const hasActiveServerFilters =
    serverUploadDate !== 'any' || serverType !== 'any' || serverSort !== 'relevance';

  const isCompact = personalization.density === 'compact';
  const gridColsClass = isCompact
    ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-x-3 gap-y-5'
    : 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-x-4 gap-y-8';

  const isSearchActive = currentView === 'home' && Boolean(searchQuery.trim());

  const supportsSortFilter =
    isSearchActive ||
    currentView === 'history' ||
    currentView === 'watchLater' ||
    currentView === 'liked' ||
    currentView === 'trending';

  // O(1) lookup index for saved lists (history, watch later, liked)
  const videoLookupMap = useMemo(() => {
    const map = new Map<string, Video>();
    if (searchResults) {
      for (const v of searchResults) map.set(v.id, v);
    }
    if (shorts) {
      for (const s of shorts) map.set(s.id, s);
    }
    for (const v of videos) {
      map.set(v.id, v);
    }
    return map;
  }, [videos, shorts, searchResults]);

  // Video resolver for saved lists (history, watch later, liked)
  const resolveVideo = useCallback(
    (id: string): Video | undefined => {
      if (savedVideosMap && savedVideosMap[id]) return savedVideosMap[id];
      const found = videoLookupMap.get(id);
      if (found) return found;
      if (id.startsWith('yt-')) {
        const rawId = id.replace(/^yt-/, '');
        return {
          id,
          youtubeId: rawId,
          title: 'YouTube Video',
          description: '',
          channelTitle: 'YouTube Creator',
          channelId: `c-${rawId}`,
          channelAvatar: '',
          subscriberCount: '',
          verified: false,
          thumbnailUrl: `https://i.ytimg.com/vi/${rawId}/hqdefault.jpg`,
          views: 0,
          likes: 0,
          dislikes: 0,
          uploadedAt: '',
          duration: '',
          category: 'YouTube',
          tags: ['YouTube'],
          commentsCount: 0,
        };
      }
      return undefined;
    },
    [savedVideosMap, videoLookupMap]
  );

  // Filter logic
  let displayedVideos: Video[] = [...videos];
  let pageTitle = '';
  let pageIcon = null;

  if (isSearchActive) {
    const q = searchQuery.toLowerCase();

    // Combine searchResults from YouTube API with local matches, avoiding duplicates
    if (searchResults && searchResults.length > 0) {
      const ids = new Set<string>();
      const combined: Video[] = [];

      for (const v of searchResults) {
        if (!ids.has(v.id)) {
          ids.add(v.id);
          combined.push(v);
        }
      }

      for (const v of videos) {
        if (
          !ids.has(v.id) &&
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
      // Local filter fallback
      displayedVideos = displayedVideos.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          v.channelTitle.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q) ||
          v.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    }

    pageTitle = t('feed.resultsFor', { query: searchQuery });
    pageIcon = <Youtube className="w-6 h-6 text-red-600" />;
  } else if (currentView === 'trending') {
    displayedVideos = [...displayedVideos].sort((a, b) => b.views - a.views);
    pageTitle = t('views.trending');
    pageIcon = <Flame className="w-6 h-6 text-red-500" />;
  } else if (currentView === 'shorts') {
    const shortsFiltered = displayedVideos.filter(
      (v) =>
        v.tags.some((t) => t.toLowerCase().includes('short') || t.toLowerCase().includes('quick') || t.toLowerCase().includes('reel')) ||
        v.title.toLowerCase().includes('short') ||
        v.category === 'Shorts' ||
        v.duration.startsWith('0:') ||
        v.duration.startsWith('1:')
    );
    displayedVideos = shortsFiltered.length > 0 ? shortsFiltered : [...videos].slice(0, 10);
    pageTitle = 'YouTube Shorts';
    pageIcon = <Film className="w-6 h-6 text-red-600" />;
  } else if (currentView === 'subscriptions') {
    displayedVideos = displayedVideos.filter((v) =>
      subscribedChannelIds.includes(v.channelId)
    );
    pageTitle = 'Subscriptions Feed';
    pageIcon = <Tv className="w-6 h-6 text-blue-500" />;
  } else if (currentView === 'history') {
    displayedVideos = historyVideoIds
      .map(resolveVideo)
      .filter((v): v is Video => Boolean(v));
    pageTitle = t('views.watchHistory');
    pageIcon = <History className="w-6 h-6 text-amber-500" />;
  } else if (currentView === 'watchLater') {
    displayedVideos = watchLaterIds
      .map(resolveVideo)
      .filter((v): v is Video => Boolean(v));
    pageTitle = t('views.watchLater');
    pageIcon = <Clock className="w-6 h-6 text-emerald-500" />;
  } else if (currentView === 'liked') {
    displayedVideos = likedVideoIds
      .map(resolveVideo)
      .filter((v): v is Video => Boolean(v));
    pageTitle = t('views.likedVideos');
    pageIcon = <ThumbsUp className="w-6 h-6 text-rose-500" />;
  } else if (currentView === 'yourVideos') {
    displayedVideos = displayedVideos.filter((v) => v.channelId === user?.id || v.channelId === 'c-user-custom');
    pageTitle = 'Your Videos & Uploads';
    pageIcon = <VideoIcon className="w-6 h-6 text-purple-500" />;
  } else {
    // Standard Home category filter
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
            tags.includes('rame') ||
            lowerTitle.includes('viral') ||
            lowerTitle.includes('rame') ||
            lowerTitle.includes('trending') ||
            v.views > 300000
          );
        }

        if (selectedCategory === 'TikTok Hits') {
          return (
            tags.includes('tiktok') ||
            tags.includes('viral') ||
            lowerTitle.includes('tiktok') ||
            lowerTitle.includes('sound') ||
            v.category === 'Music'
          );
        }

        if (selectedCategory === 'Live Replay') {
          return (
            v.category === 'Live Replay' ||
            v.isLive ||
            tags.includes('live') ||
            tags.includes('replay') ||
            lowerTitle.includes('live') ||
            lowerTitle.includes('stream')
          );
        }

        if (selectedCategory === 'News') {
          return (
            v.category === 'News' ||
            v.isLive ||
            tags.includes('news') ||
            tags.includes('berita') ||
            lowerTitle.includes('berita') ||
            lowerTitle.includes('live') ||
            channel.includes('kompas') ||
            channel.includes('cnn')
          );
        }

        return (
          tags.some((t) => t.includes(cleanCategory)) ||
          lowerTitle.includes(cleanCategory) ||
          channel.includes(cleanCategory) ||
          (v.category && v.category.toLowerCase().includes(cleanCategory))
        );
      });

      // If category filter returned items, use them; otherwise use top videos to prevent blank screen
      displayedVideos = filtered.length > 0 ? filtered : [...videos];
    }

    // Strictly enforce freshness on home feed when videos are abundant
    if (!searchQuery.trim()) {
      const freshOnly = filterFreshVideos(displayedVideos);
      if (freshOnly.length >= 6) {
        displayedVideos = freshOnly;
      }
    }
  }

  // Apply local keyword/channel content blocker on discovery views (Home, Trending, Search)
  let hiddenByFilterCount = 0;
  if (currentView === 'home' || currentView === 'trending' || isSearchActive) {
    const filteredResult = filterBlockedVideos(displayedVideos, contentFilter);
    displayedVideos = filteredResult.visible;
    hiddenByFilterCount = filteredResult.hiddenCount;
  }

  // Apply interactive sort & filter controls on search, history, watchLater, liked, trending views
  if (supportsSortFilter) {
    displayedVideos = sortAndFilterVideos(displayedVideos, {
      query: deferredLocalFilterText,
      sortBy,
      durationFilter,
    });
  }

  const isPersonalizedHome =
    currentView === 'home' && !searchQuery.trim() && selectedCategory === 'All';

  // Prevent false empty state flashes:
  // Skeletons are shown when loading is active on home feed, or while searching/filtering if content is still being fetched
  const shouldShowLoading = propLoading !== undefined
    ? propLoading
    : (isLoadingVideos && (currentView === 'home' || displayedVideos.length === 0 || isSearchActive));

  const handleDirectPlay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directUrlInput.trim()) return;
    setIsDirectLoading(true);
    await playDirectYouTubeVideo(directUrlInput.trim());
    setIsDirectLoading(false);
    setDirectUrlInput('');
  };

  return (
    <div
      className={`${
        isCompact ? 'p-3 sm:p-4' : 'p-4 sm:p-6'
      } w-full max-w-[1920px] mx-auto min-h-[calc(100vh-8rem)]`}
    >
      {/* Offline or Discovery Service Error Banner */}
      {(!isOnline || feedError) && (
        <div
          id="feed-status-banner"
          role="status"
          className="mb-4 px-4 py-3 rounded-[var(--radius-card)] bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
            {!isOnline ? (
              <WifiOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            )}
            <span className="font-medium">
              {!isOnline ? t('feed.offlineNotice') : feedError}
            </span>
          </div>
          {isOnline && (
            <button
              type="button"
              onClick={() => retryCurrentFeed()}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t('feed.retry')}</span>
            </button>
          )}
        </div>
      )}

      {/* Header for specialized views */}
      {pageTitle && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 mb-5 border-b border-gray-200 dark:border-[#272727] gap-3">
          <div className="flex items-center gap-3">
            {pageIcon}
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
                {pageTitle}
              </h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                {shouldShowLoading ? (
                  <span className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {isSearchActive
                      ? t('feed.searchingFor', { query: searchQuery })
                      : t('feed.loadingVideos')}
                  </span>
                ) : (
                  `${displayedVideos.length} ${displayedVideos.length === 1 ? 'video' : 'videos'}`
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {currentView === 'history' && historyVideoIds.length > 0 && (
              <button
                id="clear-watch-history-btn"
                onClick={clearHistory}
                className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t('views.clearHistory')}</span>
              </button>
            )}

            {currentView === 'yourVideos' && (
              <button
                id="your-videos-upload-btn"
                onClick={() => setIsUploadModalOpen(true)}
                className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white rounded-xl shadow-xs transition-colors cursor-pointer accent-bg"
              >
                <VideoIcon className="w-4 h-4" />
                <span>Upload New Video</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Server-Backed YouTube Search Filters (Upload Date, Type, Native Sort) */}
      {isSearchActive && (
        <div
          id="search-server-filters-bar"
          className="flex flex-wrap items-center gap-2 mb-3 p-2.5 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)]"
        >
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mr-1">
            <Sparkles className="w-3.5 h-3.5 accent-text" />
            <span>{t('feed.youtubeFilters')}</span>
          </span>

          <select
            id="search-filter-upload-date"
            value={serverUploadDate}
            onChange={(e) =>
              applyServerSearchFilters({
                uploadDate: e.target.value as 'any' | 'hour' | 'today' | 'week' | 'month' | 'year',
              })
            }
            aria-label="Filter by upload date"
            className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200 focus:outline-none cursor-pointer"
          >
            <option value="any">Upload date: Any</option>
            <option value="hour">Last hour</option>
            <option value="today">Today</option>
            <option value="week">This week</option>
            <option value="month">This month</option>
            <option value="year">This year</option>
          </select>

          <select
            id="search-filter-type"
            value={serverType}
            onChange={(e) =>
              applyServerSearchFilters({
                type: e.target.value as 'any' | 'video' | 'shorts' | 'live',
              })
            }
            aria-label="Filter by content type"
            className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200 focus:outline-none cursor-pointer"
          >
            <option value="any">Type: All</option>
            <option value="video">Videos only</option>
            <option value="shorts">Shorts</option>
            <option value="live">Live</option>
          </select>

          <select
            id="search-filter-server-sort"
            value={serverSort}
            onChange={(e) =>
              applyServerSearchFilters({
                sort: e.target.value as 'relevance' | 'date' | 'views',
              })
            }
            aria-label="YouTube search sort order"
            className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200 focus:outline-none cursor-pointer"
          >
            <option value="relevance">Sort: Relevance</option>
            <option value="date">Sort: Upload date</option>
            <option value="views">Sort: View count</option>
          </select>

          {hasActiveServerFilters && (
            <button
              id="search-filter-reset-btn"
              type="button"
              onClick={() =>
                applyServerSearchFilters({ uploadDate: 'any', type: 'any', sort: 'relevance' })
              }
              className="px-2.5 py-1.5 text-xs font-semibold rounded-lg text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              {t('feed.resetFilters')}
            </button>
          )}
        </div>
      )}

      {/* Sort & Filter Bar for Search, Trending, History, Watch Later, Liked */}
      {supportsSortFilter && !shouldShowLoading && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-5 p-2.5 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)]">
          <div className="flex items-center gap-2 flex-wrap flex-1 min-w-[180px]">
            <div className="relative flex-1 max-w-xs min-w-[160px]">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={localFilterText}
                onChange={(e) => setLocalFilterText(e.target.value)}
                placeholder="Filter these results..."
                aria-label="Filter displayed videos"
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="inline-flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-gray-400" />
              <select
                value={durationFilter}
                onChange={(e) => setDurationFilter(e.target.value as DurationFilter)}
                aria-label="Filter by duration"
                className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200 focus:outline-none"
              >
                <option value="all">Any length</option>
                <option value="short">Short (&lt; 5m)</option>
                <option value="medium">Medium (5-20m)</option>
                <option value="long">Long (20m+)</option>
                <option value="live">Live</option>
              </select>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-gray-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as LibrarySortOption)}
              aria-label="Sort videos"
              className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200 focus:outline-none"
            >
              <option value="recent">Default / Recent</option>
              <option value="views-desc">Most Viewed</option>
              <option value="title-asc">Title (A-Z)</option>
              <option value="title-desc">Title (Z-A)</option>
              <option value="duration-asc">Shortest First</option>
              <option value="duration-desc">Longest First</option>
              <option value="channel-asc">Channel (A-Z)</option>
            </select>
          </div>
        </div>
      )}

      {/* Content Filter Hidden Notice */}
      {hiddenByFilterCount > 0 && (
        <div
          id="feed-content-filter-badge"
          className="mb-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-secondary)] border border-[var(--border-default)] text-[11px] font-medium text-gray-500 dark:text-gray-400"
        >
          <Filter className="w-3 h-3 accent-text" />
          <span>{t('filter.hiddenBadge', { count: hiddenByFilterCount })}</span>
        </div>
      )}

      {/* Videos Grid or Skeleton Loading State */}
      {shouldShowLoading ? (
        <div
          id="video-grid-skeletons"
          aria-label="Loading YouTube videos..."
          className={gridColsClass}
        >
          {Array.from({ length: skeletonCount }).map((_, index) => (
            <VideoCardSkeleton key={`skeleton-${index}`} id={`video-skeleton-${index}`} />
          ))}
        </div>
      ) : displayedVideos.length > 0 ? (
        <div className="flex flex-col gap-8">
          {isPersonalizedHome ? (
            <div className="flex flex-col gap-6">
              {personalization.homepageSections
                .filter((sec) => sec.enabled)
                .map((sec) => {
                  switch (sec.id) {
                    case 'continueWatching':
                      return <ContinueWatchingShelf key="home-sec-cw" />;
                    case 'forYou':
                      return <ForYouShelf key="home-sec-foryou" />;
                    case 'subscribedHighlights':
                      return <SubscribedHighlightsShelf key="home-sec-subs" />;
                    case 'shorts':
                      return !contentFilter.hideShortsFromHome && shorts && shorts.length > 0 ? (
                        <ShortsShelf key="home-sec-shorts" shorts={shorts} />
                      ) : null;
                    case 'trendingFeed':
                      return (
                        <div key="home-sec-feed" className="flex flex-col gap-4">
                          <div
                            id="video-grid-list-top"
                            className={`${gridColsClass} animate-in fade-in duration-150`}
                          >
                            {displayedVideos.map((video, index) => (
                              <VideoCard
                                key={`grid-home-${video.id}-${index}`}
                                video={video}
                                priority={index < 4}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    default:
                      return null;
                  }
                })}
            </div>
          ) : (
            <div
              id="video-grid-list"
              className={`${gridColsClass} animate-in fade-in duration-150`}
            >
              {displayedVideos.map((video, index) => (
                <VideoCard key={`grid-${video.id}-${index}`} video={video} priority={index < 4} />
              ))}
            </div>
          )}

          {/* Load More Recommendations / Infinite Scroll trigger for Home View */}
          {(currentView === 'home' || currentView === 'trending') && !searchQuery && (
            <div className="flex flex-col items-center justify-center pt-4 pb-12">
              <button
                id="load-more-recommendations-btn"
                onClick={() => loadMoreVideos()}
                disabled={isFetchingMore || !isOnline}
                className="flex items-center gap-2.5 px-6 py-3 bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] text-sm font-semibold rounded-[var(--radius-card)] border border-[var(--border-default)] shadow-xs hover:shadow-md transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
              >
                {isFetchingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin accent-text" />
                    <span>{t('feed.loadingMore')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>{t('feed.loadMore')}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Enhanced Empty State */
        <div className="flex flex-col items-center justify-center py-14 text-center px-4 max-w-lg mx-auto">
          <div className="w-16 h-16 rounded-full accent-soft-bg accent-text flex items-center justify-center mb-4">
            {!isOnline ? <WifiOff className="w-8 h-8" /> : <Youtube className="w-8 h-8" />}
          </div>
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-1">
            {localFilterText || durationFilter !== 'all'
              ? 'No videos match your current filters'
              : searchQuery
              ? `No direct match for "${searchQuery}"`
              : !isOnline
              ? 'You are offline'
              : 'No videos found'}
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-5 leading-relaxed">
            {localFilterText || durationFilter !== 'all'
              ? 'Try clearing your filter keyword or switching duration to "Any length".'
              : searchQuery
              ? 'Try a different search keyword, pick a recent search below, or paste any YouTube video URL/ID to play directly.'
              : currentView === 'liked'
              ? 'Videos you like will be saved locally here.'
              : currentView === 'watchLater'
              ? 'Videos added to your Watch Later list will appear here.'
              : currentView === 'history'
              ? 'Videos you watch will be tracked privately on this device.'
              : 'There are no videos in this section yet.'}
          </p>

          {(localFilterText || durationFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setLocalFilterText('');
                setDurationFilter('all');
                setSortBy('recent');
              }}
              className="mb-5 px-4 py-1.5 rounded-full text-xs font-semibold text-white accent-bg cursor-pointer"
            >
              {t('feed.resetFilters')}
            </button>
          )}

          {/* Recently Searched Quick Chips */}
          {searchHistory.length > 0 && (
            <div className="w-full mb-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-2">
                Try a recent search
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {searchHistory.slice(0, 6).map((kw) => (
                  <button
                    key={`empty-kw-${kw}`}
                    type="button"
                    onClick={() => {
                      addSearchHistory(kw);
                      setSearchQuery(kw);
                    }}
                    className="px-3 py-1 rounded-full text-xs bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-700 dark:text-gray-300 hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                  >
                    {kw}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Direct YouTube Video Link Input */}
          <form onSubmit={handleDirectPlay} className="w-full mb-5">
            <div className="flex items-center bg-gray-100 dark:bg-[#202020] border border-gray-300 dark:border-[#383838] rounded-xl p-1.5 focus-within:border-[var(--accent)] transition-colors">
              <Link2 className="w-4 h-4 text-gray-400 ml-2 shrink-0" />
              <input
                type="text"
                value={directUrlInput}
                onChange={(e) => setDirectUrlInput(e.target.value)}
                placeholder="Paste YouTube Link or Video ID..."
                className="w-full px-3 py-1.5 text-xs bg-transparent text-gray-900 dark:text-white placeholder-gray-400 focus:outline-hidden"
              />
              <button
                type="submit"
                disabled={isDirectLoading || !directUrlInput.trim()}
                className="px-4 py-1.5 accent-bg disabled:opacity-50 text-white text-xs font-semibold rounded-lg shrink-0 transition-colors cursor-pointer"
              >
                {isDirectLoading ? 'Loading...' : 'Play'}
              </button>
            </div>
          </form>

          <div className="flex items-center gap-2">
            {feedError && isOnline && (
              <button
                type="button"
                onClick={() => retryCurrentFeed()}
                className="px-4 py-2 accent-bg text-white text-xs font-semibold rounded-full shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t('feed.retry')}</span>
              </button>
            )}
            <button
              id="empty-state-reset-btn"
              onClick={() => {
                setCurrentView('home');
                setSelectedCategory('All');
                setSearchQuery('');
              }}
              className="px-5 py-2 bg-gray-200 hover:bg-gray-300 dark:bg-[#282828] dark:hover:bg-[#353535] text-gray-800 dark:text-gray-200 text-xs font-semibold rounded-full shadow-xs transition-colors cursor-pointer"
            >
              {t('feed.backHome')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
