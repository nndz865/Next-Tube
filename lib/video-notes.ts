import { getStoredItem, setStoredItem } from '@/lib/indexedDB';

export interface VideoNote {
  id: string;
  videoId: string;
  timestamp: number;
  text: string;
  createdAt: number;
  updatedAt: number;
}

export type VideoNotesMap = Record<string, VideoNote[]>;

export const VIDEO_NOTES_STORAGE_KEY = 'videoNotesMap';

export function formatNoteTimestamp(seconds: number): string {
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

export function sortVideoNotes(notes: VideoNote[]): VideoNote[] {
  return [...notes].sort((a, b) => {
    if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
    return a.createdAt - b.createdAt;
  });
}

export function createVideoNote(
  videoId: string,
  timestamp: number,
  rawText: string,
  now = Date.now()
): VideoNote {
  const cleanText = rawText.trim();
  if (!cleanText) {
    throw new Error('Note text cannot be empty');
  }
  const safeTs = Math.max(0, Math.floor(Number.isFinite(timestamp) ? timestamp : 0));
  return {
    id: `note-${now}-${Math.random().toString(36).slice(2, 8)}`,
    videoId,
    timestamp: safeTs,
    text: cleanText,
    createdAt: now,
    updatedAt: now,
  };
}

export function exportNotesToMarkdown(
  videoTitle: string,
  youtubeId: string,
  notes: VideoNote[]
): string {
  const cleanTitle = (videoTitle || 'YouTube Video').replace(/\r?\n/g, ' ').trim();
  const sorted = sortVideoNotes(notes);
  const baseUrl = youtubeId ? `https://www.youtube.com/watch?v=${youtubeId}` : '';

  const lines: string[] = [
    `# ${cleanTitle}`,
    '',
    baseUrl ? `Source: ${baseUrl}` : '',
    `Exported from NextTube (${sorted.length} ${sorted.length === 1 ? 'note' : 'notes'})`,
    '',
    '## Timestamped Notes',
    '',
  ].filter((l, idx) => !(idx === 2 && !baseUrl));

  for (const note of sorted) {
    const ts = formatNoteTimestamp(note.timestamp);
    const link = baseUrl ? `[${ts}](${baseUrl}&t=${note.timestamp}s)` : `\`${ts}\``;
    lines.push(`- **${link}** — ${note.text}`);
  }

  return `${lines.join('\n')}\n`;
}

export async function loadAllVideoNotes(): Promise<VideoNotesMap> {
  const stored = await getStoredItem<VideoNotesMap>(VIDEO_NOTES_STORAGE_KEY, {});
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
    return {};
  }
  return stored;
}

export async function loadNotesForVideo(videoId: string): Promise<VideoNote[]> {
  if (!videoId) return [];
  const all = await loadAllVideoNotes();
  const list = all[videoId];
  return Array.isArray(list) ? sortVideoNotes(list) : [];
}

let notesWriteChain: Promise<unknown> = Promise.resolve();

export async function saveNotesForVideo(
  videoId: string,
  notes: VideoNote[]
): Promise<VideoNote[]> {
  if (!videoId) return [];
  const sorted = sortVideoNotes(notes);
  const writeOp = notesWriteChain.then(async () => {
    const all = await loadAllVideoNotes();
    const next: VideoNotesMap = { ...all };
    if (sorted.length === 0) {
      delete next[videoId];
    } else {
      next[videoId] = sorted;
    }
    await setStoredItem(VIDEO_NOTES_STORAGE_KEY, next);
    return sorted;
  });
  notesWriteChain = writeOp.catch(() => {});
  return writeOp;
}
