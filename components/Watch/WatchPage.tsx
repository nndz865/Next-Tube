'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  ThumbsUp,
  ThumbsDown,
  Share2,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  MoreHorizontal,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Play,
  Clock,
  Shield,
  Zap,
  Loader2,
  RectangleHorizontal,
  Repeat,
  ListPlus,
  Gauge,
  Keyboard,
  ListMusic,
  ListEnd,
  ArrowUp,
  ArrowDown,
  Trash2,
  X,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { CommentSection } from './CommentSection';
import { YouTubePlayer } from './YouTubePlayer';
import { Video } from '@/types';
import { useDeArrow } from '@/hooks/useDeArrow';
import { formatCompactViews, formatExactViews } from '@/lib/youtube-views';
import {
  isPlaceholderChannelTitle,
  isPlaceholderVideoTitle,
  isRealYouTubeChannelId,
  resolveAuthenticVideoOwner,
} from '@/lib/youtube-owner';
import { Surface } from '@/components/common';
import { PLAYBACK_RATES } from '@/lib/shortcuts';

const RelatedVideoRow: React.FC<{
  video: Video;
  onPlay: (video: Video) => void;
  onAddToQueue: (video: Video) => void;
  isQueued: boolean;
  onOpenChannel: (channelTitle: string, channelAvatar: string) => void;
}> = ({ video, onPlay, onAddToQueue, isQueued, onOpenChannel }) => {
  const { title: displayTitle, thumbnailUrl: displayThumbnail } = useDeArrow(video);

  return (
    <div
      id={`related-video-${video.id}`}
      onClick={() => onPlay(video)}
      className="flex gap-3 group cursor-pointer p-1.5 rounded-xl hover:bg-gray-100 dark:hover:bg-[#202020] transition-colors relative"
    >
      {/* Mini thumbnail */}
      <div className="relative w-40 aspect-video rounded-lg overflow-hidden bg-black shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={displayThumbnail || video.thumbnailUrl}
          alt={displayTitle || video.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
          referrerPolicy="no-referrer"
          onError={(e) => {
            const target = e.currentTarget;
            if (target.src !== video.thumbnailUrl && video.thumbnailUrl) {
              target.src = video.thumbnailUrl;
            } else if (video.youtubeId && !target.src.includes('hqdefault')) {
              target.src = `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`;
            } else {
              target.src = `https://picsum.photos/seed/${encodeURIComponent(video.title || video.id)}/640/360`;
            }
          }}
        />
        {video.isLive || video.duration?.toUpperCase() === 'LIVE' || (typeof video.title === 'string' && /\b(LIVE\s+STREAMING|SIARAN\s+LANGSUNG|24\s*JAM\s+NONSTOP)\b/i.test(video.title)) ? (
          <div className="absolute top-1 left-1 px-1.5 py-0.5 bg-red-600 text-white text-[9px] font-bold rounded-xs tracking-wider uppercase shadow-xs">
            LIVE
          </div>
        ) : (
          <div className="absolute bottom-1 right-1 px-1 py-0.2 bg-black/80 text-white text-[10px] font-semibold rounded-sm">
            {video.duration}
          </div>
        )}
      </div>

      {/* Details */}
      <div className="min-w-0 flex-1 flex flex-col justify-start">
        <h4
          className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-gray-100 line-clamp-2 leading-tight group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors"
          title={displayTitle || video.title}
        >
          {displayTitle || video.title}
        </h4>
        <div
          className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400 mt-1 hover:text-gray-900 dark:hover:text-white transition-colors cursor-pointer w-fit"
          onClick={(e) => {
            e.stopPropagation();
            onOpenChannel(video.channelTitle, video.channelAvatar);
          }}
        >
          <span className="truncate hover:underline">{video.channelTitle}</span>
          {video.verified && <CheckCircle2 className="w-3 h-3 shrink-0 text-gray-500 fill-gray-400/20" />}
        </div>
        <span className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
          {new Intl.NumberFormat().format(video.views)} views • {video.uploadedAt}
        </span>
      </div>

      {/* Add to Queue button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onAddToQueue(video);
        }}
        title={isQueued ? 'Already in queue' : 'Add to queue'}
        aria-label={isQueued ? 'Already in queue' : `Add ${video.title} to queue`}
        className={`self-start p-1.5 rounded-lg transition-opacity cursor-pointer shrink-0 ${
          isQueued
            ? 'accent-text opacity-100'
            : 'text-gray-400 hover:text-gray-900 dark:hover:text-white opacity-0 group-hover:opacity-100'
        }`}
      >
        <ListEnd className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

// Helper to format subscriber count accurately
const formatSubscriberCount = (subText: string | undefined): string => {
  if (!subText) return 'Subscribers';
  const clean = subText.trim();
  if (/(?:subscribers?|pelanggan|pengikut|abonnés|suscriptores)$/i.test(clean)) {
    return clean;
  }
  return `${clean} subscribers`;
};

// Helper to auto-linkify URLs inside the video description
const renderDescriptionText = (text: string) => {
  if (!text) return 'Tidak ada deskripsi video.';

  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);

  return parts.map((part, index) => {
    if (part.match(urlRegex)) {
      return (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-blue-600 dark:text-blue-400 hover:underline break-all font-medium"
        >
          {part}
        </a>
      );
    }
    return part;
  });
};

export const WatchPage: React.FC = () => {
  const {
    activeVideo,
    videos,
    playVideoById,
    subscribedChannelIds,
    toggleSubscribe,
    likedVideoIds,
    dislikedVideoIds,
    toggleLikeVideo,
    toggleDislikeVideo,
    watchLaterIds,
    toggleWatchLater,
    setShareModalVideo,
    setPlaylistModalVideo,
    sponsorBlockSettings,
    openChannel,
    updateChannelInState,
    minimizeWatchToPopUp,
    playbackPreferences,
    updatePlaybackPreferences,
    toggleTheaterMode,
    dispatchPlayerCommand,
    setIsShortcutsModalOpen,
    setSearchQuery,
    addSearchHistory,
    setCurrentView,
    savedVideosMap,
    queueVideoIds,
    addToQueue,
    removeFromQueue,
    reorderQueue,
    clearQueue,
    consumeNextInQueue,
  } = useApp();

  const { title: watchVideoTitle } = useDeArrow(activeVideo);
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const isAutoplay = playbackPreferences.autoplayNext;
  const isTheaterMode = playbackPreferences.theaterMode;
  const [dynamicRelated, setDynamicRelated] = useState<Video[]>([]);
  const [isLoadingRelated, setIsLoadingRelated] = useState(false);
  const [liveDetailsState, setLiveDetailsState] = useState<{
    forVideoId: string;
    data: Partial<Video>;
  } | null>(null);

  // Swipe down gesture to pop up - exclusively attached to top drag handle
  const [touchStartY, setTouchStartY] = useState<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState<number>(0);
  const [isDraggingDown, setIsDraggingDown] = useState<boolean>(false);

  const activeVideoId = activeVideo?.id;
  const activeYoutubeId = activeVideo?.youtubeId;
  const activeChannelId = activeVideo?.channelId;
  const activeChannelTitle = activeVideo?.channelTitle;
  const activeVideoTitle = activeVideo?.title;

  const liveDetails =
    liveDetailsState && liveDetailsState.forVideoId === activeVideoId
      ? liveDetailsState.data
      : null;

  const resolvedOwner = useMemo(() => {
    if (!activeVideo) return null;
    return resolveAuthenticVideoOwner(activeVideo, liveDetails);
  }, [activeVideo, liveDetails]);

  const channelLookupQuery = useMemo(() => {
    if (!resolvedOwner) return '';
    if (isRealYouTubeChannelId(resolvedOwner.channelId)) return resolvedOwner.channelId;
    if (resolvedOwner.channelHandle) return resolvedOwner.channelHandle;
    if (!isPlaceholderChannelTitle(resolvedOwner.channelTitle)) return resolvedOwner.channelTitle;
    return '';
  }, [resolvedOwner]);

  // Fetch real-time live metadata (authentic channel owner, @handle, channel URL, views, likes, subscriber count, avatar, full description) from YouTube
  useEffect(() => {
    if (!activeVideoId) return;
    let isSubscribedEffect = true;

    const rawYtId =
      activeYoutubeId ||
      (activeVideoId.startsWith('short-yt-')
        ? activeVideoId.replace(/^short-yt-/, '')
        : activeVideoId.startsWith('yt-')
        ? activeVideoId.replace(/^yt-/, '')
        : '');
    if (!rawYtId) return;

    const fetchLiveDetails = async () => {
      try {
        const res = await fetch(`/api/youtube/details?videoId=${encodeURIComponent(rawYtId)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (isSubscribedEffect && data?.video) {
          const fetched: Partial<Video> = data.video;
          setLiveDetailsState((prev) => ({
            forVideoId: activeVideoId,
            data:
              prev && prev.forVideoId === activeVideoId
                ? { ...prev.data, ...fetched }
                : fetched,
          }));

          if (fetched.channelTitle && !isPlaceholderChannelTitle(fetched.channelTitle)) {
            updateChannelInState({
              id: fetched.channelId || activeChannelId || `c-${rawYtId}`,
              title: fetched.channelTitle,
              avatar: fetched.channelAvatar || '',
              banner: '',
              handle:
                fetched.channelHandle ||
                `@${fetched.channelTitle.replace(/\s+/g, '').toLowerCase()}`,
              subscribers: fetched.subscriberCount || '',
              verified: Boolean(fetched.verified),
              videosCount: 0,
              description: '',
              joinedDate: 'Bergabung di YouTube',
              viewsCount: '',
            });
          }
        }
      } catch (err) {
        console.warn('Failed to fetch live video details:', err);
      }
    };

    fetchLiveDetails();

    return () => {
      isSubscribedEffect = false;
    };
  }, [activeVideoId, activeYoutubeId, activeChannelId, updateChannelInState]);

  // Fetch real-time live channel details (authentic avatar, @handle, exact subscribers) using the resolved real YouTube owner
  useEffect(() => {
    if (!activeVideoId || !channelLookupQuery) return;
    let isSubscribedEffect = true;

    fetch(`/api/youtube/channel?q=${encodeURIComponent(channelLookupQuery)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isSubscribedEffect && data?.channel) {
          setLiveDetailsState((prev) => {
            const base = prev && prev.forVideoId === activeVideoId ? prev.data : {};
            return {
              forVideoId: activeVideoId,
              data: {
                ...base,
                channelTitle:
                  base.channelTitle && !isPlaceholderChannelTitle(base.channelTitle)
                    ? base.channelTitle
                    : data.channel.title || base.channelTitle,
                channelId: isRealYouTubeChannelId(base.channelId)
                  ? base.channelId
                  : isRealYouTubeChannelId(data.channel.id)
                  ? data.channel.id
                  : base.channelId,
                channelHandle: base.channelHandle || data.channel.handle || undefined,
                subscriberCount: data.channel.subscribers || base.subscriberCount,
                channelAvatar: data.channel.avatar || base.channelAvatar,
              },
            };
          });
        }
      })
      .catch(() => {});

    return () => {
      isSubscribedEffect = false;
    };
  }, [activeVideoId, channelLookupQuery]);

  const handleTopDragStart = (e: React.TouchEvent) => {
    setTouchStartY(e.touches[0].clientY);
    setDragOffsetY(0);
    setIsDraggingDown(false);
  };

  const handleTopDragMove = (e: React.TouchEvent) => {
    if (touchStartY === null) return;
    const currentY = e.touches[0].clientY;
    const diff = currentY - touchStartY;
    if (diff > 10) {
      setDragOffsetY(diff);
      setIsDraggingDown(true);
    }
  };

  const handleTopDragEnd = () => {
    // Deliberate threshold to minimize to popup
    if (dragOffsetY > 100) {
      minimizeWatchToPopUp();
    }
    setTouchStartY(null);
    setDragOffsetY(0);
    setIsDraggingDown(false);
  };

  // Compute local relevance score as instant fallback
  const localRelevantVideos = useMemo(() => {
    if (!activeVideo) return [];
    const pool = videos.filter((v) => v.id !== activeVideo.id);

    const activeKeywords = (activeVideo.title + ' ' + (activeVideo.tags || []).join(' '))
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3);

    return pool
      .map((v) => {
        let score = 0;
        if (v.channelTitle && v.channelTitle === activeVideo.channelTitle) score += 60;
        if (v.category && activeVideo.category && v.category === activeVideo.category) score += 30;

        const targetText = (v.title + ' ' + (v.tags || []).join(' ')).toLowerCase();
        for (const kw of activeKeywords) {
          if (targetText.includes(kw)) score += 15;
        }

        return { video: v, score };
      })
      .sort((a, b) => b.score - a.score)
      .map((item) => item.video);
  }, [activeVideo, videos]);

  // Fetch real-time related recommendations from YouTube whenever active video changes
  useEffect(() => {
    if (!activeVideoId) return;
    let isSubscribed = true;

    const fetchRelated = async () => {
      setIsLoadingRelated(true);
      try {
        const rawYtId = activeYoutubeId || (activeVideoId.startsWith('yt-') ? activeVideoId.replace(/^yt-/, '') : '');
        const res = await fetch(
          `/api/youtube/related?videoId=${encodeURIComponent(rawYtId)}&title=${encodeURIComponent(
            activeVideoTitle || ''
          )}&channel=${encodeURIComponent(activeChannelTitle || '')}`
        );

        if (!res.ok) return;
        const data = await res.json();

        if (isSubscribed && Array.isArray(data.results) && data.results.length > 0) {
          setDynamicRelated(data.results);
        }
      } catch (err) {
        console.warn('Failed to load related videos from API:', err);
      } finally {
        if (isSubscribed) {
          setIsLoadingRelated(false);
        }
      }
    };

    fetchRelated();

    return () => {
      isSubscribed = false;
    };
  }, [activeVideoId, activeYoutubeId, activeVideoTitle, activeChannelTitle]);

  const queuedVideos = useMemo(() => {
    const byId = new Map<string, Video>();
    videos.forEach((v) => byId.set(v.id, v));
    Object.values(savedVideosMap).forEach((v) => byId.set(v.id, v));
    return queueVideoIds
      .map((id) => byId.get(id))
      .filter((v): v is Video => Boolean(v));
  }, [queueVideoIds, videos, savedVideosMap]);

  if (!activeVideo) return null;

  const owner = resolvedOwner || resolveAuthenticVideoOwner(activeVideo, liveDetails);
  const displayChannelTitle = owner.channelTitle;
  const displayChannelId = owner.channelId;
  const displayChannelHandle = owner.channelHandle;
  const displayChannelUrl = owner.channelUrl;
  const displayVerified = owner.verified;

  const displayVideoTitle =
    (watchVideoTitle && !isPlaceholderVideoTitle(watchVideoTitle) ? watchVideoTitle : null) ||
    (!isPlaceholderVideoTitle(liveDetails?.title) ? liveDetails?.title : null) ||
    activeVideo.title;

  const isSubscribed =
    subscribedChannelIds.includes(displayChannelId) ||
    subscribedChannelIds.includes(activeVideo.channelId);
  const isLiked = likedVideoIds.includes(activeVideo.id);
  const isDisliked = dislikedVideoIds.includes(activeVideo.id);
  const isSaved = watchLaterIds.includes(activeVideo.id);

  // Live metadata or fallback with preservation of authentic data
  const isPlaceholderAvatar = (url?: string) => !url || url.includes('picsum.photos') || url.includes('dicebear.com');
  const isPlaceholderSubs = (sub?: string) => !sub || sub === '100K+' || sub === '500K+' || sub === 'Subscribers' || sub === '100K';

  const displayViews = (liveDetails?.views && liveDetails.views > 0) ? liveDetails.views : activeVideo.views;
  const displayLikes = (liveDetails?.likes && liveDetails.likes > 0) ? liveDetails.likes : activeVideo.likes;

  const displaySubsRaw = (liveDetails?.subscriberCount && !isPlaceholderSubs(liveDetails.subscriberCount))
    ? liveDetails.subscriberCount
    : (!isPlaceholderSubs(activeVideo.subscriberCount) ? activeVideo.subscriberCount : (liveDetails?.subscriberCount || activeVideo.subscriberCount));
  
  const displaySubs = formatSubscriberCount(displaySubsRaw);
  const displayUploadedAt = (liveDetails?.uploadedAt && liveDetails.uploadedAt !== 'Recently') ? liveDetails.uploadedAt : activeVideo.uploadedAt;
  const displayDescription = (liveDetails?.description && liveDetails.description !== 'Tonton video di NextTube player.') ? liveDetails.description : activeVideo.description;
  
  const displayAvatar = (liveDetails?.channelAvatar && !isPlaceholderAvatar(liveDetails.channelAvatar))
    ? liveDetails.channelAvatar
    : (!isPlaceholderAvatar(activeVideo.channelAvatar) ? activeVideo.channelAvatar : (liveDetails?.channelAvatar || activeVideo.channelAvatar));

  // Final related list: dynamic API results first, fallback to relevant local videos
  const relatedVideos = dynamicRelated.length > 0 ? dynamicRelated : localRelevantVideos;

  const formatViews = (views: number): string => {
    return formatExactViews(views);
  };

  const handlePlayRelated = (video: Video) => {
    playVideoById(video.id, video);
  };

  const handleVideoEnded = () => {
    if (queueVideoIds.length > 0) {
      consumeNextInQueue();
      return;
    }
    if (isAutoplay && relatedVideos.length > 0) {
      playVideoById(relatedVideos[0].id, relatedVideos[0]);
    }
  };

  return (
    <div className="w-full max-w-[1920px] mx-auto p-3 sm:p-6 lg:px-8">
      {/* Top Drag Handle & Minimize Bar (touch drag is isolated here, won't trigger while scrolling content) */}
      <div
        id="watch-drag-handle-bar"
        onTouchStart={handleTopDragStart}
        onTouchMove={handleTopDragMove}
        onTouchEnd={handleTopDragEnd}
        className="flex items-center justify-between py-2 px-3 mb-2 text-gray-600 dark:text-gray-400 select-none bg-gray-100/70 dark:bg-[#1c1c1c]/80 backdrop-blur-md rounded-2xl border border-gray-200/60 dark:border-[#2b2b2b] transition-all"
        style={{
          transform: isDraggingDown ? `translateY(${Math.min(dragOffsetY, 80)}px)` : 'none',
          boxShadow: isDraggingDown ? '0 10px 25px -5px rgba(0,0,0,0.3)' : 'none',
        }}
      >
        <button
          id="watch-minimize-to-popup-btn"
          onClick={minimizeWatchToPopUp}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-gray-800 dark:text-gray-200 text-xs font-semibold transition-all shadow-xs active:scale-95 group cursor-pointer border border-gray-200 dark:border-[#3a3a3a]"
          title="Minimize to floating pop-up"
        >
          <ChevronDown className="w-4 h-4 text-red-500 group-hover:translate-y-0.5 transition-transform" />
          <span>Tutup / Pop-up</span>
        </button>

        {/* Pull handle indicator on mobile */}
        <div
          onClick={minimizeWatchToPopUp}
          className="flex flex-col items-center cursor-pointer group py-1 px-4"
          title="Tarik ke bawah atau klik untuk pop up"
        >
          <div
            className={`w-14 h-1.5 rounded-full transition-all duration-150 ${
              isDraggingDown ? 'bg-red-500 scale-x-110' : 'bg-gray-300 dark:bg-gray-600 group-hover:bg-red-500'
            }`}
          />
          <span className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5 font-medium">
            {isDraggingDown ? 'Lepas untuk pop-up' : 'Tarik ke bawah untuk pop-up'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            id="watch-theater-mode-btn"
            type="button"
            onClick={toggleTheaterMode}
            title={isTheaterMode ? 'Exit Theater mode (T)' : 'Theater mode (T)'}
            className={`hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
              isTheaterMode
                ? 'accent-soft-bg accent-text accent-border'
                : 'bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-gray-700 dark:text-gray-200 border-[var(--border-default)]'
            }`}
          >
            <RectangleHorizontal className="w-3.5 h-3.5" />
            <span>{isTheaterMode ? 'Default view' : 'Theater'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsShortcutsModalOpen(true)}
            title="Keyboard shortcuts (?)"
            aria-label="Show keyboard shortcuts"
            className="hidden sm:flex items-center justify-center p-1.5 rounded-full bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-gray-600 dark:text-gray-300 border border-[var(--border-default)] cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Theater Mode Full-Width Player Stage */}
      {isTheaterMode && (
        <div className="w-full max-w-[1600px] mx-auto mb-5">
          <YouTubePlayer
            key={`theater-${activeVideo.id}`}
            video={activeVideo}
            settings={sponsorBlockSettings}
            onEnded={handleVideoEnded}
          />
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6">
        {/* MAIN COLUMN: Video Player & Details */}
        <div className="flex-1 min-w-0">
          {/* Standard Mode Player */}
          {!isTheaterMode && (
            <YouTubePlayer
              key={activeVideo.id}
              video={activeVideo}
              settings={sponsorBlockSettings}
              onEnded={handleVideoEnded}
            />
          )}

          {/* Video Title */}
          <h1
            className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white mt-4 leading-snug"
            title={displayVideoTitle}
          >
            {displayVideoTitle}
          </h1>

          {/* Channel & Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 mt-3 pb-3 border-b border-gray-200 dark:border-[#272727]">
            {/* Authentic YouTube Channel Info & Subscribe Button */}
            <div className="flex items-center gap-2.5 flex-wrap">
              <div
                id="watch-channel-owner-card"
                className="flex items-center gap-3 cursor-pointer group/chan min-w-0"
                onClick={() =>
                  openChannel(
                    displayChannelTitle,
                    displayAvatar,
                    displayChannelId,
                    displayChannelHandle
                  )
                }
                title={`Buka channel ${displayChannelTitle}${displayChannelHandle ? ` (${displayChannelHandle})` : ''}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    displayAvatar ||
                    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(displayChannelTitle || 'YT')}&backgroundColor=e11d48,2563eb,d97706`
                  }
                  alt={displayChannelTitle}
                  className="w-10 h-10 rounded-full object-cover border border-gray-200 dark:border-[#383838] group-hover/chan:opacity-80 transition-opacity shrink-0"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(displayChannelTitle || 'YT')}&backgroundColor=e11d48,2563eb,d97706`;
                  }}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-sm text-gray-900 dark:text-white group-hover/chan:underline truncate max-w-[200px] sm:max-w-[280px]">
                      {displayChannelTitle}
                    </span>
                    {displayVerified && (
                      <CheckCircle2 className="w-4 h-4 text-gray-500 fill-gray-400/20 shrink-0" />
                    )}
                    {displayChannelHandle && (
                      <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 truncate max-w-[160px]">
                        {displayChannelHandle}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-gray-500 dark:text-gray-400 font-medium block">
                    {displaySubs || 'Akun YouTube Asli'}
                  </span>
                </div>
              </div>

              <button
                id="watch-subscribe-btn"
                onClick={() => toggleSubscribe(displayChannelId)}
                className={`ml-1 px-4 py-2 rounded-full text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                  isSubscribed
                    ? 'bg-gray-200 dark:bg-[#272727] text-gray-800 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-[#333]'
                    : 'bg-black text-white dark:bg-white dark:text-black hover:opacity-90'
                }`}
              >
                {isSubscribed ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 fill-blue-500/20" />
                    <span>Disubscribe</span>
                  </>
                ) : (
                  <span>Subscribe</span>
                )}
              </button>

              {displayChannelUrl && (
                <a
                  id="watch-open-youtube-channel-btn"
                  href={displayChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Buka akun YouTube asli ${displayChannelTitle}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/50 hover:bg-red-100 dark:hover:bg-red-950/50 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>YouTube</span>
                </a>
              )}
            </div>

            {/* Action Buttons (Like, Dislike, Share, Save) */}
            <div className="flex items-center gap-2 overflow-x-auto">
              {/* Like / Dislike pill */}
              <div className="flex items-center rounded-full bg-gray-100 dark:bg-[#272727] p-0.5 border border-gray-200 dark:border-[#383838]">
                <button
                  id="watch-like-btn"
                  onClick={() => toggleLikeVideo(activeVideo.id, activeVideo)}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-l-full text-xs font-semibold transition-colors hover:bg-gray-200 dark:hover:bg-[#333] cursor-pointer active:scale-95 ${
                    isLiked ? 'text-blue-600 dark:text-blue-400' : 'text-gray-800 dark:text-gray-200'
                  }`}
                >
                  <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-blue-600 dark:fill-blue-400' : ''}`} />
                  <span>{formatCompactViews(displayLikes + (isLiked ? 1 : 0))}</span>
                </button>
                <div className="w-px h-5 bg-gray-300 dark:bg-[#3e3e3e]" />
                <button
                  id="watch-dislike-btn"
                  onClick={() => toggleDislikeVideo(activeVideo.id)}
                  className={`px-3 py-1.5 rounded-r-full text-xs font-semibold transition-colors hover:bg-gray-200 dark:hover:bg-[#333] cursor-pointer active:scale-95 ${
                    isDisliked ? 'text-red-500' : 'text-gray-800 dark:text-gray-200'
                  }`}
                >
                  <ThumbsDown className={`w-4 h-4 ${isDisliked ? 'fill-red-500' : ''}`} />
                </button>
              </div>

              {/* Share Button */}
              <button
                id="watch-share-btn"
                onClick={() => setShareModalVideo(activeVideo)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-gray-100 dark:bg-[#272727] hover:bg-gray-200 dark:hover:bg-[#333] border border-gray-200 dark:border-[#383838] text-xs font-semibold text-gray-800 dark:text-gray-200 transition-colors"
              >
                <Share2 className="w-4 h-4" />
                <span>Share</span>
              </button>

              {/* Save / Watch Later */}
              <button
                id="watch-save-btn"
                onClick={() => toggleWatchLater(activeVideo.id, activeVideo)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-full border border-gray-200 dark:border-[#383838] text-xs font-semibold transition-colors cursor-pointer ${
                  isSaved
                    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-200'
                    : 'bg-gray-100 dark:bg-[#272727] hover:bg-gray-200 dark:hover:bg-[#333] text-gray-800 dark:text-gray-200'
                }`}
              >
                {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                <span>{isSaved ? 'Saved' : 'Watch Later'}</span>
              </button>

              {/* Add to Playlist */}
              <button
                id="watch-add-playlist-btn"
                type="button"
                onClick={() => setPlaylistModalVideo(activeVideo)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gray-100 dark:bg-[#272727] hover:bg-gray-200 dark:hover:bg-[#333] border border-gray-200 dark:border-[#383838] text-xs font-semibold text-gray-800 dark:text-gray-200 transition-colors cursor-pointer"
              >
                <ListPlus className="w-4 h-4" />
                <span>Playlist</span>
              </button>

              {/* Playback Speed Quick Control */}
              <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-gray-100 dark:bg-[#272727] border border-gray-200 dark:border-[#383838] text-xs font-semibold text-gray-800 dark:text-gray-200">
                <Gauge className="w-3.5 h-3.5 text-gray-500" />
                <select
                  aria-label="Playback speed"
                  value={playbackPreferences.defaultPlaybackRate}
                  onChange={(e) => {
                    const rate = parseFloat(e.target.value);
                    updatePlaybackPreferences({ defaultPlaybackRate: rate });
                    dispatchPlayerCommand('set-rate', rate);
                  }}
                  className="bg-transparent text-xs font-semibold focus:outline-none cursor-pointer"
                >
                  {PLAYBACK_RATES.map((rate) => (
                    <option key={rate} value={rate} className="bg-white dark:bg-[#181818]">
                      {rate === 1 ? '1x' : `${rate}x`}
                    </option>
                  ))}
                </select>
              </div>

              {/* Loop Toggle */}
              <button
                id="watch-loop-btn"
                type="button"
                onClick={() => updatePlaybackPreferences({ loopVideo: !playbackPreferences.loopVideo })}
                title={playbackPreferences.loopVideo ? 'Disable loop' : 'Loop video'}
                aria-pressed={playbackPreferences.loopVideo}
                className={`p-2 rounded-full border transition-colors cursor-pointer ${
                  playbackPreferences.loopVideo
                    ? 'accent-soft-bg accent-text accent-border'
                    : 'bg-gray-100 dark:bg-[#272727] hover:bg-gray-200 dark:hover:bg-[#333] border-gray-200 dark:border-[#383838] text-gray-700 dark:text-gray-200'
                }`}
              >
                <Repeat className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Description Card */}
          <Surface
            id="watch-video-description-card"
            muted
            className="mt-4 p-4 text-xs sm:text-sm text-gray-800 dark:text-gray-200 transition-all"
          >
            {/* Header info (views, date, category) */}
            <div className="flex items-center gap-2 font-bold text-gray-900 dark:text-white mb-2.5 flex-wrap">
              <span>{formatViews(displayViews)} views</span>
              <span className="text-gray-400 dark:text-gray-500">•</span>
              <span>{displayUploadedAt}</span>
              {activeVideo.category && (
                <span className="px-2 py-0.5 bg-gray-200 dark:bg-[#282828] text-gray-700 dark:text-gray-300 rounded-md text-xs font-medium">
                  {activeVideo.category}
                </span>
              )}
            </div>

            {/* Description Body (Full expansion or 3-line clamp) */}
            <div
              className={`leading-relaxed whitespace-pre-wrap break-words text-gray-700 dark:text-gray-300 transition-all ${
                isDescExpanded ? 'max-h-none' : 'line-clamp-3'
              }`}
            >
              {renderDescriptionText(displayDescription)}
            </div>

            {/* Tags */}
            {activeVideo.tags && activeVideo.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3 pt-2.5 border-t border-gray-200/60 dark:border-[#262626]">
                {Array.from(new Set(activeVideo.tags)).map((tag, idx) => (
                  <span
                    key={`watch-tag-${tag}-${idx}`}
                    className="text-xs text-red-600 dark:text-red-400 hover:underline font-medium cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      addSearchHistory(tag);
                      setSearchQuery(tag);
                      setCurrentView('home');
                    }}
                  >
                    #{tag.replace(/\s+/g, '')}
                  </span>
                ))}
              </div>
            )}

            {/* Expand / Collapse Button */}
            <div className="mt-3 flex items-center justify-between pt-1">
              <button
                id="watch-toggle-desc-btn"
                type="button"
                className="text-xs font-bold text-gray-900 dark:text-white hover:text-red-600 dark:hover:text-red-400 flex items-center gap-1 transition-colors cursor-pointer py-1"
                onClick={() => setIsDescExpanded(!isDescExpanded)}
              >
                {isDescExpanded ? (
                  <>
                    <span>Tampilkan lebih sedikit</span>
                    <ChevronUp className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <span>Tampilkan lebih banyak / Selengkapnya</span>
                    <ChevronDown className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </Surface>

          {/* Comments Section Component */}
          <CommentSection videoId={activeVideo.id} commentsCount={activeVideo.commentsCount} />
        </div>

        {/* RIGHT SIDEBAR: Playback Queue + Up Next / Related Videos */}
        <div className="w-full lg:w-96 shrink-0 space-y-4">
          {/* Up Next Playback Queue Panel */}
          {queuedVideos.length > 0 && (
            <Surface
              id="watch-playback-queue-panel"
              muted
              className="p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ListMusic className="w-4 h-4 accent-text" />
                  <span className="text-xs font-bold text-gray-900 dark:text-white">
                    Playback Queue ({queuedVideos.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={clearQueue}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 hover:text-red-500 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              </div>

              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
                {queuedVideos.map((qVid, qIdx) => (
                  <div
                    key={`queue-item-${qVid.id}`}
                    className="flex items-center gap-2 p-1.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] group/q"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        removeFromQueue(qVid.id);
                        playVideoById(qVid.id, qVid);
                      }}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="w-16 aspect-video rounded-md overflow-hidden bg-black shrink-0 relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={qVid.thumbnailUrl}
                          alt={qVid.title}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-gray-900 dark:text-white line-clamp-1">
                          {qVid.title}
                        </p>
                        <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
                          {qVid.channelTitle}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={qIdx === 0}
                        onClick={() => reorderQueue(qIdx, qIdx - 1)}
                        aria-label="Move up in queue"
                        className="p-1 rounded text-gray-400 hover:text-gray-800 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={qIdx === queuedVideos.length - 1}
                        onClick={() => reorderQueue(qIdx, qIdx + 1)}
                        aria-label="Move down in queue"
                        className="p-1 rounded text-gray-400 hover:text-gray-800 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromQueue(qVid.id)}
                        aria-label="Remove from queue"
                        className="p-1 rounded text-gray-400 hover:text-red-500 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Surface>
          )}

          {/* Autoplay header */}
          <div className="flex items-center justify-between px-1 pb-1">
            <span className="text-sm font-bold text-gray-900 dark:text-white">Up next</span>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500 dark:text-gray-400">Autoplay</span>
              <button
                id="watch-toggle-autoplay-btn"
                onClick={() => updatePlaybackPreferences({ autoplayNext: !isAutoplay })}
                aria-label="Toggle autoplay next video"
                className={`w-9 h-5 rounded-full transition-colors relative cursor-pointer ${
                  isAutoplay ? 'accent-bg' : 'bg-gray-300 dark:bg-[#404040]'
                }`}
              >
                <div
                  className={`w-3.5 h-3.5 rounded-full bg-white transition-transform absolute top-0.75 ${
                    isAutoplay ? 'right-0.75' : 'left-0.75'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Related Video Cards list */}
          <div className="space-y-3">
            {isLoadingRelated && relatedVideos.length === 0 && (
              <div className="flex items-center justify-center py-6 gap-2 text-xs text-gray-500">
                <Loader2 className="w-4 h-4 animate-spin text-red-600" />
                <span>Loading recommended videos...</span>
              </div>
            )}
            {relatedVideos.map((video, idx) => (
              <RelatedVideoRow
                key={`related-${video.id}-${idx}`}
                video={video}
                onPlay={handlePlayRelated}
                onAddToQueue={addToQueue}
                isQueued={queueVideoIds.includes(video.id)}
                onOpenChannel={(title, avatar) =>
                  openChannel(title, avatar, video.channelId, video.channelHandle)
                }
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
