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
  sanitizeSearchQuery,
  parseBoundedInt,
  buildSafeYouTubeChannelUrl,
  isSafeHttpUrl,
} from '@/lib/api-security';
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
