import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_PERSONALIZATION_SETTINGS,
  DEFAULT_PLAYBACK_PREFERENCES,
  normalizePersonalizationSettings,
  normalizePlaybackPreferences,
} from '@/lib/preferences';
import { computeLocalRecommendations } from '@/lib/recommendations';
import {
  parseDurationToSeconds,
  sortAndFilterVideos,
  computeSmartCollections,
  detectDuplicates,
  deduplicateListByYoutubeId,
} from '@/lib/library';
import { createBackupPayload, validateAndParseBackup } from '@/lib/backup';
import {
  matchShortcutAction,
  stepPlaybackRate,
  isEditableElement,
} from '@/lib/shortcuts';
import { SponsorBlockService, DEFAULT_SPONSORBLOCK_SETTINGS } from '@/lib/sponsorblock';
import { DeArrowService, extractCleanYouTubeId } from '@/lib/dearrow';
import { formatCompactViews } from '@/lib/youtube-views';
import { BoundedTTLCache } from '@/lib/lru-cache';
import {
  parseValidYouTubeVideoId,
  parseValidYouTubePlaylistId,
  sanitizeSearchQuery,
  parseBoundedInt,
  buildSafeYouTubeChannelUrl,
  isSafeHttpUrl,
  SlidingWindowRateLimiter,
} from '@/lib/api-security';
import {
  extractVideoChapters,
  parseTimestampToSeconds,
  formatChapterTimestamp,
} from '@/lib/chapters';
import {
  encryptBackupPayload,
  decryptBackupPayload,
  isEncryptedBackupPayload,
} from '@/lib/crypto-backup';
import {
  createVideoNote,
  exportNotesToMarkdown,
  formatNoteTimestamp,
  sortVideoNotes,
} from '@/lib/video-notes';
import {
  computeSleepTimerEnd,
  extendSleepTimerEnd,
  formatRemainingTime,
  isSleepTimerExpired,
} from '@/lib/sleep-timer';
import {
  extractLiveChatContinuationFromNext,
  formatOffsetMs,
  getVisibleReplayMessages,
  mergeLiveChatMessages,
  parseLiveChatReplayPayload,
} from '@/lib/live-chat';
import {
  EMPTY_AB_LOOP,
  formatLoopRange,
  isValidABLoop,
  normalizeABLoop,
  shouldLoopBackToA,
} from '@/lib/ab-loop';
import {
  computeLocalWatchInsights,
  formatWatchHours,
  formatWatchHoursEn,
} from '@/lib/watch-stats';
import {
  DEFAULT_CONTENT_FILTER_SETTINGS,
  filterBlockedVideos,
  normalizeContentFilterSettings,
  shouldHideVideo,
} from '@/lib/content-filter';
import {
  encodeYouTubeSearchSp,
  parseInnerTubeCommentsPayload,
  parseInnerTubeChannelPlaylistsPayload,
} from '@/lib/youtube-innertube';
import { parseUrlState, buildAppUrl } from '@/lib/url-state';
import {
  MAX_QUEUE_LENGTH,
  enqueueVideo,
  enqueuePlayNext,
  removeFromQueue,
  moveQueueItem,
  popNextFromQueue,
} from '@/lib/queue';
import {
  parseCsvRow,
  parseExternalSubscriptions,
} from '@/lib/subscription-import';
import {
  extractChannelIdentityFromUrl,
  buildCanonicalYouTubeChannelUrl,
  resolveAuthenticVideoOwner,
  isPlaceholderChannelTitle,
} from '@/lib/youtube-owner';
import {
  formatShortTime,
  computeSeekSeconds,
  parseYouTubeIframeMessage,
} from '@/lib/shorts-player';
import {
  TRANSLATIONS,
  translate,
  normalizeLocale,
} from '@/lib/i18n';
import {
  parseTimedTextJson3,
  parseTimedTextXml,
  searchTranscriptCues,
  formatCueTimestamp,
} from '@/lib/transcript';
import {
  generatePairingPin,
  buildCompactSyncBackup,
  packEncryptedSyncToken,
  unpackEncryptedSyncToken,
  isDeviceSyncToken,
} from '@/lib/device-sync';
import { generateQrMatrix, buildQrSvgPath } from '@/lib/qr-svg';
import type { Video } from '@/types';

function makeVideo(overrides: Partial<Video> = {}): Video {
  const id = overrides.id || 'yt-abc12345678';
  const youtubeId = overrides.youtubeId || id.replace(/^yt-/, '');
  return {
    id,
    youtubeId,
    title: 'Sample Tech Tutorial',
    description: 'Detailed walkthrough',
    channelTitle: 'Dev Channel',
    channelId: 'c-dev',
    channelAvatar: '',
    subscriberCount: '100K',
    verified: true,
    thumbnailUrl: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
    views: 50000,
    likes: 2000,
    dislikes: 10,
    uploadedAt: '2 days ago',
    duration: '12:30',
    category: 'Tech',
    tags: ['nextjs', 'react'],
    commentsCount: 40,
    ...overrides,
  };
}

test('Preferences normalization sanitizes invalid fields and preserves valid ones', () => {
  const norm = normalizePersonalizationSettings({
    accentColor: 'violet',
    density: 'compact',
    reducedMotion: 'reduce',
    sidebar: { showExploreTopics: false, showPlaylists: true },
    categories: { pinned: ['Tech', 'Tech'], hidden: ['All', 'Food'], custom: ['Rust', '  '] },
    homepageSections: [{ id: 'forYou', enabled: false }, { id: 'invalid' }],
  });

  assert.equal(norm.accentColor, 'violet');
  assert.equal(norm.density, 'compact');
  assert.equal(norm.reducedMotion, 'reduce');
  assert.equal(norm.sidebar.showExploreTopics, false);
  assert.deepEqual(norm.categories.pinned, ['Tech']);
  assert.deepEqual(norm.categories.hidden, ['Food']); // 'All' cannot be hidden
  assert.deepEqual(norm.categories.custom, ['Rust']);
  assert.equal(norm.homepageSections.length, DEFAULT_PERSONALIZATION_SETTINGS.homepageSections.length);
  assert.equal(norm.homepageSections[0].id, 'forYou');
  assert.equal(norm.homepageSections[0].enabled, false);

  const playNorm = normalizePlaybackPreferences({
    defaultPlaybackRate: 1.4, // snaps to closest valid rate 1.5
    defaultVolume: 150, // clamps to 100
    theaterMode: true,
    preferredQuality: 'invalid',
  });
  assert.equal(playNorm.defaultPlaybackRate, 1.5);
  assert.equal(playNorm.defaultVolume, 100);
  assert.equal(playNorm.theaterMode, true);
  assert.equal(playNorm.preferredQuality, DEFAULT_PLAYBACK_PREFERENCES.preferredQuality);
});

test('Local recommendation engine ranks by subscriptions, likes, and searches without fake signals', () => {
  const vTech = makeVideo({
    id: 'yt-tech0000001',
    title: 'Rust Systems Programming Deep Dive',
    channelId: 'c-rust',
    channelTitle: 'Rust Daily',
    category: 'Tech',
    tags: ['rust', 'systems'],
  });
  const vMusic = makeVideo({
    id: 'yt-musi0000002',
    title: 'Acoustic Guitar Session',
    channelId: 'c-music',
    channelTitle: 'Acoustic Lab',
    category: 'Music',
    tags: ['guitar'],
  });
  const vLikedRef = makeVideo({
    id: 'yt-tech0000003',
    title: 'Rust Async Runtime Explained',
    channelId: 'c-rust',
    channelTitle: 'Rust Daily',
    category: 'Tech',
    tags: ['rust'],
  });

  // Empty signals -> hasSignals false
  const emptyRes = computeLocalRecommendations({
    candidateVideos: [vTech, vMusic],
    savedVideosMap: {},
    historyVideoIds: [],
    likedVideoIds: [],
    watchLaterIds: [],
    subscribedChannelIds: [],
    searchHistory: [],
  });
  assert.equal(emptyRes.hasSignals, false);
  assert.equal(emptyRes.videos.length, 0);

  // With signals favoring Rust/Tech channel
  const res = computeLocalRecommendations({
    candidateVideos: [vMusic, vTech],
    savedVideosMap: { [vLikedRef.id]: vLikedRef },
    historyVideoIds: [vLikedRef.id],
    likedVideoIds: [vLikedRef.id],
    watchLaterIds: [],
    subscribedChannelIds: ['c-rust'],
    searchHistory: ['rust systems'],
  });

  assert.equal(res.hasSignals, true);
  assert.equal(res.videos[0].id, vTech.id);
  assert.ok(res.reasons[vTech.id]);
});

test('Library duration parser, sorting, filtering, smart collections, and duplicate detection', () => {
  assert.equal(parseDurationToSeconds('4:12'), 252);
  assert.equal(parseDurationToSeconds('1:05:30'), 3930);
  assert.equal(parseDurationToSeconds('LIVE'), -1);
  assert.equal(parseDurationToSeconds('Shorts'), 45);
  assert.equal(parseDurationToSeconds('invalid'), 0);

  const vShort = makeVideo({ id: 'yt-short111111', title: 'Alpha Short', duration: '2:30', views: 100 });
  const vLong = makeVideo({ id: 'yt-long2222222', title: 'Zeta Documentary', duration: '45:00', views: 500000 });
  const vLive = makeVideo({ id: 'yt-live3333333', title: 'Live News Broadcast', duration: 'LIVE', isLive: true, views: 9000 });

  const sortedByTitle = sortAndFilterVideos([vLong, vShort, vLive], { sortBy: 'title-asc' });
  assert.equal(sortedByTitle[0].id, vShort.id);

  const onlyLong = sortAndFilterVideos([vLong, vShort, vLive], { durationFilter: 'long' });
  assert.deepEqual(onlyLong.map((v) => v.id), [vLong.id]);

  const onlyLive = sortAndFilterVideos([vLong, vShort, vLive], { durationFilter: 'live' });
  assert.deepEqual(onlyLive.map((v) => v.id), [vLive.id]);

  const smart = computeSmartCollections({
    savedVideosMap: {
      [vShort.id]: vShort,
      [vLong.id]: vLong,
      [vLive.id]: vLive,
    },
    historyVideoIds: [vShort.id],
    likedVideoIds: [vLong.id],
    watchLaterIds: [vLong.id, vLive.id],
    watchProgressMap: {
      [vLong.id]: { videoId: vLong.id, currentTime: 600, duration: 2700, updatedAt: Date.now() },
    },
  });

  const smartIds = smart.map((s) => s.id);
  assert.ok(smartIds.includes('smart-unfinished'));
  assert.ok(smartIds.includes('smart-quick'));
  assert.ok(smartIds.includes('smart-long'));
  assert.ok(smartIds.includes('smart-unwatched-later'));
  assert.ok(smartIds.includes('smart-live'));

  // Duplicate detection across lists & canonical youtubeId
  const vAlias = makeVideo({ id: 'v-alias', youtubeId: 'short111111', title: 'Alpha Short Copy' });
  const savedMap = { [vShort.id]: vShort, [vAlias.id]: vAlias };
  const dupReport = detectDuplicates({
    historyVideoIds: [vShort.id, vAlias.id],
    watchLaterIds: [vShort.id],
    likedVideoIds: [],
    playlists: [
      {
        id: 'pl-1',
        title: 'Favorites',
        folderId: null,
        videoIds: [vShort.id, vShort.id],
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    savedVideosMap: savedMap,
  });

  assert.ok(dupReport.totalDuplicates >= 2);
  const deduped = deduplicateListByYoutubeId([vShort.id, vAlias.id, vShort.id], savedMap);
  assert.deepEqual(deduped, [vShort.id]);
});

test('Backup export and validated import handles V2, legacy V1, and rejects malicious/invalid payloads', () => {
  const v1 = makeVideo({ id: 'yt-backup00001' });
  const payload = createBackupPayload({
    subscribedChannelIds: ['c-dev'],
    channels: [],
    likedVideoIds: [v1.id],
    dislikedVideoIds: [],
    watchLaterIds: [v1.id],
    historyVideoIds: [v1.id],
    searchHistoryEntries: [{ query: 'nextjs', searchedAt: 1000, count: 2, pinned: true }],
    savedVideosMap: { [v1.id]: v1 },
    playlists: [
      {
        id: 'pl-1',
        title: 'Study',
        folderId: 'fld-1',
        videoIds: [v1.id],
        createdAt: 100,
        updatedAt: 200,
      },
      {
        id: 'pl-orphan',
        title: 'Orphan',
        folderId: 'fld-missing',
        videoIds: [],
        createdAt: 100,
        updatedAt: 200,
      },
    ],
    playlistFolders: [{ id: 'fld-1', name: 'Learning', color: '#3b82f6', createdAt: 100, updatedAt: 200 }],
    watchProgressMap: {
      [v1.id]: { videoId: v1.id, currentTime: 120, duration: 750, updatedAt: 500 },
    },
    isDarkMode: true,
    sponsorBlock: DEFAULT_SPONSORBLOCK_SETTINGS,
    deArrow: { enabled: true, alternativeTitles: true, alternativeThumbnails: false },
    personalization: DEFAULT_PERSONALIZATION_SETTINGS,
    playback: DEFAULT_PLAYBACK_PREFERENCES,
  });

  const parsed = validateAndParseBackup(JSON.stringify(payload));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.summary.schemaVersion, 2);
    assert.equal(parsed.summary.playlistsCount, 2);
    assert.equal(parsed.summary.foldersCount, 1);
    // Orphan folder reference should be sanitized to null
    const orphan = parsed.data.playlists?.find((p) => p.id === 'pl-orphan');
    assert.equal(orphan?.folderId, null);
  }

  // Legacy V1 backup compatibility
  const legacyV1 = JSON.stringify({
    version: '2.5.0',
    exportedAt: '2026-01-01T00:00:00.000Z',
    sponsorBlock: DEFAULT_SPONSORBLOCK_SETTINGS,
    deArrow: { enabled: true, alternativeTitles: true, alternativeThumbnails: true },
  });
  const parsedV1 = validateAndParseBackup(legacyV1);
  assert.equal(parsedV1.ok, true);
  if (parsedV1.ok) {
    assert.equal(parsedV1.summary.schemaVersion, 1);
    assert.equal(parsedV1.data.deArrow?.enabled, true);
  }

  // Invalid JSON rejected
  assert.equal(validateAndParseBackup('{not valid json').ok, false);
  // Empty rejected
  assert.equal(validateAndParseBackup('').ok, false);
  // Unknown schema rejected
  assert.equal(validateAndParseBackup(JSON.stringify({ hello: 'world' })).ok, false);
  // Prototype pollution key stripped safely
  const protoPayload = JSON.stringify({
    app: 'NextTube',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    data: {
      savedVideosMap: JSON.parse('{"__proto__":{"id":"bad","title":"bad"}}'),
    },
  });
  const protoResult = validateAndParseBackup(protoPayload);
  assert.equal(protoResult.ok, true);
  if (protoResult.ok) {
    assert.equal(Object.keys(protoResult.data.savedVideosMap || {}).length, 0);
  }
});

test('Keyboard shortcut matching, rate stepping, and editable element guard', () => {
  assert.equal(matchShortcutAction({ key: '/' }), 'focus-search');
  assert.equal(matchShortcutAction({ key: '?' }), 'open-shortcuts');
  assert.equal(matchShortcutAction({ key: 'k' }), 'toggle-play');
  assert.equal(matchShortcutAction({ key: ' ' }), 'toggle-play');
  assert.equal(matchShortcutAction({ key: 'j' }), 'seek-back-10');
  assert.equal(matchShortcutAction({ key: 'l' }), 'seek-forward-10');
  assert.equal(matchShortcutAction({ key: 't' }), 'toggle-theater');
  assert.equal(matchShortcutAction({ key: 'i' }), 'toggle-miniplayer');
  assert.equal(matchShortcutAction({ key: 'm' }), 'toggle-mute');
  assert.equal(matchShortcutAction({ key: 'f' }), 'toggle-fullscreen');
  assert.equal(matchShortcutAction({ key: '<', shiftKey: true }), 'speed-down');
  assert.equal(matchShortcutAction({ key: '>', shiftKey: true }), 'speed-up');
  assert.equal(matchShortcutAction({ key: 'k', ctrlKey: true }), null);

  assert.equal(stepPlaybackRate(1, 'up'), 1.25);
  assert.equal(stepPlaybackRate(1, 'down'), 0.75);
  assert.equal(stepPlaybackRate(2, 'up'), 2);
  assert.equal(stepPlaybackRate(0.25, 'down'), 0.25);

  assert.equal(isEditableElement({ tagName: 'INPUT' } as unknown as EventTarget), true);
  assert.equal(isEditableElement({ tagName: 'TEXTAREA' } as unknown as EventTarget), true);
  assert.equal(isEditableElement({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget), true);
  assert.equal(isEditableElement({ tagName: 'BUTTON', isContentEditable: false } as unknown as EventTarget), false);
});

test('Existing core SponsorBlock, DeArrow, and view formatter regression checks', () => {
  const seg = SponsorBlockService.shouldSkip(
    12,
    [{ category: 'sponsor', actionType: 'skip', segment: [10, 25], UUID: 'seg-1' }],
    DEFAULT_SPONSORBLOCK_SETTINGS,
    null
  );
  assert.equal(seg?.UUID, 'seg-1');

  assert.equal(extractCleanYouTubeId('yt-dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractCleanYouTubeId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');

  const bestTitle = DeArrowService.selectBestTitle(
    {
      titles: [
        { title: 'Lower Votes', original: false, votes: 2, locked: false, UUID: '1' },
        { title: 'Locked Title', original: false, votes: 1, locked: true, UUID: '2' },
      ],
      thumbnails: [],
    },
    'Original'
  );
  assert.equal(bestTitle, 'Locked Title');
  assert.ok(formatCompactViews(1500000).includes('1.5') || formatCompactViews(1500000).includes('1,5'));
});

test('BoundedTTLCache enforces maxEntries LRU eviction and TTL expiration', () => {
  const cache = new BoundedTTLCache<string>(2, 5000);
  cache.set('a', 'first');
  cache.set('b', 'second');
  // Access 'a' so 'b' becomes least recently used
  assert.equal(cache.get('a'), 'first');
  cache.set('c', 'third');

  assert.equal(cache.size, 2);
  assert.equal(cache.get('b'), null); // evicted
  assert.equal(cache.get('a'), 'first');
  assert.equal(cache.get('c'), 'third');

  // Expired TTL returns null
  cache.set('short', 'val', -10);
  assert.equal(cache.get('short'), null);
});

test('API security validators reject malformed IDs, path traversal, and unsafe URLs', () => {
  assert.equal(parseValidYouTubeVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseValidYouTubeVideoId('yt-dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseValidYouTubeVideoId('short-yt-dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseValidYouTubeVideoId('../etc/passwd'), null);
  assert.equal(parseValidYouTubeVideoId('too-short'), null);
  assert.equal(parseValidYouTubeVideoId(''), null);

  assert.equal(sanitizeSearchQuery('  hello\u0000\nworld  ', 20), 'hello world');
  assert.equal(sanitizeSearchQuery('a'.repeat(500), 100).length, 100);

  assert.equal(parseBoundedInt('999999', 30, 1, 50), 50);
  assert.equal(parseBoundedInt('-5', 30, 1, 50), 1);
  assert.equal(parseBoundedInt('not-a-num', 30, 1, 50), 30);

  assert.equal(
    buildSafeYouTubeChannelUrl('UC_x5XG1OV2P6uZZ5FSM9Ttw'),
    'https://www.youtube.com/channel/UC_x5XG1OV2P6uZZ5FSM9Ttw'
  );
  assert.equal(
    buildSafeYouTubeChannelUrl('@NextTubeOfficial'),
    'https://www.youtube.com/@NextTubeOfficial'
  );
  // Path injection / traversal must return null
  assert.equal(buildSafeYouTubeChannelUrl('@foo/../../watch?v=1'), null);

  assert.equal(isSafeHttpUrl('https://youtube.com/watch?v=dQw4w9WgXcQ'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
});

test('URL deep-link parser and builder validate parameters and preserve shareable SPA routes', () => {
  assert.deepEqual(parseUrlState('?v=dQw4w9WgXcQ'), { videoId: 'dQw4w9WgXcQ' });
  assert.deepEqual(parseUrlState('?v=yt-dQw4w9WgXcQ'), { videoId: 'dQw4w9WgXcQ' });
  // Malformed video ID should be ignored cleanly
  assert.deepEqual(parseUrlState('?v=not-valid'), {});

  assert.deepEqual(parseUrlState('?q=nextjs+15'), { searchQuery: 'nextjs 15', view: 'home' });
  assert.deepEqual(parseUrlState('?channel=%40veritasium'), {
    channel: '@veritasium',
    view: 'channel',
  });
  assert.deepEqual(parseUrlState('?view=library'), { view: 'library' });
  assert.deepEqual(parseUrlState('?view=unknownView'), {});
  assert.deepEqual(parseUrlState('?cat=Music'), { category: 'Music', view: 'home' });

  assert.equal(buildAppUrl({ currentView: 'home', selectedCategory: 'All' }), '/');
  assert.equal(
    buildAppUrl({ currentView: 'watch', activeVideoYoutubeId: 'yt-dQw4w9WgXcQ' }),
    '/?v=dQw4w9WgXcQ'
  );
  assert.equal(
    buildAppUrl({ currentView: 'channel', activeChannelParam: '@fireship' }),
    '/?channel=%40fireship'
  );
  assert.equal(
    buildAppUrl({ currentView: 'home', searchQuery: 'rust async' }),
    '/?q=rust+async'
  );
  assert.equal(buildAppUrl({ currentView: 'watchLater' }), '/?view=watchLater');
  assert.equal(buildAppUrl({ currentView: 'home', selectedCategory: 'Gaming' }), '/?cat=Gaming');
  // Non-home views must never serialize stale searchQuery as ?q=
  assert.equal(
    buildAppUrl({ currentView: 'trending', searchQuery: 'stale query' }),
    '/?view=trending'
  );
  assert.equal(
    buildAppUrl({ currentView: 'library', searchQuery: 'stale query' }),
    '/?view=library'
  );
  assert.equal(
    buildAppUrl({ currentView: 'history', searchQuery: 'stale query' }),
    '/?view=history'
  );
});

test('Playback Queue helpers enforce deduplication, play-next priority, reorder bounds, and FIFO pop', () => {
  let q: string[] = [];
  q = enqueueVideo(q, 'yt-aaa11111111');
  q = enqueueVideo(q, 'yt-bbb22222222');
  q = enqueueVideo(q, 'yt-aaa11111111'); // duplicate ignored
  assert.deepEqual(q, ['yt-aaa11111111', 'yt-bbb22222222']);

  // Play Next promotes existing item to front without duplication
  q = enqueuePlayNext(q, 'yt-bbb22222222');
  assert.deepEqual(q, ['yt-bbb22222222', 'yt-aaa11111111']);

  q = enqueueVideo(q, 'yt-ccc33333333');
  q = moveQueueItem(q, 2, 0);
  assert.deepEqual(q, ['yt-ccc33333333', 'yt-bbb22222222', 'yt-aaa11111111']);

  // Out-of-bounds move returns unchanged array
  assert.deepEqual(moveQueueItem(q, -1, 1), q);
  assert.deepEqual(moveQueueItem(q, 0, 99), q);

  q = removeFromQueue(q, 'yt-bbb22222222');
  assert.deepEqual(q, ['yt-ccc33333333', 'yt-aaa11111111']);

  const popped = popNextFromQueue(q);
  assert.equal(popped.nextId, 'yt-ccc33333333');
  assert.deepEqual(popped.remaining, ['yt-aaa11111111']);

  assert.deepEqual(popNextFromQueue([]), { nextId: null, remaining: [] });

  // Respect MAX_QUEUE_LENGTH cap
  const full = Array.from({ length: MAX_QUEUE_LENGTH }, (_, i) => `yt-id-${i}`);
  const afterCap = enqueueVideo(full, 'yt-extra-item');
  assert.equal(afterCap.length, MAX_QUEUE_LENGTH);
});

test('External subscription importer parses YouTube Takeout CSV, NewPipe JSON, and FreeTube JSON/NDJSON', () => {
  // RFC-4180 CSV row parsing with quoted comma & escaped quotes
  assert.deepEqual(
    parseCsvRow('UC1234567890123456789012,http://www.youtube.com/channel/UC1234567890123456789012,"Tech, ""Daily"""'),
    ['UC1234567890123456789012', 'http://www.youtube.com/channel/UC1234567890123456789012', 'Tech, "Daily"']
  );

  // 1. YouTube Takeout CSV with UTF-8 BOM, quoted comma, duplicate & invalid row
  const takeoutCsv = [
    '\uFEFFChannel Id,Channel Url,Channel Title',
    'UC_x5XG1OV2P6uZZ5FSM9Ttw,http://www.youtube.com/channel/UC_x5XG1OV2P6uZZ5FSM9Ttw,Google for Developers',
    'UC2C_jShtL725hvbm1arSV9w,http://www.youtube.com/channel/UC2C_jShtL725hvbm1arSV9w,"CGP Grey, Official"',
    'UC_x5XG1OV2P6uZZ5FSM9Ttw,http://www.youtube.com/channel/UC_x5XG1OV2P6uZZ5FSM9Ttw,Duplicate Row',
    ',,',
  ].join('\n');

  const csvRes = parseExternalSubscriptions(takeoutCsv, 'subscriptions.csv');
  assert.equal(csvRes.ok, true);
  if (csvRes.ok) {
    assert.equal(csvRes.format, 'youtube-takeout-csv');
    assert.equal(csvRes.channels.length, 2);
    assert.equal(csvRes.skippedRows, 2);
    assert.equal(csvRes.channels[1].title, 'CGP Grey, Official');
  }

  // 2. NewPipe JSON export
  const newpipeJson = JSON.stringify({
    app_version: '0.27.0',
    subscriptions: [
      {
        service_id: 0,
        url: 'https://www.youtube.com/channel/UCsBjURrPoezykLs9EqgamOA',
        name: 'Fireship',
      },
      {
        service_id: 0,
        url: 'https://www.youtube.com/@Veritasium',
        name: 'Veritasium',
      },
    ],
  });
  const npRes = parseExternalSubscriptions(newpipeJson, 'newpipe_subscriptions.json');
  assert.equal(npRes.ok, true);
  if (npRes.ok) {
    assert.equal(npRes.format, 'newpipe-json');
    assert.equal(npRes.channels.length, 2);
    assert.equal(npRes.channels[0].id, 'UCsBjURrPoezykLs9EqgamOA');
    assert.equal(npRes.channels[1].id, 'c-veritasium');
  }

  // 3. FreeTube NDJSON (.db) export
  const freetubeNdjson = [
    JSON.stringify({
      name: 'All Channels',
      subscriptions: [
        { id: 'UCBa659QWEk1AI4Tg--mrJ2A', name: 'Tom Scott' },
        { id: 'UC6nSFpj9HTCZ5t-N3Rm3-HA', name: 'Vsauce' },
      ],
    }),
  ].join('\n');
  const ftRes = parseExternalSubscriptions(freetubeNdjson, 'profiles.db');
  assert.equal(ftRes.ok, true);
  if (ftRes.ok) {
    assert.equal(ftRes.format, 'freetube-json');
    assert.equal(ftRes.channels.length, 2);
    assert.equal(ftRes.channels[0].title, 'Tom Scott');
  }

  // 4. Reject empty / malformed inputs
  assert.equal(parseExternalSubscriptions('', 'empty.csv').ok, false);
  assert.equal(parseExternalSubscriptions('{bad json', 'broken.json').ok, false);
  assert.equal(parseExternalSubscriptions('Foo,Bar\n1,2', 'wrong.csv').ok, false);
});

test('Authentic YouTube owner resolution extracts @handle, UC channel ID, canonical URL, and replaces placeholders', () => {
  assert.equal(isPlaceholderChannelTitle('YouTube Creator'), true);
  assert.equal(isPlaceholderChannelTitle('Trending Creator'), true);
  assert.equal(isPlaceholderChannelTitle('Rick Astley'), false);

  assert.deepEqual(extractChannelIdentityFromUrl('/@RickAstleyYT'), {
    channelHandle: '@RickAstleyYT',
    channelUrl: 'https://www.youtube.com/@RickAstleyYT',
  });
  assert.deepEqual(
    extractChannelIdentityFromUrl('http://www.youtube.com/channel/UCuAXFkgsw1L7xaCfnd5JJOw'),
    {
      channelId: 'UCuAXFkgsw1L7xaCfnd5JJOw',
      channelUrl: 'https://www.youtube.com/channel/UCuAXFkgsw1L7xaCfnd5JJOw',
    }
  );
  // Reject non-YouTube URLs
  assert.deepEqual(extractChannelIdentityFromUrl('https://evil.example.com/@fake'), {});

  assert.equal(
    buildCanonicalYouTubeChannelUrl({ channelHandle: '@Fireship' }),
    'https://www.youtube.com/@Fireship'
  );
  assert.equal(
    buildCanonicalYouTubeChannelUrl({ channelId: 'UCuAXFkgsw1L7xaCfnd5JJOw' }),
    'https://www.youtube.com/channel/UCuAXFkgsw1L7xaCfnd5JJOw'
  );
  assert.equal(buildCanonicalYouTubeChannelUrl({ channelId: 'c-dQw4w9WgXcQ' }), null);

  const placeholderVideo = makeVideo({
    id: 'yt-dQw4w9WgXcQ',
    youtubeId: 'dQw4w9WgXcQ',
    channelTitle: 'YouTube Creator',
    channelId: 'c-dQw4w9WgXcQ',
    verified: false,
  });

  const resolved = resolveAuthenticVideoOwner(placeholderVideo, {
    channelTitle: 'Rick Astley',
    channelId: 'UCuAXFkgsw1L7xaCfnd5JJOw',
    channelHandle: '@RickAstleyYT',
    channelUrl: 'https://www.youtube.com/@RickAstleyYT',
    verified: true,
  });

  assert.equal(resolved.channelTitle, 'Rick Astley');
  assert.equal(resolved.channelId, 'UCuAXFkgsw1L7xaCfnd5JJOw');
  assert.equal(resolved.channelHandle, '@RickAstleyYT');
  assert.equal(resolved.channelUrl, 'https://www.youtube.com/@RickAstleyYT');
  assert.equal(resolved.verified, true);
});

test('Shorts scrubber player helpers format time, clamp seek bounds, and parse YouTube infoDelivery messages', () => {
  assert.equal(formatShortTime(0), '0:00');
  assert.equal(formatShortTime(9.8), '0:09');
  assert.equal(formatShortTime(65), '1:05');
  assert.equal(formatShortTime(-5), '0:00');

  assert.equal(computeSeekSeconds(0.5, 50), 25);
  assert.equal(computeSeekSeconds(-0.2, 50), 0);
  assert.equal(computeSeekSeconds(1.5, 50), 50);
  assert.equal(computeSeekSeconds(0.5, 0), 0);

  const parsed = parseYouTubeIframeMessage(
    JSON.stringify({
      event: 'infoDelivery',
      id: 2,
      info: {
        currentTime: 14.25,
        duration: 48,
        videoLoadedFraction: 0.72,
        playerState: 1,
      },
    })
  );
  assert.deepEqual(parsed, {
    iframeId: 2,
    currentTime: 14.25,
    duration: 48,
    loadedFraction: 0.72,
    playerState: 1,
  });

  // Ignore unrelated or malformed messages
  assert.equal(parseYouTubeIframeMessage('not-json'), null);
  assert.equal(parseYouTubeIframeMessage(JSON.stringify({ event: 'other', info: {} })), null);
});

test('Video chapters parser extracts ordered timestamps, handles hh:mm:ss, and rejects single-timestamp text', () => {
  assert.equal(parseTimestampToSeconds('0:00'), 0);
  assert.equal(parseTimestampToSeconds('03:45'), 225);
  assert.equal(parseTimestampToSeconds('1:02:10'), 3730);
  assert.equal(parseTimestampToSeconds('99:99'), null);

  assert.equal(formatChapterTimestamp(0), '0:00');
  assert.equal(formatChapterTimestamp(225), '3:45');
  assert.equal(formatChapterTimestamp(3730), '1:02:10');

  const desc = [
    'Full tutorial breakdown:',
    '0:00 Intro & Setup',
    '02:15 - Building the API',
    'Demo Section (08:30)',
    '1:05:00 Final Deployment',
  ].join('\n');

  const chapters = extractVideoChapters(desc);
  assert.equal(chapters.length, 4);
  assert.deepEqual(chapters[0], { title: 'Intro & Setup', startSeconds: 0, formattedTime: '0:00' });
  assert.deepEqual(chapters[1], { title: 'Building the API', startSeconds: 135, formattedTime: '2:15' });
  assert.deepEqual(chapters[2], { title: 'Demo Section', startSeconds: 510, formattedTime: '8:30' });
  assert.deepEqual(chapters[3], { title: 'Final Deployment', startSeconds: 3900, formattedTime: '1:05:00' });

  // Single timestamp is not a chapter list
  assert.deepEqual(extractVideoChapters('Check out 01:20 for the funny moment!'), []);
});

test('Client-side Web Crypto AES-256-GCM backup encrypts, decrypts, and rejects wrong passphrase', async () => {
  const sampleJson = JSON.stringify({
    app: 'NextTube',
    schemaVersion: 2,
    subscribedChannelIds: ['UC1234567890123456789012'],
  });

  // Use lower iterations only in unit test for sub-50ms test speed
  const envelope = await encryptBackupPayload(sampleJson, 'MySecretPass123!', 15000);
  assert.equal(isEncryptedBackupPayload(envelope), true);
  assert.equal(envelope.algorithm, 'AES-GCM');
  assert.equal(envelope.kdf, 'PBKDF2');
  assert.ok(!envelope.ciphertext.includes('UC1234567890123456789012'));

  const decrypted = await decryptBackupPayload(envelope, 'MySecretPass123!');
  assert.equal(decrypted, sampleJson);

  await assert.rejects(() => decryptBackupPayload(envelope, 'WrongPassphrase'), /Incorrect passphrase/);
  await assert.rejects(() => encryptBackupPayload(sampleJson, '12'), /at least 4 characters/);
});

test('SlidingWindowRateLimiter enforces burst limits, window expiry, LRU eviction, and playlist ID validation', () => {
  const limiter = new SlidingWindowRateLimiter(10);
  const t0 = 1_700_000_000_000;

  assert.equal(limiter.check('search:1.2.3.4', 2, 10_000, t0).allowed, true);
  assert.equal(limiter.check('search:1.2.3.4', 2, 10_000, t0 + 1000).allowed, true);
  const blocked = limiter.check('search:1.2.3.4', 2, 10_000, t0 + 2000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds >= 8);
  assert.ok(blocked.headers['Retry-After']);

  // After window expires, requests are allowed again
  assert.equal(limiter.check('search:1.2.3.4', 2, 10_000, t0 + 11_000).allowed, true);

  // Playlist ID validation
  assert.equal(parseValidYouTubePlaylistId('PL1234567890abcdef'), 'PL1234567890abcdef');
  assert.equal(parseValidYouTubePlaylistId('VLPL1234567890abcdef'), 'PL1234567890abcdef');
  assert.equal(parseValidYouTubePlaylistId('../bad'), null);
});

test('InnerTube search sp encoder produces canonical YouTube protobuf tokens', () => {
  assert.equal(encodeYouTubeSearchSp({}), undefined);
  assert.equal(encodeYouTubeSearchSp({ type: 'video' }), 'EgIQAQ==');
  assert.equal(encodeYouTubeSearchSp({ sort: 'date' }), 'CAI=');
  assert.equal(encodeYouTubeSearchSp({ sort: 'views' }), 'CAM=');
  const combined = encodeYouTubeSearchSp({ uploadDate: 'week', duration: 'long', sort: 'views' });
  assert.ok(typeof combined === 'string' && combined.length >= 8);
});

test('InnerTube fixture parsers extract authentic comments (modern + classic) and channel playlists', () => {
  // 1. Modern commentEntityPayload + classic commentRenderer + continuation fixture
  const commentsFixture = {
    frameworkUpdates: {
      entityBatchUpdate: {
        mutations: [
          {
            entityKey: 'comment-key-1',
            payload: {
              commentEntityPayload: {
                properties: {
                  commentId: 'UgxModern001',
                  content: { content: '01:20 bagian terbaiknya!' },
                  publishedTime: '2 days ago',
                },
                author: {
                  displayName: '@CreatorOfficial',
                  isCreator: true,
                  avatarThumbnailUrl: 'https://yt3.ggpht.com/avatar1.jpg',
                },
                toolbar: {
                  likeCountNotliked: '1.2K',
                  replyCount: '14',
                  heartActiveTooltip: 'Hearted by creator',
                },
              },
            },
          },
        ],
      },
    },
    onResponseReceivedEndpoints: [
      {
        reloadContinuationItemsCommand: {
          continuationItems: [
            {
              commentsHeaderRenderer: {
                countText: { runs: [{ text: '245' }, { text: ' Comments' }] },
              },
            },
            {
              commentThreadRenderer: {
                commentViewModel: {
                  commentViewModel: {
                    commentId: 'UgxModern001',
                    commentKey: 'comment-key-1',
                    pinnedText: 'Pinned by Creator',
                  },
                },
              },
            },
            {
              commentThreadRenderer: {
                comment: {
                  commentRenderer: {
                    commentId: 'UgxClassic002',
                    authorText: { simpleText: 'Viewer Dua' },
                    authorThumbnail: { thumbnails: [{ url: 'https://yt3.ggpht.com/avatar2.jpg' }] },
                    contentText: { runs: [{ text: 'Mantap banget!' }] },
                    voteCount: { simpleText: '42' },
                    publishedTimeText: { simpleText: '1 week ago' },
                    replyCount: 3,
                  },
                },
              },
            },
            {
              continuationItemRenderer: {
                continuationEndpoint: {
                  continuationCommand: { token: 'NEXT_COMMENTS_TOKEN_XYZ' },
                },
              },
            },
          ],
        },
      },
    ],
  };

  const parsedComments = parseInnerTubeCommentsPayload(commentsFixture);
  assert.equal(parsedComments.totalCountText, '245 Comments');
  assert.equal(parsedComments.continuation, 'NEXT_COMMENTS_TOKEN_XYZ');
  assert.equal(parsedComments.comments.length, 2);
  assert.equal(parsedComments.comments[0].id, 'UgxModern001');
  assert.equal(parsedComments.comments[0].likes, 1200);
  assert.equal(parsedComments.comments[0].pinned, true);
  assert.equal(parsedComments.comments[0].hearted, true);
  assert.equal(parsedComments.comments[0].authorIsChannelOwner, true);
  assert.equal(parsedComments.comments[1].id, 'UgxClassic002');
  assert.equal(parsedComments.comments[1].likes, 42);
  assert.equal(parsedComments.comments[1].replyCount, 3);

  // 2. Modern lockupViewModel + classic gridPlaylistRenderer channel playlists fixture
  const playlistsFixture = {
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [
          {
            tabRenderer: {
              selected: true,
              content: {
                sectionListRenderer: {
                  contents: [
                    {
                      lockupViewModel: {
                        contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST',
                        contentId: 'PLModernPlaylist001',
                        rendererContext: {
                          commandContext: {
                            onTap: {
                              innertubeCommand: {
                                watchEndpoint: {
                                  playlistId: 'PLModernPlaylist001',
                                  videoId: 'dQw4w9WgXcQ',
                                },
                              },
                            },
                          },
                        },
                        metadata: {
                          lockupMetadataViewModel: {
                            title: { content: 'Full Next.js Series' },
                            metadata: {
                              contentMetadataViewModel: {
                                metadataRows: [
                                  { metadataParts: [{ text: { content: 'Updated 3 days ago' } }] },
                                ],
                              },
                            },
                          },
                        },
                        contentImage: {
                          collectionThumbnailViewModel: {
                            primaryThumbnail: {
                              thumbnailViewModel: {
                                image: { sources: [{ url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' }] },
                                overlays: [
                                  {
                                    thumbnailOverlayBadgeViewModel: {
                                      thumbnailBadges: [
                                        { thumbnailBadgeViewModel: { text: '18 videos' } },
                                      ],
                                    },
                                  },
                                ],
                              },
                            },
                          },
                        },
                      },
                    },
                    {
                      gridPlaylistRenderer: {
                        playlistId: 'PLClassicPlaylist002',
                        title: { simpleText: 'Classic Tutorials' },
                        videoCountShortText: { simpleText: '9' },
                        thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/abc12345678/hqdefault.jpg' }] },
                        navigationEndpoint: { watchEndpoint: { videoId: 'abc12345678' } },
                      },
                    },
                    {
                      continuationItemRenderer: {
                        continuationEndpoint: {
                          continuationCommand: { token: 'NEXT_PLAYLISTS_TOKEN_99' },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
        ],
      },
    },
  };

  const parsedPlaylists = parseInnerTubeChannelPlaylistsPayload(playlistsFixture);
  assert.equal(parsedPlaylists.continuation, 'NEXT_PLAYLISTS_TOKEN_99');
  assert.equal(parsedPlaylists.playlists.length, 2);
  assert.equal(parsedPlaylists.playlists[0].playlistId, 'PLModernPlaylist001');
  assert.equal(parsedPlaylists.playlists[0].videoCount, 18);
  assert.equal(parsedPlaylists.playlists[0].firstVideoId, 'dQw4w9WgXcQ');
  assert.equal(parsedPlaylists.playlists[1].playlistId, 'PLClassicPlaylist002');
  assert.equal(parsedPlaylists.playlists[1].videoCount, 9);
});

test('i18n dictionary maintains 100% ID/EN key parity and supports variable interpolation', () => {
  const idKeys = Object.keys(TRANSLATIONS.id).sort();
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  assert.deepEqual(idKeys, enKeys);
  assert.ok(idKeys.length >= 40);

  for (const key of idKeys) {
    assert.ok(TRANSLATIONS.id[key as keyof typeof TRANSLATIONS.id].trim().length > 0);
    assert.ok(TRANSLATIONS.en[key as keyof typeof TRANSLATIONS.en].trim().length > 0);
  }

  assert.equal(normalizeLocale('EN'), 'en');
  assert.equal(normalizeLocale('id'), 'id');
  assert.equal(normalizeLocale('invalid'), 'id');
  assert.equal(translate('en', 'transcript.linesCount', { count: 42 }), '42 lines');
  assert.equal(translate('id', 'transcript.linesCount', { count: 42 }), '42 baris');
});

test('YouTube transcript parsers extract JSON3, classic XML, and srv3 captions with search filtering', () => {
  assert.equal(formatCueTimestamp(0), '0:00');
  assert.equal(formatCueTimestamp(125), '2:05');
  assert.equal(formatCueTimestamp(3661), '1:01:01');

  const json3Cues = parseTimedTextJson3({
    events: [
      { tStartMs: 1200, dDurationMs: 3000, segs: [{ utf8: 'Welcome to ' }, { utf8: 'NextTube &amp; React!' }] },
      { tStartMs: 65000, dDurationMs: 4000, segs: [{ utf8: '   ' }] },
      { tStartMs: 125000, dDurationMs: 2500, segs: [{ utf8: 'SponsorBlock&#39;s magic' }] },
    ],
  });
  assert.equal(json3Cues.length, 2);
  assert.equal(json3Cues[0].text, 'Welcome to NextTube & React!');
  assert.equal(json3Cues[0].formattedTime, '0:01');
  assert.equal(json3Cues[1].text, "SponsorBlock's magic");
  assert.equal(json3Cues[1].formattedTime, '2:05');

  const xmlClassic = parseTimedTextXml(
    '<transcript><text start="5.4" dur="2.1">Halo &quot;dunia&quot;</text><text start="70" dur="3">Tutorial Next.js</text></transcript>'
  );
  assert.equal(xmlClassic.length, 2);
  assert.equal(xmlClassic[0].text, 'Halo "dunia"');
  assert.equal(xmlClassic[1].formattedTime, '1:10');

  const xmlSrv3 = parseTimedTextXml(
    '<timedtext><body><p t="12000" d="3500"><s>Line</s> <s>one</s></p></body></timedtext>'
  );
  assert.equal(xmlSrv3.length, 1);
  assert.equal(xmlSrv3[0].text, 'Line one');
  assert.equal(xmlSrv3[0].formattedTime, '0:12');

  const matched = searchTranscriptCues(xmlClassic, 'next.js');
  assert.equal(matched.length, 1);
  assert.equal(matched[0].formattedTime, '1:10');
});

test('E2EE Device Sync compresses, encrypts, decrypts, and generates valid ISO QR SVG matrices', async () => {
  const pin = generatePairingPin();
  assert.match(pin, /^\d{6}$/);

  const v1 = makeVideo({ id: 'yt-sync0000001' });
  const sampleChannels = Array.from({ length: 10 }, (_, idx) => ({
    id: idx < 4 ? `UC123456789012345678900${idx}` : `c-unsub-${idx}`,
    title: `Creator Channel ${idx}`,
    avatar: `https://yt3.googleusercontent.com/very-long-avatar-url-example-${idx}=s176-c-k-c0x00ffffff-no-rj`,
    banner: `https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=1600&idx=${idx}`,
    handle: `@creator${idx}`,
    subscribers: '1.2M',
    verified: true,
    isSubscribed: idx < 4,
    videosCount: 250,
    description: 'Long channel description text that should be stripped in compact QR sync mode.',
    joinedDate: 'Jan 10, 2020',
    viewsCount: '50M views',
    links: [{ title: 'Website', url: 'https://example.com' }],
  }));

  const fullPayload = createBackupPayload({
    subscribedChannelIds: sampleChannels.slice(0, 4).map((c) => c.id),
    channels: sampleChannels,
    likedVideoIds: [v1.id],
    dislikedVideoIds: [],
    watchLaterIds: [v1.id],
    historyVideoIds: [v1.id],
    savedVideosMap: { [v1.id]: v1 },
    playlists: [],
    playlistFolders: [],
    searchHistoryEntries: [],
    watchProgressMap: {},
    isDarkMode: true,
    personalization: DEFAULT_PERSONALIZATION_SETTINGS,
    playback: DEFAULT_PLAYBACK_PREFERENCES,
    sponsorBlock: DEFAULT_SPONSORBLOCK_SETTINGS,
    deArrow: { enabled: true, alternativeTitles: true, alternativeThumbnails: true },
  });

  const compact = buildCompactSyncBackup(fullPayload);
  assert.deepEqual(compact.data.savedVideosMap, {});
  assert.equal(compact.data.channels.length, 4);
  assert.deepEqual(compact.data.subscribedChannelIds, sampleChannels.slice(0, 4).map((c) => c.id));

  const packed = await packEncryptedSyncToken(JSON.stringify(compact), pin, 12_000);
  assert.equal(isDeviceSyncToken(packed.token), true);
  assert.equal(packed.qrEligible, true);

  const unpackedJson = await unpackEncryptedSyncToken(packed.token, pin);
  const validated = validateAndParseBackup(unpackedJson);
  assert.equal(validated.ok, true);
  if (validated.ok) {
    assert.deepEqual(validated.data.subscribedChannelIds, sampleChannels.slice(0, 4).map((c) => c.id));
    assert.deepEqual(validated.data.watchLaterIds, [v1.id]);
  }

  await assert.rejects(() => unpackEncryptedSyncToken(packed.token, '000000'), /Incorrect Pairing PIN/);

  const qr = generateQrMatrix(packed.token);
  assert.ok(qr !== null);
  if (qr) {
    assert.equal(qr.size, qr.version * 4 + 17);
    assert.equal(qr.modules.length, qr.size);
    // Verify top-left finder pattern center (3x3 dark block at [2..4][2..4])
    assert.equal(qr.modules[0][0], true);
    assert.equal(qr.modules[3][3], true);
    assert.equal(qr.modules[1][1], false);
    // Verify dark module at [size - 8][8]
    assert.equal(qr.modules[qr.size - 8][8], true);
    assert.ok(qr.mask >= 0 && qr.mask <= 7);

    const svg = buildQrSvgPath(qr, 4);
    assert.equal(svg.viewBoxSize, qr.size + 8);
    assert.ok(svg.pathData.startsWith('M'));
  }

  // Regression: verify Version >= 7 QR alignment patterns on row 6 and col 6 are NOT skipped by timing patterns
  const qrV7 = generateQrMatrix('A'.repeat(140));
  assert.ok(qrV7 !== null && qrV7.version === 7);
  if (qrV7) {
    // Version 7 alignment centers include (6, 22) and (22, 6) — center must be dark, 1-ring light, 2-ring dark
    assert.equal(qrV7.modules[6][22], true);
    assert.equal(qrV7.modules[5][22], false);
    assert.equal(qrV7.modules[4][22], true);
    assert.equal(qrV7.modules[22][6], true);
    assert.equal(qrV7.modules[22][5], false);
    assert.equal(qrV7.modules[22][4], true);
  }
});

test('Timestamped video notes sort chronologically and export clickable YouTube Markdown', () => {
  assert.equal(formatNoteTimestamp(0), '0:00');
  assert.equal(formatNoteTimestamp(125), '2:05');
  assert.equal(formatNoteTimestamp(3665), '1:01:05');

  const n1 = createVideoNote('yt-abc12345678', 180, 'Second point', 1000);
  const n2 = createVideoNote('yt-abc12345678', 45, 'Intro takeaway', 2000);
  const sorted = sortVideoNotes([n1, n2]);
  assert.equal(sorted[0].timestamp, 45);
  assert.equal(sorted[1].timestamp, 180);

  const md = exportNotesToMarkdown('System Design Deep Dive', 'abc12345678', sorted);
  assert.ok(md.includes('# System Design Deep Dive'));
  assert.ok(md.includes('[0:45](https://www.youtube.com/watch?v=abc12345678&t=45s)'));
  assert.ok(md.includes('[3:00](https://www.youtube.com/watch?v=abc12345678&t=180s)'));
  assert.throws(() => createVideoNote('yt-abc12345678', 10, '   '));
});

test('Sleep timer helpers compute expiry, extend safely, and format remaining countdown', () => {
  const base = 1_700_000_000_000;
  const end15 = computeSleepTimerEnd(15, base);
  assert.equal(end15, base + 15 * 60 * 1000);
  assert.equal(isSleepTimerExpired(end15, base + 1000), false);
  assert.equal(isSleepTimerExpired(end15, end15), true);

  const extended = extendSleepTimerEnd(end15, 5, base + 60_000);
  assert.equal(extended, end15 + 5 * 60 * 1000);

  assert.equal(formatRemainingTime(0), '00:00');
  assert.equal(formatRemainingTime(65_000), '01:05');
  assert.equal(formatRemainingTime(3_665_000), '1:01:05');
});

test('Live Chat Replay parsers extract continuation, text, Super Chat, membership, badges & sync window', () => {
  assert.equal(formatOffsetMs(0), '0:00');
  assert.equal(formatOffsetMs(95_000), '1:35');
  assert.equal(formatOffsetMs(3_661_000), '1:01:01');

  const nextFixture = {
    contents: {
      twoColumnWatchNextResults: {
        conversationBar: {
          liveChatRenderer: {
            isReplay: true,
            header: {
              liveChatHeaderRenderer: {
                viewSelector: {
                  sortFilterSubMenuRenderer: {
                    subMenuItems: [
                      {
                        title: 'Top chat replay',
                        continuation: { reloadContinuationData: { continuation: 'TOP_TOKEN' } },
                      },
                      {
                        title: 'Live chat replay',
                        continuation: { reloadContinuationData: { continuation: 'LIVE_REPLAY_TOKEN' } },
                      },
                    ],
                  },
                },
              },
            },
          },
        },
      },
    },
  };

  const extracted = extractLiveChatContinuationFromNext(nextFixture);
  assert.equal(extracted.isReplay, true);
  assert.equal(extracted.continuation, 'LIVE_REPLAY_TOKEN');

  const replayFixture = {
    continuationContents: {
      liveChatContinuation: {
        continuations: [
          { liveChatReplayContinuationData: { continuation: 'NEXT_REPLAY_TOKEN_2' } },
          { playerSeekContinuationData: { continuation: 'SEEK_REPLAY_TOKEN' } },
        ],
        actions: [
          {
            replayChatItemAction: {
              videoOffsetTimeMsec: '12000',
              actions: [
                {
                  addChatItemAction: {
                    item: {
                      liveChatTextMessageRenderer: {
                        id: 'msg-1',
                        authorName: { simpleText: 'CreatorMod' },
                        authorPhoto: { thumbnails: [{ url: 'https://yt3.ggpht.com/a1.jpg' }] },
                        authorBadges: [
                          { liveChatAuthorBadgeRenderer: { icon: { iconType: 'MODERATOR' } } },
                        ],
                        message: { runs: [{ text: 'Halo semua! ' }, { emoji: { emojiId: '🔥', isCustomEmoji: false } }] },
                        timestampText: { simpleText: '0:12' },
                      },
                    },
                  },
                },
              ],
            },
          },
          {
            replayChatItemAction: {
              videoOffsetTimeMsec: '45000',
              actions: [
                {
                  addChatItemAction: {
                    item: {
                      liveChatPaidMessageRenderer: {
                        id: 'msg-2',
                        authorName: { simpleText: 'SupporterOne' },
                        purchaseAmountText: { simpleText: 'Rp50.000' },
                        headerBackgroundColor: 4294951175,
                        message: { runs: [{ text: 'Semangat live-nya!' }] },
                      },
                    },
                  },
                },
              ],
            },
          },
          {
            replayChatItemAction: {
              videoOffsetTimeMsec: '90000',
              actions: [
                {
                  addChatItemAction: {
                    item: {
                      liveChatMembershipItemRenderer: {
                        id: 'msg-3',
                        authorName: { simpleText: 'NewMember' },
                        headerSubtext: { simpleText: 'Welcome to Membership!' },
                      },
                    },
                  },
                },
              ],
            },
          },
        ],
      },
    },
  };

  const page = parseLiveChatReplayPayload(replayFixture, true);
  assert.equal(page.available, true);
  assert.equal(page.isReplay, true);
  assert.equal(page.continuation, 'NEXT_REPLAY_TOKEN_2');
  assert.equal(page.seekContinuation, 'SEEK_REPLAY_TOKEN');
  assert.equal(page.lastOffsetMs, 90_000);
  assert.equal(page.messages.length, 3);
  assert.equal(page.messages[0].badges.includes('moderator'), true);
  assert.equal(page.messages[0].message, 'Halo semua! 🔥');
  assert.equal(page.messages[1].kind, 'superchat');
  assert.equal(page.messages[1].amountText, 'Rp50.000');
  assert.equal(page.messages[2].kind, 'membership');

  // Verify binary-search playback sync window
  assert.equal(getVisibleReplayMessages(page.messages, 10_000).length, 0);
  assert.equal(getVisibleReplayMessages(page.messages, 12_000).length, 1);
  assert.equal(getVisibleReplayMessages(page.messages, 50_000).length, 2);
  assert.equal(getVisibleReplayMessages(page.messages, 95_000).length, 3);

  // Verify deduplicating merge
  const merged = mergeLiveChatMessages(page.messages, [page.messages[0]]);
  assert.equal(merged.length, 3);
});

test('A-B Loop normalizes bounds, formats ranges, and detects loop-back trigger', () => {
  assert.equal(isValidABLoop(EMPTY_AB_LOOP), false);
  const onlyA = normalizeABLoop(12, null);
  assert.equal(onlyA.startSec, 12);
  assert.equal(onlyA.active, false);
  assert.equal(formatLoopRange(onlyA), 'A 0:12');

  const ab = normalizeABLoop(12, 28);
  assert.equal(isValidABLoop(ab), true);
  assert.equal(formatLoopRange(ab), '0:12 → 0:28');
  assert.equal(shouldLoopBackToA(27.5, ab), false);
  assert.equal(shouldLoopBackToA(27.9, ab), true);

  // Enforces minimum 2-second loop window if B <= A
  const clamped = normalizeABLoop(30, 30);
  assert.equal(clamped.startSec, 30);
  assert.equal(clamped.endSec, 32);
  assert.equal(clamped.active, true);
});

test('Local Watch Insights computes watch time, completion rate, top channels & categories', () => {
  assert.equal(formatWatchHours(3720), '1j 2m');
  assert.equal(formatWatchHoursEn(3720), '1h 2m');

  const insights = computeLocalWatchInsights({
    historyVideoIds: ['yt-a', 'yt-b', 'yt-c'],
    likedVideoIds: ['yt-a'],
    watchLaterIds: ['yt-b'],
    subscribedChannelIds: ['UC1'],
    playlists: [],
    savedVideosMap: {
      'yt-a': {
        id: 'yt-a',
        youtubeId: 'aaaaaaaaaaa',
        title: 'Video A',
        description: '',
        channelTitle: 'Tech Alpha',
        channelId: 'UC1',
        channelAvatar: '',
        subscriberCount: '',
        verified: true,
        thumbnailUrl: '',
        views: 100,
        likes: 10,
        dislikes: 0,
        uploadedAt: '',
        duration: '10:00',
        category: 'Tech',
        tags: [],
        commentsCount: 0,
      },
      'yt-b': {
        id: 'yt-b',
        youtubeId: 'bbbbbbbbbbb',
        title: 'Video B',
        description: '',
        channelTitle: 'Tech Alpha',
        channelId: 'UC1',
        channelAvatar: '',
        subscriberCount: '',
        verified: true,
        thumbnailUrl: '',
        views: 200,
        likes: 20,
        dislikes: 0,
        uploadedAt: '',
        duration: '5:00',
        category: 'Tech',
        tags: [],
        commentsCount: 0,
      },
      'yt-c': {
        id: 'yt-c',
        youtubeId: 'ccccccccccc',
        title: 'Video C',
        description: '',
        channelTitle: 'Music Beta',
        channelId: 'UC2',
        channelAvatar: '',
        subscriberCount: '',
        verified: false,
        thumbnailUrl: '',
        views: 300,
        likes: 30,
        dislikes: 0,
        uploadedAt: '',
        duration: '4:00',
        category: 'Music',
        tags: [],
        commentsCount: 0,
      },
    },
    watchProgressMap: {
      'yt-a': { videoId: 'yt-a', currentTime: 540, duration: 600, updatedAt: 1 },
      'yt-b': { videoId: 'yt-b', currentTime: 100, duration: 300, updatedAt: 2 },
    },
  });

  assert.equal(insights.totalVideosWatched, 3);
  assert.equal(insights.completedVideosCount, 1);
  assert.equal(insights.completionRatePct, 33);
  assert.equal(insights.topChannels[0].channelTitle, 'Tech Alpha');
  assert.equal(insights.topChannels[0].videosWatched, 2);
  assert.equal(insights.topCategories[0].category, 'Tech');
  assert.equal(insights.topCategories[0].percentage, 67);
});

test('Content Blocker normalizes keywords/channels and filters matching videos cleanly', () => {
  const settings = normalizeContentFilterSettings({
    enabled: true,
    blockedKeywords: ['  Spoiler  ', 'spoiler', 'CLICKBAIT'],
    blockedChannelIds: ['UC_BLOCKED'],
    hideShortsFromHome: true,
  });
  assert.equal(settings.blockedKeywords.length, 2);
  assert.equal(settings.hideShortsFromHome, true);

  const sampleVideos = [
    {
      id: 'v1',
      youtubeId: '11111111111',
      title: 'Huge Ending Spoiler Explained!',
      description: '',
      channelTitle: 'Movie Guy',
      channelId: 'UC_OK',
      channelAvatar: '',
      subscriberCount: '',
      verified: false,
      thumbnailUrl: '',
      views: 100,
      likes: 10,
      dislikes: 0,
      uploadedAt: '',
      duration: '5:00',
      category: 'Film',
      tags: [],
      commentsCount: 0,
    },
    {
      id: 'v2',
      youtubeId: '22222222222',
      title: 'Clean TypeScript Tutorial',
      description: '',
      channelTitle: 'Blocked Channel',
      channelId: 'UC_BLOCKED',
      channelAvatar: '',
      subscriberCount: '',
      verified: false,
      thumbnailUrl: '',
      views: 100,
      likes: 10,
      dislikes: 0,
      uploadedAt: '',
      duration: '8:00',
      category: 'Tech',
      tags: [],
      commentsCount: 0,
    },
    {
      id: 'v3',
      youtubeId: '33333333333',
      title: 'Next.js 15 Architecture Guide',
      description: '',
      channelTitle: 'Good Dev',
      channelId: 'UC_GOOD',
      channelAvatar: '',
      subscriberCount: '',
      verified: true,
      thumbnailUrl: '',
      views: 500,
      likes: 50,
      dislikes: 0,
      uploadedAt: '',
      duration: '12:00',
      category: 'Tech',
      tags: [],
      commentsCount: 0,
    },
  ];

  assert.equal(shouldHideVideo(sampleVideos[0], settings), true);
  assert.equal(shouldHideVideo(sampleVideos[1], settings), true);
  assert.equal(shouldHideVideo(sampleVideos[2], settings), false);
  assert.equal(shouldHideVideo(sampleVideos[0], DEFAULT_CONTENT_FILTER_SETTINGS), false);

  const result = filterBlockedVideos(sampleVideos, settings);
  assert.equal(result.hiddenCount, 2);
  assert.equal(result.visible.length, 1);
  assert.equal(result.visible[0].id, 'v3');
});

test('URL deep-link parser and builder support ?t= timestamp seconds and h/m/s notation', async () => {
  const { parseUrlState, parseUrlTimestamp, buildAppUrl } = await import('@/lib/url-state');
  assert.equal(parseUrlTimestamp('42'), 42);
  assert.equal(parseUrlTimestamp('1m30s'), 90);
  assert.equal(parseUrlTimestamp('1h2m3s'), 3723);
  assert.equal(parseUrlTimestamp('-5'), undefined);
  assert.equal(parseUrlTimestamp('abc'), undefined);

  const parsed = parseUrlState('?v=dQw4w9WgXcQ&t=2m15s');
  assert.equal(parsed.videoId, 'dQw4w9WgXcQ');
  assert.equal(parsed.startTimeSeconds, 135);

  const built = buildAppUrl({
    currentView: 'watch',
    activeVideoYoutubeId: 'dQw4w9WgXcQ',
    startTimeSeconds: 135.8,
  });
  assert.equal(built, '/?v=dQw4w9WgXcQ&t=135');
});
