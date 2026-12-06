import type {
  AccentColorId,
  HomepageSectionConfig,
  HomepageSectionId,
  PersonalizationSettings,
  PlaybackPreferences,
  ReducedMotionMode,
  UIDensity,
} from '@/types';

export interface AccentPreset {
  id: AccentColorId;
  label: string;
  swatch: string;
  light: string;
  lightHover: string;
  lightSoft: string;
  dark: string;
  darkHover: string;
  darkSoft: string;
}

export const ACCENT_PRESETS: Record<AccentColorId, AccentPreset> = {
  red: {
    id: 'red',
    label: 'Crimson Red',
    swatch: '#dc2626',
    light: '#dc2626',
    lightHover: '#b91c1c',
    lightSoft: 'rgba(220, 38, 38, 0.12)',
    dark: '#ef4444',
    darkHover: '#dc2626',
    darkSoft: 'rgba(239, 68, 68, 0.18)',
  },
  blue: {
    id: 'blue',
    label: 'Ocean Blue',
    swatch: '#2563eb',
    light: '#2563eb',
    lightHover: '#1d4ed8',
    lightSoft: 'rgba(37, 99, 235, 0.12)',
    dark: '#3b82f6',
    darkHover: '#2563eb',
    darkSoft: 'rgba(59, 130, 246, 0.2)',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald',
    swatch: '#059669',
    light: '#059669',
    lightHover: '#047857',
    lightSoft: 'rgba(5, 150, 105, 0.12)',
    dark: '#10b981',
    darkHover: '#059669',
    darkSoft: 'rgba(16, 185, 129, 0.2)',
  },
  violet: {
    id: 'violet',
    label: 'Electric Violet',
    swatch: '#7c3aed',
    light: '#7c3aed',
    lightHover: '#6d28d9',
    lightSoft: 'rgba(124, 58, 237, 0.12)',
    dark: '#8b5cf6',
    darkHover: '#7c3aed',
    darkSoft: 'rgba(139, 92, 246, 0.2)',
  },
  amber: {
    id: 'amber',
    label: 'Solar Amber',
    swatch: '#d97706',
    light: '#d97706',
    lightHover: '#b45309',
    lightSoft: 'rgba(217, 119, 6, 0.14)',
    dark: '#f59e0b',
    darkHover: '#d97706',
    darkSoft: 'rgba(245, 158, 11, 0.2)',
  },
  rose: {
    id: 'rose',
    label: 'Neon Rose',
    swatch: '#e11d48',
    light: '#e11d48',
    lightHover: '#be123c',
    lightSoft: 'rgba(225, 29, 72, 0.12)',
    dark: '#f43f5e',
    darkHover: '#e11d48',
    darkSoft: 'rgba(244, 63, 94, 0.2)',
  },
};

export const HOMEPAGE_SECTION_LABELS: Record<
  HomepageSectionId,
  { title: string; description: string }
> = {
  continueWatching: {
    title: 'Continue Watching',
    description: 'Resume partially watched videos from your local playback history',
  },
  forYou: {
    title: 'Recommended For You',
    description: 'Locally ranked videos based on your watch history, likes, and searches',
  },
  shorts: {
    title: 'Shorts Shelf',
    description: 'Horizontal carousel of trending short-form vertical videos',
  },
  subscribedHighlights: {
    title: 'From Your Subscriptions',
    description: 'Quick shelf of videos from channels you subscribe to',
  },
  trendingFeed: {
    title: 'Main Discovery Feed',
    description: 'Category-filtered and trending video grid',
  },
};

export const DEFAULT_HOMEPAGE_SECTIONS: HomepageSectionConfig[] = [
  { id: 'continueWatching', enabled: true },
  { id: 'forYou', enabled: true },
  { id: 'shorts', enabled: true },
  { id: 'subscribedHighlights', enabled: true },
  { id: 'trendingFeed', enabled: true },
];

export const DEFAULT_PERSONALIZATION_SETTINGS: PersonalizationSettings = {
  accentColor: 'red',
  density: 'comfortable',
  reducedMotion: 'system',
  sidebar: {
    showExploreTopics: true,
    showSavedShortcuts: true,
    showPlaylists: true,
    showSubscribedChannels: true,
    showInstallPrompt: true,
    defaultExpanded: true,
  },
  categories: {
    pinned: [],
    hidden: [],
    custom: [],
  },
  homepageSections: DEFAULT_HOMEPAGE_SECTIONS,
};

export const DEFAULT_PLAYBACK_PREFERENCES: PlaybackPreferences = {
  autoplayNext: true,
  defaultPlaybackRate: 1,
  defaultVolume: 100,
  startMuted: false,
  theaterMode: false,
  autoMiniPlayer: true,
  loopVideo: false,
  resumePlayback: true,
  preferredQuality: 'auto',
  dataSaver: false,
};

const VALID_ACCENTS = new Set<AccentColorId>(['red', 'blue', 'emerald', 'violet', 'amber', 'rose']);
const VALID_DENSITIES = new Set<UIDensity>(['comfortable', 'compact']);
const VALID_MOTIONS = new Set<ReducedMotionMode>(['system', 'reduce', 'normal']);
const VALID_SECTION_IDS = new Set<HomepageSectionId>([
  'continueWatching',
  'forYou',
  'shorts',
  'subscribedHighlights',
  'trendingFeed',
]);
const VALID_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const VALID_QUALITIES = new Set(['auto', '1080', '720', '480']);

export function normalizePersonalizationSettings(raw: unknown): PersonalizationSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_PERSONALIZATION_SETTINGS;
  }
  const obj = raw as Record<string, unknown>;

  const accentColor: AccentColorId =
    typeof obj.accentColor === 'string' && VALID_ACCENTS.has(obj.accentColor as AccentColorId)
      ? (obj.accentColor as AccentColorId)
      : DEFAULT_PERSONALIZATION_SETTINGS.accentColor;

  const density: UIDensity =
    typeof obj.density === 'string' && VALID_DENSITIES.has(obj.density as UIDensity)
      ? (obj.density as UIDensity)
      : DEFAULT_PERSONALIZATION_SETTINGS.density;

  const reducedMotion: ReducedMotionMode =
    typeof obj.reducedMotion === 'string' && VALID_MOTIONS.has(obj.reducedMotion as ReducedMotionMode)
      ? (obj.reducedMotion as ReducedMotionMode)
      : DEFAULT_PERSONALIZATION_SETTINGS.reducedMotion;

  const rawSidebar = (obj.sidebar && typeof obj.sidebar === 'object' ? obj.sidebar : {}) as Record<string, unknown>;
  const sidebar = {
    showExploreTopics:
      typeof rawSidebar.showExploreTopics === 'boolean'
        ? rawSidebar.showExploreTopics
        : DEFAULT_PERSONALIZATION_SETTINGS.sidebar.showExploreTopics,
    showSavedShortcuts:
      typeof rawSidebar.showSavedShortcuts === 'boolean'
        ? rawSidebar.showSavedShortcuts
        : DEFAULT_PERSONALIZATION_SETTINGS.sidebar.showSavedShortcuts,
    showPlaylists:
      typeof rawSidebar.showPlaylists === 'boolean'
        ? rawSidebar.showPlaylists
        : DEFAULT_PERSONALIZATION_SETTINGS.sidebar.showPlaylists,
    showSubscribedChannels:
      typeof rawSidebar.showSubscribedChannels === 'boolean'
        ? rawSidebar.showSubscribedChannels
        : DEFAULT_PERSONALIZATION_SETTINGS.sidebar.showSubscribedChannels,
    showInstallPrompt:
      typeof rawSidebar.showInstallPrompt === 'boolean'
        ? rawSidebar.showInstallPrompt
        : DEFAULT_PERSONALIZATION_SETTINGS.sidebar.showInstallPrompt,
    defaultExpanded:
      typeof rawSidebar.defaultExpanded === 'boolean'
        ? rawSidebar.defaultExpanded
        : DEFAULT_PERSONALIZATION_SETTINGS.sidebar.defaultExpanded,
  };

  const rawCategories = (
    obj.categories && typeof obj.categories === 'object' ? obj.categories : {}
  ) as Record<string, unknown>;
  const cleanStrArr = (v: unknown) =>
    Array.isArray(v)
      ? Array.from(new Set(v.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((s) => s.trim())))
      : [];

  const categories = {
    pinned: cleanStrArr(rawCategories.pinned),
    hidden: cleanStrArr(rawCategories.hidden).filter((c) => c !== 'All'),
    custom: cleanStrArr(rawCategories.custom).slice(0, 12),
  };

  let homepageSections: HomepageSectionConfig[] = [...DEFAULT_HOMEPAGE_SECTIONS];
  if (Array.isArray(obj.homepageSections)) {
    const seen = new Set<HomepageSectionId>();
    const parsed: HomepageSectionConfig[] = [];
    for (const item of obj.homepageSections) {
      if (item && typeof item === 'object') {
        const sec = item as Record<string, unknown>;
        if (typeof sec.id === 'string' && VALID_SECTION_IDS.has(sec.id as HomepageSectionId) && !seen.has(sec.id as HomepageSectionId)) {
          seen.add(sec.id as HomepageSectionId);
          parsed.push({
            id: sec.id as HomepageSectionId,
            enabled: typeof sec.enabled === 'boolean' ? sec.enabled : true,
          });
        }
      }
    }
    for (const def of DEFAULT_HOMEPAGE_SECTIONS) {
      if (!seen.has(def.id)) {
        parsed.push({ ...def });
      }
    }
    homepageSections = parsed;
  }

  return {
    accentColor,
    density,
    reducedMotion,
    sidebar,
    categories,
    homepageSections,
  };
}

export function normalizePlaybackPreferences(raw: unknown): PlaybackPreferences {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_PLAYBACK_PREFERENCES;
  }
  const obj = raw as Record<string, unknown>;

  const rawRate = typeof obj.defaultPlaybackRate === 'number' ? obj.defaultPlaybackRate : 1;
  const closestRate = VALID_RATES.reduce((prev, curr) =>
    Math.abs(curr - rawRate) < Math.abs(prev - rawRate) ? curr : prev
  );

  const rawVolume = typeof obj.defaultVolume === 'number' && !isNaN(obj.defaultVolume) ? obj.defaultVolume : 100;
  const clampedVolume = Math.max(0, Math.min(100, Math.round(rawVolume)));

  return {
    autoplayNext: typeof obj.autoplayNext === 'boolean' ? obj.autoplayNext : DEFAULT_PLAYBACK_PREFERENCES.autoplayNext,
    defaultPlaybackRate: closestRate,
    defaultVolume: clampedVolume,
    startMuted: typeof obj.startMuted === 'boolean' ? obj.startMuted : DEFAULT_PLAYBACK_PREFERENCES.startMuted,
    theaterMode: typeof obj.theaterMode === 'boolean' ? obj.theaterMode : DEFAULT_PLAYBACK_PREFERENCES.theaterMode,
    autoMiniPlayer:
      typeof obj.autoMiniPlayer === 'boolean' ? obj.autoMiniPlayer : DEFAULT_PLAYBACK_PREFERENCES.autoMiniPlayer,
    loopVideo: typeof obj.loopVideo === 'boolean' ? obj.loopVideo : DEFAULT_PLAYBACK_PREFERENCES.loopVideo,
    resumePlayback:
      typeof obj.resumePlayback === 'boolean' ? obj.resumePlayback : DEFAULT_PLAYBACK_PREFERENCES.resumePlayback,
    preferredQuality:
      typeof obj.preferredQuality === 'string' && VALID_QUALITIES.has(obj.preferredQuality)
        ? (obj.preferredQuality as PlaybackPreferences['preferredQuality'])
        : DEFAULT_PLAYBACK_PREFERENCES.preferredQuality,
    dataSaver: typeof obj.dataSaver === 'boolean' ? obj.dataSaver : DEFAULT_PLAYBACK_PREFERENCES.dataSaver,
  };
}

export function applyPersonalizationToDocument(
  settings: PersonalizationSettings,
  isDarkMode: boolean
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const preset = ACCENT_PRESETS[settings.accentColor] || ACCENT_PRESETS.red;

  root.style.setProperty('--accent', isDarkMode ? preset.dark : preset.light);
  root.style.setProperty('--accent-hover', isDarkMode ? preset.darkHover : preset.lightHover);
  root.style.setProperty('--accent-soft', isDarkMode ? preset.darkSoft : preset.lightSoft);
  root.dataset.accent = settings.accentColor;
  root.dataset.density = settings.density;

  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const shouldReduceMotion =
    settings.reducedMotion === 'reduce' || (settings.reducedMotion === 'system' && prefersReduced);

  root.classList.toggle('reduce-motion', shouldReduceMotion);
}
