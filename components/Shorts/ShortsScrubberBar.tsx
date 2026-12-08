'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  computeSeekSeconds,
  formatShortTime,
  parseYouTubeIframeMessage,
} from '@/lib/shorts-player';

interface ShortsScrubberBarProps {
  /** Index of the active Short (matches the `id` registered in YouTube `listening` handshake). */
  iframeIndex: number;
  /** Fallback duration in seconds (parsed from Short metadata) until YouTube reports exact duration. */
  fallbackDurationSeconds: number;
  /** Whether the Short is currently playing. */
  isPlaying: boolean;
  /** Sends a seek command to the active YouTube iframe. */
  onSeek: (seconds: number, allowSeekAhead: boolean) => void;
}

export const ShortsScrubberBar: React.FC<ShortsScrubberBarProps> = React.memo(
  ({ iframeIndex, fallbackDurationSeconds, isPlaying, onSeek }) => {
    const trackRef = useRef<HTMLDivElement>(null);

    // Real synced values from YouTube infoDelivery
    const syncRef = useRef<{
      baseTime: number;
      syncedAtMs: number;
      duration: number;
      playing: boolean;
    }>({
      baseTime: 0,
      syncedAtMs: Date.now(),
      duration: fallbackDurationSeconds > 0 ? fallbackDurationSeconds : 45,
      playing: isPlaying,
    });

    const [displayTime, setDisplayTime] = useState<number>(0);
    const [duration, setDuration] = useState<number>(
      fallbackDurationSeconds > 0 ? fallbackDurationSeconds : 45
    );
    const [loadedFraction, setLoadedFraction] = useState<number>(0);
    const [isHovering, setIsHovering] = useState<boolean>(false);
    const [isDragging, setIsDragging] = useState<boolean>(false);
    const [hoverRatio, setHoverRatio] = useState<number | null>(null);
    const isDraggingRef = useRef<boolean>(false);
    const lastSeekPostRef = useRef<number>(0);

    // Keep playing flag in sync for smooth rAF interpolation
    useEffect(() => {
      const now = Date.now();
      if (syncRef.current.playing && !isPlaying) {
        const elapsed = (now - syncRef.current.syncedAtMs) / 1000;
        syncRef.current.baseTime = Math.min(
          syncRef.current.duration,
          syncRef.current.baseTime + Math.max(0, elapsed)
        );
      }
      syncRef.current.syncedAtMs = now;
      syncRef.current.playing = isPlaying;
    }, [isPlaying]);

    // Listen to authentic YouTube iframe `infoDelivery` postMessage events
    useEffect(() => {
      const handleMessage = (event: MessageEvent) => {
        if (
          typeof event.origin === 'string' &&
          !event.origin.includes('youtube.com') &&
          !event.origin.includes('youtube-nocookie.com')
        ) {
          return;
        }

        const parsed = parseYouTubeIframeMessage(event.data);
        if (!parsed) return;
        if (parsed.iframeId !== undefined && parsed.iframeId !== iframeIndex) return;

        if (parsed.duration !== undefined && parsed.duration > 0) {
          syncRef.current.duration = parsed.duration;
          setDuration(parsed.duration);
        }

        if (parsed.loadedFraction !== undefined) {
          setLoadedFraction(parsed.loadedFraction);
        }

        if (parsed.playerState !== undefined) {
          // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
          const ytPlaying = parsed.playerState === 1;
          syncRef.current.playing = ytPlaying;
          syncRef.current.syncedAtMs = Date.now();
        }

        if (parsed.currentTime !== undefined && !isDraggingRef.current) {
          syncRef.current.baseTime = parsed.currentTime;
          syncRef.current.syncedAtMs = Date.now();
          setDisplayTime(parsed.currentTime);
        }
      };

      window.addEventListener('message', handleMessage);
      return () => window.removeEventListener('message', handleMessage);
    }, [iframeIndex]);

    // 60fps smooth visual interpolation between YouTube infoDelivery ticks
    useEffect(() => {
      let rafId = 0;

      const tick = () => {
        if (!isDraggingRef.current && syncRef.current.playing && syncRef.current.duration > 0) {
          const elapsed = (Date.now() - syncRef.current.syncedAtMs) / 1000;
          const next = syncRef.current.baseTime + Math.max(0, elapsed);
          const wrapped =
            next >= syncRef.current.duration ? next % syncRef.current.duration : next;
          setDisplayTime(wrapped);
        }
        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
      return () => window.cancelAnimationFrame(rafId);
    }, []);

    const getRatioFromClientX = useCallback((clientX: number): number => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return 0;
      return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    }, []);

    const commitSeek = useCallback(
      (ratio: number, allowSeekAhead: boolean) => {
        const dur = syncRef.current.duration || duration || 45;
        const target = computeSeekSeconds(ratio, dur);
        syncRef.current.baseTime = target;
        syncRef.current.syncedAtMs = Date.now();
        setDisplayTime(target);
        onSeek(target, allowSeekAhead);
      },
      [duration, onSeek]
    );

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      isDraggingRef.current = true;
      setIsDragging(true);
      const ratio = getRatioFromClientX(e.clientX);
      setHoverRatio(ratio);
      commitSeek(ratio, true);
      lastSeekPostRef.current = Date.now();
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      const ratio = getRatioFromClientX(e.clientX);
      setHoverRatio(ratio);
      if (!isDraggingRef.current) return;

      const dur = syncRef.current.duration || duration || 45;
      const target = computeSeekSeconds(ratio, dur);
      syncRef.current.baseTime = target;
      syncRef.current.syncedAtMs = Date.now();
      setDisplayTime(target);

      const now = Date.now();
      if (now - lastSeekPostRef.current >= 90) {
        lastSeekPostRef.current = now;
        onSeek(target, false);
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      if (isDraggingRef.current) {
        const ratio = getRatioFromClientX(e.clientX);
        isDraggingRef.current = false;
        setIsDragging(false);
        commitSeek(ratio, true);
      }
    };

    const safeDuration = duration > 0 ? duration : 45;
    const progressPercent = Math.max(0, Math.min(100, (displayTime / safeDuration) * 100));
    const bufferedPercent = Math.max(progressPercent, Math.min(100, loadedFraction * 100));
    const isExpanded = isHovering || isDragging;
    const tooltipRatio = isDragging
      ? progressPercent / 100
      : hoverRatio !== null
      ? hoverRatio
      : null;
    const tooltipSeconds =
      tooltipRatio !== null ? computeSeekSeconds(tooltipRatio, safeDuration) : displayTime;

    return (
      <div
        id="shorts-interactive-scrubber"
        role="slider"
        tabIndex={0}
        aria-label="Geser posisi pemutaran Shorts"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDuration)}
        aria-valuenow={Math.round(displayTime)}
        onClick={(e) => e.stopPropagation()}
        onPointerEnter={() => setIsHovering(true)}
        onPointerLeave={() => {
          setIsHovering(false);
          if (!isDraggingRef.current) setHoverRatio(null);
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            e.stopPropagation();
            const next = Math.min(safeDuration, displayTime + 5);
            commitSeek(next / safeDuration, true);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            e.stopPropagation();
            const prev = Math.max(0, displayTime - 5);
            commitSeek(prev / safeDuration, true);
          }
        }}
        className="absolute bottom-0 left-0 right-0 z-30 h-7 flex items-end pb-1.5 px-2.5 cursor-pointer select-none touch-none pointer-events-auto group/scrubber focus:outline-none"
      >
        {/* Floating Timestamp Pill while Hovering or Dragging */}
        {isExpanded && tooltipRatio !== null && (
          <div
            className="absolute bottom-6 -translate-x-1/2 px-2 py-0.5 rounded-md bg-black/85 backdrop-blur-md text-white text-[11px] font-semibold tabular-nums border border-white/15 shadow-lg pointer-events-none whitespace-nowrap"
            style={{
              left: `${Math.max(12, Math.min(88, tooltipRatio * 100))}%`,
            }}
          >
            {formatShortTime(tooltipSeconds)}
            <span className="text-white/55"> / {formatShortTime(safeDuration)}</span>
          </div>
        )}

        {/* Scrubber Track Container */}
        <div
          ref={trackRef}
          className={`relative w-full rounded-full bg-white/25 transition-[height] duration-150 ease-out ${
            isExpanded ? 'h-[5px]' : 'h-[3px]'
          }`}
        >
          {/* Buffered Fill */}
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-white/35 pointer-events-none"
            style={{ width: `${bufferedPercent}%` }}
          />

          {/* Vivid Red Active Progress Fill */}
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-[#FF0033] pointer-events-none"
            style={{ width: `${progressPercent}%` }}
          />

          {/* Draggable Red Scrubber Thumb Dot (matches YouTube Shorts red dot) */}
          <div
            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-[#FF0033] pointer-events-none transition-transform duration-150 ease-out ${
              isDragging
                ? 'w-4 h-4 scale-115 shadow-[0_0_12px_rgba(255,0,51,0.9)] ring-2 ring-white/40'
                : isHovering
                ? 'w-3.5 h-3.5 scale-105 shadow-[0_0_8px_rgba(255,0,51,0.75)]'
                : 'w-2.5 h-2.5 shadow-[0_0_6px_rgba(255,0,51,0.65)]'
            }`}
            style={{ left: `${progressPercent}%` }}
          />
        </div>
      </div>
    );
  }
);

ShortsScrubberBar.displayName = 'ShortsScrubberBar';
