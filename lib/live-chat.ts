export type LiveChatBadge = 'owner' | 'moderator' | 'member' | 'verified';

export interface LiveChatMessage {
  id: string;
  offsetMs: number;
  timestampText: string;
  authorName: string;
  authorAvatar: string;
  message: string;
  badges: LiveChatBadge[];
  kind: 'text' | 'superchat' | 'membership';
  amountText?: string;
  accentColor?: string;
}

export interface LiveChatReplayPage {
  available: boolean;
  isReplay: boolean;
  messages: LiveChatMessage[];
  continuation: string | null;
  seekContinuation: string | null;
  lastOffsetMs: number;
}

type AnyRecord = Record<string, any>;

export function formatOffsetMs(ms: number): string {
  const safeSec = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  const hrs = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  const paddedSecs = secs < 10 ? `0${secs}` : `${secs}`;
  if (hrs > 0) {
    const paddedMins = mins < 10 ? `0${mins}` : `${mins}`;
    return `${hrs}:${paddedMins}:${paddedSecs}`;
  }
  return `${mins}:${paddedSecs}`;
}

function argbIntToHex(argb: unknown): string | undefined {
  if (typeof argb !== 'number' || !Number.isFinite(argb)) return undefined;
  const rgb = (argb >>> 0) & 0xffffff;
  return `#${rgb.toString(16).padStart(6, '0')}`;
}

function extractRunsText(node: AnyRecord | undefined): string {
  if (!node) return '';
  if (typeof node.simpleText === 'string') return node.simpleText;
  if (!Array.isArray(node.runs)) return '';
  return node.runs
    .map((run: AnyRecord) => {
      if (typeof run?.text === 'string') return run.text;
      if (run?.emoji) {
        if (typeof run.emoji.isCustomEmoji === 'boolean' && !run.emoji.isCustomEmoji && run.emoji.emojiId) {
          return String(run.emoji.emojiId);
        }
        const shortcut = Array.isArray(run.emoji.shortcuts) ? run.emoji.shortcuts[0] : '';
        return shortcut || run.emoji.emojiId || '';
      }
      return '';
    })
    .join('')
    .trim();
}

function extractBadges(authorBadges: unknown): LiveChatBadge[] {
  if (!Array.isArray(authorBadges)) return [];
  const badges: LiveChatBadge[] = [];
  for (const entry of authorBadges) {
    const renderer = entry?.liveChatAuthorBadgeRenderer;
    if (!renderer) continue;
    const iconType = String(renderer.icon?.iconType || '').toUpperCase();
    const tooltip = String(renderer.tooltip || '').toLowerCase();
    if (iconType === 'OWNER' || tooltip.includes('owner')) {
      if (!badges.includes('owner')) badges.push('owner');
    } else if (iconType === 'MODERATOR' || tooltip.includes('moderator')) {
      if (!badges.includes('moderator')) badges.push('moderator');
    } else if (iconType === 'CHECK' || iconType === 'VERIFIED' || tooltip.includes('verified')) {
      if (!badges.includes('verified')) badges.push('verified');
    } else if (renderer.customThumbnail || tooltip.includes('member')) {
      if (!badges.includes('member')) badges.push('member');
    }
  }
  return badges;
}

function extractAvatarUrl(authorPhoto: AnyRecord | undefined): string {
  const thumbs = authorPhoto?.thumbnails;
  if (!Array.isArray(thumbs) || thumbs.length === 0) return '';
  const url = String(thumbs[thumbs.length - 1]?.url || thumbs[0]?.url || '');
  return url.startsWith('//') ? `https:${url}` : url;
}

/**
 * Extracts the initial Live Chat / Live Chat Replay continuation token from a
 * YouTube InnerTube `/youtubei/v1/next` response.
 */
export function extractLiveChatContinuationFromNext(nextData: unknown): {
  continuation: string | null;
  isReplay: boolean;
} {
  const root = nextData as AnyRecord;
  const liveChatRenderer =
    root?.contents?.twoColumnWatchNextResults?.conversationBar?.liveChatRenderer;
  if (!liveChatRenderer) {
    return { continuation: null, isReplay: false };
  }

  const isReplay = Boolean(liveChatRenderer.isReplay);

  // Prefer "Live chat replay" / "Live chat" (unfiltered) from header viewSelector if present
  const subMenuItems =
    liveChatRenderer?.header?.liveChatHeaderRenderer?.viewSelector?.sortFilterSubMenuRenderer
      ?.subMenuItems;
  if (Array.isArray(subMenuItems) && subMenuItems.length > 0) {
    // Usually index 1 is "Live chat replay" (all messages) and index 0 is "Top chat replay"
    const preferred =
      subMenuItems.find((item: AnyRecord) =>
        String(item?.title || '').toLowerCase().includes('live chat')
      ) || subMenuItems[0];
    const token = preferred?.continuation?.reloadContinuationData?.continuation;
    if (typeof token === 'string' && token.length > 0) {
      return { continuation: token, isReplay };
    }
  }

  const continuations = liveChatRenderer.continuations;
  if (Array.isArray(continuations)) {
    for (const c of continuations) {
      const token =
        c?.reloadContinuationData?.continuation ||
        c?.invalidationContinuationData?.continuation ||
        c?.timedContinuationData?.continuation;
      if (typeof token === 'string' && token.length > 0) {
        return { continuation: token, isReplay };
      }
    }
  }

  return { continuation: null, isReplay };
}

function parseChatItemRenderer(
  item: AnyRecord | undefined,
  offsetMs: number
): LiveChatMessage | null {
  if (!item || typeof item !== 'object') return null;

  if (item.liveChatTextMessageRenderer) {
    const r = item.liveChatTextMessageRenderer;
    const message = extractRunsText(r.message);
    if (!message) return null;
    const id = String(r.id || `txt-${offsetMs}-${Math.random().toString(36).slice(2, 7)}`);
    const timestampText = extractRunsText(r.timestampText) || formatOffsetMs(offsetMs);
    return {
      id,
      offsetMs,
      timestampText,
      authorName: extractRunsText(r.authorName) || 'Viewer',
      authorAvatar: extractAvatarUrl(r.authorPhoto),
      message,
      badges: extractBadges(r.authorBadges),
      kind: 'text',
    };
  }

  if (item.liveChatPaidMessageRenderer) {
    const r = item.liveChatPaidMessageRenderer;
    const id = String(r.id || `sc-${offsetMs}-${Math.random().toString(36).slice(2, 7)}`);
    const amountText = extractRunsText(r.purchaseAmountText) || 'Super Chat';
    const message = extractRunsText(r.message) || amountText;
    const timestampText = extractRunsText(r.timestampText) || formatOffsetMs(offsetMs);
    return {
      id,
      offsetMs,
      timestampText,
      authorName: extractRunsText(r.authorName) || 'Supporter',
      authorAvatar: extractAvatarUrl(r.authorPhoto),
      message,
      badges: extractBadges(r.authorBadges),
      kind: 'superchat',
      amountText,
      accentColor: argbIntToHex(r.headerBackgroundColor) || '#f59e0b',
    };
  }

  if (item.liveChatMembershipItemRenderer) {
    const r = item.liveChatMembershipItemRenderer;
    const id = String(r.id || `mem-${offsetMs}-${Math.random().toString(36).slice(2, 7)}`);
    const primary = extractRunsText(r.headerPrimaryText);
    const subtext = extractRunsText(r.headerSubtext);
    const body = extractRunsText(r.message);
    const message = [primary || subtext, body].filter(Boolean).join(' — ') || 'New Member';
    const timestampText = extractRunsText(r.timestampText) || formatOffsetMs(offsetMs);
    return {
      id,
      offsetMs,
      timestampText,
      authorName: extractRunsText(r.authorName) || 'Member',
      authorAvatar: extractAvatarUrl(r.authorPhoto),
      message,
      badges: [...new Set<LiveChatBadge>([...extractBadges(r.authorBadges), 'member'])],
      kind: 'membership',
      accentColor: '#10b981',
    };
  }

  return null;
}

/**
 * Parses a YouTube InnerTube `get_live_chat_replay` (or `get_live_chat`) payload into
 * normalized messages and continuation tokens.
 */
export function parseLiveChatReplayPayload(
  data: unknown,
  isReplayHint = true
): LiveChatReplayPage {
  const root = data as AnyRecord;
  const chatCont = root?.continuationContents?.liveChatContinuation;
  if (!chatCont) {
    return {
      available: false,
      isReplay: isReplayHint,
      messages: [],
      continuation: null,
      seekContinuation: null,
      lastOffsetMs: 0,
    };
  }

  const actions = Array.isArray(chatCont.actions) ? chatCont.actions : [];
  const messages: LiveChatMessage[] = [];
  const seenIds = new Set<string>();
  let lastOffsetMs = 0;

  for (const action of actions) {
    if (action?.replayChatItemAction) {
      const replayAction = action.replayChatItemAction;
      const parsedOffset = Number(replayAction.videoOffsetTimeMsec);
      const offsetMs = Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0;
      if (offsetMs > lastOffsetMs) lastOffsetMs = offsetMs;

      const innerActions = Array.isArray(replayAction.actions) ? replayAction.actions : [];
      for (const inner of innerActions) {
        const item = inner?.addChatItemAction?.item;
        const msg = parseChatItemRenderer(item, offsetMs);
        if (msg && !seenIds.has(msg.id)) {
          seenIds.add(msg.id);
          messages.push(msg);
        }
      }
    } else if (action?.addChatItemAction?.item) {
      const msg = parseChatItemRenderer(action.addChatItemAction.item, 0);
      if (msg && !seenIds.has(msg.id)) {
        seenIds.add(msg.id);
        messages.push(msg);
      }
    }
  }

  messages.sort((a, b) => a.offsetMs - b.offsetMs);

  let continuation: string | null = null;
  let seekContinuation: string | null = null;
  const continuations = Array.isArray(chatCont.continuations) ? chatCont.continuations : [];
  for (const c of continuations) {
    if (!continuation) {
      const nextToken =
        c?.liveChatReplayContinuationData?.continuation ||
        c?.timedContinuationData?.continuation ||
        c?.invalidationContinuationData?.continuation;
      if (typeof nextToken === 'string' && nextToken.length > 0) {
        continuation = nextToken;
      }
    }
    if (!seekContinuation && typeof c?.playerSeekContinuationData?.continuation === 'string') {
      seekContinuation = c.playerSeekContinuationData.continuation;
    }
  }

  return {
    available: messages.length > 0 || Boolean(continuation),
    isReplay: isReplayHint || actions.some((a: AnyRecord) => Boolean(a?.replayChatItemAction)),
    messages,
    continuation,
    seekContinuation,
    lastOffsetMs,
  };
}

/**
 * Merges and deduplicates chat message pages while preserving chronological offsetMs order.
 */
export function mergeLiveChatMessages(
  existing: LiveChatMessage[],
  incoming: LiveChatMessage[],
  maxBuffer = 2000
): LiveChatMessage[] {
  if (incoming.length === 0) return existing;
  const byId = new Map<string, LiveChatMessage>();
  for (const m of existing) byId.set(m.id, m);
  for (const m of incoming) byId.set(m.id, m);
  const merged = Array.from(byId.values()).sort((a, b) => a.offsetMs - b.offsetMs);
  if (merged.length > maxBuffer) {
    return merged.slice(merged.length - maxBuffer);
  }
  return merged;
}

/**
 * Returns the window of replay messages up to `currentTimeMs` using binary search (O(log n)).
 */
export function getVisibleReplayMessages(
  messages: LiveChatMessage[],
  currentTimeMs: number,
  maxVisible = 120
): LiveChatMessage[] {
  if (messages.length === 0) return [];
  const targetMs = Math.max(0, Number.isFinite(currentTimeMs) ? currentTimeMs : 0);

  let low = 0;
  let high = messages.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (messages[mid].offsetMs <= targetMs) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  const endIdx = low;
  if (endIdx === 0) return [];
  const startIdx = Math.max(0, endIdx - maxVisible);
  return messages.slice(startIdx, endIdx);
}
