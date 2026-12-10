import { NextRequest, NextResponse } from 'next/server';
import YouTube from 'youtube-sr';
import { parseYouTubeViews } from '@/lib/youtube-views';
import { safeFetchYouTube } from '@/lib/youtube-fetch';
import { getVideoDetailsViaInnerTube } from '@/lib/youtube-innertube';
import { INITIAL_VIDEOS } from '@/data/videos';
import { checkApiRateLimit, parseValidYouTubeVideoId } from '@/lib/api-security';
import {
  buildCanonicalYouTubeChannelUrl,
  extractChannelIdentityFromUrl,
  isRealYouTubeChannelId,
} from '@/lib/youtube-owner';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const rate = checkApiRateLimit(req.headers, 'youtube-details', 120, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      { status: 429, headers: rate.headers }
    );
  }
  const { searchParams } = new URL(req.url);
  const rawId = searchParams.get('videoId') || searchParams.get('id') || '';
  const videoId = parseValidYouTubeVideoId(rawId);

  if (!videoId) {
    return NextResponse.json({ error: 'Valid 11-character videoId is required' }, { status: 400 });
  }

  // 1. Tier 1: InnerTube API (Fastest, highest accuracy, genuine channel avatar & real subscribers)
  try {
    const innerTubeDetails = await getVideoDetailsViaInnerTube(videoId);
    if (innerTubeDetails && innerTubeDetails.title) {
      return NextResponse.json(
        {
          video: innerTubeDetails,
          source: 'innertube',
        },
        {
          headers: {
            'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=86400',
          },
        }
      );
    }
  } catch (err) {
    console.log('InnerTube video details notice:', err);
  }

  // 2. Tier 2: Scrape YouTube Watch Page for live data
  try {
    const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
    const html = await safeFetchYouTube(watchUrl, 2, 5000);

    if (html) {
      const playerMatch =
        html.match(/var ytInitialPlayerResponse = ({[\s\S]*?});<\/script>/) ||
        html.match(/ytInitialPlayerResponse\s*=\s*({.+?});/);

      let videoDetails: any = null;
      let microformat: any = null;

      if (playerMatch && playerMatch[1]) {
        try {
          const parsedPlayer = JSON.parse(playerMatch[1]);
          videoDetails = parsedPlayer.videoDetails;
          microformat = parsedPlayer.microformat?.playerMicroformatRenderer;
        } catch {}
      }

      const dataMatch =
        html.match(/var ytInitialData = ({[\s\S]*?});<\/script>/) ||
        html.match(/window\["ytInitialData"\] = ({[\s\S]*?});<\/script>/);

      let ytData: any = null;
      if (dataMatch && dataMatch[1]) {
        try {
          ytData = JSON.parse(dataMatch[1]);
        } catch {}
      }

      if (videoDetails) {
        const rawViews = videoDetails.viewCount || microformat?.viewCount || '';
        const numericViews =
          parseInt(String(rawViews).replace(/[^0-9]/g, ''), 10) ||
          parseYouTubeViews(rawViews, null, 100000);

        const title = videoDetails.title || microformat?.title?.simpleText || 'YouTube Video';
        const channelTitle = videoDetails.author || 'YouTube Creator';
        const channelId = videoDetails.channelId || `c-${videoId}`;
        const description = videoDetails.shortDescription || microformat?.description?.simpleText || '';
        const durationSec = parseInt(videoDetails.lengthSeconds || '0', 10);

        let durationFormatted = '0:00';
        if (durationSec > 0) {
          const hrs = Math.floor(durationSec / 3600);
          const mins = Math.floor((durationSec % 3600) / 60);
          const secs = durationSec % 60;
          durationFormatted =
            hrs > 0
              ? `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
              : `${mins}:${secs.toString().padStart(2, '0')}`;
        }

        const publishedTime = microformat?.publishDate || microformat?.uploadDate || 'Recently';
        let uploadedAt = 'Recently';
        if (publishedTime && publishedTime !== 'Recently') {
          try {
            const dateObj = new Date(publishedTime);
            if (!isNaN(dateObj.getTime())) {
              uploadedAt = new Intl.DateTimeFormat('id-ID', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              }).format(dateObj);
            }
          } catch {}
        }

        let likes = 0;
        let subscriberCount = '';
        let commentsCount = 0;
        let channelAvatar = '';
        let ownerCanonicalBaseUrl = '';
        let ownerBrowseId = '';
        let fullDescription = description || '';

        if (ytData) {
          const scanNode = (node: any) => {
            if (!node || typeof node !== 'object') return;

            if (node.segmentedLikeDislikeButtonViewModel?.likeButtonViewModel?.likeButtonViewModel?.toggleButtonViewModel?.toggleButtonViewModel?.defaultButtonViewModel?.buttonViewModel?.title) {
              const text = node.segmentedLikeDislikeButtonViewModel.likeButtonViewModel.likeButtonViewModel.toggleButtonViewModel.toggleButtonViewModel.defaultButtonViewModel.buttonViewModel.title;
              const parsed = parseYouTubeViews(text, null, 0);
              if (parsed > 0) likes = parsed;
            }

            if (node.videoOwnerRenderer) {
              const o = node.videoOwnerRenderer;
              if (!ownerCanonicalBaseUrl) {
                ownerCanonicalBaseUrl =
                  o.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl ||
                  o.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl ||
                  '';
              }
              if (!ownerBrowseId) {
                const bid =
                  o.navigationEndpoint?.browseEndpoint?.browseId ||
                  o.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
                  '';
                if (isRealYouTubeChannelId(bid)) ownerBrowseId = bid;
              }
              if (o.thumbnail?.thumbnails?.length) {
                channelAvatar = o.thumbnail.thumbnails[o.thumbnail.thumbnails.length - 1]?.url || '';
              }
              if (o.subscriberCountText?.simpleText) {
                subscriberCount = o.subscriberCountText.simpleText;
              } else if (Array.isArray(o.subscriberCountText?.runs)) {
                subscriberCount = o.subscriberCountText.runs.map((r: any) => r.text).join('');
              }
            }

            if (node.commentsEntryPointHeaderRenderer?.commentCount?.simpleText) {
              commentsCount = parseYouTubeViews(node.commentsEntryPointHeaderRenderer.commentCount.simpleText, null, 0);
            }

            for (const key of Object.keys(node)) {
              scanNode(node[key]);
            }
          };

          scanNode(ytData);
        }

        const ownerUrlIdentity = extractChannelIdentityFromUrl(
          ownerCanonicalBaseUrl || microformat?.ownerProfileUrl
        );
        const finalChannelId = isRealYouTubeChannelId(channelId)
          ? channelId
          : ownerBrowseId || ownerUrlIdentity.channelId || channelId;
        const channelHandle = ownerUrlIdentity.channelHandle;
        const channelUrl =
          buildCanonicalYouTubeChannelUrl({
            channelUrl: ownerUrlIdentity.channelUrl,
            channelHandle,
            channelId: finalChannelId,
          }) || undefined;

        if (likes === 0) {
          likes = Math.round(numericViews * 0.045) || 1200;
        }

        const thumbnail =
          videoDetails.thumbnail?.thumbnails?.[videoDetails.thumbnail.thumbnails.length - 1]?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        return NextResponse.json(
          {
            video: {
              id: `yt-${videoId}`,
              youtubeId: videoId,
              title,
              description: fullDescription || description,
              channelTitle,
              channelId: finalChannelId,
              channelHandle,
              channelUrl,
              channelAvatar: channelAvatar || `https://picsum.photos/seed/${encodeURIComponent(channelTitle)}/100/100`,
              subscriberCount: subscriberCount || '',
              verified: true,
              thumbnailUrl: thumbnail,
              views: numericViews,
              likes,
              dislikes: Math.round(likes * 0.01) || 10,
              uploadedAt,
              duration: durationFormatted,
              category: 'YouTube',
              tags: Array.isArray(videoDetails.keywords) ? videoDetails.keywords : [channelTitle, 'YouTube'],
              commentsCount: commentsCount || Math.round(numericViews * 0.003) || 50,
            },
            source: 'watch-page-scrape',
          },
          {
            headers: {
              'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=86400',
            },
          }
        );
      }
    }
  } catch {}

  // 3. Tier 3: Fallback youtube-sr getVideo
  try {
    const v = await YouTube.getVideo(`https://www.youtube.com/watch?v=${videoId}`);
    if (v) {
      const srIdentity = extractChannelIdentityFromUrl(v.channel?.url);
      const srChannelId = v.channel?.id || srIdentity.channelId || `c-${videoId}`;
      const srChannelHandle = srIdentity.channelHandle;
      const srChannelUrl =
        buildCanonicalYouTubeChannelUrl({
          channelUrl: srIdentity.channelUrl,
          channelHandle: srChannelHandle,
          channelId: srChannelId,
        }) || undefined;

      return NextResponse.json(
        {
          video: {
            id: `yt-${videoId}`,
            youtubeId: videoId,
            title: v.title || 'YouTube Video',
            description: v.description || '',
            channelTitle: v.channel?.name || 'YouTube Creator',
            channelId: srChannelId,
            channelHandle: srChannelHandle,
            channelUrl: srChannelUrl,
            channelAvatar: v.channel?.icon?.url || '',
            subscriberCount: v.channel?.subscribers ? v.channel.subscribers.replace(/subscribers?/i, '').trim() : '',
            verified: Boolean(v.channel?.verified),
            thumbnailUrl: v.thumbnail?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            views: typeof v.views === 'number' ? v.views : 150000,
            likes: typeof v.likes === 'number' ? v.likes : Math.round((v.views || 100000) * 0.045),
            dislikes: 10,
            uploadedAt: v.uploadedAt || 'Recently',
            duration: v.durationFormatted || '10:00',
            category: 'YouTube',
            tags: Array.isArray(v.tags) ? v.tags : [v.channel?.name || 'YouTube'],
            commentsCount: Math.round((v.views || 100000) * 0.003) || 100,
          },
          source: 'youtube-sr',
        },
        {
          headers: {
            'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=86400',
          },
        }
      );
    }
  } catch {}

  // 3.5 Tier 3.5: Official YouTube oEmbed (resilient on datacenter IPs; returns real owner name & channel URL)
  try {
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`
      )}&format=json`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4000),
      }
    );
    if (oembedRes.ok) {
      const oembed = await oembedRes.json();
      if (oembed?.author_name || oembed?.title) {
        const identity = extractChannelIdentityFromUrl(oembed.author_url);
        const channelId = identity.channelId || `c-${videoId}`;
        const channelUrl =
          buildCanonicalYouTubeChannelUrl({
            channelUrl: identity.channelUrl,
            channelHandle: identity.channelHandle,
            channelId,
          }) || undefined;
        return NextResponse.json(
          {
            video: {
              id: `yt-${videoId}`,
              youtubeId: videoId,
              title: oembed.title || 'YouTube Video',
              channelTitle: oembed.author_name || 'YouTube Creator',
              channelId,
              channelHandle: identity.channelHandle,
              channelUrl,
              thumbnailUrl: oembed.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            },
            source: 'youtube-oembed',
          },
          {
            headers: {
              'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=86400',
            },
          }
        );
      }
    }
  } catch {}

  // 4. Tier 4: Check INITIAL_VIDEOS
  const matchedCurated = INITIAL_VIDEOS.find(
    (v) => v.youtubeId === videoId || v.id === `yt-${videoId}` || v.id === videoId
  );
  if (matchedCurated) {
    return NextResponse.json(
      {
        video: matchedCurated,
        source: 'curated-fallback',
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=86400',
        },
      }
    );
  }

  // 5. Minimal valid response without fake overrides
  return NextResponse.json(
    {
      video: {
        id: `yt-${videoId}`,
        youtubeId: videoId,
        title: `YouTube Video`,
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      },
      source: 'minimal-fallback',
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=86400',
      },
    }
  );
}
