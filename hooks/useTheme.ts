'use client';

import { useEffect, useState, useCallback } from 'react';
import { ThemeMode } from '@/types';

export function useThemePreference() {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'dark';
    try {
      const savedMode = localStorage.getItem('nexttube_theme_mode') as ThemeMode | null;
      if (savedMode === 'dark' || savedMode === 'light' || savedMode === 'system') {
        return savedMode;
      }
      const legacyDark = localStorage.getItem('nexttube_dark_mode');
      if (legacyDark === 'false') return 'light';
    } catch {}
    return 'dark';
  });

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mql.addEventListener('change', onChange);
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
