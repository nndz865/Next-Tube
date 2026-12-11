'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo, useSyncExternalStore } from 'react';
import { useApp } from '@/context/AppContext';
import { usePlayerPlayback } from '@/context/PlayerPlaybackContext';
import {
  Play,
  Pause,
  X,
  Maximize2,
  Volume2,
  VolumeX,
  RotateCcw,
  RotateCw,
  Move,
  PictureInPicture2,
  Minimize2,
  SkipForward,
  ListMusic,
  Trash2,
} from 'lucide-react';
import { Video } from '@/types';
import { useDeArrow } from '@/hooks/useDeArrow';
import { useMediaSession } from '@/hooks/useMediaSession';

type CornerPosition = 'bottom-right' | 'bottom-left' | 'top-right';

const CORNER_CLASSES: Record<CornerPosition, string> = {
  'bottom-right': 'bottom-16 sm:bottom-6 right-3 sm:right-6',
  'bottom-left': 'bottom-16 sm:bottom-6 left-3 sm:left-6',
  'top-right': 'top-16 right-3 sm:right-6',
};

export const FloatingMiniPlayer: React.FC = () => {
  const {
    activeVideo,
    currentView,
    isMiniPlayerDismissed,
    dismissMiniPlayer,
    restoreWatchPage,
    playbackPreferences,
    updateWatchProgress,
    videos,
    savedVideosMap,
    playVideoById,
    queueVideoIds,
    consumeNextInQueue,
    removeFromQueue,
    clearQueue,
  } = useApp();
  const {
    isPlayerPlaying,
    setIsPlayerPlaying,
    playerCurrentTime,
    setPlayerCurrentTime,
    livePlayerTimeRef,
    playerDuration,
  } = usePlayerPlayback();

  const { title: displayTitle } = useDeArrow(activeVideo);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isMuted, setIsMuted] = useState(playbackPreferences.startMuted);
  const [isExpandedSize, setIsExpandedSize] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [corner, setCorner] = useState<CornerPosition>('bottom-right');
  const supportsDocPiP = useSyncExternalStore(
    () => () => {},
    () => 'documentPictureInPicture' in window,
    () => false
  );

  const queuedVideos = useMemo(() => {
    const byId = new Map<string, Video>();
    for (const v of videos) byId.set(v.id, v);
    return queueVideoIds
      .map((id) => savedVideosMap[id] || byId.get(id))
      .filter((v): v is Video => Boolean(v));
  }, [queueVideoIds, savedVideosMap, videos]);

  // Capture initial start seconds cleanly from state (exact handoff synced via livePlayerTimeRef on iframe load)
  const [initialStartSec] = useState<number>(() =>
    Math.max(0, Math.floor(playerCurrentTime || 0))
  );
  const currentTimeRef = useRef<number>(initialStartSec);
  useEffect(() => {
    currentTimeRef.current = playerCurrentTime;
  }, [playerCurrentTime]);

  const sendYTCommand = useCallback((func: string, args: unknown[] = []) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        '*'
      );
    } catch {}
  }, []);

  const handlePlay = useCallback(() => {
    sendYTCommand('playVideo');
    setIsPlayerPlaying(true);
  }, [sendYTCommand, setIsPlayerPlaying]);

  const handlePause = useCallback(() => {
    sendYTCommand('pauseVideo');
    setIsPlayerPlaying(false);
  }, [sendYTCommand, setIsPlayerPlaying]);

  const handleTogglePlay = useCallback(() => {
    if (isPlayerPlaying) {
      handlePause();
    } else {
      handlePlay();
    }
  }, [isPlayerPlaying, handlePause, handlePlay]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      sendYTCommand(next ? 'mute' : 'unMute');
      return next;
    });
  }, [sendYTCommand]);

  const handleSeekDelta = useCallback(
    (delta: number) => {
      const nextTime = Math.max(
        0,
        playerDuration > 0
          ? Math.min(playerDuration, currentTimeRef.current + delta)
          : currentTimeRef.current + delta
      );
      currentTimeRef.current = nextTime;
      livePlayerTimeRef.current = nextTime;
      sendYTCommand('seekTo', [nextTime, true]);
      setPlayerCurrentTime(nextTime);
    },
    [playerDuration, sendYTCommand, setPlayerCurrentTime, livePlayerTimeRef]
  );

  const openDocumentPiP = useCallback(async () => {
    if (!activeVideo || typeof window === 'undefined') return;
    const docPiP = (window as unknown as { documentPictureInPicture?: { requestWindow: (opts: { width: number; height: number }) => Promise<Window> } }).documentPictureInPicture;
    if (!docPiP) return;

    try {
      const pipWin = await docPiP.requestWindow({ width: 420, height: 245 });
      pipWin.document.body.style.margin = '0';
      pipWin.document.body.style.background = '#000';
      pipWin.document.body.style.overflow = 'hidden';

      const iframe = pipWin.document.createElement('iframe');
      const startSec = Math.max(0, Math.floor(playerCurrentTime || 0));
      iframe.src = `https://www.youtube-nocookie.com/embed/${activeVideo.youtubeId}?autoplay=1&playsinline=1&rel=0&modestbranding=1&start=${startSec}`;
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.style.border = '0';
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      iframe.allowFullscreen = true;
      pipWin.document.body.appendChild(iframe);

      // Pause in-page miniplayer while native Document PiP window is active
      sendYTCommand('pauseVideo');
      setIsPlayerPlaying(false);
    } catch {
      // User dismissed or browser disallowed PiP
    }
  }, [activeVideo, playerCurrentTime, sendYTCommand, setIsPlayerPlaying]);

  // Respond to global keyboard commands via custom event subscription while floating miniplayer is active
  useEffect(() => {
    if (!activeVideo || currentView === 'watch' || isMiniPlayerDismissed) return;

    const onPlayerCommand = (e: Event) => {
      const cmd = (e as CustomEvent<{ type: string; value?: number }>).detail;
      if (!cmd) return;
      if (cmd.type === 'play') {
        handlePlay();
      } else if (cmd.type === 'pause') {
        handlePause();
      } else if (cmd.type === 'toggle-play') {
        handleTogglePlay();
      } else if (cmd.type === 'toggle-mute') {
        handleToggleMute();
      } else if (cmd.type === 'seek-delta' && typeof cmd.value === 'number') {
        handleSeekDelta(cmd.value);
      } else if (cmd.type === 'set-rate' && typeof cmd.value === 'number') {
        sendYTCommand('setPlaybackRate', [cmd.value]);
      }
    };

    window.addEventListener('nexttube-player-command', onPlayerCommand);
    return () => window.removeEventListener('nexttube-player-command', onPlayerCommand);
  }, [
    activeVideo,
    currentView,
    isMiniPlayerDismissed,
    handlePlay,
    handlePause,
    handleTogglePlay,
    handleToggleMute,
    handleSeekDelta,
    sendYTCommand,
  ]);

  // Listen for YouTube iframe ended event (playerState === 0) to auto-advance queued videos
  useEffect(() => {
    if (!activeVideo || currentView === 'watch' || isMiniPlayerDismissed) return;
    const onMessage = (event: MessageEvent) => {
      if (
        typeof event.origin === 'string' &&
        !event.origin.includes('youtube.com') &&
        !event.origin.includes('youtube-nocookie.com')
      ) {
        return;
      }
      try {
        const payload = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        const state = payload?.info?.playerState;
        if (state === 0 && queueVideoIds.length > 0) {
          consumeNextInQueue();
        }
      } catch {}
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [activeVideo, currentView, isMiniPlayerDismissed, queueVideoIds.length, consumeNextInQueue]);

  // Keep playerCurrentTime advancing and persist watch progress cleanly outside state updaters
  useEffect(() => {
    if (!activeVideo || currentView === 'watch' || isMiniPlayerDismissed || !isPlayerPlaying) {
      return;
    }

    const interval = setInterval(() => {
      const prev = currentTimeRef.current;
      const next = playerDuration > 0 && prev >= playerDuration ? prev : prev + 1;
      currentTimeRef.current = next;
      livePlayerTimeRef.current = next;
      setPlayerCurrentTime(next);
      if (next % 5 === 0) {
        updateWatchProgress(activeVideo.id, next, playerDuration, activeVideo);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [
    activeVideo,
    currentView,
    isMiniPlayerDismissed,
    isPlayerPlaying,
    playerDuration,
    setPlayerCurrentTime,
    livePlayerTimeRef,
    updateWatchProgress,
  ]);

  const isMiniActive = Boolean(activeVideo && currentView !== 'watch' && !isMiniPlayerDismissed);

  useMediaSession({
    enabled: isMiniActive,
    title: displayTitle || activeVideo?.title,
    artist: activeVideo?.channelTitle,
    youtubeId: activeVideo?.youtubeId,
    artworkUrl: activeVideo?.thumbnailUrl,
    isPlaying: isPlayerPlaying,
    duration: playerDuration,
    position: playerCurrentTime,
    playbackRate: playbackPreferences.defaultPlaybackRate,
    onPlay: handlePlay,
    onPause: handlePause,
    onSeekBackward: () => handleSeekDelta(-10),
    onSeekForward: () => handleSeekDelta(10),
    onNextTrack: queueVideoIds.length > 0 ? () => consumeNextInQueue() : undefined,
    onStop: dismissMiniPlayer,
  });

  // If on watch page, no active video, or dismissed, don't show floating player
  if (!isMiniActive || !activeVideo) {
    return null;
  }

  const originParam =
    typeof window !== 'undefined' ? `&origin=${encodeURIComponent(window.location.origin)}` : '';
  const staticEmbedSrc = `https://www.youtube-nocookie.com/embed/${activeVideo.youtubeId}?autoplay=1&mute=${
    playbackPreferences.startMuted ? 1 : 0
  }&controls=0&modestbranding=1&rel=0&playsinline=1&enablejsapi=1&start=${initialStartSec}${originParam}`;

  const calculatedProgress =
    playerDuration > 0 ? Math.min(100, Math.max(0, (playerCurrentTime / playerDuration) * 100)) : null;

  const cycleCorner = () => {
    setCorner((prev) =>
      prev === 'bottom-right'
        ? 'bottom-left'
        : prev === 'bottom-left'
        ? 'top-right'
        : 'bottom-right'
    );
  };

  return (
    <div
      id="floating-miniplayer-container"
      className={`fixed ${CORNER_CLASSES[corner]} z-40 ${
        isExpandedSize ? 'w-72 sm:w-96 md:w-[28rem]' : 'w-56 sm:w-72 md:w-80'
      } flex flex-col rounded-[var(--radius-card)] overflow-hidden shadow-2xl bg-black border border-[var(--border-default)] transition-all duration-200 group select-none`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      role="region"
      aria-label="Floating video player"
    >
      <div
        className="w-full aspect-video relative cursor-pointer"
        onClick={restoreWatchPage}
        title="Click to return to Watch page"
      >
        {/* Persistent static iframe — never unmounts on pause, controlled via YouTube postMessage */}
        <iframe
          ref={iframeRef}
          src={staticEmbedSrc}
          title={displayTitle || activeVideo.title}
          onLoad={() => {
            try {
              iframeRef.current?.contentWindow?.postMessage(
                JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
                '*'
              );
              const liveSec = Math.floor(livePlayerTimeRef.current || 0);
              if (liveSec > 0 && Math.abs(liveSec - initialStartSec) >= 2) {
                sendYTCommand('seekTo', [liveSec, true]);
                currentTimeRef.current = liveSec;
                setPlayerCurrentTime(liveSec);
              }
            } catch {}
          }}
          className="w-full h-full pointer-events-none object-cover border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        />

        {/* Paused dimming veil */}
        {!isPlayerPlaying && (
          <div className="absolute inset-0 bg-black/45 pointer-events-none flex items-center justify-center">
            <div className="w-10 h-10 rounded-full bg-black/75 text-white flex items-center justify-center border border-white/20">
              <Play className="w-5 h-5 fill-white translate-x-0.5" />
            </div>
          </div>
        )}

        {/* Top Floating Action Controls */}
        <div
          className={`absolute top-2 left-2 right-2 flex items-center justify-between gap-1 z-10 transition-opacity duration-150 ${
            isHovered ? 'opacity-100' : 'opacity-90 sm:opacity-0 sm:group-hover:opacity-100'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1">
            {/* Play / Pause Toggle */}
            <button
              id="floating-player-play-btn"
              type="button"
              onClick={handleTogglePlay}
              aria-label={isPlayerPlaying ? 'Pause video' : 'Play video'}
              className="w-7 h-7 rounded-full bg-black/75 hover:bg-black/95 backdrop-blur-md text-white flex items-center justify-center transition-transform active:scale-90 border border-white/20 cursor-pointer"
            >
              {isPlayerPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-white" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-white translate-x-0.5" />
              )}
            </button>

            {/* Rewind 10s */}
            <button
              type="button"
              onClick={() => handleSeekDelta(-10)}
              aria-label="Rewind 10 seconds"
              title="Rewind 10s (J)"
              className="w-7 h-7 rounded-full bg-black/75 hover:bg-black/95 backdrop-blur-md text-white flex items-center justify-center border border-white/20 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>

            {/* Forward 10s */}
            <button
              type="button"
              onClick={() => handleSeekDelta(10)}
              aria-label="Forward 10 seconds"
              title="Forward 10s (L)"
              className="w-7 h-7 rounded-full bg-black/75 hover:bg-black/95 backdrop-blur-md text-white flex items-center justify-center border border-white/20 cursor-pointer"
            >
              <RotateCw className="w-3 h-3" />
            </button>

            {/* Next in Queue + Queue Drawer Toggle (synchronized with WatchPage Up Next Queue) */}
            {queueVideoIds.length > 0 && (
              <>
                <button
                  id="floating-player-next-queue-btn"
                  type="button"
                  onClick={() => consumeNextInQueue()}
                  aria-label={`Play next in queue (${queueVideoIds.length} queued)`}
                  title={`Play next in queue (${queueVideoIds.length})`}
                  className="w-7 h-7 rounded-full bg-black/75 hover:bg-black/95 backdrop-blur-md text-white flex items-center justify-center border border-white/20 cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button
                  id="floating-player-queue-toggle-btn"
                  type="button"
                  onClick={() => setIsQueueOpen((prev) => !prev)}
                  aria-label={`Toggle Up Next queue (${queueVideoIds.length})`}
                  aria-expanded={isQueueOpen}
                  title={`Up Next Queue (${queueVideoIds.length})`}
                  className={`h-7 px-2 rounded-full backdrop-blur-md text-white flex items-center gap-1 border text-[10px] font-bold cursor-pointer ${
                    isQueueOpen
                      ? 'accent-bg border-white/30'
                      : 'bg-black/75 hover:bg-black/95 border-white/20'
                  }`}
                >
                  <ListMusic className="w-3 h-3" />
                  <span>{queueVideoIds.length}</span>
                </button>
              </>
            )}

            {/* Mute / Unmute */}
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Unmute video' : 'Mute video'}
              title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
              className="w-7 h-7 rounded-full bg-black/75 hover:bg-black/95 backdrop-blur-md text-white flex items-center justify-center border border-white/20 cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="flex items-center gap-1">
            {/* Native Document PiP (only rendered when browser actually supports it) */}
            {supportsDocPiP && (
              <button
                type="button"
                onClick={openDocumentPiP}
                aria-label="Open Picture-in-Picture window"
                title="Browser Picture-in-Picture window"
                className="w-7 h-7 rounded-full bg-black/75 hover:bg-black/95 backdrop-blur-md text-white flex items-center justify-center border border-white/20 cursor-pointer"
              >
                <PictureInPicture2 className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Move Corner */}
            <button
              type="button"
              onClick={cycleCorner}
              aria-label="Move floating player corner"
              title="Move corner"
              className="hidden sm:flex w-7 h-7 rounded-full bg-black/75 hover:bg-black/95 backdrop-blur-md text-white items-center justify-center border border-white/20 cursor-pointer"
            >
              <Move className="w-3 h-3" />
            </button>

            {/* Size Toggle */}
            <button
              type="button"
              onClick={() => setIsExpandedSize((v) => !v)}
              aria-label={isExpandedSize ? 'Shrink floating player' : 'Enlarge floating player'}
              title={isExpandedSize ? 'Compact size' : 'Larger size'}
              className="hidden sm:flex w-7 h-7 rounded-full bg-black/75 hover:bg-black/95 backdrop-blur-md text-white items-center justify-center border border-white/20 cursor-pointer"
            >
              {isExpandedSize ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            </button>

            {/* Return to Watch Page */}
            <button
              id="floating-player-maximize-btn"
              type="button"
              onClick={restoreWatchPage}
              aria-label="Return to watch page"
              title="Expand to Watch page (I)"
              className="w-7 h-7 rounded-full bg-black/75 hover:bg-black/95 backdrop-blur-md text-white flex items-center justify-center border border-white/20 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            {/* Close */}
            <button
              id="floating-player-close-btn"
              type="button"
              onClick={dismissMiniPlayer}
              aria-label="Close floating player"
              className="w-7 h-7 rounded-full bg-black/75 hover:bg-red-600/90 backdrop-blur-md text-white flex items-center justify-center border border-white/20 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Bottom Title & Channel Banner */}
        <div className="absolute inset-x-0 bottom-0 pt-6 pb-2 px-2.5 bg-gradient-to-t from-black/90 via-black/50 to-transparent pointer-events-none">
          <p
            className="text-white text-xs font-semibold line-clamp-1 drop-shadow-sm"
            title={displayTitle || activeVideo.title}
          >
            {displayTitle || activeVideo.title}
          </p>
          <p className="text-gray-300 text-[10px] truncate drop-shadow-sm mt-0.5">
            {activeVideo.channelTitle}
          </p>
        </div>

        {/* Authentic Progress Bar (only shown when real duration is known) */}
        {calculatedProgress !== null && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20">
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${calculatedProgress}%`, backgroundColor: 'var(--accent)' }}
            />
          </div>
        )}
      </div>

      {/* Synchronized Mini Up Next Queue Drawer */}
      {isQueueOpen && queuedVideos.length > 0 && (
        <div
          id="floating-miniplayer-queue-panel"
          className="bg-[var(--bg-main)] border-t border-[var(--border-default)] max-h-48 overflow-y-auto overscroll-y-contain"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
            <span className="text-[11px] font-bold text-[var(--text-primary)] flex items-center gap-1.5">
              <ListMusic className="w-3 h-3 accent-text" />
              <span>Up Next ({queuedVideos.length})</span>
            </span>
            <button
              type="button"
              onClick={() => {
                clearQueue();
                setIsQueueOpen(false);
              }}
              className="text-[10px] font-semibold text-red-500 hover:underline cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {queuedVideos.map((qv) => (
              <div
                key={`mini-q-${qv.id}`}
                className="flex items-center gap-2 px-2.5 py-1.5 hover:bg-[var(--bg-hover)] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    removeFromQueue(qv.id);
                    playVideoById(qv.id, qv);
                  }}
                  className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qv.thumbnailUrl}
                    alt={qv.title}
                    className="w-11 aspect-video rounded object-cover bg-black shrink-0"
                    referrerPolicy="no-referrer"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                      {qv.title}
                    </p>
                    <p className="text-[10px] text-[var(--text-secondary)] truncate">
                      {qv.channelTitle}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => removeFromQueue(qv.id)}
                  aria-label={`Remove ${qv.title} from queue`}
                  className="p-1 rounded text-gray-400 hover:text-red-500 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
