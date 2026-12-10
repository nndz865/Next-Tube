import type { PageView } from '@/types';

export interface ParsedUrlState {
  videoId?: string;
  searchQuery?: string;
  channel?: string;
  view?: PageView;
  category?: string;
}

const ALLOWED_VIEWS = new Set<PageView>([
  'home',
  'shorts',
  'subscriptions',
  'library',
  'playlists',
  'history',
  'liked',
  'watchLater',
  'yourVideos',
  'trending',
  'settings',
]);

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Parses URL query parameters into validated navigation intent.
 * Supports: ?v=<ytId>, ?q=<query>, ?channel=<handle|id|name>, ?view=<PageView>, ?cat=<category>
 */
export function parseUrlState(search: string): ParsedUrlState {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const result: ParsedUrlState = {};

  const rawV = params.get('v')?.trim() || '';
  if (rawV) {
    const cleanV = rawV.replace(/^yt-/, '').trim();
    if (YOUTUBE_ID_RE.test(cleanV)) {
      result.videoId = cleanV;
      return result;
    }
  }

  const rawQ = params.get('q')?.trim() || '';
  if (rawQ) {
    result.searchQuery = rawQ.slice(0, 200);
    result.view = 'home';
    return result;
  }

  const rawChannel = params.get('channel')?.trim() || '';
  if (rawChannel) {
    result.channel = rawChannel.slice(0, 120);
    result.view = 'channel';
    return result;
  }

  const rawView = params.get('view')?.trim() as PageView | undefined;
  if (rawView && ALLOWED_VIEWS.has(rawView)) {
    result.view = rawView;
  }

  const rawCat = params.get('cat')?.trim() || '';
  if (rawCat && (!result.view || result.view === 'home')) {
    result.category = rawCat.slice(0, 60);
    result.view = 'home';
  }

  return result;
}

export interface BuildUrlInput {
  currentView: PageView;
  activeVideoYoutubeId?: string | null;
  searchQuery?: string;
  activeChannelParam?: string | null;
  selectedCategory?: string;
}

/**
 * Serializes current SPA state into a clean, shareable relative URL.
 */
export function buildAppUrl(input: BuildUrlInput, pathname = '/'): string {
  const params = new URLSearchParams();

  if (input.currentView === 'watch' && input.activeVideoYoutubeId) {
    const cleanId = input.activeVideoYoutubeId.replace(/^yt-/, '').trim();
    if (cleanId) {
      params.set('v', cleanId);
    }
  } else if (input.currentView === 'channel' && input.activeChannelParam) {
    params.set('channel', input.activeChannelParam.trim());
  } else if (input.currentView === 'home' && input.searchQuery && input.searchQuery.trim()) {
    params.set('q', input.searchQuery.trim());
  } else if (input.currentView !== 'home') {
    params.set('view', input.currentView);
  } else if (input.selectedCategory && input.selectedCategory !== 'All') {
    params.set('cat', input.selectedCategory);
  }

  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}
