export type ThemeMode = 'dark' | 'light' | 'system';
export type LayoutDensity = 'comfortable' | 'compact';
export type MotionPreference = 'system' | 'reduced' | 'normal';
export type AppLanguage = 'en' | 'id';
export type SidebarBehavior = 'remember' | 'expanded' | 'collapsed';
export type ThumbnailPreference = 'standard' | 'compact' | 'dearrow';

export interface AppearanceSettings {
  theme: ThemeMode;
  density: LayoutDensity;
  reducedMotion: MotionPreference;
}

export interface PlaybackSettings {
  autoplayNext: boolean;
  defaultPlaybackRate: number;
  defaultTheaterMode: boolean;
  autoMiniPlayer: boolean;
  defaultMuted: boolean;
}

export interface InterfaceSettings {
  language: AppLanguage;
  sidebarBehavior: SidebarBehavior;
  thumbnailPreference: ThumbnailPreference;
}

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

export interface AppSettings {
  appearance: AppearanceSettings;
  playback: PlaybackSettings;
  interface: InterfaceSettings;
}
