'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useMediaSession } from '@/hooks/useMediaSession';
import { Video } from '@/types';
import {
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Share2,
  Volume2,
  VolumeX,
  ChevronUp,
  ChevronDown,
  Play,
  Pause,
  Music2,
  CheckCircle2,
  Flame,
  RefreshCw,
  Heart,
  Loader2,
  RotateCw,
  ArrowLeft,
} from 'lucide-react';
import { ShortsCommentsModal } from './ShortsCommentsModal';
import { ShortsScrubberBar } from './ShortsScrubberBar';
import {
  isPlaceholderChannelTitle,
  resolveAuthenticVideoOwner,
} from '@/lib/youtube-owner';
import { parseDurationToSeconds } from '@/lib/library';
import { isEditableElement } from '@/lib/shortcuts';

const TRENDING_QUERIES = [
  '#shorts fyp viral tiktok terbaru 2026',
  '#shorts sketsa komedi lucu ngakak viral',
  '#shorts viral trending indonesia hari ini',
  '#shorts gaming streamer momen seru',
  '#shorts review makanan kuliner viral',
  '#shorts fakta menarik unik dunia',
  '#shorts teknologi gadget canggih terbaru',
  '#shorts lagu viral tiktok hits 2026',
];

export const ShortsView: React.FC = () => {
  const {
    shorts: globalShorts,
    shortsFeedOverride,
    clearShortsFeedOverride,
    setCurrentView,
    activeVideo,
    fetchShorts,
    likedVideoIds,
    toggleLikeVideo,
    dislikedVideoIds,
    toggleDislikeVideo,
    subscribedChannelIds,
    toggleSubscribe,
    setShareModalVideo,
    openChannel,
  } = useApp();
  const { t } = useLanguage();

  const shorts =
    shortsFeedOverride && shortsFeedOverride.videos.length > 0
      ? shortsFeedOverride.videos
      : globalShorts;
  const isChannelShortsMode = Boolean(shortsFeedOverride && shortsFeedOverride.videos.length > 0);

  const [initialStartIndex] = useState<number>(() => {
    if (!activeVideo || shorts.length === 0) return 0;
    const foundIdx = shorts.findIndex(
      (s) => s.id === activeVideo.id || (s.youtubeId && s.youtubeId === activeVideo.youtubeId)
    );
    return foundIdx >= 0 ? foundIdx : 0;
  });

  const [activeIndex, setActiveIndex] = useState<number>(initialStartIndex);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [activeCommentsShort, setActiveCommentsShort] = useState<Video | null>(null);
  const [expandedDescriptionIndex, setExpandedDescriptionIndex] = useState<number | null>(null);
  const [showPlayStateFeedback, setShowPlayStateFeedback] = useState<boolean>(false);
  const [doubleTapHeart, setDoubleTapHeart] = useState<{ id: string; key: number } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [reloadAttempt, setReloadAttempt] = useState<number>(0);
  const [readyIframes, setReadyIframes] = useState<Record<string, boolean>>({});
  const [resolvedShortOwners, setResolvedShortOwners] = useState<Record<string, Partial<Video>>>({});
  const fetchedShortIdsRef = useRef<Set<string>>(new Set());
  const inFlightShortIdsRef = useRef<Set<string>>(new Set());
  const isMountedRef = useRef<boolean>(true);
  // 3-slot warm iframe pool (prev, active, next) for instant swipe playback
  const iframeRefsMap = useRef<Record<number, HTMLIFrameElement | null>>({});
  const activeIndexRef = useRef<number>(activeIndex);
  const isMutedRef = useRef<boolean>(isMuted);

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const sendCommandToIframe = useCallback(
    (
      iframe: HTMLIFrameElement | null | undefined,
      func: 'playVideo' | 'pauseVideo' | 'mute' | 'unMute' | 'seekTo',
      args: unknown[] = []
    ) => {
      try {
        iframe?.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func, args }),
          '*'
        );
      } catch {}
    },
    []
  );

  const registerYouTubeIframeListener = useCallback(
    (iframe: HTMLIFrameElement | null | undefined, iframeId: number) => {
      try {
        iframe?.contentWindow?.postMessage(
          JSON.stringify({ event: 'listening', id: iframeId, channel: 'widget' }),
          '*'
        );
      } catch {}
    },
    []
  );

  const handleSeekActiveShort = useCallback(
    (seconds: number, allowSeekAhead: boolean) => {
      sendCommandToIframe(iframeRefsMap.current[activeIndexRef.current], 'seekTo', [
        seconds,
        allowSeekAhead,
      ]);
    },
    [sendCommandToIframe]
  );

  const sendShortPlayerCommand = useCallback(
    (func: 'playVideo' | 'pauseVideo' | 'mute' | 'unMute') => {
      sendCommandToIframe(iframeRefsMap.current[activeIndexRef.current], func);
    },
    [sendCommandToIframe]
  );

  const isPlayingRef = useRef<boolean>(isPlaying);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      if (heartTimerRef.current) clearTimeout(heartTimerRef.current);
      if (tapTimeoutRef.current) clearTimeout(tapTimeoutRef.current);
    };
  }, []);

  // Sync mute state via postMessage WITHOUT reloading the Shorts iframe
  const toggleMute = useCallback(() => {
    const next = !isMutedRef.current;
    isMutedRef.current = next;
    setIsMuted(next);
    sendShortPlayerCommand(next ? 'mute' : 'unMute');
  }, [sendShortPlayerCommand]);

  // Idempotent play/pause via postMessage WITHOUT unmounting or restarting the Shorts iframe
  const setShortPlaying = useCallback(
    (next: boolean) => {
      isPlayingRef.current = next;
      setIsPlaying(next);
      sendShortPlayerCommand(next ? 'playVideo' : 'pauseVideo');
      setShowPlayStateFeedback(true);
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = setTimeout(() => setShowPlayStateFeedback(false), 650);
    },
    [sendShortPlayerCommand]
  );

  const togglePlayPause = useCallback(() => {
    setShortPlaying(!isPlayingRef.current);
  }, [setShortPlaying]);

  // Immediately play the active pre-warmed iframe and pause all neighbors on swipe
  useEffect(() => {
    const entries = Object.entries(iframeRefsMap.current);
    for (const [idxStr, frame] of entries) {
      const idx = Number(idxStr);
      if (idx === activeIndex) {
        sendCommandToIframe(frame, isMutedRef.current ? 'mute' : 'unMute');
        sendCommandToIframe(frame, 'playVideo');
      } else {
        sendCommandToIframe(frame, 'pauseVideo');
        sendCommandToIframe(frame, 'mute');
      }
    }

    // Retry play command shortly after swipe in case the warm iframe was still initializing
    const activeShort = shorts[activeIndex];
    const activeFrameKey = activeShort ? `${activeShort.youtubeId}-${reloadAttempt}` : '';
    const t1 = setTimeout(() => {
      const f = iframeRefsMap.current[activeIndex];
      registerYouTubeIframeListener(f, activeIndex);
      sendCommandToIframe(f, isMutedRef.current ? 'mute' : 'unMute');
      sendCommandToIframe(f, 'playVideo');
    }, 180);
    const t2 = setTimeout(() => {
      if (activeFrameKey) {
        setReadyIframes((prev) => (prev[activeFrameKey] ? prev : { ...prev, [activeFrameKey]: true }));
      }
    }, 650);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [activeIndex, reloadAttempt, shorts, sendCommandToIframe, registerYouTubeIframeListener]);

  const isAutoFetchingRef = useRef<boolean>(false);
  const queryRotationIndexRef = useRef<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lastTapTimeRef = useRef<number>(0);

  // Keep itemRefs in sync with shorts length
  useEffect(() => {
    itemRefs.current = itemRefs.current.slice(0, shorts.length);
  }, [shorts.length]);

  // Handle intersection observer to detect which short is in focus
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            const index = Number(entry.target.getAttribute('data-index'));
            if (!isNaN(index)) {
              setActiveIndex(index);
              setIsPlaying(true);
            }
          }
        });
      },
      {
        root: container,
        threshold: 0.5,
      }
    );

    itemRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => {
      observer.disconnect();
    };
  }, [shorts]);

  // Auto-fetch more shorts when near end of list (only for global FYP feed, not channel Shorts playlist)
  useEffect(() => {
    if (isChannelShortsMode) return;
    if (activeIndex >= shorts.length - 3 && shorts.length > 0 && !isAutoFetchingRef.current) {
      isAutoFetchingRef.current = true;
      const nextQuery = TRENDING_QUERIES[queryRotationIndexRef.current % TRENDING_QUERIES.length];
      queryRotationIndexRef.current += 1;

      fetchShorts(nextQuery, true).finally(() => {
        setTimeout(() => {
          isAutoFetchingRef.current = false;
        }, 800);
      });
    }
  }, [activeIndex, shorts.length, fetchShorts, isChannelShortsMode]);

  // Scroll directly inside the Shorts feed container (never scrolls outer window)
  const scrollToIndex = useCallback((index: number, behavior: ScrollBehavior = 'smooth') => {
    const container = containerRef.current;
    const target = itemRefs.current[index];
    if (container && target) {
      container.scrollTo({ top: target.offsetTop, behavior });
    } else if (target) {
      target.scrollIntoView({ behavior, block: 'start' });
    }
  }, []);

  const handleNext = useCallback(() => {
    const current = activeIndexRef.current;
    if (current < shorts.length - 1) {
      const nextIdx = current + 1;
      activeIndexRef.current = nextIdx;
      setActiveIndex(nextIdx);
      setIsPlaying(true);
      scrollToIndex(nextIdx, 'smooth');
    }
  }, [shorts.length, scrollToIndex]);

  const handlePrev = useCallback(() => {
    const current = activeIndexRef.current;
    if (current > 0) {
      const prevIdx = current - 1;
      activeIndexRef.current = prevIdx;
      setActiveIndex(prevIdx);
      setIsPlaying(true);
      scrollToIndex(prevIdx, 'smooth');
    }
  }, [scrollToIndex]);

  const currentShortForMedia = shorts[activeIndex] || null;
  useMediaSession({
    enabled: Boolean(currentShortForMedia),
    title: currentShortForMedia?.title,
    artist: currentShortForMedia?.channelTitle,
    youtubeId: currentShortForMedia?.youtubeId,
    artworkUrl: currentShortForMedia?.thumbnailUrl,
    isPlaying,
    onPlay: () => setShortPlaying(true),
    onPause: () => setShortPlaying(false),
    onNextTrack: activeIndex < shorts.length - 1 ? handleNext : undefined,
    onPreviousTrack: activeIndex > 0 ? handlePrev : undefined,
  });

  // Smooth desktop mouse-wheel & trackpad navigation (1 gesture = 1 Short, fixes mandatory snap-back lock)
  const wheelLockUntilRef = useRef<number>(0);
  const wheelAccumRef = useRef<number>(0);
  const wheelResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isCommentsOpenRef = useRef<boolean>(false);

  useEffect(() => {
    isCommentsOpenRef.current = Boolean(activeCommentsShort);
  }, [activeCommentsShort]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      if (isCommentsOpenRef.current) return;
      if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;

      e.preventDefault();

      const now = Date.now();
      if (now < wheelLockUntilRef.current) {
        return;
      }

      wheelAccumRef.current += e.deltaY;
      if (wheelResetTimerRef.current) {
        clearTimeout(wheelResetTimerRef.current);
      }
      wheelResetTimerRef.current = setTimeout(() => {
        wheelAccumRef.current = 0;
      }, 140);

      if (Math.abs(wheelAccumRef.current) >= 24) {
        const direction = wheelAccumRef.current > 0 ? 1 : -1;
        wheelAccumRef.current = 0;
        wheelLockUntilRef.current = now + 380;
        if (direction > 0) {
          handleNext();
        } else {
          handlePrev();
        }
      }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleWheel);
      if (wheelResetTimerRef.current) {
        clearTimeout(wheelResetTimerRef.current);
      }
    };
  }, [handleNext, handlePrev, shorts.length]);

  // Keyboard navigation (guarded against typing in inputs/modals)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target) || isCommentsOpenRef.current) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'm' || e.key === 'M') {
        toggleMute();
      } else if (e.key === ' ' || e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        togglePlayPause();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleNext, handlePrev, toggleMute, togglePlayPause]);

  // Initial jump directly to tapped Short ONCE per activeVideo change (never snaps back when more Shorts load)
  const lastScrolledVideoKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!activeVideo || shorts.length === 0) return;
    const videoKey = activeVideo.youtubeId || activeVideo.id;
    if (lastScrolledVideoKeyRef.current === videoKey) return;

    const idx = shorts.findIndex(
      (s) => s.id === activeVideo.id || (s.youtubeId && s.youtubeId === activeVideo.youtubeId)
    );
    if (idx !== -1) {
      const behavior: ScrollBehavior = lastScrolledVideoKeyRef.current ? 'smooth' : 'auto';
      lastScrolledVideoKeyRef.current = videoKey;
      scrollToIndex(idx, behavior);
    }
  }, [activeVideo, shorts, scrollToIndex]);

  // Initial fetch if empty
  useEffect(() => {
    if (!isChannelShortsMode && shorts.length === 0) {
      fetchShorts(undefined, false);
    }
  }, [fetchShorts, shorts.length, isChannelShortsMode]);

  // Resolve authentic YouTube owner for the active Short AND prefetch the next Short in background
  const activeShortYtId = shorts[activeIndex]?.youtubeId;
  const nextShortYtId = shorts[activeIndex + 1]?.youtubeId;
  useEffect(() => {
    const idsToFetch = [activeShortYtId, nextShortYtId].filter(
      (id): id is string =>
        Boolean(id) &&
        !fetchedShortIdsRef.current.has(id!) &&
        !inFlightShortIdsRef.current.has(id!)
    );
    if (idsToFetch.length === 0) return;

    idsToFetch.forEach((ytId) => {
      inFlightShortIdsRef.current.add(ytId);
      fetch(`/api/youtube/details?videoId=${encodeURIComponent(ytId)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (isMountedRef.current && data?.video) {
            fetchedShortIdsRef.current.add(ytId);
            setResolvedShortOwners((prev) => ({
              ...prev,
              [ytId]: data.video,
            }));
          }
        })
        .catch(() => {})
        .finally(() => {
          inFlightShortIdsRef.current.delete(ytId);
        });
    });
  }, [activeShortYtId, nextShortYtId]);

  const handleRefreshShorts = async () => {
    clearShortsFeedOverride();
    setIsRefreshing(true);
    try {
      await fetchShorts(undefined, false);
      setActiveIndex(0);
      scrollToIndex(0, 'auto');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleVideoTap = (short: Video, e: React.MouseEvent) => {
    const clickTime = e.timeStamp;
    const DOUBLE_TAP_THRESHOLD = 280;

    if (tapTimeoutRef.current) {
      clearTimeout(tapTimeoutRef.current);
      tapTimeoutRef.current = null;
    }

    if (clickTime - lastTapTimeRef.current < DOUBLE_TAP_THRESHOLD && lastTapTimeRef.current !== 0) {
      // Double Tap triggered -> Like video
      if (!likedVideoIds.includes(short.id)) {
        toggleLikeVideo(short.id, short);
      }
      setDoubleTapHeart({ id: short.id, key: Math.floor(clickTime) });
      if (heartTimerRef.current) clearTimeout(heartTimerRef.current);
      heartTimerRef.current = setTimeout(() => setDoubleTapHeart(null), 900);
      lastTapTimeRef.current = 0;
    } else {
      lastTapTimeRef.current = clickTime;
      tapTimeoutRef.current = setTimeout(() => {
        togglePlayPause();
        lastTapTimeRef.current = 0;
      }, DOUBLE_TAP_THRESHOLD);
    }
  };

  const formatCount = (count: number): string => {
    if (!count) return '0';
    if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M`;
    if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
    return count.toString();
  };

  return (
    <div className="relative w-full h-[calc(100dvh-3.5rem-3.25rem)] md:h-[calc(100dvh-3.5rem)] bg-black flex items-center justify-center overflow-hidden select-none">
      {/* Top Floating Controls: Channel Back Pill or Trending FYP Pill & Refresh Button */}
      <div className="absolute top-3 left-3 sm:left-6 z-30 flex items-center gap-2 pointer-events-auto">
        {isChannelShortsMode && shortsFeedOverride ? (
          <>
            <button
              id="shorts-back-to-channel-btn"
              type="button"
              onClick={() => {
                const returnTo = shortsFeedOverride.returnView || 'channel';
                clearShortsFeedOverride();
                setCurrentView(returnTo);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/65 hover:bg-black/85 active:scale-95 backdrop-blur-md border border-white/15 text-white text-xs font-semibold shadow-lg transition-all cursor-pointer"
              title={`Kembali ke ${shortsFeedOverride.label}`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="max-w-[140px] sm:max-w-[200px] truncate">
                {shortsFeedOverride.label}
              </span>
            </button>
            <button
              id="shorts-switch-fyp-btn"
              type="button"
              onClick={() => {
                clearShortsFeedOverride();
                setActiveIndex(0);
                scrollToIndex(0, 'auto');
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/10 text-white text-xs font-medium shadow-lg transition-all cursor-pointer"
              title="Beralih ke Shorts FYP"
            >
              <Flame className="w-3.5 h-3.5 text-red-500 fill-red-500" />
              <span className="hidden sm:inline">Shorts FYP</span>
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/10 text-white text-xs font-semibold shadow-lg">
              <Flame className="w-3.5 h-3.5 text-red-500 fill-red-500 animate-pulse" />
              <span className="hidden sm:inline">Shorts FYP</span>
            </div>
            <button
              id="refresh-shorts-btn"
              onClick={handleRefreshShorts}
              disabled={isRefreshing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/50 hover:bg-black/70 active:scale-95 backdrop-blur-md border border-white/10 text-white text-xs font-medium shadow-lg transition-all cursor-pointer"
              title="Muat rekomendasi shorts baru"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-red-400 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden xs:inline">
                {isRefreshing ? t('shorts.loading') : t('shorts.refresh')}
              </span>
            </button>
          </>
        )}
      </div>

      {/* Top Right Quick Reload & Sound Toggle */}
      <div className="absolute top-3 right-3 sm:right-6 z-30 flex items-center gap-2 pointer-events-auto">
        <button
          id="shorts-reload-current-btn"
          onClick={(e) => {
            e.stopPropagation();
            setIsPlaying(true);
            setReloadAttempt((prev) => prev + 1);
          }}
          aria-label="Muat ulang video Shorts"
          title="Muat ulang video Shorts ini"
          className="w-9 h-9 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md text-white flex items-center justify-center transition-transform active:scale-90 border border-white/10 shadow-lg cursor-pointer"
        >
          <RotateCw className="w-4 h-4" />
        </button>
        <button
          id="shorts-global-mute-btn"
          onClick={(e) => {
            e.stopPropagation();
            toggleMute();
          }}
          aria-label={isMuted ? 'Unmute' : 'Mute'}
          className="w-9 h-9 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md text-white flex items-center justify-center transition-transform active:scale-90 border border-white/10 shadow-lg cursor-pointer"
        >
          {isMuted ? (
            <VolumeX className="w-4 h-4 text-red-400" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Loading Skeleton */}
      {shorts.length === 0 ? (
        <div className="w-full max-w-[420px] h-full sm:h-[88vh] sm:rounded-[var(--radius-card)] bg-neutral-900 flex flex-col items-center justify-center p-6 text-center shadow-2xl border border-[var(--border-default)]">
          <div className="w-16 h-16 rounded-full bg-red-600/20 border border-red-500/30 flex items-center justify-center mb-4">
            <Flame className="w-8 h-8 text-red-500 animate-bounce" />
          </div>
          <h3 className="text-white font-bold text-base mb-1">Memuat YouTube Shorts...</h3>
          <p className="text-neutral-400 text-xs max-w-xs mb-4">
            Mengambil video Shorts terbaru yang viral untuk Anda.
          </p>
          <button
            type="button"
            onClick={handleRefreshShorts}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Memuat...' : 'Coba Muat Ulang'}</span>
          </button>
        </div>
      ) : (
        /* Vertical Snap Feed Container (native touch-pan-y + wheel navigation, no CSS scroll-smooth lock) */
        <div
          ref={containerRef}
          id="shorts-vertical-feed"
          className="relative w-full h-full overflow-y-scroll snap-y snap-mandatory scrollbar-none overscroll-y-contain touch-pan-y flex flex-col items-center"
        >
          {shorts.map((short, index) => {
            const isActive = index === activeIndex;
            const liveShortMeta = resolvedShortOwners[short.youtubeId];
            const owner = resolveAuthenticVideoOwner(short, liveShortMeta);
            const shortAvatar =
              (liveShortMeta?.channelAvatar &&
              !liveShortMeta.channelAvatar.includes('picsum.photos') &&
              !liveShortMeta.channelAvatar.includes('dicebear.com')
                ? liveShortMeta.channelAvatar
                : short.channelAvatar) ||
              `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(owner.channelTitle || 'YT')}`;
            const shortHandleLabel =
              owner.channelHandle ||
              (isPlaceholderChannelTitle(owner.channelTitle)
                ? owner.channelTitle
                : `@${owner.channelTitle.toLowerCase().replace(/\s+/g, '')}`);
            const isLiked = likedVideoIds.includes(short.id);
            const isDisliked = dislikedVideoIds.includes(short.id);
            const isSubscribed =
              subscribedChannelIds.includes(owner.channelId) ||
              subscribedChannelIds.includes(short.channelId);

            return (
              <div
                key={`${short.id}-${index}`}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                data-index={index}
                className="w-full h-full shrink-0 snap-start snap-always flex items-center justify-center relative p-0 md:py-3"
              >
                {/* 
                  Authentic YouTube Shorts Player Frame:
                  - On Mobile (<768px): 100% full width and height edge-to-edge, no side borders, no gaps.
                  - On Desktop (md+): Centered 9:16 aspect ratio box with smooth rounded corners and shadow.
                */}
                <div className="relative w-full h-full md:w-[calc((100vh-6rem)*9/16)] md:max-w-[440px] md:h-[calc(100vh-6rem)] md:max-h-[820px] md:rounded-[var(--radius-card)] overflow-hidden bg-black flex items-center justify-center group shadow-2xl border border-[var(--border-default)]">
                  {/* Video Screen Tap Area */}
                  <div
                    className="relative w-full h-full cursor-pointer overflow-hidden flex items-center justify-center bg-black"
                    onClick={(e) => handleVideoTap(short, e)}
                  >
                    {Math.abs(index - activeIndex) <= 1 ? (
                      <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
                        {/* Instant Poster Backdrop (eliminates black screen while YouTube iframe initializes) */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={short.thumbnailUrl}
                          alt={short.title}
                          loading="eager"
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 w-full h-full object-cover z-0"
                          onError={(e) => {
                            const target = e.currentTarget;
                            target.onerror = null;
                            if (short.youtubeId && !target.src.includes('hqdefault')) {
                              target.src = `https://i.ytimg.com/vi/${short.youtubeId}/hqdefault.jpg`;
                            }
                          }}
                        />

                        {/* 3-Slot Warm IFrame Pool (prev, active, next): static src never reloads on swipe */}
                        <iframe
                          key={`short-frame-${short.youtubeId}-${reloadAttempt}`}
                          ref={(el) => {
                            iframeRefsMap.current[index] = el;
                          }}
                          src={`https://www.youtube.com/embed/${short.youtubeId}?autoplay=${
                            index === initialStartIndex && reloadAttempt === 0 ? 1 : 0
                          }&mute=1&loop=1&playlist=${short.youtubeId}&controls=0&modestbranding=1&rel=0&playsinline=1&enablejsapi=1&iv_load_policy=3&disablekb=1${
                            typeof window !== 'undefined'
                              ? `&origin=${encodeURIComponent(window.location.origin)}`
                              : ''
                          }`}
                          title={short.title}
                          referrerPolicy="strict-origin-when-cross-origin"
                          onLoad={() => {
                            const frameKey = `${short.youtubeId}-${reloadAttempt}`;
                            setReadyIframes((prev) => ({ ...prev, [frameKey]: true }));
                            const frame = iframeRefsMap.current[index];
                            registerYouTubeIframeListener(frame, index);
                            if (index === activeIndexRef.current) {
                              sendCommandToIframe(frame, isMutedRef.current ? 'mute' : 'unMute');
                              sendCommandToIframe(frame, 'playVideo');
                            } else {
                              // Keep pre-warmed neighbor paused and silent until user swipes to it
                              sendCommandToIframe(frame, 'pauseVideo');
                              sendCommandToIframe(frame, 'mute');
                            }
                          }}
                          className={`relative z-10 w-full h-full scale-[1.38] md:scale-[1.34] object-cover pointer-events-none origin-center transition-opacity duration-200 ${
                            isActive && readyIframes[`${short.youtubeId}-${reloadAttempt}`]
                              ? 'opacity-100'
                              : 'opacity-0'
                          }`}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        />

                        {/* Subtle buffering badge only while active iframe is still initializing */}
                        {isActive && !readyIframes[`${short.youtubeId}-${reloadAttempt}`] && isPlaying && (
                          <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
                            <div className="px-3 py-2 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-white text-xs font-medium flex items-center gap-2 shadow-lg">
                              <Loader2 className="w-4 h-4 animate-spin text-red-500" />
                              <span>Memuat Shorts...</span>
                            </div>
                          </div>
                        )}

                        {/* Clean Pause Overlay (keeps iframe mounted so resuming continues at exact timestamp) */}
                        {isActive && !isPlaying && (
                          <div className="absolute inset-0 z-20 bg-black/30 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
                            <div className="w-16 h-16 rounded-full bg-black/65 backdrop-blur-md flex items-center justify-center text-white border border-white/20 shadow-xl">
                              <Play className="w-8 h-8 fill-white translate-x-0.5" />
                            </div>
                          </div>
                        )}

                        {/* Animated Play/Pause feedback popup */}
                        {isActive && showPlayStateFeedback && (
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
                            <div className="w-18 h-18 rounded-full bg-black/70 backdrop-blur-md flex items-center justify-center text-white border border-white/20 animate-in zoom-in-75 fade-in duration-150">
                              {isPlaying ? (
                                <Play className="w-9 h-9 fill-white translate-x-0.5" />
                              ) : (
                                <Pause className="w-9 h-9 fill-white" />
                              )}
                            </div>
                          </div>
                        )}

                        {/* Double tap glowing heart animation */}
                        {isActive && doubleTapHeart?.id === short.id && (
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-40">
                            <div className="text-red-500 animate-in zoom-in-50 fade-in duration-200">
                              <Heart className="w-24 h-24 fill-red-500 text-red-500 drop-shadow-[0_0_20px_rgba(239,68,68,0.8)] scale-110" />
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="relative w-full h-full">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={short.thumbnailUrl}
                          alt={short.title}
                          className="w-full h-full object-cover brightness-90"
                          loading={index <= activeIndex + 2 ? 'eager' : 'lazy'}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const target = e.currentTarget;
                            target.onerror = null;
                            if (short.youtubeId && !target.src.includes('hqdefault')) {
                              target.src = `https://i.ytimg.com/vi/${short.youtubeId}/hqdefault.jpg`;
                            }
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* 
                    Right Floating Action Bar (Authentic YouTube Shorts):
                    Like, Dislike, Comments, Share, Remix/Disc
                  */}
                  <div className="absolute right-2.5 sm:right-3.5 bottom-12 sm:bottom-14 z-30 flex flex-col items-center gap-4 text-white pointer-events-auto">
                    {/* Like Button */}
                    <div className="flex flex-col items-center">
                      <button
                        id={`short-like-btn-${index}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleLikeVideo(short.id, short);
                        }}
                        aria-label="Suka short"
                        className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center backdrop-blur-md transition-all active:scale-85 shadow-lg border border-white/10 ${
                          isLiked
                            ? 'bg-red-600 text-white shadow-red-600/40'
                            : 'bg-black/50 hover:bg-black/70 text-white'
                        }`}
                      >
                        <ThumbsUp className={`w-5 h-5 sm:w-5.5 sm:h-5.5 ${isLiked ? 'fill-current' : ''}`} />
                      </button>
                      <span className="text-[11px] font-bold mt-1 text-white drop-shadow-md tracking-tight">
                        {formatCount(short.likes + (isLiked ? 1 : 0))}
                      </span>
                    </div>

                    {/* Dislike Button */}
                    <div className="flex flex-col items-center">
                      <button
                        id={`short-dislike-btn-${index}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleDislikeVideo(short.id);
                        }}
                        aria-label="Tidak suka short"
                        className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center backdrop-blur-md transition-all active:scale-85 shadow-lg border border-white/10 ${
                          isDisliked
                            ? 'bg-neutral-800 text-red-400'
                            : 'bg-black/50 hover:bg-black/70 text-white'
                        }`}
                      >
                        <ThumbsDown className={`w-5 h-5 sm:w-5.5 sm:h-5.5 ${isDisliked ? 'fill-current' : ''}`} />
                      </button>
                      <span className="text-[10px] font-semibold mt-1 text-white/90 drop-shadow-md">
                        {t('shorts.dislike')}
                      </span>
                    </div>

                    {/* Comments Button */}
                    <div className="flex flex-col items-center">
                      <button
                        id={`short-comments-btn-${index}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveCommentsShort(short);
                        }}
                        aria-label="Buka komentar"
                        className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md flex items-center justify-center transition-all active:scale-85 shadow-lg border border-white/10 text-white"
                      >
                        <MessageSquare className="w-5 h-5 sm:w-5.5 sm:h-5.5" />
                      </button>
                      <span className="text-[11px] font-bold mt-1 text-white drop-shadow-md tracking-tight">
                        {short.commentsCount > 0 ? formatCount(short.commentsCount) : t('shorts.comments')}
                      </span>
                    </div>

                    {/* Share Button */}
                    <div className="flex flex-col items-center">
                      <button
                        id={`short-share-btn-${index}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setShareModalVideo(short);
                        }}
                        aria-label="Bagikan short"
                        className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md flex items-center justify-center transition-all active:scale-85 shadow-lg border border-white/10 text-white"
                      >
                        <Share2 className="w-5 h-5 sm:w-5.5 sm:h-5.5" />
                      </button>
                      <span className="text-[10px] font-semibold mt-1 text-white/90 drop-shadow-md">
                        {t('actions.share')}
                      </span>
                    </div>

                    {/* Spinning Audio Track Vinyl Disc */}
                    <div className="mt-1 flex flex-col items-center">
                      <div
                        className={`w-10 h-10 rounded-full bg-gradient-to-tr from-neutral-900 via-neutral-800 to-neutral-700 p-0.5 border-2 border-white/40 shadow-xl ${
                          isPlaying && isActive ? 'animate-spin' : ''
                        }`}
                        style={{ animationDuration: '4s' }}
                      >
                        <div className="w-full h-full rounded-full bg-black flex items-center justify-center overflow-hidden">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={shortAvatar}
                            alt="Sound track avatar"
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(owner.channelTitle || 'YT')}`;
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 
                    Bottom Video Metadata Overlay (Authentic YouTube Shorts):
                    Channel Info, Subscribe Pill, Title/Hashtags, Audio Track, and Interactive Scrubber
                  */}
                  <div className="absolute inset-x-0 bottom-0 z-20 pt-20 pb-6 px-3.5 sm:px-4 bg-gradient-to-t from-black/95 via-black/60 to-transparent text-white pointer-events-none">
                    {/* Channel Row (Authentic YouTube Account) */}
                    <div className="flex items-center gap-2 mb-2 pointer-events-auto flex-wrap">
                      <div
                        className="relative w-9 h-9 rounded-full overflow-hidden border border-white/50 shrink-0 cursor-pointer hover:opacity-90 transition-opacity shadow-md"
                        onClick={(e) => {
                          e.stopPropagation();
                          openChannel(
                            owner.channelTitle,
                            shortAvatar,
                            owner.channelId,
                            owner.channelHandle
                          );
                        }}
                        title={`Kunjungi channel ${owner.channelTitle}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={shortAvatar}
                          alt={owner.channelTitle}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(owner.channelTitle || 'YT')}`;
                          }}
                        />
                      </div>

                      <div
                        className="flex flex-col min-w-0 cursor-pointer group/chan"
                        onClick={(e) => {
                          e.stopPropagation();
                          openChannel(
                            owner.channelTitle,
                            shortAvatar,
                            owner.channelId,
                            owner.channelHandle
                          );
                        }}
                      >
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="font-bold text-sm text-white truncate max-w-[160px] drop-shadow-md group-hover/chan:underline">
                            {owner.channelTitle}
                          </span>
                          {owner.verified && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-white/90 fill-white/20 shrink-0" />
                          )}
                        </div>
                        {owner.channelHandle && (
                          <span className="text-[11px] text-white/75 truncate max-w-[160px] leading-tight">
                            {shortHandleLabel}
                          </span>
                        )}
                      </div>

                      {/* Subscribe Button */}
                      <button
                        id={`short-subscribe-btn-${index}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSubscribe(owner.channelId, short.channelId);
                        }}
                        className={`ml-1 text-xs font-semibold px-3.5 py-1.5 rounded-full transition-all active:scale-95 shadow-md cursor-pointer ${
                          isSubscribed
                            ? 'bg-white/20 hover:bg-white/30 text-white backdrop-blur-md border border-white/20'
                            : 'bg-white hover:bg-neutral-100 text-black'
                        }`}
                      >
                        {isSubscribed ? t('actions.subscribed') : t('actions.subscribe')}
                      </button>
                    </div>

                    {/* Title & Expandable Caption */}
                    <div className="pr-14 pointer-events-auto">
                      <p
                        onClick={() =>
                          setExpandedDescriptionIndex((prev) =>
                            prev === index ? null : index
                          )
                        }
                        className={`text-xs sm:text-sm text-white font-normal drop-shadow-md leading-relaxed cursor-pointer ${
                          expandedDescriptionIndex === index ? '' : 'line-clamp-2'
                        }`}
                      >
                        {short.title}{' '}
                        {short.tags && short.tags.length > 0 && (
                          <span className="text-blue-300 font-medium">
                            {short.tags.map((t) => (t.startsWith('#') ? t : `#${t}`)).join(' ')}
                          </span>
                        )}
                      </p>
                    </div>

                    {/* Audio Marquee Ticker */}
                    <div className="flex items-center gap-2 mt-2 text-[11px] text-white/90 font-medium pointer-events-auto pr-14">
                      <Music2 className="w-3.5 h-3.5 text-white shrink-0 animate-pulse" />
                      <div className="overflow-hidden whitespace-nowrap w-full">
                        <span className="inline-block truncate">
                          Suara asli - {owner.channelTitle}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Interactive Red YouTube Shorts Scrubber / Seek Bar */}
                  {isActive ? (
                    <ShortsScrubberBar
                      key={`scrubber-${short.youtubeId}-${reloadAttempt}`}
                      iframeIndex={index}
                      fallbackDurationSeconds={parseDurationToSeconds(short.duration) || 45}
                      isPlaying={isPlaying}
                      onSeek={handleSeekActiveShort}
                    />
                  ) : (
                    <div className="absolute bottom-1.5 left-2.5 right-2.5 h-[3px] rounded-full bg-white/20 z-30 pointer-events-none" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Desktop Up & Down Navigation Chevrons */}
      <div className="hidden md:flex flex-col gap-3 absolute right-6 top-1/2 -translate-y-1/2 z-30">
        <button
          id="shorts-nav-prev-btn"
          onClick={handlePrev}
          disabled={activeIndex === 0}
          aria-label="Previous short"
          className="w-11 h-11 rounded-full bg-neutral-900/80 hover:bg-neutral-800 disabled:opacity-25 backdrop-blur-md text-white flex items-center justify-center border border-neutral-700 shadow-2xl transition-transform active:scale-90 cursor-pointer"
        >
          <ChevronUp className="w-5 h-5" />
        </button>

        <button
          id="shorts-nav-next-btn"
          onClick={handleNext}
          disabled={activeIndex === shorts.length - 1}
          aria-label="Next short"
          className="w-11 h-11 rounded-full bg-neutral-900/80 hover:bg-neutral-800 disabled:opacity-25 backdrop-blur-md text-white flex items-center justify-center border border-neutral-700 shadow-2xl transition-transform active:scale-90 cursor-pointer"
        >
          <ChevronDown className="w-5 h-5" />
        </button>
      </div>

      {/* Sliding Comments Modal */}
      {activeCommentsShort && (
        <ShortsCommentsModal
          short={activeCommentsShort}
          isOpen={Boolean(activeCommentsShort)}
          onClose={() => setActiveCommentsShort(null)}
        />
      )}
    </div>
  );
};
