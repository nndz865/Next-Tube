import { NextRequest, NextResponse } from 'next/server';
import { checkApiRateLimit, parseValidYouTubeVideoId } from '@/lib/api-security';

export async function GET(req: NextRequest) {
  const rate = checkApiRateLimit(req.headers, 'dearrow', 120, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many requests', titles: [], thumbnails: [] },
      { status: 429, headers: rate.headers }
    );
  }
  const { searchParams } = new URL(req.url);
  const cleanId = parseValidYouTubeVideoId(
    searchParams.get('videoID') || searchParams.get('videoId')
  );

  if (!cleanId) {
    return NextResponse.json(
      { error: 'Valid 11-character videoID parameter is required', titles: [], thumbnails: [] },
      { status: 400, headers: rate.headers }
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`https://sponsor.ajay.app/api/branding?videoID=${encodeURIComponent(cleanId)}`, {
      signal: controller.signal,
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'NextTube/2.7.0 (DeArrow-Client)',
      },
      next: { revalidate: 300 }, // Cache on server for 5 minutes
    });

    if (res.status === 404) {
      return NextResponse.json({ titles: [], thumbnails: [], randomTime: null, videoDuration: null }, { status: 200, headers: rate.headers });
    }

    if (!res.ok) {
      return NextResponse.json(
        { titles: [], thumbnails: [], error: `DeArrow upstream returned status ${res.status}` },
        { status: 200, headers: rate.headers }
      );
    }

    const data = await res.json();
    return NextResponse.json(data, { headers: rate.headers });
  } catch {
    return NextResponse.json(
      { titles: [], thumbnails: [], error: 'Failed to contact DeArrow API' },
      { status: 200, headers: rate.headers }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
