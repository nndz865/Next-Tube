import { NextRequest, NextResponse } from 'next/server';
import {
  checkApiRateLimit,
  parseBoundedInt,
  parseValidYouTubePlaylistId,
  sanitizeSearchQuery,
} from '@/lib/api-security';
import { BoundedTTLCache } from '@/lib/lru-cache';
import {
  ChannelPlaylistsPageResult,
  fetchChannelPlaylistsViaInnerTube,
  fetchPlaylistVideosViaInnerTube,
} from '@/lib/youtube-innertube';
import { Video } from '@/types';

const playlistsCache = new BoundedTTLCache<ChannelPlaylistsPageResult>(120, 5 * 60 * 1000);
const playlistVideosCache = new BoundedTTLCache<Video[]>(100, 5 * 60 * 1000);

export async function GET(req: NextRequest) {
  const rate = checkApiRateLimit(req.headers, 'youtube-channel-playlists', 60, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please slow down.', playlists: [], videos: [] },
      { status: 429, headers: rate.headers }
    );
  }

  const { searchParams } = new URL(req.url);
  const rawPlaylistId = searchParams.get('playlistId');

  // Mode 1: Fetch videos inside a specific YouTube playlist
  if (rawPlaylistId) {
    const playlistId = parseValidYouTubePlaylistId(rawPlaylistId);
    if (!playlistId) {
      return NextResponse.json(
        { error: 'Invalid playlistId', videos: [] },
        { status: 400, headers: rate.headers }
      );
    }

    const limit = parseBoundedInt(searchParams.get('limit'), 35, 1, 60);
    const cacheKey = `pl:${playlistId}:${limit}`;
    const cached = playlistVideosCache.get(cacheKey);
    if (cached) {
      return NextResponse.json(
        { playlistId, videos: cached, cached: true },
        {
          headers: {
            ...rate.headers,
            'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=1800',
          },
        }
      );
    }

    const videos = await fetchPlaylistVideosViaInnerTube(playlistId, limit);
    if (videos.length > 0) {
      playlistVideosCache.set(cacheKey, videos);
    }

    return NextResponse.json(
      { playlistId, videos },
      {
        headers: {
          ...rate.headers,
          'Cache-Control':
            videos.length > 0
              ? 'public, s-maxage=300, stale-while-revalidate=1800'
              : 'no-store',
        },
      }
    );
  }

  // Mode 2: List playlists created by a specific YouTube channel
  const channelId = sanitizeSearchQuery(searchParams.get('channelId'), 64) || undefined;
  const handle = sanitizeSearchQuery(searchParams.get('handle'), 80) || undefined;
  const title = sanitizeSearchQuery(searchParams.get('title'), 120) || undefined;
  const rawContinuation = searchParams.get('continuation')?.trim() || '';
  if (rawContinuation.length > 2048) {
    return NextResponse.json(
      { error: 'Continuation token exceeds maximum allowed length', playlists: [], continuation: null },
      { status: 400, headers: rate.headers }
    );
  }
  const continuation = rawContinuation ? sanitizeSearchQuery(rawContinuation, 2048) || undefined : undefined;

  if (!channelId && !handle && !title && !continuation) {
    return NextResponse.json(
      { error: 'Missing channelId, handle, title, or playlistId', playlists: [], continuation: null },
      { status: 400, headers: rate.headers }
    );
  }

  const cacheKey = `${channelId || handle || title || 'cont'}::${continuation || 'page1'}`;
  const cached = playlistsCache.get(cacheKey);
  if (cached) {
    return NextResponse.json(
      { ...cached, cached: true },
      {
        headers: {
          ...rate.headers,
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=1800',
        },
      }
    );
  }

  const result = await fetchChannelPlaylistsViaInnerTube({
    channelId,
    handle,
    title,
    continuation,
  });

  if (result.playlists.length > 0) {
    playlistsCache.set(cacheKey, result);
  }

  return NextResponse.json(result, {
    headers: {
      ...rate.headers,
      'Cache-Control':
        result.playlists.length > 0
          ? 'public, s-maxage=300, stale-while-revalidate=1800'
          : 'no-store',
    },
  });
}
