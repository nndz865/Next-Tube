'use client';

import React, { useEffect, useRef, useState, useCallback, useSyncExternalStore } from 'react';
import { Video, SponsorSegment, SponsorBlockSettings } from '@/types';
import { SponsorBlockService, CATEGORY_LABELS } from '@/lib/sponsorblock';
import { formatChapterTimestamp } from '@/lib/chapters';
import { ABLoopState, EMPTY_AB_LOOP, shouldLoopBackToA } from '@/lib/ab-loop';
import { useApp } from '@/context/AppContext';
import { usePlayerPlayback } from '@/context/PlayerPlaybackContext';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Undo2,
  X,
  Zap,
  Play,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  SkipForward,
  PictureInPicture2,
} from 'lucide-react';

const YT_ERROR_MESSAGES: Record<number, { title: string; detail: string }> = {
  2: {
    title: 'Invalid video identifier',
    detail: 'This YouTube video ID appears malformed or unsupported.',
  },
  5: {
    title: 'HTML5 player error',
    detail: 'Your browser encountered an error decoding the embedded stream. Try retrying or switching embed domain.',
  },
  100: {
    title: 'Video unavailable or private',
    detail: 'This video may have been removed or set to private by the uploader.',
  },
  101: {
    title: 'Embedding disabled by owner',
    detail: 'The video owner does not allow playback inside embedded players. You can open it directly on YouTube.',
  },
  150: {
    title: 'Embedding restricted',
    detail: 'This video cannot be played in an embedded player due to uploader or regional restrictions.',
  },
  153: {
    title: 'Embed player verification error',
    detail: 'YouTube rejected the embed configuration. Try retrying playback or opening the video directly.',
  },
};

interface YouTubePlayerProps {
  video: Video;
  settings: SponsorBlockSettings;
  onEnded?: () => void;
  abLoop?: ABLoopState;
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
    YT: any;
    onYouTubeIframeAPIReady: (() => void) | undefined;
  }
}

export const YouTubePlayer: React.FC<YouTubePlayerProps> = ({
  video,
  settings,
  onEnded,
  abLoop,
}) => {
  const {
    playbackPreferences,
    updateWatchProgress,
    playerCommand,
  } = useApp();
  const {
    playerCurrentTime: globalCurrentTime,
    setPlayerCurrentTime: setGlobalCurrentTime,
    livePlayerTimeRef,
    setPlayerDuration: setGlobalDuration,
    setIsPlayerPlaying: setGlobalIsPlaying,
  } = usePlayerPlayback();

  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerRef = useRef<any>(null);
  const pollerRef = useRef<NodeJS.Timeout | null>(null);
  const loadedVideoIdRef = useRef<string | null>(null);
  const lastSkippedUUIDRef = useRef<string | null>(null);
  const lastProgressSavedRef = useRef<number>(0);
  const lastCommandTsRef = useRef<number>(0);
  const hudTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Capture the initial seek time once on component mount (exact miniplayer handoff applied in onReady)
  const [initialStartSeconds] = useState<number>(() =>
    Math.max(0, Math.floor(globalCurrentTime || 0))
  );
  const globalCurrentTimeRef = useRef<number>(globalCurrentTime);
  const playbackPrefsRef = useRef(playbackPreferences);
  useEffect(() => {
    playbackPrefsRef.current = playbackPreferences;
  }, [playbackPreferences]);

  useEffect(() => {
    globalCurrentTimeRef.current = globalCurrentTime;
  }, [globalCurrentTime]);

  const [segments, setSegments] = useState<SponsorSegment[]>([]);
  const [isLoadingSegments, setIsLoadingSegments] = useState<boolean>(false);
  const [activeNotice, setActiveNotice] = useState<SkipNotice | null>(null);
  const [playerCurrentTime, setPlayerCurrentTime] = useState<number>(globalCurrentTime || 0);
  const [playerDuration, setPlayerDuration] = useState<number>(0);
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(false);
  const [isIframeLoaded, setIsIframeLoaded] = useState<boolean>(false);
  const [showPlayOverlay, setShowPlayOverlay] = useState<boolean>(false);
  const [showSegmentsPopover, setShowSegmentsPopover] = useState<boolean>(false);
  const [playerErrorCode, setPlayerErrorCode] = useState<number | null>(null);
  // Default to standard youtube.com domain (matches iframe_api origin and avoids many nocookie Code 150 errors)
  const [useStandardDomain, setUseStandardDomain] = useState<boolean>(true);
  const [embedMode, setEmbedMode] = useState<'standard' | 'nocookie' | 'clean'>('standard');
  const [embedAttempt, setEmbedAttempt] = useState<number>(0);
  const autoFallbackCountRef = useRef<number>(0);
  const [hudFeedback, setHudFeedback] = useState<string | null>(null);
  const supportsDocPiP = useSyncExternalStore(
    () => () => {},
    () => 'documentPictureInPicture' in window,
    () => false
  );

  const showHud = useCallback((label: string) => {
    setHudFeedback(label);
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    hudTimerRef.current = setTimeout(() => setHudFeedback(null), 1300);
  }, []);

  const iframeElementId = `nexttube-yt-iframe-player-${embedMode}-${embedAttempt}`;

  // Static embed source that NEVER changes on tick updates, preventing iframe reload loops
  const embedSrc = React.useMemo(() => {
    const originParam =
      embedMode !== 'clean' && typeof window !== 'undefined'
        ? `&origin=${encodeURIComponent(window.location.origin)}`
        : '';
    const jsApiParam = embedMode !== 'clean' ? '&enablejsapi=1' : '';
    const domain =
      embedMode === 'nocookie' || (!useStandardDomain && embedMode !== 'clean')
        ? 'https://www.youtube-nocookie.com'
        : 'https://www.youtube.com';
    const muteParam = playbackPreferences.startMuted ? '&mute=1' : '';
    return `${domain}/embed/${video.youtubeId}?autoplay=1&playsinline=1${jsApiParam}&rel=0&modestbranding=1&start=${initialStartSeconds}${muteParam}${originParam}`;
  }, [video.youtubeId, initialStartSeconds, useStandardDomain, embedMode, playbackPreferences.startMuted]);

  // Keep references updated for the stable poller loop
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

  const videoRef = useRef<Video>(video);
  useEffect(() => {
    videoRef.current = video;
  }, [video]);

  const abLoopRef = useRef<ABLoopState>(abLoop || EMPTY_AB_LOOP);
  useEffect(() => {
    abLoopRef.current = abLoop || EMPTY_AB_LOOP;
  }, [abLoop]);

  const lastGlobalTimePushRef = useRef<number>(0);
  const lastAbLoopSeekRef = useRef<number>(0);

  const noticeTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Format seconds to mm:ss
  const formatTime = (secs: number): string => {
    if (isNaN(secs) || secs < 0) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Trigger non-intrusive visual skip feedback
  const triggerSkipNotice = useCallback((segment: SponsorSegment) => {
    if (!settingsRef.current.showSkipNotice) return;

    const catLabel = SponsorBlockService.getCategoryLabel(segment.category);
    const notice: SkipNotice = {
      id: `skip-${Date.now()}`,
      category: segment.category,
      categoryLabel: catLabel,
      fromTime: segment.segment[0],
      toTime: segment.segment[1],
      segmentUUID: segment.UUID,
    };

    setActiveNotice(notice);

    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setActiveNotice(null);
    }, 4500);
  }, []);

  const triggerSkipNoticeRef = useRef(triggerSkipNotice);
  useEffect(() => {
    triggerSkipNoticeRef.current = triggerSkipNotice;
  }, [triggerSkipNotice]);

  // Undo skipped segment
  const handleUndoSkip = () => {
    if (!activeNotice || !playerRef.current) return;
    try {
      if (typeof playerRef.current.seekTo === 'function') {
        playerRef.current.seekTo(activeNotice.fromTime, true);
        lastSkippedUUIDRef.current = activeNotice.segmentUUID;
      }
    } catch {}
    setActiveNotice(null);
  };

  // Manual trigger play if browser blocked autoplay
  const handleManualPlay = () => {
    setShowPlayOverlay(false);
    setIsVideoPlaying(true);
    setGlobalIsPlaying(true);

    if (playerRef.current) {
      try {
        if (typeof playerRef.current.playVideo === 'function') {
          playerRef.current.playVideo();
        }
      } catch {}
    } else if (iframeRef.current?.contentWindow) {
      try {
        iframeRef.current.contentWindow.postMessage(
          JSON.stringify({ event: 'command', func: 'playVideo', args: '' }),
          '*'
        );
      } catch {}
    }
  };

  // 1. Fetch SponsorBlock Segments when video changes
  useEffect(() => {
    let isSubscribed = true;
    lastSkippedUUIDRef.current = null;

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

  // 2. Playback Polling Handler (Operates locally without causing global context re-render loops)
  const startPlaybackPolling = useCallback(() => {
    if (pollerRef.current) clearInterval(pollerRef.current);

    pollerRef.current = setInterval(() => {
      if (!playerRef.current) return;

      try {
        if (typeof playerRef.current.getCurrentTime !== 'function') return;

        const currentTime = playerRef.current.getCurrentTime();
        if (typeof currentTime !== 'number' || isNaN(currentTime)) return;

        // Keep shared zero-rerender ref synced so minimizing to miniplayer preserves exact timestamp
        livePlayerTimeRef.current = currentTime;
        // Local state update for smooth player overlay UI
        setPlayerCurrentTime(currentTime);

        const now = Date.now();
        // Throttled push (~1s) to isolated PlayerPlaybackContext for TranscriptPanel highlight & MediaSession
        if (now - lastGlobalTimePushRef.current >= 1000) {
          lastGlobalTimePushRef.current = now;
          setGlobalCurrentTime(currentTime);
        }

        if (typeof playerRef.current.getDuration === 'function') {
          const dur = playerRef.current.getDuration();
          if (typeof dur === 'number' && dur > 0) {
            setPlayerDuration(dur);
            setGlobalDuration(dur);
            // Persist real watch progress every ~4 seconds
            if (now - lastProgressSavedRef.current > 4000) {
              lastProgressSavedRef.current = now;
              const currentVideo = videoRef.current;
              updateWatchProgress(currentVideo.id, currentTime, dur, currentVideo);
            }
          }
        }

        const currentSegments = segmentsRef.current;
        const currentSettings = settingsRef.current;

        // Check if user sought backwards before the last skipped segment
        if (lastSkippedUUIDRef.current && currentSegments.length > 0) {
          const lastSeg = currentSegments.find((s) => s.UUID === lastSkippedUUIDRef.current);
          if (lastSeg && (currentTime < lastSeg.segment[0] - 2 || currentTime > lastSeg.segment[1] + 2)) {
            lastSkippedUUIDRef.current = null;
          }
        }

        // A-B Segment Loop check (with 800ms cooldown to prevent double-seek stutter)
        const activeLoop = abLoopRef.current;
        if (
          shouldLoopBackToA(currentTime, activeLoop) &&
          activeLoop.startSec !== null &&
          now - lastAbLoopSeekRef.current > 800
        ) {
          lastAbLoopSeekRef.current = now;
          playerRef.current.seekTo(activeLoop.startSec, true);
          livePlayerTimeRef.current = activeLoop.startSec;
          setPlayerCurrentTime(activeLoop.startSec);
          return;
        }

        // SponsorBlock skip evaluation
        const targetSeg = SponsorBlockService.shouldSkip(
          currentTime,
          currentSegments,
          currentSettings,
          lastSkippedUUIDRef.current
        );

        if (targetSeg) {
          const targetEnd = targetSeg.segment[1];
          playerRef.current.seekTo(targetEnd, true);
          lastSkippedUUIDRef.current = targetSeg.UUID;
          triggerSkipNoticeRef.current(targetSeg);
        }
      } catch {
        // Suppress polling error
      }
    }, 250);
  }, [updateWatchProgress, livePlayerTimeRef, setGlobalCurrentTime, setGlobalDuration]);

  const stopPlaybackPolling = useCallback(() => {
    if (pollerRef.current) {
      clearInterval(pollerRef.current);
      pollerRef.current = null;
    }
  }, []);

  // 3. Attach YouTube IFrame API to the existing DOM iframe
  useEffect(() => {
    const targetVideoId = video.youtubeId;
    const resumeTime = Math.max(0, Math.floor(initialStartSeconds || 0));

    if (embedMode === 'clean') {
      // Clean embed mode runs without YT JS API (avoids strict origin/API Code 150/153 restrictions)
      return;
    }

    const bindYTPlayer = () => {
      if (!window.YT || !window.YT.Player) return;

      const iframeElem = document.getElementById(iframeElementId);
      if (!iframeElem) return;

      // If already bound to this video & attempt
      const bindKey = `${targetVideoId}-${embedMode}-${embedAttempt}-${useStandardDomain}`;
      if (playerRef.current && loadedVideoIdRef.current === bindKey) {
        return;
      }

      try {
        if (playerRef.current) {
          try {
            playerRef.current.stopVideo?.();
          } catch {}
          playerRef.current = null;
        }
        loadedVideoIdRef.current = bindKey;
        playerRef.current = new window.YT.Player(iframeElementId, {
          events: {
            onReady: (event: any) => {
              setIsIframeLoaded(true);
              setPlayerErrorCode(null);
              try {
                const prefs = playbackPrefsRef.current;
                if (typeof event.target.setVolume === 'function') {
                  event.target.setVolume(prefs.defaultVolume);
                }
                if (prefs.startMuted && typeof event.target.mute === 'function') {
                  event.target.mute();
                }
                if (prefs.defaultPlaybackRate !== 1 && typeof event.target.setPlaybackRate === 'function') {
                  event.target.setPlaybackRate(prefs.defaultPlaybackRate);
                }
                const exactResumeTime = Math.max(
                  resumeTime,
                  Math.floor(livePlayerTimeRef.current || 0)
                );
                if (exactResumeTime > 0) {
                  event.target.seekTo(exactResumeTime, true);
                }
                event.target.playVideo();
                if (typeof event.target.getDuration === 'function') {
                  const dur = event.target.getDuration();
                  if (dur > 0) {
                    setPlayerDuration(dur);
                    setGlobalDuration(dur);
                  }
                }
              } catch {}
              startPlaybackPolling();
            },
            onStateChange: (event: any) => {
              // 1 = PLAYING, 2 = PAUSED, 0 = ENDED, 3 = BUFFERING, -1 = UNSTARTED, 5 = CUED
              if (event.data === 1) {
                setIsVideoPlaying(true);
                setShowPlayOverlay(false);
                setPlayerErrorCode(null);
                setGlobalIsPlaying(true);
                startPlaybackPolling();
              } else if (event.data === 2) {
                setIsVideoPlaying(false);
                setGlobalIsPlaying(false);
                stopPlaybackPolling();
                try {
                  const cur = event.target.getCurrentTime?.();
                  const dur = event.target.getDuration?.() || 0;
                  if (typeof cur === 'number' && cur > 0) {
                    livePlayerTimeRef.current = cur;
                    setGlobalCurrentTime(cur);
                    const currentVideo = videoRef.current;
                    updateWatchProgress(currentVideo.id, cur, dur, currentVideo);
                  }
                } catch {}
              } else if (event.data === 0) {
                setIsVideoPlaying(false);
                setGlobalIsPlaying(false);
                stopPlaybackPolling();
                if (playbackPrefsRef.current.loopVideo) {
                  try {
                    event.target.seekTo(0, true);
                    event.target.playVideo();
                    return;
                  } catch {}
                }
                if (onEndedRef.current) onEndedRef.current();
              } else if (event.data === -1 || event.data === 5) {
                try {
                  event.target.playVideo();
                } catch {}
              }
            },
            onError: (event: any) => {
              const code = typeof event?.data === 'number' ? event.data : 5;
              // Auto-recover from transient/domain-specific Code 150/153/5 before showing blocking overlay
              if (
                (code === 150 || code === 153 || code === 5) &&
                autoFallbackCountRef.current < 2
              ) {
                autoFallbackCountRef.current += 1;
                loadedVideoIdRef.current = null;
                stopPlaybackPolling();
                if (playerRef.current) {
                  try {
                    playerRef.current.stopVideo?.();
                  } catch {}
                  playerRef.current = null;
                }
                setIsIframeLoaded(false);
                if (autoFallbackCountRef.current === 1) {
                  setUseStandardDomain(false);
                  setEmbedMode('nocookie');
                } else {
                  setUseStandardDomain(true);
                  setEmbedMode('clean');
                }
                setEmbedAttempt((prev) => prev + 1);
                return;
              }
              setIsIframeLoaded(true);
              setIsVideoPlaying(false);
              setGlobalIsPlaying(false);
              stopPlaybackPolling();
              setPlayerErrorCode(code);
            },
          },
        });
      } catch (err) {
        console.warn('YouTube Player binding notice:', err);
      }
    };

    let cancelled = false;
    let readyPollTimer: ReturnType<typeof setInterval> | null = null;

    const tryBind = () => {
      if (cancelled) return;
      if (window.YT && window.YT.Player) {
        if (readyPollTimer) {
          clearInterval(readyPollTimer);
          readyPollTimer = null;
        }
        bindYTPlayer();
      }
    };

    if (!window.YT) {
      const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (!existingScript) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        const firstScriptTag = document.getElementsByTagName('script')[0];
        firstScriptTag?.parentNode?.insertBefore(tag, firstScriptTag);
      }
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        tryBind();
      };
      readyPollTimer = setInterval(tryBind, 250);
    } else if (window.YT && window.YT.Player) {
      bindYTPlayer();
    } else {
      // window.YT exists mid-load before YT.Player is defined
      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        tryBind();
      };
      readyPollTimer = setInterval(tryBind, 200);
    }

    return () => {
      cancelled = true;
      if (readyPollTimer) clearInterval(readyPollTimer);
    };
  }, [
    video.youtubeId,
    iframeElementId,
    embedMode,
    embedAttempt,
    useStandardDomain,
    initialStartSeconds,
    startPlaybackPolling,
    stopPlaybackPolling,
    setGlobalIsPlaying,
    setGlobalDuration,
    setGlobalCurrentTime,
    livePlayerTimeRef,
    updateWatchProgress,
  ]);

  // Apply playback rate changes dynamically when user updates preference
  useEffect(() => {
    try {
      if (playerRef.current && typeof playerRef.current.setPlaybackRate === 'function') {
        playerRef.current.setPlaybackRate(playbackPreferences.defaultPlaybackRate);
      }
    } catch {}
  }, [playbackPreferences.defaultPlaybackRate]);

  // Listen to global keyboard command bus via window event (zero cascading effect renders)
  useEffect(() => {
    const onPlayerCommand = (e: Event) => {
      const cmd = (e as CustomEvent<{ type: string; value?: number }>).detail;
      if (!cmd) return;

      const p = playerRef.current;
      try {
        switch (cmd.type) {
          case 'play': {
            if (p && typeof p.playVideo === 'function') {
              p.playVideo();
              showHud('Playing');
            }
            break;
          }
          case 'pause': {
            if (p && typeof p.pauseVideo === 'function') {
              p.pauseVideo();
              showHud('Paused');
            }
            break;
          }
          case 'toggle-play': {
            if (p && typeof p.getPlayerState === 'function') {
              const state = p.getPlayerState();
              if (state === 1) {
                p.pauseVideo?.();
                showHud('Paused');
              } else {
                p.playVideo?.();
                showHud('Playing');
              }
            }
            break;
          }
          case 'seek-delta': {
            if (p && typeof p.getCurrentTime === 'function' && typeof cmd.value === 'number') {
              const cur = p.getCurrentTime() || 0;
              const dur = p.getDuration?.() || 0;
              const next = Math.max(0, dur > 0 ? Math.min(dur, cur + cmd.value) : cur + cmd.value);
              p.seekTo?.(next, true);
              livePlayerTimeRef.current = next;
              setPlayerCurrentTime(next);
              setGlobalCurrentTime(next);
              showHud(cmd.value > 0 ? `+${cmd.value}s` : `${cmd.value}s`);
            }
            break;
          }
          case 'seek-to': {
            if (typeof cmd.value === 'number' && Number.isFinite(cmd.value)) {
              const target = Math.max(0, cmd.value);
              if (p && typeof p.seekTo === 'function') {
                p.seekTo(target, true);
                p.playVideo?.();
              } else if (iframeRef.current?.contentWindow) {
                iframeRef.current.contentWindow.postMessage(
                  JSON.stringify({ event: 'command', func: 'seekTo', args: [target, true] }),
                  '*'
                );
                iframeRef.current.contentWindow.postMessage(
                  JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
                  '*'
                );
              }
              livePlayerTimeRef.current = target;
              setPlayerCurrentTime(target);
              setGlobalCurrentTime(target);
              showHud(`Jump to ${formatChapterTimestamp(target)}`);
            }
            break;
          }
          case 'toggle-mute': {
            if (p && typeof p.isMuted === 'function') {
              if (p.isMuted()) {
                p.unMute?.();
                showHud('Unmuted');
              } else {
                p.mute?.();
                showHud('Muted');
              }
            }
            break;
          }
          case 'set-rate': {
            if (typeof cmd.value === 'number') {
              p?.setPlaybackRate?.(cmd.value);
              showHud(`Speed ${cmd.value}x`);
            }
            break;
          }
          case 'toggle-fullscreen': {
            if (typeof document !== 'undefined') {
              if (document.fullscreenElement) {
                document.exitFullscreen?.().catch(() => {});
              } else {
                containerRef.current?.requestFullscreen?.().catch(() => {});
              }
            }
            break;
          }
        }
      } catch {}
    };

    window.addEventListener('nexttube-player-command', onPlayerCommand);
    return () => window.removeEventListener('nexttube-player-command', onPlayerCommand);
  }, [showHud, livePlayerTimeRef, setGlobalCurrentTime]);

  const handleOpenDocumentPiP = useCallback(async () => {
    if (typeof window === 'undefined') return;
    const docPiP = (
      window as unknown as {
        documentPictureInPicture?: {
          requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
        };
      }
    ).documentPictureInPicture;
    if (!docPiP) return;

    try {
      let currentSec = playerCurrentTime;
      try {
        const liveSec = playerRef.current?.getCurrentTime?.();
        if (typeof liveSec === 'number' && !isNaN(liveSec)) currentSec = liveSec;
      } catch {}

      const pipWin = await docPiP.requestWindow({ width: 460, height: 265 });
      pipWin.document.body.style.margin = '0';
      pipWin.document.body.style.background = '#000';
      pipWin.document.body.style.overflow = 'hidden';

      const iframe = pipWin.document.createElement('iframe');
      iframe.src = `https://www.youtube-nocookie.com/embed/${video.youtubeId}?autoplay=1&playsinline=1&rel=0&modestbranding=1&start=${Math.max(
        0,
        Math.floor(currentSec)
      )}`;
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.style.border = '0';
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      iframe.allowFullscreen = true;
      pipWin.document.body.appendChild(iframe);

      playerRef.current?.pauseVideo?.();
      showHud('Opened Picture-in-Picture');
    } catch {}
  }, [video.youtubeId, playerCurrentTime, showHud]);

  const handleRetryEmbed = (switchDomain = false) => {
    setPlayerErrorCode(null);
    setIsIframeLoaded(false);
    loadedVideoIdRef.current = null;
    stopPlaybackPolling();
    if (playerRef.current) {
      try {
        playerRef.current.stopVideo?.();
      } catch {}
      playerRef.current = null;
    }
    if (switchDomain) {
      setUseStandardDomain((prev) => {
        const next = !prev;
        setEmbedMode(next ? 'standard' : 'nocookie');
        return next;
      });
    } else {
      autoFallbackCountRef.current = 0;
      setUseStandardDomain(true);
      setEmbedMode('standard');
    }
    setEmbedAttempt((prev) => prev + 1);
  };

  // Clean up timer, poller, and preserve playback position to global context ONLY on unmount
  useEffect(() => {
    return () => {
      if (playerRef.current) {
        try {
          if (typeof playerRef.current.getCurrentTime === 'function') {
            const finalTime = playerRef.current.getCurrentTime();
            const finalDur = playerRef.current.getDuration?.() || 0;
            if (typeof finalTime === 'number' && !isNaN(finalTime) && finalTime > 0) {
              livePlayerTimeRef.current = finalTime;
              setGlobalCurrentTime(finalTime);
              const currentVideo = videoRef.current;
              updateWatchProgress(currentVideo.id, finalTime, finalDur, currentVideo);
            }
          }
          playerRef.current.stopVideo?.();
        } catch {}
        playerRef.current = null;
      }
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
      if (pollerRef.current) clearInterval(pollerRef.current);
    };
  }, [setGlobalCurrentTime, livePlayerTimeRef, updateWatchProgress]);

  const activeCategoriesCount = segments.filter(
    (s) => settings.categories[s.category] ?? false
  ).length;

  const errorInfo = playerErrorCode !== null ? YT_ERROR_MESSAGES[playerErrorCode] || YT_ERROR_MESSAGES[5] : null;

  return (
    <div
      ref={containerRef}
      className="relative w-full aspect-video rounded-[var(--radius-card)] overflow-hidden bg-black border border-[var(--border-default)] select-none group"
    >
      {/* Fast Direct Native IFrame - Instant Load without black screen */}
      <iframe
        key={`${video.youtubeId}-${embedMode}-${embedAttempt}-${useStandardDomain}`}
        ref={iframeRef}
        id={iframeElementId}
        src={embedSrc}
        title={video.title}
        referrerPolicy="strict-origin-when-cross-origin"
        className="w-full h-full border-0 absolute inset-0 z-0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        onLoad={() => setIsIframeLoaded(true)}
      />

      {/* Keyboard / Action HUD Feedback Pill */}
      {hudFeedback && (
        <div
          role="status"
          aria-live="polite"
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 px-4 py-2 rounded-full bg-black/80 backdrop-blur-md text-white text-sm font-bold border border-white/15 shadow-2xl pointer-events-none animate-in fade-in zoom-in-95 duration-150"
        >
          {hudFeedback}
        </div>
      )}

      {/* Playback Error Recovery Overlay */}
      {errorInfo && (
        <div
          id="player-error-recovery-overlay"
          role="alert"
          className="absolute inset-0 z-30 bg-neutral-950/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center text-white"
        >
          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mb-3 border border-amber-500/30">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold mb-1">{errorInfo.title}</h3>
          <p className="text-xs text-gray-300 max-w-md mb-5 leading-relaxed">
            {errorInfo.detail} (Code {playerErrorCode})
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => handleRetryEmbed(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-white accent-bg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Playback</span>
            </button>
            <button
              type="button"
              onClick={() => handleRetryEmbed(true)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15 cursor-pointer"
            >
              {useStandardDomain ? 'Try Privacy-Enhanced Embed' : 'Try Standard YouTube Embed'}
            </button>
            <a
              href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.youtubeId)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15 inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open on YouTube</span>
            </a>
            {onEnded && (
              <button
                type="button"
                onClick={onEnded}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Play Next</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Poster Placeholder (shown briefly before first frame renders to eliminate pure black screen) */}
      {!isIframeLoaded && (
        <div className="absolute inset-0 z-10 bg-black flex items-center justify-center pointer-events-none transition-opacity duration-300">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={video.thumbnailUrl || `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`}
            alt={video.title}
            className="w-full h-full object-cover blur-xs opacity-60 scale-105"
          />
          <div className="absolute flex flex-col items-center gap-2">
            <div className="w-12 h-12 rounded-full border-3 border-red-500 border-t-transparent animate-spin" />
            <span className="text-xs text-white/90 font-medium drop-shadow-md">Memuat video...</span>
          </div>
        </div>
      )}

      {/* Play Overlay if autoplay was prevented by browser */}
      {showPlayOverlay && (
        <div
          onClick={handleManualPlay}
          className="absolute inset-0 z-20 bg-black/60 backdrop-blur-xs flex flex-col items-center justify-center cursor-pointer group/play"
        >
          <div className="w-16 h-16 rounded-full bg-[var(--accent)] group-hover/play:scale-110 group-hover/play:bg-[var(--accent-hover)] text-white flex items-center justify-center shadow-2xl transition-transform">
            <Play className="w-7 h-7 fill-white translate-x-0.5" />
          </div>
          <span className="text-white text-xs font-semibold mt-3 bg-black/70 px-3 py-1 rounded-full">
            Ketuk untuk melanjutkan video
          </span>
        </div>
      )}

      {/* SPONSORBLOCK VISUAL SEGMENT INDICATOR BAR */}
      {playerDuration > 0 && segments.length > 0 && (
        <div
          id="sponsorblock-timeline-markers"
          className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/40 pointer-events-none z-10 overflow-hidden flex"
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
                className="absolute top-0 bottom-0 transition-opacity"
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

      {/* FLOATING SPONSORBLOCK STATUS & NATIVE DOCUMENT PIP BADGES (Top Right of Player) */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
        {supportsDocPiP && (
          <button
            id="player-doc-pip-btn"
            type="button"
            onClick={handleOpenDocumentPiP}
            title="Open browser Picture-in-Picture window"
            aria-label="Open Picture-in-Picture window"
            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-md bg-black/60 text-gray-200 border border-white/15 hover:bg-black/85 transition-all shadow-md cursor-pointer"
          >
            <PictureInPicture2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">PiP</span>
          </button>
        )}
        <button
          id="sponsorblock-status-pill"
          onClick={() => setShowSegmentsPopover(!showSegmentsPopover)}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-md transition-all shadow-md ${
            !settings.enabled
              ? 'bg-black/60 text-gray-400 border border-white/10 hover:bg-black/80'
              : segments.length > 0
              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-900/90'
              : 'bg-black/60 text-gray-300 border border-white/15 hover:bg-black/80'
          }`}
          title="SponsorBlock Info"
        >
          {settings.enabled ? (
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <ShieldAlert className="w-3.5 h-3.5 text-gray-400" />
          )}
          <span>
            {isLoadingSegments
              ? 'Checking...'
              : !settings.enabled
              ? 'SB Disabled'
              : segments.length > 0
              ? `SB: ${activeCategoriesCount}/${segments.length} segments`
              : 'SB: Clean'}
          </span>
        </button>
      </div>

      {/* POPUP: DETAILED SPONSORBLOCK SEGMENTS LIST FOR THIS VIDEO */}
      {showSegmentsPopover && (
        <div
          id="sponsorblock-segments-modal"
          className="absolute top-12 right-3 z-30 w-72 max-w-[90vw] p-3.5 bg-gray-950/95 backdrop-blur-xl border border-gray-800 text-white rounded-2xl shadow-2xl text-xs animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-gray-800">
            <div className="flex items-center gap-1.5 font-bold text-gray-200">
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>SponsorBlock Segments</span>
            </div>
            <button
              onClick={() => setShowSegmentsPopover(false)}
              className="p-1 rounded-md text-gray-400 hover:text-white hover:bg-gray-800"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
            {segments.length === 0 ? (
              <p className="text-gray-400 text-center py-3 text-[11px]">
                No sponsor segments reported for this video yet.
              </p>
            ) : (
              segments.map((seg, i) => {
                const info = CATEGORY_LABELS[seg.category] || {
                  label: seg.category,
                  idLabel: seg.category,
                  color: '#00d482',
                };
                const isEnabled = settings.categories[seg.category] && settings.enabled;

                return (
                  <div
                    key={seg.UUID || i}
                    className="flex items-center justify-between p-2 rounded-lg bg-gray-900/80 border border-gray-800/80"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: info.color }}
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-[11px] truncate">{info.idLabel}</p>
                        <p className="text-[10px] text-gray-400 font-mono">
                          {formatTime(seg.segment[0])} - {formatTime(seg.segment[1])}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                        isEnabled
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-gray-800 text-gray-400'
                      }`}
                    >
                      {isEnabled ? 'Will Skip' : 'Ignored'}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-3 pt-2 border-t border-gray-800/80 flex items-center justify-between text-[10px] text-gray-400">
            <span>Powered by Ajay&apos;s SponsorBlock</span>
            <span className="font-mono">v2.5.0</span>
          </div>
        </div>
      )}

      {/* NON-INTRUSIVE SPONSORBLOCK SKIP NOTICE (TOAST / BANNER) */}
      {activeNotice && settings.showSkipNotice && (
        <div
          id="sponsorblock-skip-toast"
          className="absolute bottom-5 left-4 right-4 sm:left-auto sm:right-4 z-30 max-w-sm flex items-center justify-between gap-3 px-3.5 py-2.5 bg-gray-950/90 dark:bg-black/90 backdrop-blur-md text-white border border-emerald-500/50 rounded-xl shadow-2xl animate-in slide-in-from-bottom-2 duration-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
              <Zap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-gray-100 truncate">
                SponsorBlock &bull; {activeNotice.categoryLabel} dilewati
              </p>
              <p className="text-[10px] text-emerald-400/90 font-mono">
                {formatTime(activeNotice.fromTime)} &rarr; {formatTime(activeNotice.toTime)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              id="sponsorblock-undo-skip-btn"
              onClick={handleUndoSkip}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold transition-colors shadow-xs"
              title="Undo Skip and go back"
            >
              <Undo2 className="w-3 h-3" />
              <span>Undo</span>
            </button>

            <button
              onClick={() => setActiveNotice(null)}
              className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

