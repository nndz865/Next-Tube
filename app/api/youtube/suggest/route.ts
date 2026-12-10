import { NextRequest, NextResponse } from 'next/server';
import { checkApiRateLimit, sanitizeSearchQuery } from '@/lib/api-security';

export async function GET(req: NextRequest) {
  const rate = checkApiRateLimit(req.headers, 'youtube-suggest', 120, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ suggestions: [] }, { status: 429, headers: rate.headers });
  }
  const { searchParams } = new URL(req.url);
  const query = sanitizeSearchQuery(searchParams.get('q'), 120);

  if (!query) {
    return NextResponse.json({ suggestions: [] });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(
      `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(
        query
      )}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
        signal: controller.signal,
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      return NextResponse.json({ suggestions: [] });
    }

    const data = await res.json();
    const suggestions: string[] = Array.isArray(data[1])
      ? data[1].filter((s: unknown): s is string => typeof s === 'string').slice(0, 8)
      : [];

    return NextResponse.json(
      { suggestions },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } }
    );
  } catch (error) {
    console.error('Error fetching YouTube suggestions:', error);
    return NextResponse.json({ suggestions: [] });
  } finally {
    clearTimeout(timeout);
  }
}
