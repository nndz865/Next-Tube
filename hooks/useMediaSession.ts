'use client';

import { useEffect, useRef } from 'react';

export interface MediaSessionOptions {
  enabled: boolean;
  title?: string;
  artist?: string;
  artworkUrl?: string;
  youtubeId?: string;
  isPlaying?: boolean;
  duration?: number;
  position?: number;
  playbackRate?: number;
  onPlay?: () => void;
  onPause?: () => void;
  onSeekBackward?: () => void;
  onSeekForward?: () => void;
  onNextTrack?: () => void;
  onPreviousTrack?: () => void;
  onStop?: () => void;
}

/**
 * Integrates the browser Media Session API so lockscreen controls, OS media notifications,
 * keyboard media keys, and Bluetooth headsets display video metadata and control NextTube playback.
 */
export function useMediaSession(options: MediaSessionOptions) {
  const {
    enabled,
    title,
    artist,
    artworkUrl,
    youtubeId,
    isPlaying,
    duration,
    position,
    playbackRate = 1,
    onPlay,
    onPause,
    onSeekBackward,
    onSeekForward,
    onNextTrack,
    onPreviousTrack,
    onStop,
  } = options;

  const handlersRef = useRef({
    onPlay,
    onPause,
    onSeekBackward,
    onSeekForward,
    onNextTrack,
    onPreviousTrack,
    onStop,
  });

  useEffect(() => {
    handlersRef.current = {
      onPlay,
      onPause,
      onSeekBackward,
      onSeekForward,
      onNextTrack,
      onPreviousTrack,
      onStop,
    };
  }, [onPlay, onPause, onSeekBackward, onSeekForward, onNextTrack, onPreviousTrack, onStop]);

  const hasNextTrack = Boolean(onNextTrack);
  const hasPreviousTrack = Boolean(onPreviousTrack);
  const hasStop = Boolean(onStop);

  // 1. Metadata & Action Handlers
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }

    const ms = navigator.mediaSession;
    const artwork: MediaImage[] = [];
    if (youtubeId) {
      artwork.push(
        { src: `https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg`, sizes: '320x180', type: 'image/jpeg' },
        { src: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`, sizes: '480x360', type: 'image/jpeg' },
        { src: `https://i.ytimg.com/vi/${youtubeId}/sddefault.jpg`, sizes: '640x480', type: 'image/jpeg' }
      );
    } else if (artworkUrl) {
      artwork.push({ src: artworkUrl, sizes: '512x512', type: 'image/jpeg' });
    }

    try {
      if (typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title: title || 'NextTube Video',
          artist: artist || 'YouTube Creator',
          album: 'NextTube',
          artwork,
        });
      }
    } catch {
      // Ignore environments without MediaMetadata constructor
    }

    const safeSetHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported action on this browser
      }
    };

    safeSetHandler('play', () => handlersRef.current.onPlay?.());
    safeSetHandler('pause', () => handlersRef.current.onPause?.());
    safeSetHandler('seekbackward', () => handlersRef.current.onSeekBackward?.());
    safeSetHandler('seekforward', () => handlersRef.current.onSeekForward?.());
    safeSetHandler('nexttrack', hasNextTrack ? () => handlersRef.current.onNextTrack?.() : null);
    safeSetHandler('previoustrack', hasPreviousTrack ? () => handlersRef.current.onPreviousTrack?.() : null);
    safeSetHandler('stop', hasStop ? () => handlersRef.current.onStop?.() : null);

    return () => {
      const actions: MediaSessionAction[] = [
        'play',
        'pause',
        'seekbackward',
        'seekforward',
        'nexttrack',
        'previoustrack',
        'stop',
      ];
      for (const action of actions) {
        safeSetHandler(action, null);
      }
    };
  }, [enabled, title, artist, artworkUrl, youtubeId, hasNextTrack, hasPreviousTrack, hasStop]);

  // 2. Playback state & position state
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }

    const ms = navigator.mediaSession;
    try {
      ms.playbackState = isPlaying ? 'playing' : 'paused';
    } catch {
      // ignore
    }

    if (
      typeof ms.setPositionState === 'function' &&
      typeof duration === 'number' &&
      Number.isFinite(duration) &&
      duration > 0
    ) {
      const safePos = Math.min(
        duration,
        Math.max(0, typeof position === 'number' && Number.isFinite(position) ? position : 0)
      );
      try {
        ms.setPositionState({
          duration,
          playbackRate: playbackRate > 0 ? playbackRate : 1,
          position: safePos,
        });
      } catch {
        // ignore invalid position state errors
      }
    }
  }, [enabled, isPlaying, duration, position, playbackRate]);
}
