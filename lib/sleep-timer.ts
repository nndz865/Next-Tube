export type SleepTimerPreset = 15 | 30 | 45 | 60 | 'end-of-video';

export interface SleepTimerState {
  mode: 'off' | 'countdown' | 'end-of-video';
  endsAt: number | null;
}

export const SLEEP_TIMER_PRESETS: readonly SleepTimerPreset[] = [
  15,
  30,
  45,
  60,
  'end-of-video',
] as const;

export function computeSleepTimerEnd(minutes: number, now = Date.now()): number {
  const safeMinutes = Math.max(1, Math.min(240, Math.floor(minutes)));
  return now + safeMinutes * 60 * 1000;
}

export function extendSleepTimerEnd(
  currentEndsAt: number | null,
  extraMinutes: number,
  now = Date.now()
): number {
  const base = currentEndsAt && currentEndsAt > now ? currentEndsAt : now;
  const safeExtra = Math.max(1, Math.min(60, Math.floor(extraMinutes)));
  return base + safeExtra * 60 * 1000;
}

export function isSleepTimerExpired(endsAt: number | null, now = Date.now()): boolean {
  return typeof endsAt === 'number' && Number.isFinite(endsAt) && now >= endsAt;
}

export function formatRemainingTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil((Number.isFinite(ms) ? ms : 0) / 1000));
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const paddedSecs = secs < 10 ? `0${secs}` : `${secs}`;
  if (hrs > 0) {
    const paddedMins = mins < 10 ? `0${mins}` : `${mins}`;
    return `${hrs}:${paddedMins}:${paddedSecs}`;
  }
  const paddedMins = mins < 10 ? `0${mins}` : `${mins}`;
  return `${paddedMins}:${paddedSecs}`;
}
