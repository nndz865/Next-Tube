import { NextRequest, NextResponse } from 'next/server';
import { checkApiRateLimit, parseValidYouTubeVideoId } from '@/lib/api-security';

// Server-side proxy for SponsorBlock API to ensure reliability and bypass any browser CORS restrictions
export async function GET(req: NextRequest) {
  const rate = checkApiRateLimit(req.headers, 'sponsorblock', 120, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many requests', segments: [] },
      { status: 429, headers: rate.headers }
    );
  }
  const { searchParams } = new URL(req.url);
  const videoID = parseValidYouTubeVideoId(searchParams.get('videoID'));

  if (!videoID) {
    return NextResponse.json(
      { error: 'Valid 11-character videoID query parameter is required', segments: [] },
      { status: 400, headers: rate.headers }
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(videoID)}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'NextTube/2.7.0',
        Accept: 'application/json',
      },
      signal: controller.signal,
      next: { revalidate: 300 },
    });

    if (res.status === 404) {
      // 404 means no segments exist for this video in the database
      return NextResponse.json(
        { videoID, segments: [] },
        { headers: { ...rate.headers, 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600' } }
      );
    }

    if (!res.ok) {
      return NextResponse.json({ videoID, segments: [], error: `SponsorBlock HTTP ${res.status}` }, { headers: rate.headers });
    }

    const data = await res.json();

    if (Array.isArray(data)) {
      const formatted = data.map((item: any) => ({
        category: item.category,
        actionType: item.actionType || 'skip',
        segment: item.segment,
        UUID: item.UUID,
        videoDuration: item.videoDuration,
        votes: item.votes,
        locked: item.locked,
      }));

      return NextResponse.json(
        { videoID, segments: formatted },
        { headers: { ...rate.headers, 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600' } }
      );
    }

    return NextResponse.json({ videoID, segments: [] }, { headers: rate.headers });
  } catch (error: any) {
    // Graceful error response: return empty segments without breaking video playback
    return NextResponse.json(
      {
        videoID,
        segments: [],
        error: error?.message || 'Failed to fetch SponsorBlock segments',
      },
      { headers: rate.headers }
    );
  } finally {
    clearTimeout(timeout);
  }
}
