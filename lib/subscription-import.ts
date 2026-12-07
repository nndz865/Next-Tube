import type { Channel } from '@/types';

export type SubscriptionImportFormat = 'youtube-takeout-csv' | 'newpipe-json' | 'freetube-json';

export type SubscriptionImportResult =
  | {
      ok: true;
      format: SubscriptionImportFormat;
      channels: Channel[];
      skippedRows: number;
    }
  | {
      ok: false;
      error: string;
    };

export const MAX_SUBSCRIPTION_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB cap
const MAX_IMPORTED_CHANNELS = 2000;
const CHANNEL_ID_RE = /^UC[a-zA-Z0-9_-]{22}$/;

/**
 * RFC-4180 compliant single CSV line parser supporting quoted fields and escaped double quotes.
 */
export function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function extractChannelIdFromUrl(url: string): string | null {
  if (!url) return null;
  const match = url.match(/\/channel\/(UC[a-zA-Z0-9_-]{22})/);
  if (match && match[1]) return match[1];
  const handleMatch = url.match(/\/@([a-zA-Z0-9_.-]{1,64})/);
  if (handleMatch && handleMatch[1]) return `c-${handleMatch[1].toLowerCase()}`;
  return null;
}

function buildChannelRecord(id: string, title: string, handle?: string): Channel {
  const cleanTitle = title.trim().slice(0, 150) || id;
  const cleanId = id.trim().slice(0, 100);
  const derivedHandle =
    handle && handle.trim()
      ? handle.trim().startsWith('@')
        ? handle.trim().slice(0, 80)
        : `@${handle.trim().slice(0, 79)}`
      : `@${cleanTitle.replace(/\s+/g, '').toLowerCase().slice(0, 40)}`;

  return {
    id: cleanId,
    title: cleanTitle,
    avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(cleanTitle)}&backgroundColor=e11d48,2563eb,d97706`,
    banner: '',
    handle: derivedHandle,
    subscribers: '',
    verified: false,
    isSubscribed: true,
    videosCount: 0,
    description: '',
    joinedDate: '',
    viewsCount: '',
  };
}

function parseYouTubeTakeoutCsv(content: string): SubscriptionImportResult {
  const cleaned = content.replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      ok: false,
      error: 'CSV file appears empty or missing subscription rows.',
    };
  }

  const header = parseCsvRow(lines[0]).map((h) => h.toLowerCase());
  const idIdx = header.findIndex((h) => h.includes('channel id') || h === 'id');
  const urlIdx = header.findIndex((h) => h.includes('channel url') || h === 'url');
  const titleIdx = header.findIndex((h) => h.includes('channel title') || h === 'title' || h === 'name');

  if (idIdx === -1 && urlIdx === -1) {
    return {
      ok: false,
      error:
        'Unrecognized CSV columns. Expected Google Takeout format: "Channel Id,Channel Url,Channel Title".',
    };
  }

  const seen = new Set<string>();
  const channels: Channel[] = [];
  let skippedRows = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvRow(lines[i]);
    const rawId = idIdx >= 0 ? cols[idIdx] || '' : '';
    const rawUrl = urlIdx >= 0 ? cols[urlIdx] || '' : '';
    const rawTitle = titleIdx >= 0 ? cols[titleIdx] || '' : '';

    const resolvedId = CHANNEL_ID_RE.test(rawId)
      ? rawId
      : extractChannelIdFromUrl(rawUrl) || (rawId.length >= 3 ? rawId : null);

    if (!resolvedId || seen.has(resolvedId)) {
      skippedRows += 1;
      continue;
    }

    seen.add(resolvedId);
    channels.push(buildChannelRecord(resolvedId, rawTitle || resolvedId));
    if (channels.length >= MAX_IMPORTED_CHANNELS) break;
  }

  if (channels.length === 0) {
    return { ok: false, error: 'No valid YouTube channels were found in this CSV file.' };
  }

  return {
    ok: true,
    format: 'youtube-takeout-csv',
    channels,
    skippedRows,
  };
}

function parseJsonSubscriptions(content: string): SubscriptionImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    // FreeTube .db files are sometimes newline-delimited JSON (NDJSON)
    const ndLines = content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const items: unknown[] = [];
    for (const line of ndLines) {
      try {
        const obj = JSON.parse(line);
        if (obj && typeof obj === 'object') {
          if (Array.isArray((obj as { subscriptions?: unknown[] }).subscriptions)) {
            items.push(...((obj as { subscriptions: unknown[] }).subscriptions));
          } else {
            items.push(obj);
          }
        }
      } catch {
        return { ok: false, error: 'Invalid JSON syntax in subscription file.' };
      }
    }
    if (items.length === 0) {
      return { ok: false, error: 'Invalid JSON syntax in subscription file.' };
    }
    parsed = { subscriptions: items };
  }

  const root = parsed as Record<string, unknown>;
  const list: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(root?.subscriptions)
    ? root.subscriptions
    : [];

  if (list.length === 0) {
    return {
      ok: false,
      error: 'No "subscriptions" array found. Expected NewPipe or FreeTube JSON export.',
    };
  }

  // Detect NewPipe vs FreeTube shape
  const looksLikeNewPipe = list.some(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof (item as Record<string, unknown>).url === 'string' &&
      typeof (item as Record<string, unknown>).name === 'string'
  );

  const seen = new Set<string>();
  const channels: Channel[] = [];
  let skippedRows = 0;

  for (const raw of list) {
    if (!raw || typeof raw !== 'object') {
      skippedRows += 1;
      continue;
    }
    const obj = raw as Record<string, unknown>;
    const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
    const rawUrl = typeof obj.url === 'string' ? obj.url.trim() : '';
    const rawName =
      (typeof obj.name === 'string' && obj.name.trim()) ||
      (typeof obj.title === 'string' && obj.title.trim()) ||
      '';

    const resolvedId = CHANNEL_ID_RE.test(rawId)
      ? rawId
      : extractChannelIdFromUrl(rawUrl) || (rawId.length >= 3 ? rawId : null);

    if (!resolvedId || seen.has(resolvedId)) {
      skippedRows += 1;
      continue;
    }

    seen.add(resolvedId);
    channels.push(buildChannelRecord(resolvedId, rawName || resolvedId));
    if (channels.length >= MAX_IMPORTED_CHANNELS) break;
  }

  if (channels.length === 0) {
    return { ok: false, error: 'No valid YouTube channel subscriptions found in JSON.' };
  }

  return {
    ok: true,
    format: looksLikeNewPipe ? 'newpipe-json' : 'freetube-json',
    channels,
    skippedRows,
  };
}

/**
 * Automatically detects and parses YouTube Takeout CSV, NewPipe JSON, or FreeTube JSON/DB exports.
 */
export function parseExternalSubscriptions(
  rawContent: string,
  fileName = ''
): SubscriptionImportResult {
  if (typeof rawContent !== 'string' || !rawContent.trim()) {
    return { ok: false, error: 'Selected file is empty.' };
  }

  if (rawContent.length > MAX_SUBSCRIPTION_IMPORT_BYTES) {
    return { ok: false, error: 'File exceeds the 5 MB safety limit.' };
  }

  const trimmed = rawContent.replace(/^\uFEFF/, '').trim();
  const lowerName = fileName.toLowerCase();

  if (lowerName.endsWith('.json') || lowerName.endsWith('.db') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return parseJsonSubscriptions(trimmed);
  }

  return parseYouTubeTakeoutCsv(trimmed);
}
