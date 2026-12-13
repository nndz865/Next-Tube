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
  Tv,
  Focus,
  Link2,
  Check,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { usePlayerPlayback } from '@/context/PlayerPlaybackContext';
import { useLanguage } from '@/context/LanguageContext';
import { CommentSection } from './CommentSection';
import { YouTubePlayer } from './YouTubePlayer';
import { TranscriptPanel } from './TranscriptPanel';
import { VideoNotesPanel } from './VideoNotesPanel';
import { SleepTimerControl } from './SleepTimerControl';
import { ABLoopControl } from './ABLoopControl';
import { LiveChatReplayPanel } from './LiveChatReplayPanel';
import { SleepTimerState } from '@/lib/sleep-timer';
import { ABLoopState, EMPTY_AB_LOOP } from '@/lib/ab-loop';
import { Video } from '@/types';
import { useDeArrow } from '@/hooks/useDeArrow';
import { useMediaSession } from '@/hooks/useMediaSession';
import { formatCompactViews, formatExactViews } from '@/lib/youtube-views';
import {
  isPlaceholderChannelTitle,
  isPlaceholderVideoTitle,
  isRealYouTubeChannelId,
  resolveAuthenticVideoOwner,
} from '@/lib/youtube-owner';
import { Surface } from '@/components/common';
import { PLAYBACK_RATES } from '@/lib/shortcuts';
import { extractVideoChapters, parseTimestampToSeconds } from '@/lib/chapters';
import { buildAppUrl } from '@/lib/url-state';
import { formatNoteTimestamp } from '@/lib/video-notes';

const viewsNumberFormatter = new Intl.NumberFormat();

const RelatedVideoRow: React.FC<{
  video: Video;
  onPlay: (video: Video) => void;
  onAddToQueue: (video: Video) => void;
  isQueued: boolean;
  onOpenChannel: (channelTitle: string, channelAvatar: string) => void;
}> = React.memo(({ video, onPlay, onAddToQueue, isQueued, onOpenChannel }) => {
  const { title: displayTitle, thumbnailUrl: displayThumbnail } = useDeArrow(video);

  return (
    <div
      id={`related-video-${video.id}`}
      onClick={() => onPlay(video)}
      className="cv-row flex gap-3 group cursor-pointer p-1.5 rounded-xl hover:bg-gray-100 dark:hover:bg-[#202020] active:scale-[0.99] transition-[background-color,transform] duration-150 relative"
    >
      {/* Mini thumbnail */}
      <div className="relative w-40 aspect-video rounded-lg overflow-hidden bg-black shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={displayThumbnail || video.thumbnailUrl}
          alt={displayTitle || video.title}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200 will-change-transform"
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
          {viewsNumberFormatter.format(video.views)} views • {video.uploadedAt}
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
});

RelatedVideoRow.displayName = 'RelatedVideoRow';

// Helper to format subscriber count accurately
const formatSubscriberCount = (subText: string | undefined): string => {
  if (!subText) return 'Subscribers';
  const clean = subText.trim();
  if (/(?:subscribers?|pelanggan|pengikut|abonnés|suscriptores)$/i.test(clean)) {
    return clean;
  }
  return `${clean} subscribers`;
};

// Helper to auto-linkify URLs AND clickable video timestamps inside the video description
const renderDescriptionText = (
  text: string,
  onSeekSeconds?: (seconds: number) => void
) => {
  if (!text) return 'Tidak ada deskripsi video.';

  const tokenRegex = /(https?:\/\/[^\s]+|\b(?:\d{1,2}:)?[0-5]?\d:[0-5]\d\b)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, index) => {
    if (/^https?:\/\//.test(part)) {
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
    const seconds = parseTimestampToSeconds(part);
    if (seconds !== null && onSeekSeconds) {
      return (
        <button
          key={index}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSeekSeconds(seconds);
          }}
          className="text-blue-600 dark:text-blue-400 hover:underline font-semibold tabular-nums cursor-pointer"
          title={`Lompat ke ${part}`}
        >
          {part}
        </button>
      );
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
};

export const WatchPage: React.FC = () => {
  const {
    activeVideo,
    videos,
    playVideoById,
    updateVideoMetadata,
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
  const {
    isPlayerPlaying,
    playerCurrentTime,
    playerDuration,
    setIsPlayerPlaying,
    livePlayerTimeRef,
  } = usePlayerPlayback();
  const { t } = useLanguage();

  const [sleepTimer, setSleepTimer] = useState<SleepTimerState>({ mode: 'off', endsAt: null });
  const [sleepExpiredNotice, setSleepExpiredNotice] = useState(false);
  const [abLoop, setAbLoop] = useState<ABLoopState>(EMPTY_AB_LOOP);
  const [isFocusMode, setIsFocusMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('nexttube_focus_mode') === '1';
    } catch {
      return false;
    }
  });
  const [isAmbientEnabled, setIsAmbientEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem('nexttube_ambient_mode');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [copiedTimestampLabel, setCopiedTimestampLabel] = useState<string | null>(null);

  const toggleFocusMode = () => {
    setIsFocusMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('nexttube_focus_mode', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const toggleAmbientMode = () => {
    setIsAmbientEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('nexttube_ambient_mode', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const handleCopyTimestampLink = async () => {
    if (!activeVideo) return;
    const secs = Math.max(0, Math.floor(livePlayerTimeRef.current || playerCurrentTime || 0));
    const relUrl = buildAppUrl({
      currentView: 'watch',
      activeVideoYoutubeId: activeVideo.youtubeId,
      startTimeSeconds: secs > 0 ? secs : undefined,
    });
    const fullUrl =
      typeof window !== 'undefined' ? `${window.location.origin}${relUrl}` : relUrl;
    const label = formatNoteTimestamp(secs);
    try {
      await navigator.clipboard.writeText(fullUrl);
    } catch {
      // Clipboard API may be unavailable in non-HTTPS contexts
    }
    setCopiedTimestampLabel(label);
    window.setTimeout(() => setCopiedTimestampLabel(null), 2500);
  };

  const { title: watchVideoTitle } = useDeArrow(activeVideo);
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const isAutoplay = playbackPreferences.autoplayNext;
  const isTheaterMode = playbackPreferences.theaterMode;
  const [dynamicRelated, setDynamicRelated] = useState<Video[]>([]);
  const [isLoadingRelated, setIsLoadingRelated] = useState(false);
  const [channelVideosState, setChannelVideosState] = useState<{
    key: string;
    videos: Video[];
    continuation: string | null;
    loading: boolean;
    loadingMore: boolean;
  }>({
    key: '',
    videos: [],
    continuation: null,
    loading: false,
    loadingMore: false,
  });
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

          // Upgrade activeVideo & savedVideosMap so deep-linked videos get authentic title/owner across Like/Save/MiniPlayer
          updateVideoMetadata(activeVideoId, fetched);

          if (fetched.channelTitle && !isPlaceholderChannelTitle(fetched.channelTitle)) {
            updateChannelInState(
              {
                id: fetched.channelId || activeChannelId || `c-${rawYtId}`,
                title: fetched.channelTitle,
                avatar: fetched.channelAvatar || '',
                banner: '',
                handle: fetched.channelHandle || '',
                subscribers: fetched.subscriberCount || '',
                verified: Boolean(fetched.verified),
                videosCount: 0,
                description: '',
                joinedDate: 'Bergabung di YouTube',
                viewsCount: '',
              },
              activeChannelId || undefined
            );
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
  }, [activeVideoId, activeYoutubeId, activeChannelId, updateChannelInState, updateVideoMetadata]);

  const resolvedChannelIdForFetch = resolvedOwner?.channelId || '';
  const resolvedChannelHandleForFetch = resolvedOwner?.channelHandle || '';
  const resolvedChannelTitleForFetch = resolvedOwner?.channelTitle || '';
  const resolvedChannelAvatarForFetch =
    (liveDetails?.channelAvatar &&
    !liveDetails.channelAvatar.includes('picsum.photos') &&
    !liveDetails.channelAvatar.includes('dicebear.com')
      ? liveDetails.channelAvatar
      : activeVideo?.channelAvatar) || '';

  // Fetch real-time live channel details (authentic avatar, @handle, exact subscribers) prioritizing UC... ID
  useEffect(() => {
    if (!activeVideoId || !channelLookupQuery) return;
    let isSubscribedEffect = true;

    const chParams = new URLSearchParams();
    if (isRealYouTubeChannelId(resolvedChannelIdForFetch)) {
      chParams.set('channelId', resolvedChannelIdForFetch);
    }
    if (resolvedChannelHandleForFetch && resolvedChannelHandleForFetch.startsWith('@')) {
      chParams.set('handle', resolvedChannelHandleForFetch);
    }
    if (resolvedChannelTitleForFetch && !isPlaceholderChannelTitle(resolvedChannelTitleForFetch)) {
      chParams.set('title', resolvedChannelTitleForFetch);
    }
    if (!chParams.toString()) chParams.set('q', channelLookupQuery);

    fetch(`/api/youtube/channel?${chParams.toString()}`)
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
  }, [
    activeVideoId,
    channelLookupQuery,
    resolvedChannelIdForFetch,
    resolvedChannelHandleForFetch,
    resolvedChannelTitleForFetch,
  ]);

  // Fetch ALL authentic videos belonging to the active video's real YouTube channel (with continuation pagination)

  useEffect(() => {
    if (!channelLookupQuery) return;
    let cancelled = false;

    const params = new URLSearchParams({ tab: 'videos' });
    if (isRealYouTubeChannelId(resolvedChannelIdForFetch)) {
      params.set('channelId', resolvedChannelIdForFetch);
    }
    if (resolvedChannelHandleForFetch) {
      params.set('handle', resolvedChannelHandleForFetch);
    }
    if (resolvedChannelTitleForFetch && !isPlaceholderChannelTitle(resolvedChannelTitleForFetch)) {
      params.set('title', resolvedChannelTitleForFetch);
    }
    if (resolvedChannelAvatarForFetch) {
      params.set('avatar', resolvedChannelAvatarForFetch);
    }

    fetch(`/api/youtube/channel/videos?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.videos)) {
          setChannelVideosState({
            key: channelLookupQuery,
            videos: data.videos,
            continuation: data.continuation || null,
            loading: false,
            loadingMore: false,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setChannelVideosState((prev) =>
            prev.key === channelLookupQuery ? { ...prev, loading: false } : prev
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    channelLookupQuery,
    resolvedChannelIdForFetch,
    resolvedChannelHandleForFetch,
    resolvedChannelTitleForFetch,
    resolvedChannelAvatarForFetch,
  ]);

  const handleLoadMoreChannelVideos = async () => {
    if (
      channelVideosState.key !== channelLookupQuery ||
      !channelVideosState.continuation ||
      channelVideosState.loadingMore
    ) {
      return;
    }

    setChannelVideosState((prev) => ({ ...prev, loadingMore: true }));
    try {
      const params = new URLSearchParams({
        tab: 'videos',
        continuation: channelVideosState.continuation,
      });
      if (isRealYouTubeChannelId(resolvedChannelIdForFetch)) {
        params.set('channelId', resolvedChannelIdForFetch);
      }
      if (resolvedChannelHandleForFetch) {
        params.set('handle', resolvedChannelHandleForFetch);
      }
      if (resolvedChannelTitleForFetch && !isPlaceholderChannelTitle(resolvedChannelTitleForFetch)) {
        params.set('title', resolvedChannelTitleForFetch);
      }
      if (resolvedChannelAvatarForFetch) {
        params.set('avatar', resolvedChannelAvatarForFetch);
      }

      const res = await fetch(`/api/youtube/channel/videos?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.videos)) {
        setChannelVideosState((prev) => {
          if (prev.key !== channelLookupQuery) return prev;
          const existingIds = new Set(prev.videos.map((v) => v.youtubeId));
          const merged = [...prev.videos];
          for (const v of data.videos as Video[]) {
            if (!existingIds.has(v.youtubeId)) {
              existingIds.add(v.youtubeId);
              merged.push(v);
            }
          }
          return {
            ...prev,
            videos: merged,
            continuation: data.continuation || null,
            loadingMore: false,
          };
        });
      }
    } catch {
      // handled in finally
    } finally {
      setChannelVideosState((prev) => (prev.loadingMore ? { ...prev, loadingMore: false } : prev));
    }
  };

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

  const displayTitleForSession =
    (watchVideoTitle && !isPlaceholderVideoTitle(watchVideoTitle) ? watchVideoTitle : '') ||
    liveDetails?.title ||
    activeVideo?.title ||
    '';
  const displayArtistForSession =
    resolvedOwner?.channelTitle || activeVideo?.channelTitle || '';

  useMediaSession({
    enabled: Boolean(activeVideo),
    title: displayTitleForSession,
    artist: displayArtistForSession,
    youtubeId: activeVideo?.youtubeId,
    artworkUrl: activeVideo?.thumbnailUrl,
    isPlaying: isPlayerPlaying,
    duration: playerDuration,
    position: playerCurrentTime,
    playbackRate: playbackPreferences.defaultPlaybackRate,
    onPlay: () => dispatchPlayerCommand('play'),
    onPause: () => dispatchPlayerCommand('pause'),
    onSeekBackward: () => dispatchPlayerCommand('seek-delta', -10),
    onSeekForward: () => dispatchPlayerCommand('seek-delta', 10),
    onNextTrack: queueVideoIds.length > 0 ? () => consumeNextInQueue() : undefined,
  });

  if (!activeVideo) return null;

  const owner = resolvedOwner || resolveAuthenticVideoOwner(activeVideo, liveDetails);
  const displayChannelTitle = owner.channelTitle;
  const displayChannelId = owner.channelId;
  const displayChannelHandle = owner.channelHandle;
  const displayVerified = owner.verified;

  const activeChannelVideos =
    channelVideosState.key === channelLookupQuery ? channelVideosState.videos : [];
  const activeChannelContinuation =
    channelVideosState.key === channelLookupQuery ? channelVideosState.continuation : null;
  const isLoadingChannelUploads =
    Boolean(channelLookupQuery) && channelVideosState.key !== channelLookupQuery;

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

  const handleSleepTimerExpired = () => {
    dispatchPlayerCommand('pause');
    setIsPlayerPlaying(false);
    setSleepExpiredNotice(true);
  };

  const handleVideoEnded = () => {
    if (sleepTimer.mode === 'end-of-video') {
      setSleepTimer({ mode: 'off', endsAt: null });
      handleSleepTimerExpired();
      return;
    }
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
        className="relative z-30 flex items-center justify-between py-2 px-3 mb-2 text-gray-600 dark:text-gray-400 select-none bg-gray-100/70 dark:bg-[#1c1c1c]/80 backdrop-blur-md rounded-2xl border border-gray-200/60 dark:border-[#2b2b2b] transition-all"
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

        <div className="flex items-center gap-2 flex-wrap">
          <ABLoopControl
            loopState={abLoop}
            getCurrentTime={() => livePlayerTimeRef.current || playerCurrentTime || 0}
            onChange={setAbLoop}
          />

          <SleepTimerControl
            timerState={sleepTimer}
            onChange={(next) => {
              setSleepExpiredNotice(false);
              setSleepTimer(next);
            }}
            onTimerExpired={handleSleepTimerExpired}
          />

          <button
            id="watch-focus-mode-btn"
            type="button"
            onClick={toggleFocusMode}
            title={t('focus.title')}
            aria-pressed={isFocusMode}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
              isFocusMode
                ? 'accent-soft-bg accent-text accent-border'
                : 'bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-gray-700 dark:text-gray-200 border-[var(--border-default)]'
            }`}
          >
            <Focus className="w-3.5 h-3.5" />
            <span>{isFocusMode ? t('focus.active') : t('focus.label')}</span>
          </button>

          <button
            id="watch-ambient-mode-btn"
            type="button"
            onClick={toggleAmbientMode}
            title={t('ambient.title')}
            aria-pressed={isAmbientEnabled}
            className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
              isAmbientEnabled
                ? 'accent-soft-bg accent-text accent-border'
                : 'bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-gray-700 dark:text-gray-200 border-[var(--border-default)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('ambient.label')}</span>
          </button>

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

      {sleepExpiredNotice && (
        <div
          id="watch-sleep-expired-banner"
          role="status"
          className="mb-3 px-4 py-2.5 rounded-2xl accent-soft-bg border accent-border flex items-center justify-between gap-2 text-xs font-semibold text-gray-900 dark:text-white"
        >
          <span>{t('sleep.expiredNotice')}</span>
          <button
            type="button"
            onClick={() => setSleepExpiredNotice(false)}
            className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Dismiss sleep timer notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Single Persistent Player Container — toggles Theater/Standard/Focus via CSS so playback never resets */}
      <div
        className={
          isTheaterMode || isFocusMode
            ? 'flex flex-col gap-6'
            : 'flex flex-col lg:flex-row gap-6'
        }
      >
        {/* MAIN COLUMN: Video Player & Details */}
        <div className={isFocusMode ? 'flex-1 min-w-0 max-w-5xl mx-auto w-full' : 'flex-1 min-w-0'}>
          <div className={`relative ${isTheaterMode ? 'w-full max-w-[1600px] mx-auto mb-2' : 'w-full'}`}>
            {isAmbientEnabled && activeVideo.thumbnailUrl && (
              <div
                id="watch-ambient-glow"
                aria-hidden="true"
                className="hidden dark:block motion-reduce:hidden pointer-events-none absolute -inset-4 -z-10 rounded-3xl opacity-35 blur-3xl scale-105 bg-cover bg-center transition-opacity duration-500"
                style={{ backgroundImage: `url(${activeVideo.thumbnailUrl})` }}
              />
            )}
            <YouTubePlayer
              key={activeVideo.id}
              video={activeVideo}
              settings={sponsorBlockSettings}
              onEnded={handleVideoEnded}
              abLoop={abLoop}
            />
          </div>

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
                    e.currentTarget.onerror = null;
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
                onClick={() => toggleSubscribe(displayChannelId, activeVideo.channelId)}
                className={`ml-1 px-4 py-2 rounded-full text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                  isSubscribed
                    ? 'bg-gray-200 dark:bg-[#272727] text-gray-800 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-[#333]'
                    : 'bg-black text-white dark:bg-white dark:text-black hover:opacity-90'
                }`}
              >
                {isSubscribed ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 fill-blue-500/20" />
                    <span>{t('actions.subscribed')}</span>
                  </>
                ) : (
                  <span>{t('actions.subscribe')}</span>
                )}
              </button>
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
                <span>{t('actions.share')}</span>
              </button>

              {/* Copy Timestamp Link */}
              <button
                id="watch-copy-timestamp-link-btn"
                type="button"
                onClick={() => void handleCopyTimestampLink()}
                className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-gray-100 dark:bg-[#272727] hover:bg-gray-200 dark:hover:bg-[#333] border border-gray-200 dark:border-[#383838] text-xs font-semibold text-gray-800 dark:text-gray-200 transition-colors cursor-pointer tabular-nums shrink-0"
              >
                {copiedTimestampLabel ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {t('watch.copiedTimeLink', { time: copiedTimestampLabel })}
                    </span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    <span>
                      {t('watch.copyTimeLink', { time: formatNoteTimestamp(playerCurrentTime) })}
                    </span>
                  </>
                )}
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
                <span>{isSaved ? t('actions.saved') : t('views.watchLater')}</span>
              </button>

              {/* Add to Playlist */}
              <button
                id="watch-add-playlist-btn"
                type="button"
                onClick={() => setPlaylistModalVideo(activeVideo)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gray-100 dark:bg-[#272727] hover:bg-gray-200 dark:hover:bg-[#333] border border-gray-200 dark:border-[#383838] text-xs font-semibold text-gray-800 dark:text-gray-200 transition-colors cursor-pointer"
              >
                <ListPlus className="w-4 h-4" />
                <span>{t('actions.playlist')}</span>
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
            {/* Interactive Video Chapters Strip (auto-extracted from description timestamps) */}
            {(() => {
              const chapters = extractVideoChapters(displayDescription);
              if (chapters.length === 0) return null;
              return (
                <div
                  id="watch-video-chapters"
                  className="mb-3 pb-3 border-b border-gray-200/70 dark:border-[#2a2a2a]"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                    <Clock className="w-3.5 h-3.5 accent-text" />
                    <span>Chapters ({chapters.length})</span>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto overscroll-x-contain no-scrollbar pb-1">
                    {chapters.map((ch) => (
                      <button
                        key={`ch-${ch.startSeconds}`}
                        type="button"
                        onClick={() => {
                          dispatchPlayerCommand('seek-to', ch.startSeconds);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#222222] hover:bg-gray-100 dark:hover:bg-[#2d2d2d] border border-gray-200 dark:border-[#333] text-xs transition-colors cursor-pointer"
                        title={`${ch.formattedTime} — ${ch.title}`}
                      >
                        <span className="font-mono font-bold text-[11px] accent-text tabular-nums">
                          {ch.formattedTime}
                        </span>
                        <span className="max-w-[180px] truncate font-medium text-gray-800 dark:text-gray-200">
                          {ch.title}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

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
              {renderDescriptionText(displayDescription, (secs) => {
                dispatchPlayerCommand('seek-to', secs);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              })}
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
                    <span>{t('actions.showLess')}</span>
                    <ChevronUp className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <span>{t('actions.showMore')}</span>
                    <ChevronDown className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </Surface>

          {/* Interactive YouTube Transcript & Search-in-Video */}
          <TranscriptPanel
            key={activeVideo.youtubeId}
            youtubeId={activeVideo.youtubeId}
            currentTime={playerCurrentTime}
            onSeekTo={(secs) => {
              dispatchPlayerCommand('seek-to', secs);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />

          {/* Local-First Timestamped Video Notes */}
          <VideoNotesPanel
            key={`notes-${activeVideo.id}`}
            videoId={activeVideo.id}
            youtubeId={activeVideo.youtubeId}
            videoTitle={displayVideoTitle}
            currentTime={playerCurrentTime}
            getLiveTime={() => livePlayerTimeRef.current}
            onSeek={(secs) => {
              dispatchPlayerCommand('seek-to', secs);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />

          {/* All Authentic Videos from This YouTube Account (hidden in Focus Mode) */}
          {!isFocusMode && (isLoadingChannelUploads || activeChannelVideos.length > 0) && (
            <Surface
              id="watch-channel-all-videos-section"
              className="mt-5 p-4 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-default)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Tv className="w-4 h-4 accent-text shrink-0" />
                  <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white truncate">
                    Semua Video dari {displayChannelTitle}
                  </h2>
                  {activeChannelVideos.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-600 dark:text-gray-300 shrink-0">
                      {activeChannelVideos.length} video{activeChannelContinuation ? '+' : ''}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openChannel(
                      displayChannelTitle,
                      displayAvatar,
                      displayChannelId,
                      displayChannelHandle
                    )
                  }
                  className="text-xs font-semibold accent-text hover:underline cursor-pointer shrink-0"
                >
                  Buka Halaman Channel
                </button>
              </div>

              {isLoadingChannelUploads ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={`ch-vid-skel-${idx}`} className="animate-pulse space-y-2">
                      <div className="aspect-video rounded-xl bg-gray-200 dark:bg-[#242424]" />
                      <div className="h-3.5 bg-gray-200 dark:bg-[#242424] rounded w-11/12" />
                      <div className="h-3 bg-gray-200 dark:bg-[#242424] rounded w-1/2" />
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                    {activeChannelVideos.map((cv) => {
                      const isCurrent = cv.youtubeId === activeVideo.youtubeId;
                      return (
                        <div
                          key={`watch-ch-vid-${cv.youtubeId}`}
                          onClick={() => playVideoById(cv.id, cv)}
                          className={`cv-card group cursor-pointer rounded-xl overflow-hidden border transition-[border-color,transform] duration-150 active:scale-[0.985] flex flex-col ${
                            isCurrent
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                              : 'border-[var(--border-default)] bg-[var(--bg-secondary)] hover:border-gray-400 dark:hover:border-[#444]'
                          }`}
                        >
                          <div className="relative aspect-video bg-black overflow-hidden">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={cv.thumbnailUrl}
                              alt={cv.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
                              onError={(e) => {
                                e.currentTarget.src = `https://i.ytimg.com/vi/${cv.youtubeId}/hqdefault.jpg`;
                              }}
                            />
                            {isCurrent && (
                              <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold text-white accent-bg shadow-xs">
                                Sedang Diputar
                              </span>
                            )}
                            {cv.duration && cv.duration !== '0:00' && (
                              <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-white text-[10px] font-semibold">
                                {cv.duration}
                              </span>
                            )}
                          </div>
                          <div className="p-2.5 flex-1 flex flex-col justify-between gap-1">
                            <h3
                              className="text-xs font-semibold text-gray-900 dark:text-gray-100 line-clamp-2 leading-snug group-hover:text-[var(--accent)] transition-colors"
                              title={cv.title}
                            >
                              {cv.title}
                            </h3>
                            <p className="text-[11px] text-gray-500 dark:text-gray-400">
                              {cv.views > 0 ? `${formatCompactViews(cv.views)} views • ` : ''}
                              {cv.uploadedAt}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {activeChannelContinuation && (
                    <div className="flex justify-center pt-2">
                      <button
                        id="watch-load-more-channel-videos-btn"
                        type="button"
                        disabled={channelVideosState.loadingMore}
                        onClick={handleLoadMoreChannelVideos}
                        className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-semibold bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-default)] text-gray-900 dark:text-white transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {channelVideosState.loadingMore ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Memuat video lainnya...</span>
                          </>
                        ) : (
                          <span>Muat Lebih Banyak Video ({displayChannelTitle})</span>
                        )}
                      </button>
                    </div>
                  )}
                </>
              )}
            </Surface>
          )}

          {/* Comments Section Component (hidden in Focus Mode) */}
          {!isFocusMode && (
            <CommentSection
              videoId={activeVideo.id}
              youtubeId={activeVideo.youtubeId}
              commentsCount={activeVideo.commentsCount}
              onSeekSeconds={(secs) => {
                dispatchPlayerCommand('seek-to', secs);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}
        </div>

        {/* RIGHT SIDEBAR: Live Chat Replay + Playback Queue + Up Next / Related Videos (hidden in Focus Mode) */}
        {!isFocusMode && (
        <div id="watch-right-sidebar" className="w-full lg:w-96 shrink-0 space-y-4">
          {/* Authentic YouTube Live Chat Replay (auto-hides on non-live videos) */}
          <LiveChatReplayPanel
            key={`livechat-${activeVideo.youtubeId}`}
            youtubeId={activeVideo.youtubeId}
            currentTime={playerCurrentTime}
            onSeekTo={(secs) => {
              dispatchPlayerCommand('seek-to', secs);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />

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
        )}
      </div>
    </div>
  );
};
