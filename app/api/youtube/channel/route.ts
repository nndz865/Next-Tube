import { NextRequest, NextResponse } from 'next/server';
import { INITIAL_CHANNELS } from '@/data/channels';
import { parseYouTubeViews } from '@/lib/youtube-views';
import { safeFetchYouTube } from '@/lib/youtube-fetch';
import { buildSafeYouTubeChannelUrl, checkApiRateLimit, sanitizeSearchQuery } from '@/lib/api-security';
import { fetchChannelProfileViaInnerTube } from '@/lib/youtube-innertube';
import { isRealYouTubeChannelId } from '@/lib/youtube-owner';

export const dynamic = 'force-dynamic';

interface ChannelInfoResponse {
  id: string;
  title: string;
  avatar: string;
  banner: string;
  handle: string;
  subscribers: string;
  verified: boolean;
  videosCount: number;
  description: string;
  joinedDate: string;
  viewsCount: string;
}

export async function GET(request: NextRequest) {
  const rate = checkApiRateLimit(request.headers, 'youtube-channel', 80, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: rate.headers });
  }
  const { searchParams } = new URL(request.url);
  const rawChannelId = sanitizeSearchQuery(
    searchParams.get('channelId') || searchParams.get('id') || '',
    64
  );
  const rawHandle = sanitizeSearchQuery(searchParams.get('handle') || '', 80);
  const rawTitle = sanitizeSearchQuery(
    searchParams.get('title') || searchParams.get('name') || '',
    120
  );
  const rawQ = sanitizeSearchQuery(searchParams.get('q') || '', 120);

  const explicitChannelId = isRealYouTubeChannelId(rawChannelId)
    ? rawChannelId
    : isRealYouTubeChannelId(rawQ)
    ? rawQ
    : '';
  const explicitHandle = rawHandle.startsWith('@')
    ? rawHandle
    : rawQ.startsWith('@')
    ? rawQ
    : '';
  const explicitTitle =
    rawTitle || (!isRealYouTubeChannelId(rawQ) && !rawQ.startsWith('@') ? rawQ : '');

  const query = explicitChannelId || explicitHandle || explicitTitle || rawChannelId || rawQ;

  if (!query) {
    return NextResponse.json({ error: 'Query parameter required' }, { status: 400 });
  }

  const cleanQuery = query.replace(/^@/, '').replace(/^c-/, '').trim().toLowerCase();
  const matchedInitial = INITIAL_CHANNELS.find(
    (c) =>
      c.id.toLowerCase() === query.toLowerCase() ||
      (explicitTitle && c.title.toLowerCase() === explicitTitle.toLowerCase()) ||
      c.title.toLowerCase() === query.toLowerCase() ||
      c.title.toLowerCase() === cleanQuery ||
      (c.handle && explicitHandle && c.handle.toLowerCase() === explicitHandle.toLowerCase())
  );

  // Tier 1 (Primary): Official InnerTube /browse JSON API — resolves exact UC... ID, authentic handle, banner, avatar & subscribers
  try {
    const innerTubeProfile = await fetchChannelProfileViaInnerTube({
      channelId: explicitChannelId || undefined,
      handle: explicitHandle || undefined,
      title: explicitTitle || undefined,
    });
    if (innerTubeProfile && isRealYouTubeChannelId(innerTubeProfile.id)) {
      return NextResponse.json(
        { channel: innerTubeProfile, source: 'innertube' },
        {
          headers: {
            ...rate.headers,
            'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
          },
        }
      );
    }
  } catch {
    // Fall through to HTML scrape fallback
  }

  try {
    // Tier 2 (Fallback): only build direct URL for exact UC... ID or verified @handle (never guess @handle from a display name)
    const directIdentifier = explicitChannelId || explicitHandle;
    const targetUrl = directIdentifier ? buildSafeYouTubeChannelUrl(directIdentifier) : null;

    let html = targetUrl ? (await safeFetchYouTube(targetUrl, 2, 5000)) || '' : '';

    if (!html || !html.includes('ytInitialData')) {
      // Fallback 1: search YouTube for channel
      try {
        const searchHtml = await safeFetchYouTube(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAg%253D%253D`,
          2,
          5000
        );
        if (searchHtml) {
          const channelHandleMatch = searchHtml.match(/\/@([a-zA-Z0-9_\-\.]+)/);
          const channelBrowseMatch = searchHtml.match(/\/channel\/(UC[a-zA-Z0-9_\-]{22})/);

          let followUrl = '';
          if (channelHandleMatch) {
            followUrl = `https://www.youtube.com/@${channelHandleMatch[1]}`;
          } else if (channelBrowseMatch) {
            followUrl = `https://www.youtube.com/channel/${channelBrowseMatch[1]}`;
          }

          if (followUrl) {
            const followHtml = await safeFetchYouTube(followUrl, 2, 5000);
            if (followHtml) {
              html = followHtml;
            }
          }

          if (!html) {
            html = searchHtml;
          }
        }
      } catch {
        // ignore
      }
    }

    // Extract ytInitialData
    const jsonMatch = html.match(/var ytInitialData = ({[\s\S]*?});<\/script>/) || html.match(/ytInitialData\s*=\s*({[\s\S]*?});/);
    let ytData: any = null;
    if (jsonMatch) {
      try {
        ytData = JSON.parse(jsonMatch[1]);
      } catch {
        // parsing failed
      }
    }

    const header = ytData?.header || {};
    const pageHeaderVM = header?.pageHeaderRenderer?.content?.pageHeaderViewModel;
    const c4Header = header?.c4TabbedHeaderRenderer;

    // 1. Extract Real Avatar
    let avatar = '';
    const metaAvatarThumbnails = ytData?.metadata?.channelMetadataRenderer?.avatar?.thumbnails;
    if (Array.isArray(metaAvatarThumbnails) && metaAvatarThumbnails.length > 0) {
      avatar = metaAvatarThumbnails[metaAvatarThumbnails.length - 1]?.url || '';
    }

    if (!avatar) {
      const avatarSources =
        pageHeaderVM?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image?.sources ||
        c4Header?.avatar?.thumbnails;

      if (Array.isArray(avatarSources) && avatarSources.length > 0) {
        avatar = avatarSources[avatarSources.length - 1]?.url || '';
      }
    }

    if (!avatar) {
      const avatarMatch = html.match(
        /https:\/\/yt3\.(?:googleusercontent|ggpht)\.com\/[a-zA-Z0-9_\-=]+/g
      );
      if (avatarMatch && avatarMatch.length > 0) {
        const found = avatarMatch.find(
          (u) => !u.includes('smart_app_banner') && !u.includes('default_user')
        );
        if (found) avatar = found;
      }
    }

    if (avatar && avatar.includes('=s')) {
      avatar = avatar.replace(/=s\d+[^"]*/, '=s900-c-k-c0x00ffffff-no-rj');
    }

    if (!avatar && matchedInitial?.avatar) {
      avatar = matchedInitial.avatar;
    }

    // 2. Extract Real Banner
    let banner = '';
    const bannerSources =
      pageHeaderVM?.banner?.imageBannerViewModel?.image?.sources ||
      c4Header?.banner?.thumbnails ||
      c4Header?.tvBanner?.thumbnails ||
      c4Header?.mobileBanner?.thumbnails;

    if (Array.isArray(bannerSources) && bannerSources.length > 0) {
      banner = bannerSources[bannerSources.length - 1]?.url || '';
    }

    if (banner && (banner.includes('=w') || banner.includes('=s'))) {
      banner = banner.replace(/=w\d+[^"]*/, '=w2560-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj');
    }

    if (!banner) {
      const bannerRegex =
        /https:\/\/yt3\.(?:googleusercontent|ggpht)\.com\/[a-zA-Z0-9_\-=]+(?:=w\d+|=s\d+|fcrop64=[^"'\s,]+)*/g;
      const bMatches = html.match(bannerRegex);
      if (bMatches && bMatches.length > 0) {
        const foundBanner = bMatches.find((b) => b.includes('fcrop64') || b.includes('=w'));
        if (foundBanner) banner = foundBanner;
      }
    }

    if (!banner && matchedInitial?.banner) {
      banner = matchedInitial.banner;
    }

    // 3. Title & Handle
    const title =
      pageHeaderVM?.title?.dynamicTextViewModel?.text?.content ||
      ytData?.metadata?.channelMetadataRenderer?.title ||
      c4Header?.title ||
      matchedInitial?.title ||
      query.replace(/^@/, '');

    const handleText =
      pageHeaderVM?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text?.content ||
      ytData?.metadata?.channelMetadataRenderer?.vanityChannelUrl?.replace(/^https?:\/\/www\.youtube\.com\//, '') ||
      matchedInitial?.handle ||
      `@${title.replace(/\s+/g, '').toLowerCase()}`;

    // 4. Live Authentic Subscriber Count Extraction
    let rawSubText =
      pageHeaderVM?.metadata?.contentMetadataViewModel?.metadataRows?.[1]?.metadataParts?.[0]?.text?.content ||
      c4Header?.subscriberCountText?.simpleText ||
      '';

    if (!rawSubText && c4Header?.subscriberCountText?.runs) {
      rawSubText = c4Header.subscriberCountText.runs.map((r: any) => r.text).join('');
    }

    if (!rawSubText) {
      // Regex extraction from HTML
      const subMatch =
        html.match(/"subscriberCountText"\s*:\s*\{[^}]*?"simpleText"\s*:\s*"([^"]+)"/) ||
        html.match(/"subscriberCountText"\s*:\s*\{"runs":\s*\[\{"text"\s*:\s*"([^"]+)"\}/) ||
        html.match(/([0-9.,]+(?:\s*jt|\s*M|\s*rb|\s*K|\s*B)?\s*(?:subscriber|pelanggan|subscribers|pengikut))/i);

      if (subMatch && subMatch[1]) {
        rawSubText = subMatch[1];
      }
    }

    // Format and clean subscriber text
    let cleanSubscribers = '';
    if (rawSubText) {
      cleanSubscribers = rawSubText.replace(/\s*(?:subscribers?|pelanggan|pengikut|abonnés|suscriptores)\s*$/i, '').trim();
    }
    if (!cleanSubscribers && matchedInitial?.subscribers) {
      cleanSubscribers = matchedInitial.subscribers;
    }

    // 5. Live Authentic Video Count (VT) Extraction
    let rawVideoCountText =
      pageHeaderVM?.metadata?.contentMetadataViewModel?.metadataRows?.[1]?.metadataParts?.[1]?.text?.content ||
      c4Header?.videosCountText?.simpleText ||
      '';

    if (!rawVideoCountText && c4Header?.videosCountText?.runs) {
      rawVideoCountText = c4Header.videosCountText.runs.map((r: any) => r.text).join('');
    }

    if (!rawVideoCountText) {
      const vidMatch =
        html.match(/"videosCountText"\s*:\s*\{[^}]*?"simpleText"\s*:\s*"([^"]+)"/) ||
        html.match(/"videoCountText"\s*:\s*\{[^}]*?"simpleText"\s*:\s*"([^"]+)"/) ||
        html.match(/"videosCountText"\s*:\s*\{"runs":\s*\[\{"text"\s*:\s*"([^"]+)"\}/) ||
        html.match(/([0-9.,]+(?:\s*jt|\s*M|\s*rb|\s*K)?\s*(?:video|videos|vt))/i);

      if (vidMatch && vidMatch[1]) {
        rawVideoCountText = vidMatch[1];
      }
    }

    let parsedVideosCount = 0;
    if (rawVideoCountText) {
      parsedVideosCount = parseYouTubeViews(rawVideoCountText, null, 0);
    }
    if (!parsedVideosCount && matchedInitial?.videosCount) {
      parsedVideosCount = matchedInitial.videosCount;
    }

    // 6. Live Authentic Description & Total Views & Joined Date Extraction
    let description =
      pageHeaderVM?.description?.descriptionPreviewViewModel?.description?.content ||
      ytData?.metadata?.channelMetadataRenderer?.description ||
      '';

    if (!description) {
      const descMatch = html.match(/"description"\s*:\s*\{"simpleText"\s*:\s*"([^"]+)"/) ||
        html.match(/<meta\s+name="description"\s+content="([^"]+)"/);
      if (descMatch && descMatch[1]) {
        description = descMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
      }
    }
    if (!description && matchedInitial?.description) {
      description = matchedInitial.description;
    }

    // 7. Channel Total View Count & Join Date
    let totalViewsText = '';
    let joinedDateText = '';

    // Search inside ytData for channelAboutFullMetadataRenderer or about data
    if (ytData) {
      const findAboutInfo = (node: any) => {
        if (!node || typeof node !== 'object') return;
        if (node.channelAboutFullMetadataRenderer) {
          const ab = node.channelAboutFullMetadataRenderer;
          if (ab.viewCountText?.simpleText) totalViewsText = ab.viewCountText.simpleText;
          if (ab.joinedDateText?.runs) joinedDateText = ab.joinedDateText.runs.map((r: any) => r.text).join('');
        }
        if (node.aboutChannelViewModel) {
          const ab = node.aboutChannelViewModel;
          if (ab.viewCountText) totalViewsText = ab.viewCountText;
          if (ab.joinedDateText?.content) joinedDateText = ab.joinedDateText.content;
        }
        for (const k of Object.keys(node)) {
          findAboutInfo(node[k]);
        }
      };
      findAboutInfo(ytData);
    }

    if (!totalViewsText) {
      const viewMatch = html.match(/([0-9.,]+\s*(?:views|kali ditonton|tayangan|total views))/i) ||
        html.match(/"viewCountText"\s*:\s*\{"simpleText"\s*:\s*"([^"]+)"/);
      if (viewMatch && viewMatch[1]) {
        totalViewsText = viewMatch[1];
      }
    }
    if (!totalViewsText && matchedInitial?.viewsCount) {
      totalViewsText = matchedInitial.viewsCount;
    }

    if (!joinedDateText) {
      const joinMatch = html.match(/(?:Bergabung|Joined)\s+([A-Za-z0-9,\s]+)/i);
      if (joinMatch && joinMatch[1]) {
        joinedDateText = `Bergabung ${joinMatch[1].trim()}`;
      }
    }
    if (!joinedDateText && matchedInitial?.joinedDate) {
      joinedDateText = matchedInitial.joinedDate;
    }

    const realChannelId =
      ytData?.metadata?.channelMetadataRenderer?.externalId ||
      c4Header?.channelId ||
      (query.startsWith('UC') && query.length === 24 ? query : '') ||
      (html.match(/"externalId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"/)?.[1] ?? '');

    const channelResult: ChannelInfoResponse = {
      id: realChannelId || matchedInitial?.id || `c-${title.toLowerCase().replace(/\s+/g, '-')}`,
      title,
      avatar: avatar || matchedInitial?.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(title)}&backgroundColor=e11d48,2563eb`,
      banner: banner || matchedInitial?.banner || '',
      handle: handleText.startsWith('@') ? handleText : `@${handleText}`,
      subscribers: cleanSubscribers || (matchedInitial?.subscribers ?? ''),
      verified: Boolean(c4Header?.badges?.length || pageHeaderVM?.title?.dynamicTextViewModel?.text?.attachmentRuns?.length || matchedInitial?.verified),
      videosCount: parsedVideosCount || (matchedInitial?.videosCount ?? 0),
      description: description || (matchedInitial?.description ?? ''),
      joinedDate: joinedDateText || (matchedInitial?.joinedDate ?? 'Bergabung di YouTube'),
      viewsCount: totalViewsText || (matchedInitial?.viewsCount ?? ''),
    };

    return NextResponse.json(
      { channel: channelResult },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      }
    );
  } catch (error: any) {
    if (matchedInitial) {
      return NextResponse.json(
        { channel: matchedInitial },
        {
          headers: {
            'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
          },
        }
      );
    }
    
    // Guaranteed clean fallback without fabricated subscriber/view counts
    const fallbackTitle = query.replace(/^@/, '').replace(/^c-/, '') || 'YouTube Creator';
    return NextResponse.json(
      {
        channel: {
          id: isRealYouTubeChannelId(query) ? query : `c-${fallbackTitle.toLowerCase().replace(/\s+/g, '-')}`,
          title: fallbackTitle,
          avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(fallbackTitle)}&backgroundColor=e11d48,2563eb`,
          banner: '',
          handle: explicitHandle || '',
          subscribers: '',
          verified: false,
          videosCount: 0,
          description: '',
          joinedDate: 'Bergabung di YouTube',
          viewsCount: '',
        },
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400',
        },
      }
    );
  }
}
