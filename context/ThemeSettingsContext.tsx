'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  AppearanceSettings,
  AppSettings,
  DeArrowSettings,
  InterfaceSettings,
  PlaybackSettings,
  SponsorBlockSettings,
  SponsorCategory,
  ThemeMode,
} from '@/types';
import { DEFAULT_SPONSORBLOCK_SETTINGS } from '@/lib/sponsorblock';
import { DEFAULT_DEARROW_SETTINGS } from '@/lib/dearrow';
import { getStoredItem, setStoredItem } from '@/lib/indexedDB';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  appearance: {
    theme: 'dark',
    density: 'comfortable',
    reducedMotion: 'system',
  },
  playback: {
    autoplayNext: true,
    defaultPlaybackRate: 1,
    defaultTheaterMode: false,
    autoMiniPlayer: true,
    defaultMuted: false,
  },
  interface: {
    language: 'en',
    sidebarBehavior: 'remember',
    thumbnailPreference: 'standard',
  },
};

interface ThemeSettingsContextType {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  isDarkMode: boolean;
  setIsDarkMode: (dark: boolean) => void;
  toggleDarkMode: () => void;

  appSettings: AppSettings;
  updateAppearanceSettings: (partial: Partial<AppearanceSettings>) => void;
  updatePlaybackSettings: (partial: Partial<PlaybackSettings>) => void;
  updateInterfaceSettings: (partial: Partial<InterfaceSettings>) => void;
  replaceAppSettings: (next: Partial<AppSettings>) => void;
  resetAllSettings: () => void;

  isTheaterMode: boolean;
  setIsTheaterMode: (theater: boolean) => void;
  toggleTheaterMode: () => void;

  sponsorBlockSettings: SponsorBlockSettings;
  setSponsorBlockSettings: React.Dispatch<React.SetStateAction<SponsorBlockSettings>>;
  updateSponsorBlockSettings: (partial: Partial<SponsorBlockSettings>) => void;
  toggleSponsorCategory: (category: SponsorCategory) => void;

  deArrowSettings: DeArrowSettings;
  setDeArrowSettings: React.Dispatch<React.SetStateAction<DeArrowSettings>>;
  updateDeArrowSettings: (partial: Partial<DeArrowSettings>) => void;
  resetDeArrowSettings: () => void;
}

const ThemeSettingsContext = createContext<ThemeSettingsContextType | undefined>(undefined);

export const ThemeSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [isTheaterMode, setIsTheaterMode] = useState<boolean>(false);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  const [sponsorBlockSettings, setSponsorBlockSettings] = useState<SponsorBlockSettings>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nexttube_sponsorblock_settings');
        if (saved) {
          const parsed = JSON.parse(saved);
          return {
            ...DEFAULT_SPONSORBLOCK_SETTINGS,
            ...parsed,
            categories: {
              ...DEFAULT_SPONSORBLOCK_SETTINGS.categories,
              ...(parsed.categories || {}),
            },
          };
        }
      } catch {}
    }
    return DEFAULT_SPONSORBLOCK_SETTINGS;
  });

  const [deArrowSettings, setDeArrowSettings] = useState<DeArrowSettings>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nexttube_dearrow_settings');
        if (saved) {
          return { ...DEFAULT_DEARROW_SETTINGS, ...JSON.parse(saved) };
        }
      } catch {}
    }
    return DEFAULT_DEARROW_SETTINGS;
  });

  // Hydrate appSettings + system media query
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mql.addEventListener('change', onChange);

    let cancelled = false;
    (async () => {
      try {
        const [savedSettings, legacyDark] = await Promise.all([
          getStoredItem<Partial<AppSettings> | null>('appSettings', null),
          getStoredItem<boolean | null>('isDarkMode', null),
        ]);
        if (cancelled) return;

        let initialTheme: ThemeMode = 'dark';
        try {
          const lsTheme = localStorage.getItem('nexttube_theme_mode') as ThemeMode | null;
          const lsLegacy = localStorage.getItem('nexttube_dark_mode');
          if (lsTheme === 'dark' || lsTheme === 'light' || lsTheme === 'system') {
            initialTheme = lsTheme;
          } else if (typeof legacyDark === 'boolean') {
            initialTheme = legacyDark ? 'dark' : 'light';
          } else if (lsLegacy === 'false') {
            initialTheme = 'light';
          }
        } catch {}

        if (savedSettings && typeof savedSettings === 'object') {
          const merged: AppSettings = {
            appearance: {
              ...DEFAULT_APP_SETTINGS.appearance,
              ...(savedSettings.appearance || {}),
              theme: savedSettings.appearance?.theme || initialTheme,
            },
            playback: {
              ...DEFAULT_APP_SETTINGS.playback,
              ...(savedSettings.playback || {}),
            },
            interface: {
              ...DEFAULT_APP_SETTINGS.interface,
              ...(savedSettings.interface || {}),
            },
          };
          setAppSettings(merged);
          setIsTheaterMode(Boolean(merged.playback.defaultTheaterMode));
        } else {
          setAppSettings((prev) => ({
            ...prev,
            appearance: { ...prev.appearance, theme: initialTheme },
          }));
        }
      } finally {
        if (!cancelled) setIsHydrated(true);
      }
    })();

    return () => {
      cancelled = true;
      mql.removeEventListener('change', onChange);
    };
  }, []);

  const themeMode = appSettings.appearance.theme;
  const isDarkMode = themeMode === 'dark' || (themeMode === 'system' && systemPrefersDark);

  // Sync theme, density, and reduced-motion attributes to <html>
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (isDarkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.dataset.density = appSettings.appearance.density;
    if (appSettings.appearance.reducedMotion === 'reduced') {
      root.dataset.reducedMotion = 'true';
    } else if (appSettings.appearance.reducedMotion === 'normal') {
      root.dataset.reducedMotion = 'false';
    } else {
      delete root.dataset.reducedMotion;
    }

    try {
      localStorage.setItem('nexttube_theme_mode', themeMode);
      localStorage.setItem('nexttube_dark_mode', isDarkMode ? 'true' : 'false');
    } catch {}
  }, [isDarkMode, themeMode, appSettings.appearance.density, appSettings.appearance.reducedMotion]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('appSettings', appSettings);
    setStoredItem('isDarkMode', isDarkMode);
  }, [appSettings, isDarkMode, isHydrated]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setAppSettings((prev) => ({
      ...prev,
      appearance: { ...prev.appearance, theme: mode },
    }));
  }, []);

  const setIsDarkMode = useCallback((dark: boolean) => {
    setThemeMode(dark ? 'dark' : 'light');
  }, [setThemeMode]);

  const toggleDarkMode = useCallback(() => {
    setAppSettings((prev) => {
      const curr = prev.appearance.theme;
      const currDark = curr === 'dark' || (curr === 'system' && systemPrefersDark);
      return {
        ...prev,
        appearance: { ...prev.appearance, theme: currDark ? 'light' : 'dark' },
      };
    });
  }, [systemPrefersDark]);

  const updateAppearanceSettings = useCallback((partial: Partial<AppearanceSettings>) => {
    setAppSettings((prev) => ({
      ...prev,
      appearance: { ...prev.appearance, ...partial },
    }));
  }, []);

  const updatePlaybackSettings = useCallback((partial: Partial<PlaybackSettings>) => {
    setAppSettings((prev) => ({
      ...prev,
      playback: { ...prev.playback, ...partial },
    }));
    if (typeof partial.defaultTheaterMode === 'boolean') {
      setIsTheaterMode(partial.defaultTheaterMode);
    }
  }, []);

  const updateInterfaceSettings = useCallback((partial: Partial<InterfaceSettings>) => {
    setAppSettings((prev) => ({
      ...prev,
      interface: { ...prev.interface, ...partial },
    }));
  }, []);

  const replaceAppSettings = useCallback((next: Partial<AppSettings>) => {
    setAppSettings((prev) => ({
      appearance: { ...prev.appearance, ...(next.appearance || {}) },
      playback: { ...prev.playback, ...(next.playback || {}) },
      interface: { ...prev.interface, ...(next.interface || {}) },
    }));
  }, []);

  const updateSponsorBlockSettings = useCallback((partial: Partial<SponsorBlockSettings>) => {
    setSponsorBlockSettings((prev) => {
      const next = { ...prev, ...partial };
      try {
        localStorage.setItem('nexttube_sponsorblock_settings', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const toggleSponsorCategory = useCallback((category: SponsorCategory) => {
    setSponsorBlockSettings((prev) => {
      const next = {
        ...prev,
        categories: {
          ...prev.categories,
          [category]: !prev.categories[category],
        },
      };
      try {
        localStorage.setItem('nexttube_sponsorblock_settings', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const updateDeArrowSettings = useCallback((partial: Partial<DeArrowSettings>) => {
    setDeArrowSettings((prev) => {
      const next = { ...prev, ...partial };
      try {
        localStorage.setItem('nexttube_dearrow_settings', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const resetDeArrowSettings = useCallback(() => {
    setDeArrowSettings(DEFAULT_DEARROW_SETTINGS);
    try {
      localStorage.setItem('nexttube_dearrow_settings', JSON.stringify(DEFAULT_DEARROW_SETTINGS));
    } catch {}
  }, []);

  const resetAllSettings = useCallback(() => {
    setAppSettings(DEFAULT_APP_SETTINGS);
    setSponsorBlockSettings(DEFAULT_SPONSORBLOCK_SETTINGS);
    setDeArrowSettings(DEFAULT_DEARROW_SETTINGS);
    setIsTheaterMode(false);
    try {
      localStorage.setItem('nexttube_sponsorblock_settings', JSON.stringify(DEFAULT_SPONSORBLOCK_SETTINGS));
      localStorage.setItem('nexttube_dearrow_settings', JSON.stringify(DEFAULT_DEARROW_SETTINGS));
    } catch {}
  }, []);

  const toggleTheaterMode = useCallback(() => {
    setIsTheaterMode((prev) => !prev);
  }, []);

  return (
    <ThemeSettingsContext.Provider
      value={{
        themeMode,
        setThemeMode,
        isDarkMode,
        setIsDarkMode,
        toggleDarkMode,
        appSettings,
        updateAppearanceSettings,
        updatePlaybackSettings,
        updateInterfaceSettings,
        replaceAppSettings,
        resetAllSettings,
        isTheaterMode,
        setIsTheaterMode,
        toggleTheaterMode,
        sponsorBlockSettings,
        setSponsorBlockSettings,
        updateSponsorBlockSettings,
        toggleSponsorCategory,
        deArrowSettings,
        setDeArrowSettings,
        updateDeArrowSettings,
        resetDeArrowSettings,
      }}
    >
      {children}
    </ThemeSettingsContext.Provider>
  );
};

export const useThemeSettings = () => {
  const ctx = useContext(ThemeSettingsContext);
  if (!ctx) {
    throw new Error('useThemeSettings must be used within a ThemeSettingsProvider');
  }
  return ctx;
};
