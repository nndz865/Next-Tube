import { NextRequest, NextResponse } from 'next/server';
import {
  checkApiRateLimit,
  parseValidYouTubeVideoId,
  sanitizeSearchQuery,
} from '@/lib/api-security';
import { BoundedTTLCache } from '@/lib/lru-cache';
import {
  fetchYouTubeCommentsViaInnerTube,
  YouTubeCommentsPage,
} from '@/lib/youtube-innertube';

const commentsCache = new BoundedTTLCache<YouTubeCommentsPage>(150, 3 * 60 * 1000);

export async function GET(req: NextRequest) {
  const rate = checkApiRateLimit(req.headers, 'youtube-comments', 60, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please slow down.', comments: [], continuation: null },
      { status: 429, headers: rate.headers }
    );
  }

  const { searchParams } = new URL(req.url);
  const videoId = parseValidYouTubeVideoId(searchParams.get('videoId'));
  const sortParam = searchParams.get('sort') === 'newest' ? 'newest' : 'top';
  const rawContinuation = searchParams.get('continuation')?.trim() || '';
  if (rawContinuation.length > 2048) {
    return NextResponse.json(
      { error: 'Continuation token exceeds maximum allowed length', comments: [], continuation: null },
      { status: 400, headers: rate.headers }
    );
  }
  const continuation = rawContinuation ? sanitizeSearchQuery(rawContinuation, 2048) || undefined : undefined;

  if (!videoId) {
    return NextResponse.json(
      { error: 'Valid YouTube videoId is required', comments: [], continuation: null },
      { status: 400, headers: rate.headers }
    );
  }

  const cacheKey = `${videoId}::${sortParam}::${continuation || 'page1'}`;
  const cached = commentsCache.get(cacheKey);
  if (cached) {
    return NextResponse.json(
      { ...cached, cached: true },
      {
        headers: {
          ...rate.headers,
          'Cache-Control': 'public, s-maxage=180, stale-while-revalidate=600',
        },
      }
    );
  }

  const page = await fetchYouTubeCommentsViaInnerTube(videoId, {
    sort: sortParam,
    continuation,
  });

  if (page.comments.length > 0) {
    commentsCache.set(cacheKey, page);
  }

  return NextResponse.json(page, {
    headers: {
      ...rate.headers,
      'Cache-Control':
        page.comments.length > 0
          ? 'public, s-maxage=180, stale-while-revalidate=600'
          : 'no-store',
    },
  });
}
