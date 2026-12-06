import type { Video } from '@/types';

export interface LocalRecommendationInput {
  candidateVideos: Video[];
  savedVideosMap: Record<string, Video>;
  historyVideoIds: string[];
  likedVideoIds: string[];
  watchLaterIds: string[];
  subscribedChannelIds: string[];
  searchHistory: string[];
  limit?: number;
}

export interface LocalRecommendationResult {
  videos: Video[];
  reasons: Record<string, string>;
  topTopics: string[];
  hasSignals: boolean;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'have', 'official', 'video',
  'youtube', 'music', 'live', 'yang', 'dan', 'dari', 'untuk', 'dengan', 'ini', 'itu', 'pada',
  'terbaru', 'viral', '2024', '2025', '2026', 'full', 'part', 'episode',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

export function computeLocalRecommendations(input: LocalRecommendationInput): LocalRecommendationResult {
  const {
    candidateVideos,
    savedVideosMap,
    historyVideoIds,
    likedVideoIds,
    watchLaterIds,
    subscribedChannelIds,
    searchHistory,
    limit = 12,
  } = input;

  const channelScores = new Map<string, number>();
  const categoryScores = new Map<string, number>();
  const keywordScores = new Map<string, number>();

  const bump = (map: Map<string, number>, key: string | undefined, weight: number) => {
    if (!key) return;
    const normalized = key.trim().toLowerCase();
    if (!normalized) return;
    map.set(normalized, (map.get(normalized) || 0) + weight);
  };

  // Resolve video metadata from local pool + savedVideosMap
  const byId = new Map<string, Video>();
  for (const v of candidateVideos) {
    if (v?.id) byId.set(v.id, v);
  }
  for (const [id, v] of Object.entries(savedVideosMap || {})) {
    if (v) byId.set(id, v);
  }

  // 1. Subscribed channels carry strong explicit affinity
  const subscribedSet = new Set(subscribedChannelIds.map((id) => id.toLowerCase()));
  for (const chId of subscribedChannelIds) {
    bump(channelScores, chId, 6);
  }

  // 2. Liked videos carry high positive weight
  for (const vidId of likedVideoIds.slice(0, 40)) {
    const v = byId.get(vidId);
    if (!v) continue;
    bump(channelScores, v.channelId, 5);
    bump(channelScores, v.channelTitle, 5);
    bump(categoryScores, v.category, 4);
    for (const tag of v.tags || []) bump(keywordScores, tag, 2.5);
    for (const tok of tokenize(v.title)) bump(keywordScores, tok, 1.5);
  }

  // 3. Watch Later reflects active viewing intent
  for (const vidId of watchLaterIds.slice(0, 30)) {
    const v = byId.get(vidId);
    if (!v) continue;
    bump(channelScores, v.channelId, 3.5);
    bump(channelScores, v.channelTitle, 3.5);
    bump(categoryScores, v.category, 3);
    for (const tag of v.tags || []) bump(keywordScores, tag, 1.8);
    for (const tok of tokenize(v.title)) bump(keywordScores, tok, 1);
  }

  // 4. Watch history (recency-decayed)
  historyVideoIds.slice(0, 40).forEach((vidId, idx) => {
    const v = byId.get(vidId);
    if (!v) return;
    const recencyWeight = Math.max(0.4, 1 - idx * 0.02);
    bump(channelScores, v.channelId, 3 * recencyWeight);
    bump(channelScores, v.channelTitle, 3 * recencyWeight);
    bump(categoryScores, v.category, 2.5 * recencyWeight);
    for (const tag of v.tags || []) bump(keywordScores, tag, 1.2 * recencyWeight);
    for (const tok of tokenize(v.title)) bump(keywordScores, tok, 0.8 * recencyWeight);
  });

  // 5. Recent search keywords
  searchHistory.slice(0, 15).forEach((q, idx) => {
    const recencyWeight = Math.max(0.5, 1 - idx * 0.05);
    for (const tok of tokenize(q)) {
      bump(keywordScores, tok, 3.2 * recencyWeight);
    }
  });

  const hasSignals =
    channelScores.size > 0 || categoryScores.size > 0 || keywordScores.size > 0;

  if (!hasSignals || candidateVideos.length === 0) {
    return { videos: [], reasons: {}, topTopics: [], hasSignals: false };
  }

  // Filter out the most recently watched 5 videos so "For You" surfaces fresh items
  const veryRecentHistory = new Set(historyVideoIds.slice(0, 5));
  const seenYoutubeIds = new Set<string>();
  const scored: { video: Video; score: number; reason: string }[] = [];

  for (const video of candidateVideos) {
    if (!video || !video.id) continue;
    if (veryRecentHistory.has(video.id)) continue;
    const ytKey = (video.youtubeId || video.id).toLowerCase();
    if (seenYoutubeIds.has(ytKey)) continue;
    seenYoutubeIds.add(ytKey);

    let score = 0;
    let bestSignalWeight = 0;
    let bestReason = 'Matches your interests';

    const chIdKey = (video.channelId || '').toLowerCase();
    const chTitleKey = (video.channelTitle || '').toLowerCase();
    const catKey = (video.category || '').toLowerCase();

    if (subscribedSet.has(chIdKey) || subscribedSet.has(chTitleKey)) {
      score += 12;
      if (12 > bestSignalWeight) {
        bestSignalWeight = 12;
        bestReason = `From ${video.channelTitle}`;
      }
    }

    const chAffinity = Math.max(
      channelScores.get(chIdKey) || 0,
      channelScores.get(chTitleKey) || 0
    );
    if (chAffinity > 0) {
      const w = Math.min(18, chAffinity * 1.4);
      score += w;
      if (w > bestSignalWeight) {
        bestSignalWeight = w;
        bestReason = `Because you watch ${video.channelTitle}`;
      }
    }

    const catAffinity = categoryScores.get(catKey) || 0;
    if (catAffinity > 0) {
      const w = Math.min(12, catAffinity * 1.1);
      score += w;
      if (w > bestSignalWeight) {
        bestSignalWeight = w;
        bestReason = `Popular in ${video.category}`;
      }
    }

    const titleTokens = new Set([
      ...tokenize(video.title),
      ...(video.tags || []).flatMap((t) => tokenize(t)),
    ]);
    let kwScore = 0;
    let matchedKeyword = '';
    for (const tok of titleTokens) {
      const kwWeight = keywordScores.get(tok);
      if (kwWeight && kwWeight > 0) {
        kwScore += kwWeight;
        if (!matchedKeyword) matchedKeyword = tok;
      }
    }
    if (kwScore > 0) {
      const capped = Math.min(16, kwScore * 0.9);
      score += capped;
      if (capped > bestSignalWeight && matchedKeyword) {
        bestSignalWeight = capped;
        bestReason = `Related to "${matchedKeyword}"`;
      }
    }

    if (score > 0) {
      scored.push({ video, score, reason: bestReason });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const selected = scored.slice(0, limit);
  const reasons: Record<string, string> = {};
  for (const item of selected) {
    reasons[item.video.id] = item.reason;
  }

  const topTopics = Array.from(categoryScores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k]) => k.charAt(0).toUpperCase() + k.slice(1));

  return {
    videos: selected.map((s) => s.video),
    reasons,
    topTopics,
    hasSignals: true,
  };
}
