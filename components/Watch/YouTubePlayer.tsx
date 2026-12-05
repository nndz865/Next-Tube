'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Video, SponsorSegment, SponsorBlockSettings } from '@/types';
import { SponsorBlockService, CATEGORY_LABELS } from '@/lib/sponsorblock';
import { useApp } from '@/context/AppContext';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Undo2,
  X,
  Zap,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  RectangleHorizontal,
  PictureInPicture2,
  Subtitles,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/common';

interface YouTubePlayerProps {
  video: Video;
  settings: SponsorBlockSettings;
  onEnded?: () => void;
}

interface SkipNotice {
  id: string;
  category: string;
  categoryLabel: string;
  fromTime: number;
  toTime: number;
  segmentUUID: string;
}

declare global {
  interface Window {
    YT: {
      Player: new (
        elementId: string,
        options: {
          events: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
            onError?: (e: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
    };
    onYouTubeIframeAPIReady: (() => void) | undefined;
  }
}

interface YTPlayerInstance {
  playVideo?: () => void;
  pauseVideo?: () => void;
  seekTo?: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  mute?: () => void;
  unMute?: () => void;
  isMuted?: () => boolean;
  setVolume?: (volume: number) => void;
  getVolume?: () => number;
  setPlaybackRate?: (rate: number) => void;
  getAvailablePlaybackRates?: () => number[];
  loadModule?: (moduleName: string) => void;
  unloadModule?: (moduleName: string) => void;
}

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

export const YouTubePlayer: React.FC<YouTubePlayerProps> = ({ video, settings, onEnded }) => {
  const {
    playerCurrentTime: globalCurrentTime,
    setPlayerCurrentTime: setGlobalCurrentTime,
    setPlayerDuration: setGlobalDuration,
    setIsPlayerPlaying: setGlobalIsPlaying,
    appSettings,
    isTheaterMode,
    toggleTheaterMode,
    minimizeWatchToPopUp,
  } = useApp();

  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const pollerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const loadedVideoIdRef = useRef<string | null>(null);
  const lastSkippedUUIDRef = useRef<string | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [initialStartSeconds] = useState<number>(() => Math.max(0, Math.floor(globalCurrentTime || 0)));

  const [segments, setSegments] = useState<SponsorSegment[]>([]);
  const [isLoadingSegments, setIsLoadingSegments] = useState<boolean>(false);
  const [activeNotice, setActiveNotice] = useState<SkipNotice | null>(null);
  const [playerCurrentTime, setPlayerCurrentTime] = useState<number>(globalCurrentTime || 0);
  const [playerDuration, setPlayerDuration] = useState<number>(0);
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(false);
  const [isIframeLoaded, setIsIframeLoaded] = useState<boolean>(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  // Control bar state
  const [isMuted, setIsMuted] = useState<boolean>(appSettings.playback.defaultMuted);
  const [volume, setVolume] = useState<number>(appSettings.playback.defaultMuted ? 0 : 100);
  const [playbackRate, setPlaybackRate] = useState<number>(appSettings.playback.defaultPlaybackRate || 1);
  const [captionsEnabled, setCaptionsEnabled] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showSegmentsPopover, setShowSegmentsPopover] = useState<boolean>(false);

  const embedSrc = React.useMemo(() => {
    const originParam = typeof window !== 'undefined' ? `&origin=${encodeURIComponent(window.location.origin)}` : '';
    const muteParam = appSettings.playback.defaultMuted ? 1 : 0;
    return `https://www.youtube-nocookie.com/embed/${video.youtubeId}?autoplay=1&mute=${muteParam}&playsinline=1&enablejsapi=1&rel=0&modestbranding=1&start=${initialStartSeconds}${originParam}&r=${reloadNonce}`;
  }, [video.youtubeId, initialStartSeconds, appSettings.playback.defaultMuted, reloadNonce]);

  const segmentsRef = useRef<SponsorSegment[]>([]);
  useEffect(() => {
    segmentsRef.current = segments;
  }, [segments]);

  const settingsRef = useRef<SponsorBlockSettings>(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const onEndedRef = useRef<(() => void) | undefined>(onEnded);
  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  const formatTime = (secs: number): string => {
    if (isNaN(secs) || secs < 0) return '0:00';
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    if (h > 0) {
      return `${h}:${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
    }
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const triggerSkipNotice = useCallback((segment: SponsorSegment) => {
    if (!settingsRef.current.showSkipNotice) return;
    const catLabel = SponsorBlockService.getCategoryLabel(segment.category);
    setActiveNotice({
      id: `skip-${Date.now()}`,
      category: segment.category,
      categoryLabel: catLabel,
      fromTime: segment.segment[0],
      toTime: segment.segment[1],
      segmentUUID: segment.UUID,
    });
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setActiveNotice(null), 4500);
  }, []);

  const triggerSkipNoticeRef = useRef(triggerSkipNotice);
  useEffect(() => {
    triggerSkipNoticeRef.current = triggerSkipNotice;
  }, [triggerSkipNotice]);

  const handleUndoSkip = () => {
    if (!activeNotice || !playerRef.current) return;
    try {
      playerRef.current.seekTo?.(activeNotice.fromTime, true);
      lastSkippedUUIDRef.current = activeNotice.segmentUUID;
    } catch {}
    setActiveNotice(null);
  };

  // Controls actions
  const togglePlayPause = useCallback(() => {
    if (!playerRef.current) return;
    try {
      if (isVideoPlaying) {
        playerRef.current.pauseVideo?.();
      } else {
        playerRef.current.playVideo?.();
      }
    } catch {}
  }, [isVideoPlaying]);

  const handleSeek = useCallback((seconds: number) => {
    const clamped = Math.max(0, playerDuration > 0 ? Math.min(playerDuration, seconds) : seconds);
    setPlayerCurrentTime(clamped);
    try {
      playerRef.current?.seekTo?.(clamped, true);
    } catch {}
  }, [playerDuration]);

  const toggleMute = useCallback(() => {
    try {
      if (isMuted) {
        playerRef.current?.unMute?.();
        const nextVol = volume === 0 ? 75 : volume;
        playerRef.current?.setVolume?.(nextVol);
        setVolume(nextVol);
        setIsMuted(false);
      } else {
        playerRef.current?.mute?.();
        setIsMuted(true);
      }
    } catch {}
  }, [isMuted, volume]);

  const handleVolumeChange = useCallback((val: number) => {
    setVolume(val);
    try {
      playerRef.current?.setVolume?.(val);
      if (val === 0) {
        playerRef.current?.mute?.();
        setIsMuted(true);
      } else {
        playerRef.current?.unMute?.();
        setIsMuted(false);
      }
    } catch {}
  }, []);

  const handleCyclePlaybackRate = useCallback(() => {
    const idx = PLAYBACK_RATES.indexOf(playbackRate);
    const nextRate = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setPlaybackRate(nextRate);
    try {
      playerRef.current?.setPlaybackRate?.(nextRate);
    } catch {}
  }, [playbackRate]);

  const handleToggleCaptions = useCallback(() => {
    const next = !captionsEnabled;
    setCaptionsEnabled(next);
    try {
      if (next) {
        playerRef.current?.loadModule?.('captions');
      } else {
        playerRef.current?.unloadModule?.('captions');
      }
    } catch {}
  }, [captionsEnabled]);

  const handleToggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {}
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        toggleMute();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleToggleFullscreen();
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        toggleTheaterMode();
      } else if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleToggleCaptions();
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        e.preventDefault();
        handleSeek(playerCurrentTime + (e.key.toLowerCase() === 'l' ? 10 : 5));
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        handleSeek(playerCurrentTime - (e.key.toLowerCase() === 'j' ? 10 : 5));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    togglePlayPause,
    toggleMute,
    handleToggleFullscreen,
    toggleTheaterMode,
    handleToggleCaptions,
    handleSeek,
    playerCurrentTime,
  ]);

  // Fetch SponsorBlock Segments
  useEffect(() => {
    let isSubscribed = true;
    lastSkippedUUIDRef.current = null;
    setPlayerError(null);

    const fetchSegments = async () => {
      setIsLoadingSegments(true);
      setActiveNotice(null);
      try {
        const fetchedSegments = await SponsorBlockService.getSegments(video.youtubeId);
        if (isSubscribed) {
          setSegments(fetchedSegments);
          setIsLoadingSegments(false);
        }
      } catch {
        if (isSubscribed) {
          setSegments([]);
          setIsLoadingSegments(false);
        }
      }
    };

    fetchSegments();
    return () => {
      isSubscribed = false;
    };
  }, [video.youtubeId]);

  const startPlaybackPolling = useCallback(() => {
    if (pollerRef.current) clearInterval(pollerRef.current);

    pollerRef.current = setInterval(() => {
      if (!playerRef.current) return;
      try {
        if (typeof playerRef.current.getCurrentTime !== 'function') return;
        const currentTime = playerRef.current.getCurrentTime();
        if (typeof currentTime !== 'number' || isNaN(currentTime)) return;

        setPlayerCurrentTime(currentTime);

        if (typeof playerRef.current.getDuration === 'function') {
          const dur = playerRef.current.getDuration();
          if (typeof dur === 'number' && dur > 0) {
            setPlayerDuration(dur);
          }
        }

        const currentSegments = segmentsRef.current;
        const currentSettings = settingsRef.current;

        if (lastSkippedUUIDRef.current && currentSegments.length > 0) {
          const lastSeg = currentSegments.find((s) => s.UUID === lastSkippedUUIDRef.current);
          if (lastSeg && (currentTime < lastSeg.segment[0] - 2 || currentTime > lastSeg.segment[1] + 2)) {
            lastSkippedUUIDRef.current = null;
          }
        }

        const targetSeg = SponsorBlockService.shouldSkip(
          currentTime,
          currentSegments,
          currentSettings,
          lastSkippedUUIDRef.current
        );

        if (targetSeg && playerRef.current.seekTo) {
          playerRef.current.seekTo(targetSeg.segment[1], true);
          lastSkippedUUIDRef.current = targetSeg.UUID;
          triggerSkipNoticeRef.current(targetSeg);
        }
      } catch {}
    }, 250);
  }, []);

  const stopPlaybackPolling = useCallback(() => {
    if (pollerRef.current) {
      clearInterval(pollerRef.current);
      pollerRef.current = null;
    }
  }, []);

  // Attach YouTube IFrame API
  useEffect(() => {
    const targetVideoId = video.youtubeId;
    const resumeTime = Math.max(0, Math.floor(initialStartSeconds || 0));

    const bindYTPlayer = () => {
      if (!window.YT || !window.YT.Player) return;
      const iframeElem = document.getElementById('nexttube-yt-iframe-player');
      if (!iframeElem) return;
      if (playerRef.current && loadedVideoIdRef.current === `${targetVideoId}-${reloadNonce}`) return;

      try {
        loadedVideoIdRef.current = `${targetVideoId}-${reloadNonce}`;
        playerRef.current = new window.YT.Player('nexttube-yt-iframe-player', {
          events: {
            onReady: (event) => {
              setIsIframeLoaded(true);
              setPlayerError(null);
              try {
                if (resumeTime > 0) event.target.seekTo?.(resumeTime, true);
                if (appSettings.playback.defaultPlaybackRate && appSettings.playback.defaultPlaybackRate !== 1) {
                  event.target.setPlaybackRate?.(appSettings.playback.defaultPlaybackRate);
                }
                event.target.playVideo?.();
                const dur = event.target.getDuration?.();
                if (typeof dur === 'number' && dur > 0) {
                  setPlayerDuration(dur);
                  setGlobalDuration(dur);
                }
              } catch {}
              startPlaybackPolling();
            },
            onStateChange: (event) => {
              if (event.data === 1) {
                setIsVideoPlaying(true);
                setGlobalIsPlaying(true);
                startPlaybackPolling();
              } else if (event.data === 2) {
                setIsVideoPlaying(false);
                setGlobalIsPlaying(false);
                stopPlaybackPolling();
                try {
                  const cur = event.target.getCurrentTime?.();
                  if (typeof cur === 'number' && cur > 0) setGlobalCurrentTime(cur);
                } catch {}
              } else if (event.data === 0) {
                setIsVideoPlaying(false);
                setGlobalIsPlaying(false);
                stopPlaybackPolling();
                onEndedRef.current?.();
              }
            },
            onError: (event) => {
              setIsIframeLoaded(true);
              const code = event?.data;
              if (code === 101 || code === 150) {
                setPlayerError('The video owner has disabled embedded playback for this video.');
              } else if (code === 100) {
                setPlayerError('This video is unavailable or private.');
              } else {
                setPlayerError('Unable to play this video in the embedded player.');
              }
            },
          },
        });
      } catch (err) {
        console.warn('YouTube Player binding notice:', err);
      }
    };

    if (!window.YT) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag?.parentNode?.insertBefore(tag, firstScriptTag);
      window.onYouTubeIframeAPIReady = () => bindYTPlayer();
    } else if (window.YT && window.YT.Player) {
      bindYTPlayer();
    }
  }, [
    video.youtubeId,
    initialStartSeconds,
    reloadNonce,
    appSettings.playback.defaultPlaybackRate,
    startPlaybackPolling,
    stopPlaybackPolling,
    setGlobalIsPlaying,
    setGlobalDuration,
    setGlobalCurrentTime,
  ]);

  useEffect(() => {
    return () => {
      if (playerRef.current && typeof playerRef.current.getCurrentTime === 'function') {
        try {
          const finalTime = playerRef.current.getCurrentTime();
          if (typeof finalTime === 'number' && !isNaN(finalTime) && finalTime > 0) {
            setGlobalCurrentTime(finalTime);
          }
        } catch {}
      }
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      if (pollerRef.current) clearInterval(pollerRef.current);
    };
  }, [setGlobalCurrentTime]);

  const activeCategoriesCount = segments.filter((s) => settings.categories[s.category] ?? false).length;

  return (
    <div ref={containerRef} className="w-full flex flex-col rounded-2xl overflow-hidden bg-black border border-[var(--border-default)] shadow-xl select-none">
      {/* 16:9 Player Viewport */}
      <div className={`relative w-full bg-black ${isTheaterMode ? 'aspect-video max-h-[75vh] mx-auto' : 'aspect-video'}`}>
        <iframe
          ref={iframeRef}
          id="nexttube-yt-iframe-player"
          src={embedSrc}
          title={video.title}
          className="w-full h-full border-0 absolute inset-0 z-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          onLoad={() => setIsIframeLoaded(true)}
        />

        {/* Loading Poster */}
        {!isIframeLoaded && !playerError && (
          <div className="absolute inset-0 z-10 bg-black flex items-center justify-center pointer-events-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={video.thumbnailUrl || `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`}
              alt=""
              className="w-full h-full object-cover opacity-50 blur-[2px]"
            />
            <div className="absolute flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-full border-3 border-[#FF0033] border-t-transparent animate-spin" />
              <span className="text-xs text-white font-medium">Loading player...</span>
            </div>
          </div>
        )}

        {/* Playback Error State */}
        {playerError && (
          <div
            role="alert"
            className="absolute inset-0 z-30 bg-neutral-950/95 flex flex-col items-center justify-center p-6 text-center text-white"
          >
            <AlertTriangle className="w-10 h-10 text-amber-400 mb-3" />
            <h3 className="text-base font-bold mb-1">Playback Restricted</h3>
            <p className="text-xs sm:text-sm text-neutral-300 max-w-md mb-5">{playerError}</p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setPlayerError(null);
                  setIsIframeLoaded(false);
                  setReloadNonce((n) => n + 1);
                }}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </Button>
              <a
                href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.youtubeId)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FF0033] hover:bg-[#D9002B] text-white text-xs font-semibold"
              >
                <span>Watch on YouTube</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}

        {/* SponsorBlock Timeline Markers */}
        {playerDuration > 0 && segments.length > 0 && (
          <div
            id="sponsorblock-timeline-markers"
            className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/40 pointer-events-none z-10 flex"
          >
            {segments.map((seg, idx) => {
              const startPct = Math.min(100, Math.max(0, (seg.segment[0] / playerDuration) * 100));
              const endPct = Math.min(100, Math.max(0, (seg.segment[1] / playerDuration) * 100));
              const widthPct = Math.max(0.5, endPct - startPct);
              const color = CATEGORY_LABELS[seg.category]?.color || '#00d482';
              const isCategoryActive = settings.categories[seg.category];
              return (
                <div
                  key={`${seg.UUID}-${idx}`}
                  title={`SponsorBlock: ${SponsorBlockService.getCategoryLabel(seg.category)} (${formatTime(seg.segment[0])} - ${formatTime(seg.segment[1])})`}
                  className="absolute top-0 bottom-0"
                  style={{
                    left: `${startPct}%`,
                    width: `${widthPct}%`,
                    backgroundColor: color,
                    opacity: isCategoryActive && settings.enabled ? 0.9 : 0.35,
                  }}
                />
              );
            })}
          </div>
        )}

        {/* SponsorBlock Status Pill */}
        <div className="absolute top-3 right-3 z-20">
          <button
            id="sponsorblock-status-pill"
            type="button"
            onClick={() => setShowSegmentsPopover((prev) => !prev)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-md transition-colors cursor-pointer ${
              !settings.enabled
                ? 'bg-black/65 text-gray-300 border border-white/15'
                : segments.length > 0
                ? 'bg-emerald-950/85 text-emerald-300 border border-emerald-500/40'
                : 'bg-black/65 text-gray-200 border border-white/15'
            }`}
            title="SponsorBlock segments"
          >
            {settings.enabled ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 text-gray-400" />
            )}
            <span>
              {isLoadingSegments
                ? 'SB: Checking...'
                : !settings.enabled
                ? 'SB Off'
                : segments.length > 0
                ? `SB: ${activeCategoriesCount}/${segments.length}`
                : 'SB: Clean'}
            </span>
          </button>
        </div>

        {/* SponsorBlock Popover */}
        {showSegmentsPopover && (
          <div
            id="sponsorblock-segments-modal"
            className="absolute top-12 right-3 z-30 w-72 max-w-[90vw] p-3.5 bg-neutral-950/95 backdrop-blur-md border border-neutral-800 text-white rounded-2xl shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-neutral-800">
              <div className="flex items-center gap-1.5 font-bold">
                <Shield className="w-4 h-4 text-emerald-400" />
                <span>SponsorBlock Segments</span>
              </div>
              <button
                type="button"
                aria-label="Close SponsorBlock details"
                onClick={() => setShowSegmentsPopover(false)}
                className="p-1 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {segments.length === 0 ? (
                <p className="text-neutral-400 text-center py-3 text-[11px]">
                  No SponsorBlock segments reported for this video.
                </p>
              ) : (
                segments.map((seg, i) => {
                  const info = CATEGORY_LABELS[seg.category] || {
                    idLabel: seg.category,
                    color: '#00d482',
                  };
                  const isEnabled = settings.categories[seg.category] && settings.enabled;
                  return (
                    <div
                      key={seg.UUID || i}
                      className="flex items-center justify-between p-2 rounded-lg bg-neutral-900 border border-neutral-800"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: info.color }} />
                        <div className="min-w-0">
                          <p className="font-semibold text-[11px] truncate">{info.idLabel}</p>
                          <p className="text-[10px] text-neutral-400 font-mono">
                            {formatTime(seg.segment[0])} - {formatTime(seg.segment[1])}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                          isEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-neutral-800 text-neutral-400'
                        }`}
                      >
                        {isEnabled ? 'Skip' : 'Off'}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* SponsorBlock Skip Toast */}
        {activeNotice && settings.showSkipNotice && (
          <div
            id="sponsorblock-skip-toast"
            className="absolute bottom-4 left-3 right-3 sm:left-auto sm:right-3 z-30 max-w-sm flex items-center justify-between gap-3 px-3.5 py-2.5 bg-neutral-950/90 text-white border border-emerald-500/50 rounded-xl shadow-2xl"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Zap className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">Skipped {activeNotice.categoryLabel}</p>
                <p className="text-[10px] text-emerald-400 font-mono">
                  {formatTime(activeNotice.fromTime)} &rarr; {formatTime(activeNotice.toTime)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                id="sponsorblock-undo-skip-btn"
                type="button"
                onClick={handleUndoSkip}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                aria-label="Dismiss skip notice"
                onClick={() => setActiveNotice(null)}
                className="p-1 rounded-lg text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Responsive Player Control Bar (Shortcuts & Touch Friendly) */}
      <div
        aria-label="Player controls"
        className="bg-[#141414] text-white px-3 py-2 flex flex-col gap-1.5 border-t border-white/10"
      >
        {/* Seek Bar */}
        {playerDuration > 0 && (
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-mono text-neutral-300 w-10 text-right shrink-0">
              {formatTime(playerCurrentTime)}
            </span>
            <input
              type="range"
              aria-label="Seek video position"
              min={0}
              max={Math.floor(playerDuration)}
              value={Math.min(Math.floor(playerDuration), Math.floor(playerCurrentTime))}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="flex-1 h-1.5 accent-[#FF0033] cursor-pointer"
            />
            <span className="text-[11px] font-mono text-neutral-400 w-10 shrink-0">
              {formatTime(playerDuration)}
            </span>
          </div>
        )}

        {/* Buttons Row */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              id="player-play-pause-btn"
              type="button"
              onClick={togglePlayPause}
              aria-label={isVideoPlaying ? 'Pause (K)' : 'Play (K)'}
              title={isVideoPlaying ? 'Pause (Space / K)' : 'Play (Space / K)'}
              className="p-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
            >
              {isVideoPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white" />}
            </button>

            <button
              id="player-mute-btn"
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute (M)' : 'Mute (M)'}
              title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
              className="p-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
            >
              {isMuted || volume === 0 ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={100}
              value={isMuted ? 0 : volume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              className="hidden sm:block w-20 h-1 accent-white cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              id="player-speed-btn"
              type="button"
              onClick={handleCyclePlaybackRate}
              title="Playback speed"
              aria-label={`Playback speed ${playbackRate}x`}
              className="px-2.5 py-1 rounded-lg hover:bg-white/10 text-xs font-mono font-semibold cursor-pointer min-h-[36px]"
            >
              {playbackRate}x
            </button>

            <button
              id="player-captions-btn"
              type="button"
              onClick={handleToggleCaptions}
              aria-pressed={captionsEnabled}
              aria-label="Toggle captions (C)"
              title="Subtitles / Captions (C)"
              className={`p-2 rounded-lg transition-colors cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center ${
                captionsEnabled ? 'bg-white/20 text-[#FF0033]' : 'hover:bg-white/10 text-neutral-300'
              }`}
            >
              <Subtitles className="w-4 h-4" />
            </button>

            <button
              id="player-miniplayer-btn"
              type="button"
              onClick={minimizeWatchToPopUp}
              aria-label="Minimize to Floating Mini Player"
              title="Floating Mini Player"
              className="p-2 rounded-lg hover:bg-white/10 text-neutral-300 transition-colors cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
            >
              <PictureInPicture2 className="w-4 h-4" />
            </button>

            <button
              id="player-theater-btn"
              type="button"
              onClick={toggleTheaterMode}
              aria-pressed={isTheaterMode}
              aria-label="Theater mode (T)"
              title="Theater mode (T)"
              className={`hidden md:flex p-2 rounded-lg transition-colors cursor-pointer min-h-[36px] min-w-[36px] items-center justify-center ${
                isTheaterMode ? 'bg-white/20 text-white' : 'hover:bg-white/10 text-neutral-300'
              }`}
            >
              <RectangleHorizontal className="w-4 h-4" />
            </button>

            <button
              id="player-fullscreen-btn"
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
              title="Fullscreen (F)"
              className="p-2 rounded-lg hover:bg-white/10 text-neutral-300 transition-colors cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
