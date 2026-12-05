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

export type SettingsTab = 'appearance' | 'playback' | 'interface' | 'privacy' | 'about' | 'sponsorblock' | 'dearrow' | 'community';
