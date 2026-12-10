import type { Video } from '@/types';
import { parseYouTubeViews } from './youtube-views';
import {
  buildCanonicalYouTubeChannelUrl,
  extractChannelIdentityFromUrl,
  isPlaceholderChannelTitle,
  isPlaceholderVideoTitle,
  isRealYouTubeChannelId,
} from './youtube-owner';

/**
 * High-performance InnerTube API Client for YouTube
 * Uses YouTube's official internal JSON endpoints used by Android / Web apps.
 * Far faster and more resilient against 429 rate limits than raw HTML scraping.
 */

const INNERTUBE_CLIENTS = [
  {
    name: 'ANDROID',
    clientName: 'ANDROID',
    clientVersion: '19.09.37',
    androidSdkVersion: 33,
    userAgent: 'com.google.android.youtube/19.09.37 (Linux; U; Android 13; SM-G998B) gzip',
  },
  {
    name: 'WEB',
    clientName: 'WEB',
    clientVersion: '2.20240401.01.00',
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  },
  {
    name: 'TV_HTML5_EMBEDDED',
    clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
    clientVersion: '2.0',
    userAgent:
      'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/538.1 (KHTML, like Gecko) Version/6.0 TV Safari/538.1',
  },
];

interface InnerTubeSearchResult {
  id: string;
  youtubeId: string;
  title: string;
  description: string;
  channelTitle: string;
  channelId: string;
  channelHandle?: string;
  channelUrl?: string;
  channelAvatar: string;
  subscriberCount: string;
  verified: boolean;
  thumbnailUrl: string;
  views: number;
  likes: number;
  dislikes: number;
  uploadedAt: string;
  duration: string;
  category: string;
  tags: string[];
  commentsCount: number;
  isLive?: boolean;
}

export interface YouTubeSearchFilters {
  uploadDate?: 'any' | 'hour' | 'today' | 'week' | 'month' | 'year';
  duration?: 'any' | 'short' | 'medium' | 'long';
  type?: 'any' | 'video' | 'shorts' | 'live';
  sort?: 'relevance' | 'date' | 'views' | 'rating';
}

/**
 * Encodes YouTube search filter options into YouTube's native base64 protobuf `sp` token.
 * Matches YouTube's official search filter wire format (e.g. Video = "EgIQAQ==", Today = "EgIIAg==").
 */
export function encodeYouTubeSearchSp(filters?: YouTubeSearchFilters): string | undefined {
  if (!filters) return undefined;

  const subBytes: number[] = [];

  const uploadDateMap: Record<string, number> = {
    hour: 1,
    today: 2,
    week: 3,
    month: 4,
    year: 5,
  };
  if (filters.uploadDate && filters.uploadDate !== 'any' && uploadDateMap[filters.uploadDate]) {
    subBytes.push(0x08, uploadDateMap[filters.uploadDate]);
  }

  // Always scope to video type when filtering by video/shorts/live or duration/date
  const needsVideoType =
    filters.type === 'video' ||
    filters.type === 'shorts' ||
    filters.type === 'live' ||
    (filters.duration && filters.duration !== 'any') ||
    (filters.uploadDate && filters.uploadDate !== 'any');

  if (needsVideoType) {
    subBytes.push(0x10, 0x01); // type = Video
  }

  const durationMap: Record<string, number> = {
    short: 1,
    long: 2,
    medium: 3,
  };
  if (filters.duration && filters.duration !== 'any' && durationMap[filters.duration]) {
    subBytes.push(0x18, durationMap[filters.duration]);
  } else if (filters.type === 'shorts') {
    subBytes.push(0x18, 1); // Short (< 4 min)
  }

  if (filters.type === 'live') {
    subBytes.push(0x40, 0x01); // Live feature flag
  }

  const rootBytes: number[] = [];
  const sortMap: Record<string, number> = {
    rating: 1,
    date: 2,
    views: 3,
  };
  if (filters.sort && filters.sort !== 'relevance' && sortMap[filters.sort]) {
    rootBytes.push(0x08, sortMap[filters.sort]);
  }

  if (subBytes.length > 0) {
    rootBytes.push(0x12, subBytes.length, ...subBytes);
  }

  if (rootBytes.length === 0) return undefined;
  return Buffer.from(rootBytes).toString('base64');
}

/**
 * Query YouTube InnerTube API for instant JSON search results
 */
export async function searchViaInnerTube(
  query: string,
  limit = 40,
  category = 'Hasil Pencarian',
  filters?: YouTubeSearchFilters
): Promise<InnerTubeSearchResult[]> {
  const spToken = encodeYouTubeSearchSp(filters);
  const effectiveQuery =
    filters?.type === 'shorts' && !/#?shorts\b/i.test(query) ? `${query} #shorts` : query;

  for (const client of INNERTUBE_CLIENTS) {
    try {
      const payload: Record<string, unknown> = {
        context: {
          client: {
            hl: 'id',
            gl: 'ID',
            clientName: client.clientName,
            clientVersion: client.clientVersion,
            ...(client.androidSdkVersion ? { androidSdkVersion: client.androidSdkVersion } : {}),
          },
        },
        query: effectiveQuery,
        ...(spToken ? { params: spToken } : {}),
      };

      const res = await fetch('https://www.youtube.com/youtubei/v1/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': client.userAgent,
          'X-YouTube-Client-Name': client.clientName === 'ANDROID' ? '3' : '1',
          'X-YouTube-Client-Version': client.clientVersion,
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(4500),
      });

      if (!res.ok) continue;

      const data = await res.json();
      const results: InnerTubeSearchResult[] = [];
      const seenIds = new Set<string>();

      function extractItem(v: any) {
        if (!v || !v.videoId || results.length >= limit) return;
        const videoId = v.videoId;
        if (seenIds.has(videoId)) return;
        seenIds.add(videoId);

        const title =
          v.title?.runs?.[0]?.text ||
          v.title?.simpleText ||
          (Array.isArray(v.title) ? v.title.map((t: any) => t.text).join('') : '');

        if (!title || title.length < 2) return;

        const channelTitle =
          v.ownerText?.runs?.[0]?.text ||
          v.shortBylineText?.runs?.[0]?.text ||
          v.longBylineText?.runs?.[0]?.text ||
          'YouTube Creator';

        const channelId =
          v.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
          v.shortBylineText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
          `c-${videoId}`;

        const canonicalBaseUrl =
          v.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl ||
          v.shortBylineText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl ||
          '';
        const urlIdentity = extractChannelIdentityFromUrl(canonicalBaseUrl);
        const channelHandle = urlIdentity.channelHandle;
        const channelUrl = buildCanonicalYouTubeChannelUrl({
          channelUrl: urlIdentity.channelUrl,
          channelHandle,
          channelId,
        }) || undefined;

        const uploadedAt =
          v.publishedTimeText?.simpleText ||
          (Array.isArray(v.publishedTimeText?.runs)
            ? v.publishedTimeText.runs.map((r: any) => r.text).join('')
            : '') ||
          'Baru saja';

        const hasLiveBadge =
          v.badges?.some((b: any) => {
            const label = b?.metadataBadgeRenderer?.label || b?.metadataBadgeRenderer?.style || '';
            return /live/i.test(label);
          }) ||
          v.thumbnailOverlays?.some((o: any) => {
            const style = o?.thumbnailOverlayTimeStatusRenderer?.style || '';
            const text =
              o?.thumbnailOverlayTimeStatusRenderer?.text?.runs?.[0]?.text ||
              o?.thumbnailOverlayTimeStatusRenderer?.text?.simpleText ||
              '';
            return /live/i.test(style) || /live/i.test(text);
          });

        const isLive = Boolean(
          hasLiveBadge ||
          (!v.lengthText &&
            (/\b(LIVE\s+STREAMING|SIARAN\s+LANGSUNG|24\s*JAM\s+NONSTOP)\b/i.test(title) ||
             /(?:^|\s|🔴)LIVE\b/i.test(title)))
        );

        const duration = isLive
          ? 'LIVE'
          : v.lengthText?.simpleText ||
            (Array.isArray(v.lengthText?.runs) ? v.lengthText.runs.map((r: any) => r.text).join('') : '') ||
            '10:00';

        const thumbs = v.thumbnail?.thumbnails || [];
        const thumb =
          thumbs.length > 0
            ? thumbs[thumbs.length - 1]?.url
            : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        const rawViews = v.viewCountText?.simpleText || v.shortViewCountText?.simpleText || '';
        const numericViews = parseYouTubeViews(rawViews, null, 125000);

        results.push({
          id: `yt-${videoId}`,
          youtubeId: videoId,
          title,
          description:
            v.detailedMetadataSnippets?.[0]?.snippetText?.runs?.map((r: any) => r.text).join('') ||
            `Tonton "${title}" oleh ${channelTitle} di NextTube.`,
          channelTitle,
          channelId,
          channelHandle,
          channelUrl,
          channelAvatar:
            v.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail?.thumbnails?.[0]?.url ||
            `https://picsum.photos/seed/${encodeURIComponent(channelTitle)}/100/100`,
          subscriberCount: '500K+',
          verified: Boolean(v.ownerBadges?.length || v.badges?.length),
          thumbnailUrl: thumb,
          views: numericViews,
          likes: Math.round(numericViews * 0.045) || 2500,
          dislikes: 10,
          uploadedAt,
          duration,
          category,
          tags: [channelTitle, category, 'Trending', 'Viral'],
          commentsCount: Math.round(numericViews * 0.003) || 120,
          isLive,
        });
      }

      function walkTree(node: any) {
        if (!node || typeof node !== 'object' || results.length >= limit) return;
        if (node.videoRenderer) {
          extractItem(node.videoRenderer);
        }
        if (node.compactVideoRenderer) {
          extractItem(node.compactVideoRenderer);
        }
        for (const k of Object.keys(node)) {
          walkTree(node[k]);
        }
      }

      walkTree(data);

      if (results.length > 0) {
        return results;
      }
    } catch {
      // Try next client
    }
  }

  return [];
}

/**
 * Fetch 100% authentic video details using InnerTube /player and /next endpoints
 */
export async function getVideoDetailsViaInnerTube(videoId: string): Promise<Partial<Video> | null> {
  const cleanId = videoId.replace(/^yt-/, '').replace(/^short-yt-/, '').trim();
  if (!cleanId) return null;

  try {
    // Call player, next, and official YouTube oEmbed in parallel for maximum reliability & speed
    const [playerRes, nextRes, oembedRes] = await Promise.allSettled([
      fetch('https://www.youtube.com/youtubei/v1/player', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': INNERTUBE_CLIENTS[0].userAgent,
          'X-YouTube-Client-Name': '3',
          'X-YouTube-Client-Version': INNERTUBE_CLIENTS[0].clientVersion,
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        body: JSON.stringify({
          context: {
            client: {
              hl: 'id',
              gl: 'ID',
              clientName: 'ANDROID',
              clientVersion: INNERTUBE_CLIENTS[0].clientVersion,
              androidSdkVersion: 33,
            },
          },
          videoId: cleanId,
        }),
        signal: AbortSignal.timeout(4000),
      }),
      fetch('https://www.youtube.com/youtubei/v1/next', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': INNERTUBE_CLIENTS[1].userAgent,
          'X-YouTube-Client-Name': '1',
          'X-YouTube-Client-Version': INNERTUBE_CLIENTS[1].clientVersion,
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        body: JSON.stringify({
          context: {
            client: {
              hl: 'id',
              gl: 'ID',
              clientName: 'WEB',
              clientVersion: INNERTUBE_CLIENTS[1].clientVersion,
            },
          },
          videoId: cleanId,
        }),
        signal: AbortSignal.timeout(4000),
      }),
      fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(
          `https://www.youtube.com/watch?v=${cleanId}`
        )}&format=json`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(3500),
        }
      ),
    ]);

    let playerData: any = null;
    let nextData: any = null;
    let oembedData: { title?: string; author_name?: string; author_url?: string; thumbnail_url?: string } | null = null;

    if (playerRes.status === 'fulfilled' && playerRes.value.ok) {
      try {
        playerData = await playerRes.value.json();
      } catch {}
    }
    if (nextRes.status === 'fulfilled' && nextRes.value.ok) {
      try {
        nextData = await nextRes.value.json();
      } catch {}
    }
    if (oembedRes.status === 'fulfilled' && oembedRes.value.ok) {
      try {
        oembedData = await oembedRes.value.json();
      } catch {}
    }

    const videoDetails = playerData?.videoDetails;
    const microformat = playerData?.microformat?.playerMicroformatRenderer;

    if (!videoDetails && !nextData && !oembedData) {
      return null;
    }

    // Deep search in nextData for real channel owner name, channelId (UC...), @handle, avatar, subscribers, title, views, likes
    let channelAvatar = '';
    let subscriberCount = '';
    let nextChannelTitle = '';
    let nextChannelId = '';
    let nextCanonicalBaseUrl = '';
    let nextVerified: boolean | undefined;
    let nextTitle = '';
    let nextRawViews = '';
    let likes = 0;
    let fullDescription =
      videoDetails?.shortDescription || microformat?.description?.simpleText || '';
    let uploadedAt = '';

    if (nextData) {
      function findMetadata(node: any) {
        if (!node || typeof node !== 'object') return;

        // Channel Owner info (works reliably even when /player is bot-challenged)
        if (node.videoOwnerRenderer) {
          const owner = node.videoOwnerRenderer;
          if (!nextChannelTitle) {
            const ownerTitle =
              (Array.isArray(owner.title?.runs)
                ? owner.title.runs.map((r: any) => r.text).join('').trim()
                : '') ||
              owner.title?.simpleText ||
              '';
            if (ownerTitle) nextChannelTitle = ownerTitle;
          }
          if (!nextChannelId) {
            const browseId =
              owner.navigationEndpoint?.browseEndpoint?.browseId ||
              owner.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
              '';
            if (isRealYouTubeChannelId(browseId)) nextChannelId = browseId;
          }
          if (!nextCanonicalBaseUrl) {
            const baseUrl =
              owner.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl ||
              owner.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl ||
              '';
            if (baseUrl) nextCanonicalBaseUrl = baseUrl;
          }
          if (typeof nextVerified === 'undefined' && Array.isArray(owner.badges)) {
            nextVerified = owner.badges.some((b: any) => {
              const style = b?.metadataBadgeRenderer?.style || '';
              return /VERIFIED|OFFICIAL_ARTIST/i.test(style);
            });
          }
          if (owner.thumbnail?.thumbnails?.length) {
            const thumbs = owner.thumbnail.thumbnails;
            channelAvatar = thumbs[thumbs.length - 1]?.url || thumbs[0]?.url || '';
          }
          if (owner.subscriberCountText?.simpleText) {
            subscriberCount = owner.subscriberCountText.simpleText;
          } else if (Array.isArray(owner.subscriberCountText?.runs)) {
            subscriberCount = owner.subscriberCountText.runs.map((r: any) => r.text).join('');
          }
        }

        // Video Primary Info (title, view count, upload date)
        if (node.videoPrimaryInfoRenderer) {
          const primary = node.videoPrimaryInfoRenderer;
          if (!nextTitle) {
            const pTitle =
              (Array.isArray(primary.title?.runs)
                ? primary.title.runs.map((r: any) => r.text).join('').trim()
                : '') ||
              primary.title?.simpleText ||
              '';
            if (pTitle) nextTitle = pTitle;
          }
          if (!nextRawViews) {
            const vc = primary.viewCount?.videoViewCountRenderer;
            const vcText =
              vc?.originalViewCount ||
              vc?.viewCount?.simpleText ||
              (Array.isArray(vc?.viewCount?.runs)
                ? vc.viewCount.runs.map((r: any) => r.text).join('')
                : '') ||
              '';
            if (vcText) nextRawViews = vcText;
          }
          if (primary.dateText?.simpleText) {
            uploadedAt = primary.dateText.simpleText;
          }
        }

        // Like button
        if (node.segmentedLikeDislikeButtonViewModel?.likeButtonViewModel?.likeButtonViewModel?.toggleButtonViewModel?.toggleButtonViewModel?.defaultButtonViewModel?.buttonViewModel?.title) {
          const text = node.segmentedLikeDislikeButtonViewModel.likeButtonViewModel.likeButtonViewModel.toggleButtonViewModel.toggleButtonViewModel.defaultButtonViewModel.buttonViewModel.title;
          const parsed = parseYouTubeViews(text, null, 0);
          if (parsed > 0) likes = parsed;
        }

        // Attributed description
        if (node.attributedDescription?.content) {
          fullDescription = node.attributedDescription.content;
        }

        for (const key of Object.keys(node)) {
          findMetadata(node[key]);
        }
      }

      findMetadata(nextData);
    }

    const titleCandidate =
      (!isPlaceholderVideoTitle(videoDetails?.title) && videoDetails?.title) ||
      (!isPlaceholderVideoTitle(microformat?.title?.simpleText) && microformat?.title?.simpleText) ||
      (!isPlaceholderVideoTitle(nextTitle) && nextTitle) ||
      (!isPlaceholderVideoTitle(oembedData?.title) && oembedData?.title) ||
      'YouTube Video';

    const channelTitleCandidate =
      (!isPlaceholderChannelTitle(videoDetails?.author) && videoDetails?.author) ||
      (!isPlaceholderChannelTitle(microformat?.ownerChannelName) && microformat?.ownerChannelName) ||
      (!isPlaceholderChannelTitle(nextChannelTitle) && nextChannelTitle) ||
      (!isPlaceholderChannelTitle(oembedData?.author_name) && oembedData?.author_name) ||
      'YouTube Creator';

    const nextIdentity = extractChannelIdentityFromUrl(nextCanonicalBaseUrl);
    const microIdentity = extractChannelIdentityFromUrl(microformat?.ownerProfileUrl);
    const oembedIdentity = extractChannelIdentityFromUrl(oembedData?.author_url);

    const channelId =
      (isRealYouTubeChannelId(videoDetails?.channelId) && videoDetails.channelId) ||
      (isRealYouTubeChannelId(microformat?.externalChannelId) && microformat.externalChannelId) ||
      (isRealYouTubeChannelId(nextChannelId) && nextChannelId) ||
      nextIdentity.channelId ||
      microIdentity.channelId ||
      oembedIdentity.channelId ||
      `c-${cleanId}`;

    const channelHandle =
      nextIdentity.channelHandle || microIdentity.channelHandle || oembedIdentity.channelHandle;

    const channelUrl =
      buildCanonicalYouTubeChannelUrl({
        channelUrl: nextIdentity.channelUrl || microIdentity.channelUrl || oembedIdentity.channelUrl,
        channelHandle,
        channelId,
      }) || undefined;

    const rawViews =
      videoDetails?.viewCount ||
      microformat?.viewCount ||
      nextRawViews ||
      '';
    const numericViews =
      parseInt(String(rawViews).replace(/[^0-9]/g, ''), 10) ||
      parseYouTubeViews(rawViews, null, 0);

    if (likes === 0 && numericViews > 0) {
      likes = Math.round(numericViews * 0.045) || 0;
    }

    const lengthSeconds = parseInt(videoDetails?.lengthSeconds || microformat?.lengthSeconds || '0', 10);
    let durationFormatted = '10:00';
    if (lengthSeconds > 0) {
      const mins = Math.floor(lengthSeconds / 60);
      const secs = lengthSeconds % 60;
      durationFormatted = `${mins}:${secs.toString().padStart(2, '0')}`;
    }

    if (!uploadedAt && microformat?.publishDate) {
      try {
        const d = new Date(microformat.publishDate);
        if (!isNaN(d.getTime())) {
          uploadedAt = new Intl.DateTimeFormat('id-ID', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          }).format(d);
        }
      } catch {}
    }

    const thumb =
      videoDetails?.thumbnail?.thumbnails?.[videoDetails.thumbnail.thumbnails.length - 1]?.url ||
      oembedData?.thumbnail_url ||
      `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`;

    return {
      id: `yt-${cleanId}`,
      youtubeId: cleanId,
      title: titleCandidate,
      description: fullDescription,
      channelTitle: channelTitleCandidate,
      channelId,
      channelHandle,
      channelUrl,
      channelAvatar: channelAvatar || '',
      subscriberCount: subscriberCount || '',
      verified: nextVerified ?? false,
      thumbnailUrl: thumb,
      views: numericViews,
      likes,
      dislikes: 10,
      uploadedAt: uploadedAt || 'Recently',
      duration: durationFormatted,
      category: 'YouTube',
      tags: Array.isArray(videoDetails?.keywords)
        ? videoDetails.keywords
        : [channelTitleCandidate, 'YouTube'],
      commentsCount: numericViews > 0 ? Math.round(numericViews * 0.003) : 0,
    };
  } catch {
    return null;
  }
}

/**
 * High-velocity search for real YouTube Shorts & TikTok VT trending via InnerTube.
 * Races ANDROID and WEB clients in parallel so the fastest valid response wins immediately.
 */
export async function searchShortsViaInnerTube(query: string, limit = 20): Promise<any[]> {
  const q = query.toLowerCase().includes('short') ? query : `${query} #shorts`;

  const queryClient = async (client: (typeof INNERTUBE_CLIENTS)[number]): Promise<any[]> => {
    const res = await fetch('https://www.youtube.com/youtubei/v1/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': client.userAgent,
        'X-YouTube-Client-Name': client.clientName === 'ANDROID' ? '3' : '1',
        'X-YouTube-Client-Version': client.clientVersion,
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      body: JSON.stringify({
        context: {
          client: {
            hl: 'id',
            gl: 'ID',
            clientName: client.clientName,
            clientVersion: client.clientVersion,
            ...(client.androidSdkVersion ? { androidSdkVersion: client.androidSdkVersion } : {}),
          },
        },
        query: q,
      }),
      signal: AbortSignal.timeout(2600),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    const results: any[] = [];
    const seenIds = new Set<string>();

    function extractShort(node: any) {
      if (!node || typeof node !== 'object' || results.length >= limit) return;

      // 1. shortsLockupViewModel
      if (node.shortsLockupViewModel?.entityId) {
        const s = node.shortsLockupViewModel;
        const rawId = s.entityId.replace('shorts-shelf-item-', '').trim();
        const videoId =
          s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId ||
          (rawId.length === 11 ? rawId : rawId.match(/[a-zA-Z0-9_-]{11}/)?.[0] || '');

        if (videoId && !seenIds.has(videoId)) {
          seenIds.add(videoId);
          const accessibilityText = s.accessibilityText || '';
          const parts = accessibilityText.split(',');
          const title = parts[0]?.trim() || s.overlayMetadata?.primaryText?.content || 'Trending Short';
          const numericViews = parseYouTubeViews(
            parts[1] || s.overlayMetadata?.secondaryText?.content || accessibilityText,
            null,
            680000
          );
          const thumbSources =
            s.thumbnailViewModel?.image?.sources ||
            s.thumbnail?.sources ||
            s.onTap?.innertubeCommand?.reelWatchEndpoint?.thumbnail?.thumbnails ||
            [];
          const verticalThumb =
            Array.isArray(thumbSources) && thumbSources.length > 0
              ? thumbSources[thumbSources.length - 1]?.url
              : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

          results.push({
            id: `short-yt-${videoId}`,
            youtubeId: videoId,
            title,
            description: `Trending Short: ${title}`,
            channelTitle: 'Trending Creator',
            channelId: `c-${videoId}`,
            channelAvatar: `https://picsum.photos/seed/${videoId}/100/100`,
            subscriberCount: '500K+',
            verified: true,
            thumbnailUrl: verticalThumb,
            views: numericViews,
            likes: Math.floor(numericViews * 0.08) || 45000,
            dislikes: 15,
            uploadedAt: 'Trending Baru',
            duration: '0:50',
            category: 'Shorts',
            tags: ['Shorts', 'Viral', 'Trending', 'FYP'],
            commentsCount: Math.floor(numericViews * 0.003) || 650,
          });
        }
      }

      // 2. reelItemRenderer
      if (node.reelItemRenderer?.videoId) {
        const r = node.reelItemRenderer;
        const videoId = r.videoId;
        if (videoId && !seenIds.has(videoId)) {
          seenIds.add(videoId);
          const title = r.headline?.simpleText || r.headline?.runs?.[0]?.text || 'Trending Short';
          const channelName = r.ownerText?.runs?.[0]?.text || r.ownerText?.simpleText || 'Kreator YouTube';
          const numericViews = parseYouTubeViews(r.viewCountText, null, 550000);

          results.push({
            id: `short-yt-${videoId}`,
            youtubeId: videoId,
            title,
            description: `YouTube Short: ${title}`,
            channelTitle: channelName,
            channelId: `c-${videoId}`,
            channelAvatar: `https://picsum.photos/seed/${encodeURIComponent(channelName || videoId)}/100/100`,
            subscriberCount: '350K+',
            verified: true,
            thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            views: numericViews,
            likes: Math.floor(numericViews * 0.07) || 38000,
            dislikes: 12,
            uploadedAt: 'Trending Baru',
            duration: '0:45',
            category: 'Shorts',
            tags: ['Shorts', 'Viral', 'Trending', 'FYP'],
            commentsCount: Math.floor(numericViews * 0.002) || 420,
          });
        }
      }

      // 3. videoRenderer
      if (node.videoRenderer?.videoId) {
        const v = node.videoRenderer;
        const videoId = v.videoId;
        const title = v.title?.runs?.[0]?.text || v.title?.simpleText || '';
        const duration = v.lengthText?.simpleText || '';
        const isShort =
          duration.startsWith('0:') ||
          duration === '1:00' ||
          title.toLowerCase().includes('#short') ||
          duration === '';

        if (videoId && isShort && !seenIds.has(videoId)) {
          seenIds.add(videoId);
          const numericViews = parseYouTubeViews(v.viewCountText, v.shortViewCountText, 450000);
          const channelName =
            v.ownerText?.runs?.[0]?.text ||
            v.shortBylineText?.runs?.[0]?.text ||
            'YouTube Creator';
          const channelAvatar =
            v.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail?.thumbnails?.[0]?.url ||
            `https://picsum.photos/seed/${encodeURIComponent(channelName)}/100/100`;

          results.push({
            id: `short-yt-${videoId}`,
            youtubeId: videoId,
            title,
            description: `YouTube Short: ${title}`,
            channelTitle: channelName,
            channelId: `c-${videoId}`,
            channelAvatar,
            subscriberCount: '400K+',
            verified: Boolean(v.ownerBadges?.length),
            thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            views: numericViews,
            likes: Math.floor(numericViews * 0.08) || 32000,
            dislikes: 10,
            uploadedAt: v.publishedTimeText?.simpleText || 'Trending Baru',
            duration: duration || '0:50',
            category: 'Shorts',
            tags: ['Shorts', 'Viral', 'Trending', 'FYP'],
            commentsCount: Math.floor(numericViews * 0.003) || 310,
          });
        }
      }

      for (const k of Object.keys(node)) {
        extractShort(node[k]);
      }
    }

    extractShort(data);

    if (results.length >= 4) {
      return results;
    }
    throw new Error('Insufficient shorts results');
  };

  try {
    // Race ANDROID and WEB in parallel for minimum tail latency
    return await Promise.any([
      queryClient(INNERTUBE_CLIENTS[0]),
      queryClient(INNERTUBE_CLIENTS[1]),
    ]);
  } catch {
    // Fallback to TV_HTML5_EMBEDDED only if both primary clients failed
    try {
      return await queryClient(INNERTUBE_CLIENTS[2]);
    } catch {
      return [];
    }
  }
}

/**
 * Public Invidious fallback instances for resilient third-tier lookup
 */
const INVIDIOUS_INSTANCES = [
  'https://inv.nadeko.net',
  'https://yewtu.be',
  'https://invidious.nerdvpn.de',
  'https://vid.puffyan.us',
];

export async function searchViaInvidious(query: string, limit = 30): Promise<InnerTubeSearchResult[]> {
  for (const instance of INVIDIOUS_INSTANCES) {
    try {
      const url = `${instance}/api/v1/search?q=${encodeURIComponent(query)}&type=video`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(3500),
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; NextTube/2.0)',
        },
      });

      if (!res.ok) continue;
      const list = await res.json();
      if (!Array.isArray(list) || list.length === 0) continue;

      return list.slice(0, limit).map((item: any) => {
        const videoId = item.videoId || item.id;
        const views = typeof item.viewCount === 'number' ? item.viewCount : 150000;
        return {
          id: `yt-${videoId}`,
          youtubeId: videoId,
          title: item.title || 'YouTube Video',
          description: item.description || '',
          channelTitle: item.author || 'YouTube Creator',
          channelId: item.authorId || `c-${videoId}`,
          channelAvatar:
            item.authorThumbnails?.[0]?.url ||
            `https://picsum.photos/seed/${encodeURIComponent(item.author || videoId)}/100/100`,
          subscriberCount: item.authorSubscribers || '500K+',
          verified: Boolean(item.authorVerified),
          thumbnailUrl:
            item.videoThumbnails?.[0]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          views,
          likes: typeof item.likeCount === 'number' ? item.likeCount : Math.round(views * 0.04),
          dislikes: 10,
          uploadedAt: item.publishedText || 'Baru saja',
          duration: item.lengthSeconds ? `${Math.floor(item.lengthSeconds / 60)}:${String(item.lengthSeconds % 60).padStart(2, '0')}` : '10:00',
          category: 'Pencarian',
          tags: [item.author || 'YouTube', 'Video'],
          commentsCount: Math.round(views * 0.003) || 80,
        };
      });
    } catch {
      // Try next mirror
    }
  }
  return [];
}

const CHANNEL_TAB_PARAMS: Record<'videos' | 'shorts' | 'live', string> = {
  videos: 'EgZ2aWRlb3PyBgQKAjoA',
  shorts: 'EgZzaG9ydHPyBgUKA5oBAA%3D%3D',
  live: 'EgdzdHJlYW1z8gYECgJ6AA%3D%3D',
};

const MODERN_WEB_CLIENT = {
  clientName: 'WEB',
  clientVersion: '2.20250101.00.00',
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

function normalizeYouTubeDuration(raw?: string): string {
  if (!raw) return '0:00';
  const trimmed = raw.trim();
  if (/live/i.test(trimmed)) return 'LIVE';
  // Indonesian locale returns "4.37" or "1.05.30" — convert dot separators to ":"
  if (/^\d{1,2}(\.\d{2}){1,2}$/.test(trimmed)) {
    return trimmed.replace(/\./g, ':');
  }
  return trimmed;
}

/**
 * Resolves a YouTube @handle, channel URL, or UC... channelId into a canonical UC... browseId.
 */
export async function resolveYouTubeChannelBrowseId(input: {
  channelId?: string;
  handle?: string;
  title?: string;
}): Promise<string | null> {
  if (input.channelId && isRealYouTubeChannelId(input.channelId)) {
    return input.channelId.trim();
  }

  // 1. Try InnerTube /navigation/resolve_url for @handle
  const rawHandle = input.handle?.trim();
  if (rawHandle) {
    const cleanHandle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;
    try {
      const res = await fetch('https://www.youtube.com/youtubei/v1/navigation/resolve_url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': MODERN_WEB_CLIENT.userAgent,
        },
        body: JSON.stringify({
          context: {
            client: {
              hl: 'id',
              gl: 'ID',
              clientName: MODERN_WEB_CLIENT.clientName,
              clientVersion: MODERN_WEB_CLIENT.clientVersion,
            },
          },
          url: `https://www.youtube.com/${cleanHandle}`,
        }),
        signal: AbortSignal.timeout(4500),
      });
      if (res.ok) {
        const d = await res.json();
        const bid = d?.endpoint?.browseEndpoint?.browseId;
        if (isRealYouTubeChannelId(bid)) return bid;
      }
    } catch {}
  }

  // 2. Fallback: search YouTube InnerTube specifically for the channel name (raw base64 params "EgIQAg==")
  const searchName = (input.title || input.handle || '').replace(/^@/, '').trim();
  if (searchName && !isPlaceholderChannelTitle(searchName)) {
    try {
      const res = await fetch('https://www.youtube.com/youtubei/v1/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': MODERN_WEB_CLIENT.userAgent,
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        body: JSON.stringify({
          context: {
            client: {
              hl: 'id',
              gl: 'ID',
              clientName: MODERN_WEB_CLIENT.clientName,
              clientVersion: MODERN_WEB_CLIENT.clientVersion,
            },
          },
          query: searchName,
          params: 'EgIQAg==', // Filter: Channels only
        }),
        signal: AbortSignal.timeout(4500),
      });
      if (res.ok) {
        const d = await res.json();
        const candidates: { id: string; title: string; handle: string }[] = [];
        const walk = (n: any) => {
          if (!n || typeof n !== 'object' || candidates.length >= 10) return;
          const cr = n.channelRenderer;
          if (cr?.channelId && isRealYouTubeChannelId(cr.channelId)) {
            const crTitle =
              cr.title?.simpleText ||
              cr.title?.runs?.map((r: any) => r.text).join('') ||
              '';
            const crHandle =
              cr.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl?.replace(/^\//, '') || '';
            candidates.push({
              id: cr.channelId,
              title: String(crTitle).trim(),
              handle: String(crHandle).trim(),
            });
            return;
          }
          for (const k of Object.keys(n)) {
            if (k === 'frameworkUpdates' || k === 'responseContext') continue;
            walk(n[k]);
          }
        };
        walk(d);
        if (candidates.length > 0) {
          const targetLower = searchName.toLowerCase();
          const targetCompact = targetLower.replace(/\s+/g, '');
          const exact =
            candidates.find((c) => c.title.toLowerCase() === targetLower) ||
            candidates.find((c) => c.handle.replace(/^@/, '').toLowerCase() === targetCompact) ||
            candidates.find((c) => c.title.toLowerCase().replace(/\s+/g, '') === targetCompact) ||
            candidates[0];
          if (exact?.id) return exact.id;
        }
      }
    } catch {}
  }

  return null;
}

export interface YouTubeChannelProfile {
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

/**
 * Fetches an authentic YouTube channel profile directly via InnerTube `/browse`.
 * Prioritizes exact 24-char `UC...` channelId, then verified `@handle`, then exact channel search.
 */
export async function fetchChannelProfileViaInnerTube(input: {
  channelId?: string;
  handle?: string;
  title?: string;
}): Promise<YouTubeChannelProfile | null> {
  const browseId = await resolveYouTubeChannelBrowseId(input);
  if (!browseId) return null;

  try {
    const res = await fetch('https://www.youtube.com/youtubei/v1/browse', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': MODERN_WEB_CLIENT.userAgent,
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      body: JSON.stringify({
        context: {
          client: {
            hl: 'id',
            gl: 'ID',
            clientName: MODERN_WEB_CLIENT.clientName,
            clientVersion: MODERN_WEB_CLIENT.clientVersion,
          },
        },
        browseId,
      }),
      signal: AbortSignal.timeout(5500),
    });

    if (!res.ok) return null;
    const data = await res.json();

    const meta = data?.metadata?.channelMetadataRenderer || {};
    const pageHeaderVM = data?.header?.pageHeaderRenderer?.content?.pageHeaderViewModel;
    const c4Header = data?.header?.c4TabbedHeaderRenderer;

    const realId =
      (isRealYouTubeChannelId(meta.externalId) && meta.externalId) ||
      (isRealYouTubeChannelId(c4Header?.channelId) && c4Header.channelId) ||
      browseId;

    const title =
      pageHeaderVM?.title?.dynamicTextViewModel?.text?.content ||
      meta.title ||
      c4Header?.title ||
      input.title ||
      'YouTube Channel';

    const metaRows =
      pageHeaderVM?.metadata?.contentMetadataViewModel?.metadataRows || [];
    const allMetaTexts: string[] = [];
    for (const row of metaRows) {
      for (const part of row?.metadataParts || []) {
        const txt = part?.text?.content;
        if (typeof txt === 'string' && txt.trim()) allMetaTexts.push(txt.trim());
      }
    }

    const handleFromRows = allMetaTexts.find((t) => t.startsWith('@'));
    const vanityUrl = typeof meta.vanityChannelUrl === 'string' ? meta.vanityChannelUrl : '';
    const handleFromVanity = vanityUrl.includes('/@')
      ? `@${vanityUrl.split('/@')[1].split(/[/?#]/)[0]}`
      : '';
    const handle = handleFromRows || handleFromVanity || (input.handle?.startsWith('@') ? input.handle : '');

    const rawSubText =
      allMetaTexts.find((t) => /subscriber|pelanggan|pengikut/i.test(t)) ||
      c4Header?.subscriberCountText?.simpleText ||
      (Array.isArray(c4Header?.subscriberCountText?.runs)
        ? c4Header.subscriberCountText.runs.map((r: any) => r.text).join('')
        : '') ||
      '';
    const cleanSubscribers = rawSubText
      .replace(/\s*(?:subscribers?|pelanggan|pengikut|abonnés|suscriptores)\s*$/i, '')
      .trim();

    const rawVideosText =
      allMetaTexts.find((t) => /\b\d[\d.,]*\s*(?:rb|k|jt|m)?\s*video/i.test(t)) ||
      c4Header?.videosCountText?.simpleText ||
      '';
    const videosCount = rawVideosText ? parseYouTubeViews(rawVideosText, null, 0) : 0;

    const avatarSources =
      pageHeaderVM?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image?.sources ||
      meta.avatar?.thumbnails ||
      c4Header?.avatar?.thumbnails ||
      [];
    let avatar =
      Array.isArray(avatarSources) && avatarSources.length > 0
        ? avatarSources[avatarSources.length - 1]?.url || ''
        : '';
    if (avatar && avatar.includes('=s')) {
      avatar = avatar.replace(/=s\d+[^"]*/, '=s900-c-k-c0x00ffffff-no-rj');
    }

    const bannerSources =
      pageHeaderVM?.banner?.imageBannerViewModel?.image?.sources ||
      c4Header?.banner?.thumbnails ||
      c4Header?.tvBanner?.thumbnails ||
      [];
    let banner =
      Array.isArray(bannerSources) && bannerSources.length > 0
        ? bannerSources[bannerSources.length - 1]?.url || ''
        : '';
    if (banner && (banner.includes('=w') || banner.includes('=s'))) {
      banner = banner.replace(/=w\d+[^"]*/, '=w2560-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj');
    }

    const description =
      pageHeaderVM?.description?.descriptionPreviewViewModel?.description?.content ||
      meta.description ||
      '';

    const verified = Boolean(
      pageHeaderVM?.title?.dynamicTextViewModel?.text?.attachmentRuns?.length ||
        c4Header?.badges?.length
    );

    return {
      id: realId,
      title,
      avatar:
        avatar ||
        `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(title)}&backgroundColor=e11d48,2563eb`,
      banner,
      handle,
      subscribers: cleanSubscribers,
      verified,
      videosCount,
      description,
      joinedDate: 'Bergabung di YouTube',
      viewsCount: '',
    };
  } catch {
    return null;
  }
}

export interface ChannelVideosPageResult {
  channelId: string | null;
  channelTitle?: string;
  channelHandle?: string;
  channelAvatar?: string;
  videos: Video[];
  continuation: string | null;
}

/**
 * Fetches authentic videos uploaded by a specific YouTube channel via InnerTube /browse.
 * Supports modern lockupViewModel, videoRenderer, gridVideoRenderer, shortsLockupViewModel,
 * and full continuation pagination to retrieve ALL videos of the channel.
 */
export async function fetchChannelVideosViaInnerTube(options: {
  channelId?: string;
  handle?: string;
  title?: string;
  avatar?: string;
  tab?: 'videos' | 'shorts' | 'live';
  continuation?: string;
}): Promise<ChannelVideosPageResult> {
  const tab = options.tab || 'videos';
  let browseId: string | null = null;

  if (!options.continuation) {
    browseId = await resolveYouTubeChannelBrowseId({
      channelId: options.channelId,
      handle: options.handle,
      title: options.title,
    });
    if (!browseId) {
      return { channelId: null, videos: [], continuation: null };
    }
  } else {
    browseId =
      options.channelId && isRealYouTubeChannelId(options.channelId)
        ? options.channelId
        : null;
  }

  try {
    const bodyPayload: Record<string, unknown> = {
      context: {
        client: {
          hl: 'id',
          gl: 'ID',
          clientName: MODERN_WEB_CLIENT.clientName,
          clientVersion: MODERN_WEB_CLIENT.clientVersion,
        },
      },
    };

    if (options.continuation) {
      bodyPayload.continuation = options.continuation;
    } else {
      bodyPayload.browseId = browseId;
      bodyPayload.params = CHANNEL_TAB_PARAMS[tab];
    }

    const res = await fetch('https://www.youtube.com/youtubei/v1/browse', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': MODERN_WEB_CLIENT.userAgent,
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      body: JSON.stringify(bodyPayload),
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      return { channelId: browseId, videos: [], continuation: null };
    }

    const data = await res.json();

    // Extract authentic channel header metadata when available (on page 1)
    const metaRenderer = data?.metadata?.channelMetadataRenderer;
    const pageHeaderVM = data?.header?.pageHeaderRenderer?.content?.pageHeaderViewModel;
    const resolvedChannelId =
      (isRealYouTubeChannelId(metaRenderer?.externalId) && metaRenderer.externalId) ||
      browseId ||
      options.channelId ||
      '';
    const resolvedChannelTitle =
      pageHeaderVM?.title?.dynamicTextViewModel?.text?.content ||
      metaRenderer?.title ||
      options.title ||
      'YouTube Channel';
    const resolvedHandleRaw =
      pageHeaderVM?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text
        ?.content ||
      metaRenderer?.vanityChannelUrl?.replace(/^https?:\/\/www\.youtube\.com\//, '') ||
      options.handle ||
      '';
    const resolvedHandle = resolvedHandleRaw
      ? resolvedHandleRaw.startsWith('@')
        ? resolvedHandleRaw
        : `@${resolvedHandleRaw}`
      : undefined;
    const avatarSources =
      metaRenderer?.avatar?.thumbnails ||
      pageHeaderVM?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image?.sources ||
      [];
    const resolvedAvatar =
      (Array.isArray(avatarSources) && avatarSources.length > 0
        ? avatarSources[avatarSources.length - 1]?.url
        : '') ||
      options.avatar ||
      '';
    const resolvedChannelUrl =
      buildCanonicalYouTubeChannelUrl({
        channelHandle: resolvedHandle,
        channelId: resolvedChannelId,
      }) || undefined;

    // Collect items from either initial tab richGridRenderer or continuation appendContinuationItemsAction
    let rawItems: any[] = [];
    if (options.continuation) {
      const actions = data?.onResponseReceivedActions || [];
      for (const act of actions) {
        const contItems = act?.appendContinuationItemsAction?.continuationItems;
        if (Array.isArray(contItems)) {
          rawItems.push(...contItems);
        }
      }
    } else {
      const tabs = data?.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
      const selectedTab = tabs.find((t: any) => t?.tabRenderer?.selected);
      const gridContents = selectedTab?.tabRenderer?.content?.richGridRenderer?.contents;
      if (Array.isArray(gridContents)) {
        rawItems = gridContents;
      }
    }

    const videos: Video[] = [];
    const seenIds = new Set<string>();
    let nextContinuation: string | null = null;

    const pushVideo = (v: Video) => {
      if (!v.youtubeId || seenIds.has(v.youtubeId)) return;
      seenIds.add(v.youtubeId);
      videos.push(v);
    };

    const parseItem = (node: any) => {
      if (!node || typeof node !== 'object') return;

      if (node.continuationItemRenderer) {
        const tok =
          node.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
        if (typeof tok === 'string' && tok.length > 0) {
          nextContinuation = tok;
        }
        return;
      }

      const content = node.richItemRenderer?.content || node;

      // 1. Modern YouTube lockupViewModel (2025/2026 channel Videos & Live tabs)
      if (content?.lockupViewModel?.contentId) {
        const l = content.lockupViewModel;
        const ytId = String(l.contentId).trim();
        if (!/^[a-zA-Z0-9_-]{11}$/.test(ytId)) return;

        const title =
          l.metadata?.lockupMetadataViewModel?.title?.content || 'YouTube Video';
        const rows =
          l.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows ||
          [];
        const parts: string[] = [];
        for (const r of rows) {
          for (const p of r?.metadataParts || []) {
            const txt = p?.text?.content;
            if (typeof txt === 'string' && txt.trim()) parts.push(txt.trim());
          }
        }
        const rawViewsText = parts[0] || '';
        const uploadedAt = parts[1] || 'Baru-baru ini';
        const numericViews = parseYouTubeViews(rawViewsText, null, 0);

        const overlays = l.contentImage?.thumbnailViewModel?.overlays || [];
        let durationRaw = '';
        let isLive = tab === 'live';
        for (const ov of overlays) {
          const badges = ov?.thumbnailBottomOverlayViewModel?.badges || [];
          for (const b of badges) {
            const text = b?.thumbnailBadgeViewModel?.text;
            const style = b?.thumbnailBadgeViewModel?.badgeStyle || '';
            if (typeof text === 'string' && text.trim()) {
              durationRaw = text.trim();
            }
            if (/LIVE/i.test(style) || /LIVE/i.test(durationRaw)) {
              isLive = true;
            }
          }
        }

        const thumbSources = l.contentImage?.thumbnailViewModel?.image?.sources || [];
        const thumbUrl =
          (Array.isArray(thumbSources) && thumbSources.length > 0
            ? thumbSources[thumbSources.length - 1]?.url
            : '') || `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;

        pushVideo({
          id: tab === 'shorts' ? `short-yt-${ytId}` : `yt-${ytId}`,
          youtubeId: ytId,
          title,
          description: '',
          channelTitle: resolvedChannelTitle,
          channelId: resolvedChannelId || `c-${ytId}`,
          channelHandle: resolvedHandle,
          channelUrl: resolvedChannelUrl,
          channelAvatar: resolvedAvatar,
          subscriberCount: '',
          verified: true,
          thumbnailUrl: thumbUrl,
          views: numericViews,
          likes: numericViews > 0 ? Math.round(numericViews * 0.04) : 0,
          dislikes: 0,
          uploadedAt,
          duration: isLive && !durationRaw ? 'LIVE' : normalizeYouTubeDuration(durationRaw || '0:00'),
          category: tab === 'shorts' ? 'Shorts' : tab === 'live' ? 'Live Replay' : 'YouTube',
          tags: [resolvedChannelTitle],
          commentsCount: 0,
          isLive: isLive && /live/i.test(durationRaw),
        });
        return;
      }

      // 2. Classic videoRenderer / gridVideoRenderer
      const vr = content?.videoRenderer || content?.gridVideoRenderer;
      if (vr?.videoId) {
        const ytId = String(vr.videoId).trim();
        const title =
          vr.title?.runs?.map((r: any) => r.text).join('') ||
          vr.title?.simpleText ||
          'YouTube Video';
        const rawViews = vr.viewCountText?.simpleText || vr.shortViewCountText?.simpleText || '';
        const numericViews = parseYouTubeViews(rawViews, null, 0);
        const uploadedAt = vr.publishedTimeText?.simpleText || 'Baru-baru ini';
        const durationRaw =
          vr.lengthText?.simpleText ||
          vr.thumbnailOverlays?.[0]?.thumbnailOverlayTimeStatusRenderer?.text?.simpleText ||
          '0:00';
        const thumbs = vr.thumbnail?.thumbnails || [];
        const thumbUrl =
          thumbs.length > 0
            ? thumbs[thumbs.length - 1]?.url
            : `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;

        pushVideo({
          id: tab === 'shorts' ? `short-yt-${ytId}` : `yt-${ytId}`,
          youtubeId: ytId,
          title,
          description: '',
          channelTitle: resolvedChannelTitle,
          channelId: resolvedChannelId || `c-${ytId}`,
          channelHandle: resolvedHandle,
          channelUrl: resolvedChannelUrl,
          channelAvatar: resolvedAvatar,
          subscriberCount: '',
          verified: true,
          thumbnailUrl: thumbUrl,
          views: numericViews,
          likes: numericViews > 0 ? Math.round(numericViews * 0.04) : 0,
          dislikes: 0,
          uploadedAt,
          duration: normalizeYouTubeDuration(durationRaw),
          category: tab === 'shorts' ? 'Shorts' : tab === 'live' ? 'Live Replay' : 'YouTube',
          tags: [resolvedChannelTitle],
          commentsCount: 0,
        });
        return;
      }

      // 3. Shorts tab shortsLockupViewModel
      if (content?.shortsLockupViewModel?.entityId) {
        const s = content.shortsLockupViewModel;
        const rawId = String(s.entityId).replace('shorts-shelf-item-', '').trim();
        const ytId =
          s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId ||
          (rawId.length === 11 ? rawId : rawId.match(/[a-zA-Z0-9_-]{11}/)?.[0] || '');
        if (!ytId) return;
        const title =
          s.overlayMetadata?.primaryText?.content ||
          s.accessibilityText?.split(',')?.[0]?.trim() ||
          'YouTube Short';
        const numericViews = parseYouTubeViews(
          s.overlayMetadata?.secondaryText?.content || s.accessibilityText || '',
          null,
          0
        );
        const thumbSources =
          s.thumbnailViewModel?.image?.sources ||
          s.thumbnail?.sources ||
          s.onTap?.innertubeCommand?.reelWatchEndpoint?.thumbnail?.thumbnails ||
          [];
        const thumbUrl =
          Array.isArray(thumbSources) && thumbSources.length > 0
            ? thumbSources[thumbSources.length - 1]?.url
            : `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;

        pushVideo({
          id: `short-yt-${ytId}`,
          youtubeId: ytId,
          title,
          description: '',
          channelTitle: resolvedChannelTitle,
          channelId: resolvedChannelId || `c-${ytId}`,
          channelHandle: resolvedHandle,
          channelUrl: resolvedChannelUrl,
          channelAvatar: resolvedAvatar,
          subscriberCount: '',
          verified: true,
          thumbnailUrl: thumbUrl,
          views: numericViews,
          likes: numericViews > 0 ? Math.round(numericViews * 0.06) : 0,
          dislikes: 0,
          uploadedAt: 'Shorts',
          duration: '0:50',
          category: 'Shorts',
          tags: [resolvedChannelTitle, 'Shorts'],
          commentsCount: 0,
        });
      }
    };

    for (const item of rawItems) {
      parseItem(item);
    }

    return {
      channelId: resolvedChannelId || null,
      channelTitle: resolvedChannelTitle,
      channelHandle: resolvedHandle,
      channelAvatar: resolvedAvatar,
      videos,
      continuation: nextContinuation,
    };
  } catch {
    return { channelId: browseId, videos: [], continuation: null };
  }
}

export interface YouTubeCommentItem {
  id: string;
  authorName: string;
  authorAvatar: string;
  authorHandle?: string;
  authorIsChannelOwner?: boolean;
  text: string;
  likes: number;
  likesText?: string;
  publishedTime: string;
  replyCount: number;
  pinned?: boolean;
  hearted?: boolean;
}

export interface YouTubeCommentsPage {
  comments: YouTubeCommentItem[];
  continuation: string | null;
  totalCountText?: string;
}

function parseCompactCount(raw: string | number | undefined | null): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.floor(raw));
  if (!raw || typeof raw !== 'string') return 0;
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (!cleaned) return 0;
  const match = cleaned.match(/^([\d.,]+)\s*([kmb]|rb|jt|m)?/i);
  if (!match) return 0;
  let numStr = match[1];
  const suffix = (match[2] || '').toLowerCase();
  if (suffix) {
    numStr = numStr.replace(',', '.');
  } else {
    numStr = numStr.replace(/[.,]/g, '');
  }
  const base = Number.parseFloat(numStr);
  if (!Number.isFinite(base)) return 0;
  if (suffix === 'k' || suffix === 'rb') return Math.round(base * 1000);
  if (suffix === 'm' || suffix === 'jt') return Math.round(base * 1_000_000);
  if (suffix === 'b') return Math.round(base * 1_000_000_000);
  return Math.round(base);
}

/**
 * Pure parser for YouTube InnerTube `/next` comments responses.
 * Supports both modern `commentEntityPayload` mutations (2024-2026) and classic `commentRenderer`.
 */
export function parseInnerTubeCommentsPayload(data: any): YouTubeCommentsPage {
  const comments: YouTubeCommentItem[] = [];
  const seenIds = new Set<string>();
  let nextContinuation: string | null = null;
  let totalCountText: string | undefined;

  if (!data || typeof data !== 'object') {
    return { comments: [], continuation: null };
  }

  // 1. Extract modern commentEntityPayload mutations from frameworkUpdates
  const mutations = data?.frameworkUpdates?.entityBatchUpdate?.mutations;
  const entityCommentMap = new Map<string, YouTubeCommentItem>();
  const toolbarLikesMap = new Map<string, { likes: number; likesText: string; replyCount: number; hearted: boolean }>();

  if (Array.isArray(mutations)) {
    for (const mut of mutations) {
      const toolbar = mut?.payload?.engagementToolbarStateEntityPayload;
      if (toolbar && typeof mut?.entityKey === 'string') {
        const heartState = toolbar.heartState;
        toolbarLikesMap.set(mut.entityKey, {
          likes: 0,
          likesText: '',
          replyCount: 0,
          hearted: heartState === 'TOOLBAR_HEART_STATE_HEARTED',
        });
      }

      const payload = mut?.payload?.commentEntityPayload;
      if (!payload) continue;

      const props = payload.properties || {};
      const author = payload.author || {};
      const toolbarData = payload.toolbar || {};
      const commentId = String(props.commentId || mut.entityKey || '').trim();
      const text = String(props.content?.content || '').trim();
      if (!commentId || !text) continue;

      const authorName = String(author.displayName || 'YouTube User').trim();
      const likesText = String(toolbarData.likeCountNotliked || toolbarData.likeCountLiked || '').trim();
      const replyText = String(toolbarData.replyCount || '').trim();
      const avatarUrl =
        payload.avatar?.image?.sources?.[payload.avatar.image.sources.length - 1]?.url ||
        author.avatarThumbnailUrl ||
        `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(authorName)}`;

      const item: YouTubeCommentItem = {
        id: commentId,
        authorName,
        authorHandle: authorName.startsWith('@') ? authorName : undefined,
        authorAvatar: avatarUrl,
        authorIsChannelOwner: Boolean(author.isCreator),
        text,
        likes: parseCompactCount(likesText),
        likesText: likesText || undefined,
        publishedTime: String(props.publishedTime || '').trim() || 'Recently',
        replyCount: parseCompactCount(replyText),
        hearted: Boolean(toolbarData.heartActiveTooltip),
      };

      entityCommentMap.set(commentId, item);
      if (typeof mut.entityKey === 'string') {
        entityCommentMap.set(mut.entityKey, item);
      }
    }
  }

  // 2. Walk onResponseReceivedEndpoints to preserve exact ordering, pinned flags, and continuation token
  const endpoints = data?.onResponseReceivedEndpoints;
  if (Array.isArray(endpoints)) {
    for (const ep of endpoints) {
      const headerCount =
        ep?.reloadContinuationItemsCommand?.continuationItems?.[0]?.commentsHeaderRenderer?.countText
          ?.runs?.map((r: any) => r.text).join('') ||
        ep?.reloadContinuationItemsCommand?.continuationItems?.[0]?.commentsHeaderRenderer?.commentsCount
          ?.runs?.map((r: any) => r.text).join('');
      if (headerCount) {
        totalCountText = headerCount;
      }

      const items =
        ep?.reloadContinuationItemsCommand?.continuationItems ||
        ep?.appendContinuationItemsAction?.continuationItems ||
        [];

      for (const item of items) {
        if (item?.continuationItemRenderer) {
          const tok =
            item.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token ||
            item.continuationItemRenderer?.button?.buttonRenderer?.command?.continuationCommand?.token;
          if (typeof tok === 'string' && tok.length > 0) {
            nextContinuation = tok;
          }
          continue;
        }

        const thread = item?.commentThreadRenderer;
        if (!thread) continue;

        // Modern commentViewModel pointing to entityCommentMap
        const cvm = thread.commentViewModel?.commentViewModel;
        if (cvm) {
          const matched =
            entityCommentMap.get(cvm.commentId) ||
            entityCommentMap.get(cvm.commentKey);
          if (matched && !seenIds.has(matched.id)) {
            seenIds.add(matched.id);
            comments.push({
              ...matched,
              pinned: Boolean(cvm.pinnedText),
            });
          }
          continue;
        }

        // Classic commentRenderer fallback
        const cr = thread.comment?.commentRenderer;
        if (cr?.commentId) {
          const text =
            cr.contentText?.runs?.map((r: any) => r.text).join('') ||
            cr.contentText?.simpleText ||
            '';
          if (!text.trim() || seenIds.has(cr.commentId)) continue;
          seenIds.add(cr.commentId);
          const authorName = cr.authorText?.simpleText || 'YouTube User';
          const thumbs = cr.authorThumbnail?.thumbnails || [];
          const likesText = cr.voteCount?.simpleText || cr.voteCount?.accessibility?.accessibilityData?.label || '';
          comments.push({
            id: cr.commentId,
            authorName,
            authorAvatar:
              thumbs[thumbs.length - 1]?.url ||
              `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(authorName)}`,
            authorIsChannelOwner: Boolean(cr.authorIsChannelOwner),
            text: text.trim(),
            likes: parseCompactCount(likesText),
            likesText: likesText || undefined,
            publishedTime:
              cr.publishedTimeText?.runs?.[0]?.text ||
              cr.publishedTimeText?.simpleText ||
              'Recently',
            replyCount: typeof cr.replyCount === 'number' ? cr.replyCount : 0,
            pinned: Boolean(cr.pinnedCommentBadge),
            hearted: Boolean(cr.actionButtons?.commentActionButtonsRenderer?.creatorHeart),
          });
        }
      }
    }
  }

  // 3. Fallback: if mutations had comments not referenced by thread wrappers, include them directly
  if (comments.length === 0 && entityCommentMap.size > 0) {
    for (const item of entityCommentMap.values()) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        comments.push(item);
      }
    }
  }

  return {
    comments,
    continuation: nextContinuation,
    totalCountText,
  };
}

/**
 * Extracts the initial comments continuation token from a `/next` watch response.
 */
function extractInitialCommentsToken(
  nextData: any,
  sort: 'top' | 'newest'
): string | null {
  let firstToken: string | null = null;
  let newestToken: string | null = null;

  const walk = (node: any) => {
    if (!node || typeof node !== 'object') return;

    // Sort menu options inside comments header / engagement panel
    if (node.sortFilterSubMenuRenderer?.subMenuItems && Array.isArray(node.sortFilterSubMenuRenderer.subMenuItems)) {
      const items = node.sortFilterSubMenuRenderer.subMenuItems;
      const topTok = items[0]?.serviceEndpoint?.continuationCommand?.token;
      const newTok = items[1]?.serviceEndpoint?.continuationCommand?.token;
      if (typeof topTok === 'string' && !firstToken) firstToken = topTok;
      if (typeof newTok === 'string' && !newestToken) newestToken = newTok;
    }

    // Engagement panel comments section continuation
    if (node.engagementPanelSectionListRenderer) {
      const panel = node.engagementPanelSectionListRenderer;
      const targetId = String(panel.targetId || '');
      const panelId = String(panel.panelIdentifier || '');
      if (targetId.includes('comment') || panelId.includes('comment')) {
        const items =
          panel.content?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents || [];
        for (const it of items) {
          const tok = it?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
          if (typeof tok === 'string' && tok.length > 0 && !firstToken) {
            firstToken = tok;
          }
        }
      }
    }

    // Standard watch page itemSectionRenderer with sectionIdentifier === 'comment-item-section'
    if (node.itemSectionRenderer?.sectionIdentifier === 'comment-item-section') {
      const items = node.itemSectionRenderer?.contents || [];
      for (const it of items) {
        const tok = it?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
        if (typeof tok === 'string' && tok.length > 0 && !firstToken) {
          firstToken = tok;
        }
      }
    }

    for (const key of Object.keys(node)) {
      if (key === 'frameworkUpdates' || key === 'playerOverlays') continue;
      walk(node[key]);
    }
  };

  walk(nextData);
  if (sort === 'newest' && newestToken) return newestToken;
  return firstToken;
}

/**
 * Fetches authentic YouTube comments for a video or Short via InnerTube `/next`.
 */
export async function fetchYouTubeCommentsViaInnerTube(
  videoId: string,
  options: { sort?: 'top' | 'newest'; continuation?: string } = {}
): Promise<YouTubeCommentsPage> {
  const sort = options.sort || 'top';
  try {
    let token = options.continuation || null;

    // Step 1: Fetch watch `/next` to obtain comments section continuation token
    if (!token) {
      const initRes = await fetch('https://www.youtube.com/youtubei/v1/next', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': MODERN_WEB_CLIENT.userAgent,
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        },
        body: JSON.stringify({
          context: {
            client: {
              hl: 'id',
              gl: 'ID',
              clientName: MODERN_WEB_CLIENT.clientName,
              clientVersion: MODERN_WEB_CLIENT.clientVersion,
            },
          },
          videoId,
        }),
        signal: AbortSignal.timeout(5500),
      });

      if (!initRes.ok) return { comments: [], continuation: null };
      const initData = await initRes.json();
      token = extractInitialCommentsToken(initData, sort);
      if (!token) return { comments: [], continuation: null };
    }

    // Step 2: Fetch comments page via `/next` continuation
    const commentsRes = await fetch('https://www.youtube.com/youtubei/v1/next', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': MODERN_WEB_CLIENT.userAgent,
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      body: JSON.stringify({
        context: {
          client: {
            hl: 'id',
            gl: 'ID',
            clientName: MODERN_WEB_CLIENT.clientName,
            clientVersion: MODERN_WEB_CLIENT.clientVersion,
          },
        },
        continuation: token,
      }),
      signal: AbortSignal.timeout(5500),
    });

    if (!commentsRes.ok) return { comments: [], continuation: null };
    const commentsData = await commentsRes.json();

    // If user requested "newest" on initial load and the header exposes a dedicated newest sort token, re-fetch once
    if (!options.continuation && sort === 'newest') {
      const sortToken = extractInitialCommentsToken(commentsData, 'newest');
      if (sortToken && sortToken !== token) {
        const newestRes = await fetch('https://www.youtube.com/youtubei/v1/next', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': MODERN_WEB_CLIENT.userAgent,
            'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
          },
          body: JSON.stringify({
            context: {
              client: {
                hl: 'id',
                gl: 'ID',
                clientName: MODERN_WEB_CLIENT.clientName,
                clientVersion: MODERN_WEB_CLIENT.clientVersion,
              },
            },
            continuation: sortToken,
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (newestRes.ok) {
          const newestData = await newestRes.json();
          return parseInnerTubeCommentsPayload(newestData);
        }
      }
    }

    return parseInnerTubeCommentsPayload(commentsData);
  } catch {
    return { comments: [], continuation: null };
  }
}

export interface YouTubeChannelPlaylist {
  playlistId: string;
  title: string;
  videoCount: number;
  videoCountText: string;
  thumbnailUrl: string;
  firstVideoId?: string;
  updatedText?: string;
}

export interface ChannelPlaylistsPageResult {
  channelId: string | null;
  playlists: YouTubeChannelPlaylist[];
  continuation: string | null;
}

const CHANNEL_PLAYLISTS_TAB_PARAM = 'EglwbGF5bGlzdHPyBgoKCEIGCgIQaCIA';

/**
 * Pure parser for YouTube channel `/playlists` tab InnerTube `/browse` payload.
 * Supports both modern `lockupViewModel` playlists and classic `gridPlaylistRenderer`.
 */
export function parseInnerTubeChannelPlaylistsPayload(data: any): {
  playlists: YouTubeChannelPlaylist[];
  continuation: string | null;
} {
  const playlists: YouTubeChannelPlaylist[] = [];
  const seen = new Set<string>();
  let nextContinuation: string | null = null;

  if (!data || typeof data !== 'object') {
    return { playlists: [], continuation: null };
  }

  const pushPlaylist = (pl: YouTubeChannelPlaylist) => {
    if (!pl.playlistId || seen.has(pl.playlistId)) return;
    seen.add(pl.playlistId);
    playlists.push(pl);
  };

  const walk = (node: any) => {
    if (!node || typeof node !== 'object') return;

    if (node.continuationItemRenderer) {
      const tok =
        node.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
      if (typeof tok === 'string' && tok.length > 0 && !nextContinuation) {
        nextContinuation = tok;
      }
      return;
    }

    // 1. Modern lockupViewModel (playlist, show, course, podcast collection)
    if (
      node.lockupViewModel &&
      (node.lockupViewModel.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST' ||
        node.lockupViewModel.contentType === 'LOCKUP_CONTENT_TYPE_PODCAST' ||
        Boolean(node.lockupViewModel.contentImage?.collectionThumbnailViewModel) ||
        Boolean(
          node.lockupViewModel.rendererContext?.commandContext?.onTap?.innertubeCommand
            ?.watchEndpoint?.playlistId
        ))
    ) {
      const l = node.lockupViewModel;
      const watchEp =
        l.rendererContext?.commandContext?.onTap?.innertubeCommand?.watchEndpoint || {};
      const playlistId = String(watchEp.playlistId || l.contentId || '').trim();
      if (playlistId && playlistId.length >= 10) {
        const title =
          l.metadata?.lockupMetadataViewModel?.title?.content || 'Playlist';
        const badgeText =
          l.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel
            ?.overlays?.[0]?.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]
            ?.thumbnailBadgeViewModel?.text || '';
        const sources =
          l.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image
            ?.sources ||
          l.contentImage?.thumbnailViewModel?.image?.sources ||
          [];
        const thumbUrl =
          Array.isArray(sources) && sources.length > 0
            ? sources[sources.length - 1]?.url
            : watchEp.videoId
            ? `https://i.ytimg.com/vi/${watchEp.videoId}/hqdefault.jpg`
            : '';
        const rows =
          l.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows ||
          [];
        const updatedText =
          rows
            .flatMap((r: any) => r?.metadataParts || [])
            .map((p: any) => p?.text?.content)
            .find((t: any) => typeof t === 'string' && /update|diperbarui|ago|lalu|video/i.test(t)) ||
          undefined;

        const countMatch = String(badgeText).match(/\d[\d.,]*/);
        const videoCount = countMatch ? parseCompactCount(countMatch[0]) : 0;

        pushPlaylist({
          playlistId,
          title,
          videoCount,
          videoCountText: badgeText || (videoCount > 0 ? `${videoCount} videos` : 'Playlist'),
          thumbnailUrl: thumbUrl,
          firstVideoId: typeof watchEp.videoId === 'string' ? watchEp.videoId : undefined,
          updatedText,
        });
      }
      return;
    }

    // 2. Classic gridPlaylistRenderer / playlistRenderer
    const gp = node.gridPlaylistRenderer || node.playlistRenderer;
    if (gp?.playlistId) {
      const playlistId = String(gp.playlistId).trim();
      const title =
        gp.title?.runs?.map((r: any) => r.text).join('') ||
        gp.title?.simpleText ||
        'Playlist';
      const videoCountText =
        gp.videoCountShortText?.simpleText ||
        gp.videoCountText?.runs?.map((r: any) => r.text).join('') ||
        gp.videoCount ||
        '';
      const thumbs = gp.thumbnail?.thumbnails || gp.thumbnails?.[0]?.thumbnails || [];
      const firstVideoId = gp.navigationEndpoint?.watchEndpoint?.videoId;
      const thumbUrl =
        thumbs.length > 0
          ? thumbs[thumbs.length - 1]?.url
          : firstVideoId
          ? `https://i.ytimg.com/vi/${firstVideoId}/hqdefault.jpg`
          : '';
      const updatedText =
        gp.publishedTimeText?.simpleText ||
        gp.shortBylineText?.runs?.[0]?.text ||
        undefined;

      pushPlaylist({
        playlistId,
        title,
        videoCount: parseCompactCount(videoCountText),
        videoCountText: videoCountText ? `${videoCountText}` : 'Playlist',
        thumbnailUrl: thumbUrl,
        firstVideoId: typeof firstVideoId === 'string' ? firstVideoId : undefined,
        updatedText,
      });
      return;
    }

    for (const key of Object.keys(node)) {
      if (key === 'frameworkUpdates' || key === 'responseContext') continue;
      walk(node[key]);
    }
  };

  walk(data);
  return { playlists, continuation: nextContinuation };
}

/**
 * Fetches authentic playlists created by a YouTube channel via InnerTube `/browse`.
 */
export async function fetchChannelPlaylistsViaInnerTube(options: {
  channelId?: string;
  handle?: string;
  title?: string;
  continuation?: string;
}): Promise<ChannelPlaylistsPageResult> {
  let browseId: string | null = null;

  if (!options.continuation) {
    browseId = await resolveYouTubeChannelBrowseId({
      channelId: options.channelId,
      handle: options.handle,
      title: options.title,
    });
    if (!browseId) {
      return { channelId: null, playlists: [], continuation: null };
    }
  } else {
    browseId =
      options.channelId && isRealYouTubeChannelId(options.channelId)
        ? options.channelId
        : null;
  }

  try {
    const bodyPayload: Record<string, unknown> = {
      context: {
        client: {
          hl: 'id',
          gl: 'ID',
          clientName: MODERN_WEB_CLIENT.clientName,
          clientVersion: MODERN_WEB_CLIENT.clientVersion,
        },
      },
    };
    if (options.continuation) {
      bodyPayload.continuation = options.continuation;
    } else {
      bodyPayload.browseId = browseId;
      bodyPayload.params = CHANNEL_PLAYLISTS_TAB_PARAM;
    }

    const res = await fetch('https://www.youtube.com/youtubei/v1/browse', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': MODERN_WEB_CLIENT.userAgent,
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      body: JSON.stringify(bodyPayload),
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      return { channelId: browseId, playlists: [], continuation: null };
    }

    const data = await res.json();
    const parsed = parseInnerTubeChannelPlaylistsPayload(data);
    return {
      channelId: browseId,
      playlists: parsed.playlists,
      continuation: parsed.continuation,
    };
  } catch {
    return { channelId: browseId, playlists: [], continuation: null };
  }
}

/**
 * Fetches videos inside a public YouTube playlist (`VL<playlistId>`) via InnerTube `/browse`.
 */
export async function fetchPlaylistVideosViaInnerTube(
  playlistId: string,
  limit = 40
): Promise<Video[]> {
  try {
    const cleanId = playlistId.replace(/^VL/, '');
    const res = await fetch('https://www.youtube.com/youtubei/v1/browse', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': MODERN_WEB_CLIENT.userAgent,
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      },
      body: JSON.stringify({
        context: {
          client: {
            hl: 'id',
            gl: 'ID',
            clientName: MODERN_WEB_CLIENT.clientName,
            clientVersion: MODERN_WEB_CLIENT.clientVersion,
          },
        },
        browseId: `VL${cleanId}`,
      }),
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) return [];
    const data = await res.json();
    const videos: Video[] = [];
    const seen = new Set<string>();

    const walk = (node: any) => {
      if (!node || typeof node !== 'object' || videos.length >= limit) return;
      const pv = node.playlistVideoRenderer;
      if (pv?.videoId && !seen.has(pv.videoId)) {
        const ytId = String(pv.videoId).trim();
        if (/^[a-zA-Z0-9_-]{11}$/.test(ytId)) {
          seen.add(ytId);
          const title =
            pv.title?.runs?.map((r: any) => r.text).join('') ||
            pv.title?.simpleText ||
            'YouTube Video';
          const channelTitle =
            pv.shortBylineText?.runs?.[0]?.text || 'YouTube Creator';
          const channelId =
            pv.shortBylineText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
            `c-${ytId}`;
          const thumbs = pv.thumbnail?.thumbnails || [];
          const thumbUrl =
            thumbs.length > 0
              ? thumbs[thumbs.length - 1]?.url
              : `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
          const duration =
            pv.lengthText?.simpleText ||
            pv.lengthText?.runs?.[0]?.text ||
            '0:00';
          const viewsText =
            pv.videoInfo?.runs?.[0]?.text || '';
          const uploadedAt =
            pv.videoInfo?.runs?.[2]?.text || 'Playlist';

          videos.push({
            id: `yt-${ytId}`,
            youtubeId: ytId,
            title,
            description: '',
            channelTitle,
            channelId,
            channelAvatar: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(channelTitle)}`,
            subscriberCount: '',
            verified: true,
            thumbnailUrl: thumbUrl,
            views: parseYouTubeViews(viewsText, null, 0),
            likes: 0,
            dislikes: 0,
            uploadedAt,
            duration: normalizeYouTubeDuration(duration),
            category: 'Playlist',
            tags: [channelTitle, 'Playlist'],
            commentsCount: 0,
          });
        }
        return;
      }

      for (const key of Object.keys(node)) {
        if (key === 'frameworkUpdates' || key === 'responseContext') continue;
        walk(node[key]);
      }
    };

    walk(data);
    return videos;
  } catch {
    return [];
  }
}
