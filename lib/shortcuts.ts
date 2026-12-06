export type ShortcutAction =
  | 'focus-search'
  | 'toggle-play'
  | 'seek-back-10'
  | 'seek-forward-10'
  | 'seek-back-5'
  | 'seek-forward-5'
  | 'toggle-mute'
  | 'toggle-theater'
  | 'toggle-miniplayer'
  | 'toggle-fullscreen'
  | 'speed-down'
  | 'speed-up'
  | 'open-shortcuts'
  | 'go-home'
  | 'go-library';

export interface ShortcutDefinition {
  action: ShortcutAction;
  keys: string;
  description: string;
  scope: 'Global' | 'Player';
}

export const KEYBOARD_SHORTCUTS: ShortcutDefinition[] = [
  { action: 'focus-search', keys: '/', description: 'Focus search bar', scope: 'Global' },
  { action: 'open-shortcuts', keys: '?', description: 'Show keyboard shortcuts', scope: 'Global' },
  { action: 'toggle-play', keys: 'K / Space', description: 'Play or pause active video', scope: 'Player' },
  { action: 'seek-back-10', keys: 'J', description: 'Rewind 10 seconds', scope: 'Player' },
  { action: 'seek-forward-10', keys: 'L', description: 'Fast-forward 10 seconds', scope: 'Player' },
  { action: 'seek-back-5', keys: '←', description: 'Rewind 5 seconds', scope: 'Player' },
  { action: 'seek-forward-5', keys: '→', description: 'Fast-forward 5 seconds', scope: 'Player' },
  { action: 'toggle-mute', keys: 'M', description: 'Mute or unmute audio', scope: 'Player' },
  { action: 'toggle-theater', keys: 'T', description: 'Toggle Theater mode', scope: 'Player' },
  { action: 'toggle-miniplayer', keys: 'I', description: 'Toggle Floating Mini Player', scope: 'Player' },
  { action: 'toggle-fullscreen', keys: 'F', description: 'Toggle Fullscreen', scope: 'Player' },
  { action: 'speed-down', keys: '< (Shift + ,)', description: 'Decrease playback speed', scope: 'Player' },
  { action: 'speed-up', keys: '> (Shift + .)', description: 'Increase playback speed', scope: 'Player' },
];

export const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as HTMLElement;
  const tagName = (el.tagName || '').toUpperCase();
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  if (el.isContentEditable) return true;
  return false;
}

export function matchShortcutAction(event: {
  key: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}): ShortcutAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;

  const key = event.key;
  if (key === '/' && !event.shiftKey) return 'focus-search';
  if (key === '?') return 'open-shortcuts';
  if (key === '<' || (key === ',' && event.shiftKey)) return 'speed-down';
  if (key === '>' || (key === '.' && event.shiftKey)) return 'speed-up';

  if (event.shiftKey) return null;

  const lower = key.toLowerCase();
  switch (lower) {
    case ' ':
    case 'k':
      return 'toggle-play';
    case 'j':
      return 'seek-back-10';
    case 'l':
      return 'seek-forward-10';
    case 'arrowleft':
      return 'seek-back-5';
    case 'arrowright':
      return 'seek-forward-5';
    case 'm':
      return 'toggle-mute';
    case 't':
      return 'toggle-theater';
    case 'i':
      return 'toggle-miniplayer';
    case 'f':
      return 'toggle-fullscreen';
    default:
      return null;
  }
}

export function stepPlaybackRate(current: number, direction: 'up' | 'down'): number {
  const idx = PLAYBACK_RATES.findIndex((r) => Math.abs(r - current) < 0.01);
  const safeIdx = idx >= 0 ? idx : PLAYBACK_RATES.indexOf(1);
  const nextIdx =
    direction === 'up'
      ? Math.min(PLAYBACK_RATES.length - 1, safeIdx + 1)
      : Math.max(0, safeIdx - 1);
  return PLAYBACK_RATES[nextIdx];
}
