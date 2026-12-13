export interface ABLoopState {
  startSec: number | null;
  endSec: number | null;
  active: boolean;
}

export const EMPTY_AB_LOOP: ABLoopState = {
  startSec: null,
  endSec: null,
  active: false,
};

export function formatLoopTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const paddedSecs = secs < 10 ? `0${secs}` : `${secs}`;
  if (hrs > 0) {
    const paddedMins = mins < 10 ? `0${mins}` : `${mins}`;
    return `${hrs}:${paddedMins}:${paddedSecs}`;
  }
  return `${mins}:${paddedSecs}`;
}

export function normalizeABLoop(startSec: number | null, endSec: number | null): ABLoopState {
  if (startSec === null || !Number.isFinite(startSec) || startSec < 0) {
    return EMPTY_AB_LOOP;
  }
  const cleanStart = Math.floor(startSec);
  if (endSec === null || !Number.isFinite(endSec) || endSec < 0) {
    return { startSec: cleanStart, endSec: null, active: false };
  }
  const cleanEnd = Math.floor(endSec);
  if (cleanEnd <= cleanStart + 1) {
    // Ensure at least a 2-second loop window
    return { startSec: cleanStart, endSec: cleanStart + 2, active: true };
  }
  return { startSec: cleanStart, endSec: cleanEnd, active: true };
}

export function isValidABLoop(loop: ABLoopState): boolean {
  return (
    loop.active &&
    typeof loop.startSec === 'number' &&
    typeof loop.endSec === 'number' &&
    loop.endSec > loop.startSec
  );
}

export function shouldLoopBackToA(currentTime: number, loop: ABLoopState): boolean {
  if (!isValidABLoop(loop) || !Number.isFinite(currentTime)) return false;
  return currentTime >= (loop.endSec as number) - 0.15;
}

export function formatLoopRange(loop: ABLoopState): string {
  if (loop.startSec === null) return '';
  if (loop.endSec === null) return `A ${formatLoopTime(loop.startSec)}`;
  return `${formatLoopTime(loop.startSec)} → ${formatLoopTime(loop.endSec)}`;
}
