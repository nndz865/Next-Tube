/**
 * Pure helpers for real-time YouTube Shorts iframe communication,
 * scrubber seek math, and timestamp formatting.
 */

export interface YouTubeIframeStateUpdate {
  iframeId?: number;
  currentTime?: number;
  duration?: number;
  loadedFraction?: number;
  playerState?: number;
}

/**
 * Formats seconds into compact M:SS (e.g. 0:08, 1:05).
 */
export function formatShortTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

/**
 * Converts a horizontal pointer ratio [0..1] into a clamped seek timestamp in seconds.
 */
export function computeSeekSeconds(ratio: number, duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  const clampedRatio = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  return Math.max(0, Math.min(duration, clampedRatio * duration));
}

/**
 * Parses YouTube IFrame postMessage payloads (`infoDelivery` / `initialDelivery`)
 * to extract real playback time, duration, buffer fraction, and player state.
 */
export function parseYouTubeIframeMessage(rawData: unknown): YouTubeIframeStateUpdate | null {
  let msg: unknown = rawData;
  if (typeof rawData === 'string') {
    if (!rawData.startsWith('{')) return null;
    try {
      msg = JSON.parse(rawData);
    } catch {
      return null;
    }
  }

  if (!msg || typeof msg !== 'object') return null;
  const record = msg as Record<string, unknown>;
  const event = record.event;
  if (event !== 'infoDelivery' && event !== 'initialDelivery' && event !== 'onStateChange') {
    return null;
  }

  const iframeId = typeof record.id === 'number' ? record.id : undefined;

  if (event === 'onStateChange' && typeof record.info === 'number') {
    return { iframeId, playerState: record.info };
  }

  const info = record.info;
  if (!info || typeof info !== 'object') return null;
  const infoRec = info as Record<string, unknown>;

  const update: YouTubeIframeStateUpdate = { iframeId };
  let hasField = false;

  if (typeof infoRec.currentTime === 'number' && Number.isFinite(infoRec.currentTime)) {
    update.currentTime = Math.max(0, infoRec.currentTime);
    hasField = true;
  }
  if (typeof infoRec.duration === 'number' && Number.isFinite(infoRec.duration) && infoRec.duration > 0) {
    update.duration = infoRec.duration;
    hasField = true;
  }
  if (
    typeof infoRec.videoLoadedFraction === 'number' &&
    Number.isFinite(infoRec.videoLoadedFraction)
  ) {
    update.loadedFraction = Math.max(0, Math.min(1, infoRec.videoLoadedFraction));
    hasField = true;
  }
  if (typeof infoRec.playerState === 'number') {
    update.playerState = infoRec.playerState;
    hasField = true;
  }

  return hasField ? update : null;
}
