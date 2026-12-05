'use client';

import { useEffect, useState, useCallback } from 'react';
import { ThemeMode } from '@/types';

export function useThemePreference() {
  const [themeMode, setThemeModeState] = useState<ThemeMode>('dark');
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mql.addEventListener('change', onChange);

    try {
      const savedMode = localStorage.getItem('nexttube_theme_mode') as ThemeMode | null;
      if (savedMode === 'dark' || savedMode === 'light' || savedMode === 'system') {
        setThemeModeState(savedMode);
      } else {
        const legacyDark = localStorage.getItem('nexttube_dark_mode');
        if (legacyDark === 'false') setThemeModeState('light');
      }
    } catch {}

    return () => mql.removeEventListener('change', onChange);
  }, []);

  const isDarkMode = themeMode === 'dark' || (themeMode === 'system' && systemPrefersDark);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('nexttube_theme_mode', themeMode);
      localStorage.setItem('nexttube_dark_mode', isDarkMode ? 'true' : 'false');
    } catch {}
  }, [themeMode, isDarkMode]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
  }, []);

  const toggleDarkMode = useCallback(() => {
    setThemeModeState((prev) => {
      if (prev === 'system') return systemPrefersDark ? 'light' : 'dark';
      return prev === 'dark' ? 'light' : 'dark';
    });
  }, [systemPrefersDark]);

  return { themeMode, setThemeMode, isDarkMode, toggleDarkMode };
}
