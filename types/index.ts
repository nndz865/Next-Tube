import type { Video } from './video';

export * from './video';
export * from './channel';
export * from './playlist';
export * from './profile';
export * from './settings';

export interface NotificationItem {
  id: string;
  title: string;
  channelName: string;
  channelAvatar: string;
  channelId?: string;
  timeAgo: string;
  thumbnail: string;
  isRead: boolean;
  videoId: string;
  type?: 'video' | 'shorts' | 'upload';
}

export type PageView =
  | 'home'
  | 'shorts'
  | 'watch'
  | 'subscriptions'
  | 'library'
  | 'history'
  | 'liked'
  | 'watchLater'
  | 'playlists'
  | 'yourVideos'
  | 'trending'
  | 'settings'
  | 'channel';

export type SettingsTab =
  | 'appearance'
  | 'playback'
  | 'interface'
  | 'privacy'
  | 'about'
  | 'sponsorblock'
  | 'dearrow'
  | 'community';

export type AccentColorId = 'red' | 'blue' | 'emerald' | 'violet' | 'amber' | 'rose';
export type UIDensity = 'comfortable' | 'compact';
export type ReducedMotionMode = 'system' | 'reduce' | 'normal';
export type HomepageSectionId =
  | 'continueWatching'
  | 'forYou'
  | 'shorts'
  | 'subscribedHighlights'
  | 'trendingFeed';

export interface SidebarConfig {
  showExploreTopics: boolean;
  showSavedShortcuts: boolean;
  showPlaylists: boolean;
  showSubscribedChannels: boolean;
  showInstallPrompt: boolean;
  defaultExpanded: boolean;
}

export interface CategoryPreferences {
  pinned: string[];
  hidden: string[];
  custom: string[];
}

export interface HomepageSectionConfig {
  id: HomepageSectionId;
  enabled: boolean;
}

export interface PersonalizationSettings {
  accentColor: AccentColorId;
  density: UIDensity;
  reducedMotion: ReducedMotionMode;
  sidebar: SidebarConfig;
  categories: CategoryPreferences;
  homepageSections: HomepageSectionConfig[];
}

export interface PlaybackPreferences {
  autoplayNext: boolean;
  defaultPlaybackRate: number;
  defaultVolume: number;
  startMuted: boolean;
  theaterMode: boolean;
  autoMiniPlayer: boolean;
  loopVideo: boolean;
  resumePlayback: boolean;
  preferredQuality: 'auto' | '1080' | '720' | '480';
  dataSaver: boolean;
}

export interface WatchProgressEntry {
  videoId: string;
  currentTime: number;
  duration: number;
  updatedAt: number;
}

export interface SearchHistoryEntry {
  query: string;
  searchedAt: number;
  count: number;
  pinned?: boolean;
}

export interface PlaylistFolder {
  id: string;
  name: string;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface CustomPlaylist {
  id: string;
  title: string;
  description?: string;
  folderId: string | null;
  videoIds: string[];
  createdAt: number;
  updatedAt: number;
}

export type LibrarySortOption =
  | 'recent'
  | 'title-asc'
  | 'title-desc'
  | 'views-desc'
  | 'duration-asc'
  | 'duration-desc'
  | 'channel-asc';

export type DurationFilter = 'all' | 'short' | 'medium' | 'long' | 'live';

export type WatchedFilter = 'all' | 'watched' | 'unwatched';

export interface SmartCollection {
  id: string;
  title: string;
  subtitle: string;
  icon: 'clock' | 'flame' | 'radio' | 'sparkles' | 'history' | 'bookmark' | 'tv';
  videos: Video[];
}

export interface DuplicateGroup {
  youtubeId: string;
  title: string;
  thumbnailUrl: string;
  occurrences: {
    listId: string;
    listName: string;
    videoId: string;
    count: number;
  }[];
}

export interface DuplicateReport {
  totalDuplicates: number;
  groups: DuplicateGroup[];
}
