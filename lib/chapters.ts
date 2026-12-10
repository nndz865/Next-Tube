/**
 * Pure YouTube video description timestamp & chapter parser.
 * Extracts clickable video chapters (e.g., "0:00 Intro", "03:45 - Demo", "(1:02:10) Outro")
 * and formats seconds for player seek actions.
 */

export interface VideoChapter {
  title: string;
  startSeconds: number;
  formattedTime: string;
}

const TIMESTAMP_REGEX = /\b(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)\b/;

/**
 * Parses a timestamp string ("0:00", "03:45", "1:02:10") into total seconds.
 * Returns null if invalid.
 */
export function parseTimestampToSeconds(raw: string): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.trim().match(/^(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)$/);
  if (!match) return null;

  const hours = match[1] ? Number.parseInt(match[1], 10) : 0;
  const minutes = Number.parseInt(match[2], 10);
  const seconds = Number.parseInt(match[3], 10);

  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    !Number.isFinite(seconds) ||
    minutes >= 60 ||
    seconds >= 60
  ) {
    return null;
  }

  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * Formats seconds into a crisp chapter timestamp ("0:00", "3:45", "1:02:10").
 */
export function formatChapterTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const secStr = seconds < 10 ? `0${seconds}` : `${seconds}`;
  if (hours > 0) {
    const minStr = minutes < 10 ? `0${minutes}` : `${minutes}`;
    return `${hours}:${minStr}:${secStr}`;
  }
  return `${minutes}:${secStr}`;
}

/**
 * Extracts ordered, deduplicated video chapters from a YouTube video description.
 * Returns at least 2 distinct chapters or an empty array when description has no chapter list.
 */
export function extractVideoChapters(description: string | null | undefined): VideoChapter[] {
  if (!description || typeof description !== 'string') return [];

  const lines = description.split(/\r?\n/);
  const seenSeconds = new Set<number>();
  const chapters: VideoChapter[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const match = line.match(TIMESTAMP_REGEX);
    if (!match || match.index === undefined) continue;

    const seconds = parseTimestampToSeconds(match[0]);
    if (seconds === null || seenSeconds.has(seconds)) continue;

    // Extract title from whichever side of the timestamp contains the label
    const before = line
      .slice(0, match.index)
      .replace(/^[\s•·\-–—|:(\[{)\]}]+|[\s•·\-–—|:(\[{)\]}]+$/g, '')
      .trim();
    const after = line
      .slice(match.index + match[0].length)
      .replace(/^[\s•·\-–—|:(\[{)\]}]+|[\s•·\-–—|:(\[{)\]}]+$/g, '')
      .trim();

    let title = after || before;
    // Strip leading numbering like "1." or "01)"
    title = title.replace(/^\d+[.)]\s*/, '').trim();
    if (!title) {
      title = `Chapter ${chapters.length + 1}`;
    }

    seenSeconds.add(seconds);
    chapters.push({
      title: title.slice(0, 120),
      startSeconds: seconds,
      formattedTime: formatChapterTimestamp(seconds),
    });
  }

  if (chapters.length < 2) return [];
  chapters.sort((a, b) => a.startSeconds - b.startSeconds);
  return chapters;
}
