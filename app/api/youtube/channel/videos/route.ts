import { NextRequest, NextResponse } from 'next/server';
import { fetchChannelVideosViaInnerTube } from '@/lib/youtube-innertube';
import { checkApiRateLimit, sanitizeSearchQuery } from '@/lib/api-security';

export const dynamic = 'force-dynamic';

const ALLOWED_TABS = new Set(['videos', 'shorts', 'live']);

export async function GET(request: NextRequest) {
  const rate = checkApiRateLimit(request.headers, 'youtube-channel-videos', 90, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many requests', videos: [], continuation: null },
      { status: 429, headers: rate.headers }
    );
  }
  const { searchParams } = new URL(request.url);
  const channelId = sanitizeSearchQuery(searchParams.get('channelId') || '', 64);
  const handle = sanitizeSearchQuery(searchParams.get('handle') || '', 80);
  const title = sanitizeSearchQuery(searchParams.get('title') || '', 120);
  const avatar = searchParams.get('avatar') || '';
  const continuation = searchParams.get('continuation') || '';
  const rawTab = (searchParams.get('tab') || 'videos').toLowerCase();
  const tab = (ALLOWED_TABS.has(rawTab) ? rawTab : 'videos') as 'videos' | 'shorts' | 'live';

  if (!continuation && !channelId && !handle && !title) {
    return NextResponse.json(
      { error: 'channelId, handle, title, or continuation token is required' },
      { status: 400 }
    );
  }

  // Guard against overly long/malformed continuation tokens
  if (continuation.length > 2048) {
    return NextResponse.json({ error: 'Invalid continuation token' }, { status: 400 });
  }

  const safeAvatar =
    avatar && (avatar.startsWith('https://yt3.') || avatar.startsWith('https://lh3.'))
      ? avatar
      : '';

  const page = await fetchChannelVideosViaInnerTube({
    channelId: channelId || undefined,
    handle: handle || undefined,
    title: title || undefined,
    avatar: safeAvatar || undefined,
    tab,
    continuation: continuation || undefined,
  });

  return NextResponse.json(page, {
    headers: {
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
    },
  });
}
