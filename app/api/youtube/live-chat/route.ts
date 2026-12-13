import { NextRequest, NextResponse } from 'next/server';
import {
  checkApiRateLimit,
  parseBoundedInt,
  parseValidYouTubeVideoId,
  sanitizeSearchQuery,
} from '@/lib/api-security';
import { BoundedTTLCache } from '@/lib/lru-cache';
import {
  extractLiveChatContinuationFromNext,
  LiveChatReplayPage,
  parseLiveChatReplayPayload,
} from '@/lib/live-chat';

const liveChatCache = new BoundedTTLCache<LiveChatReplayPage>(120, 5 * 60 * 1000);

const WEB_CLIENT_CONTEXT = {
  client: {
    hl: 'id',
    gl: 'ID',
    clientName: 'WEB',
    clientVersion: '2.20241201.01.00',
  },
};

const WEB_HEADERS = {
  'Content-Type': 'application/json',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Origin: 'https://www.youtube.com',
  Referer: 'https://www.youtube.com/',
  'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
};

async function fetchInnerTubeJson(
  endpoint: string,
  body: Record<string, unknown>,
  timeoutMs = 7000
): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
      method: 'POST',
      headers: WEB_HEADERS,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: NextRequest) {
  const rate = checkApiRateLimit(req.headers, 'youtube-live-chat', 90, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: 'Too many requests. Please slow down.',
        available: false,
        isReplay: true,
        messages: [],
        continuation: null,
        seekContinuation: null,
        lastOffsetMs: 0,
      },
      { status: 429, headers: rate.headers }
    );
  }

  const { searchParams } = new URL(req.url);
  const videoId = parseValidYouTubeVideoId(searchParams.get('videoId'));
  if (!videoId) {
    return NextResponse.json(
      {
        error: 'Valid YouTube videoId is required',
        available: false,
        isReplay: true,
        messages: [],
        continuation: null,
        seekContinuation: null,
        lastOffsetMs: 0,
      },
      { status: 400, headers: rate.headers }
    );
  }

  const rawContinuation = searchParams.get('continuation')?.trim() || '';
  if (rawContinuation.length > 2048) {
    return NextResponse.json(
      {
        error: 'Continuation token exceeds maximum allowed length',
        available: false,
        isReplay: true,
        messages: [],
        continuation: null,
        seekContinuation: null,
        lastOffsetMs: 0,
      },
      { status: 400, headers: rate.headers }
    );
  }
  const continuationParam = rawContinuation
    ? sanitizeSearchQuery(rawContinuation, 2048) || undefined
    : undefined;
  const offsetMs = parseBoundedInt(searchParams.get('offsetMs'), 0, 0, 86_400_000);

  const cacheKey = `${videoId}::${continuationParam || 'initial'}::${offsetMs}`;
  const cached = liveChatCache.get(cacheKey);
  if (cached) {
    return NextResponse.json(
      { ...cached, cached: true },
      {
        headers: {
          ...rate.headers,
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900',
        },
      }
    );
  }

  let continuation = continuationParam || null;
  let isReplay = true;

  // Step 1: Discover initial live chat / replay continuation from /next
  if (!continuation) {
    const nextData = await fetchInnerTubeJson('next', {
      context: WEB_CLIENT_CONTEXT,
      videoId,
    });
    const extracted = extractLiveChatContinuationFromNext(nextData);
    continuation = extracted.continuation;
    isReplay = extracted.isReplay;

    if (!continuation) {
      return NextResponse.json(
        {
          available: false,
          isReplay: false,
          messages: [],
          continuation: null,
          seekContinuation: null,
          lastOffsetMs: 0,
        } satisfies LiveChatReplayPage,
        {
          headers: {
            ...rate.headers,
            'Cache-Control': 'no-store',
          },
        }
      );
    }
  }

  // Step 2: Fetch live chat replay chunk (or live chat if currently live)
  const endpoint = isReplay ? 'live_chat/get_live_chat_replay' : 'live_chat/get_live_chat';
  const payload: Record<string, unknown> = {
    context: WEB_CLIENT_CONTEXT,
    continuation,
  };
  if (isReplay) {
    payload.currentPlayerState = {
      playerOffsetMs: String(offsetMs),
    };
  }

  let chatData = await fetchInnerTubeJson(endpoint, payload);

  // Fallback: if get_live_chat returned empty/null on an archived stream, retry get_live_chat_replay
  if (!chatData && !isReplay) {
    isReplay = true;
    chatData = await fetchInnerTubeJson('live_chat/get_live_chat_replay', {
      context: WEB_CLIENT_CONTEXT,
      continuation,
      currentPlayerState: { playerOffsetMs: String(offsetMs) },
    });
  }

  const parsed = parseLiveChatReplayPayload(chatData, isReplay);

  if (parsed.available && parsed.messages.length > 0) {
    liveChatCache.set(cacheKey, parsed);
  }

  return NextResponse.json(parsed, {
    headers: {
      ...rate.headers,
      'Cache-Control':
        parsed.available && parsed.messages.length > 0
          ? 'public, s-maxage=300, stale-while-revalidate=900'
          : 'no-store',
    },
  });
}
