export interface Video {
  id: string;
  youtubeId: string;
  title: string;
  description: string;
  channelTitle: string;
  channelId: string;
  channelAvatar: string;
  subscriberCount: string;
  verified?: boolean;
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

export interface Comment {
  id: string;
  videoId: string;
  authorName: string;
  authorAvatar: string;
  text: string;
  likes: number;
  isLiked?: boolean;
  createdAt: string;
  pinned?: boolean;
}

export interface Playlist {
  id: string;
  title: string;
  thumbnailUrl: string;
  videoCount: number;
  channelTitle: string;
  channelId?: string;
  updatedAt?: string;
}

export interface Channel {
  id: string;
  title: string;
  avatar: string;
  banner?: string;
  handle?: string;
  subscribers: string;
  verified: boolean;
  isSubscribed?: boolean;
  videosCount: number;
  description: string;
  joinedDate?: string;
  viewsCount?: string;
  links?: { title: string; url: string }[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  handle: string;
}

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
  | 'yourVideos'
  | 'trending'
  | 'settings'
  | 'channel';

export type SponsorCategory =
  | 'sponsor'
  | 'intro'
  | 'outro'
  | 'selfpromo'
  | 'interaction'
  | 'music_offtopic'
  | 'preview'
  | 'filler';

export interface SponsorSegment {
  category: SponsorCategory;
  actionType: 'skip' | 'mute' | 'full' | string;
  segment: [number, number]; // [startTimeSeconds, endTimeSeconds]
  UUID: string;
  videoDuration?: number;
  votes?: number;
  locked?: number;
}

export interface SponsorBlockSettings {
  enabled: boolean;
  categories: {
    sponsor: boolean;
    intro: boolean;
    outro: boolean;
    selfpromo: boolean;
    interaction: boolean;
    music_offtopic: boolean;
    preview: boolean;
    filler: boolean;
  };
  showSkipNotice: boolean;
  autoSkip: boolean;
}

export interface DeArrowSettings {
  enabled: boolean;
  alternativeTitles: boolean;
  alternativeThumbnails: boolean;
}

export interface DeArrowTitle {
  title: string;
  original: boolean;
  votes: number;
  locked: boolean;
  UUID: string;
}

export interface DeArrowThumbnail {
  timestamp: number | null;
  original: boolean;
  votes: number;
  locked: boolean;
  UUID: string;
}

export interface DeArrowBranding {
  titles: DeArrowTitle[];
  thumbnails: DeArrowThumbnail[];
  randomTime?: number | null;
  videoDuration?: number | null;
}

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


