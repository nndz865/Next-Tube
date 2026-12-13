'use client';

import { useCallback, useSyncExternalStore } from 'react';
import {
  CONTENT_FILTER_STORAGE_KEY,
  ContentFilterSettings,
  DEFAULT_CONTENT_FILTER_SETTINGS,
  normalizeContentFilterSettings,
  normalizeKeyword,
} from '@/lib/content-filter';

const FILTER_EVENT = 'nexttube-content-filter-updated';

let cachedRaw: string | null = null;
let cachedSnapshot: ContentFilterSettings = DEFAULT_CONTENT_FILTER_SETTINGS;

function getClientSnapshot(): ContentFilterSettings {
  if (typeof window === 'undefined') return DEFAULT_CONTENT_FILTER_SETTINGS;
  try {
    const raw = window.localStorage.getItem(CONTENT_FILTER_STORAGE_KEY);
    if (raw === cachedRaw) return cachedSnapshot;
    cachedRaw = raw;
    if (!raw) {
      cachedSnapshot = DEFAULT_CONTENT_FILTER_SETTINGS;
      return cachedSnapshot;
    }
    cachedSnapshot = normalizeContentFilterSettings(JSON.parse(raw));
    return cachedSnapshot;
  } catch {
    return DEFAULT_CONTENT_FILTER_SETTINGS;
  }
}

function getServerSnapshot(): ContentFilterSettings {
  return DEFAULT_CONTENT_FILTER_SETTINGS;
}

function subscribe(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener(FILTER_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(FILTER_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

function persistSettings(next: ContentFilterSettings) {
  if (typeof window === 'undefined') return;
  try {
    const normalized = normalizeContentFilterSettings(next);
    const serialized = JSON.stringify(normalized);
    cachedRaw = serialized;
    cachedSnapshot = normalized;
    window.localStorage.setItem(CONTENT_FILTER_STORAGE_KEY, serialized);
    window.dispatchEvent(new CustomEvent(FILTER_EVENT));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function useContentFilter() {
  const settings = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);

  const updateSettings = useCallback((partial: Partial<ContentFilterSettings>) => {
    const current = getClientSnapshot();
    persistSettings({ ...current, ...partial });
  }, []);

  const addBlockedKeyword = useCallback((rawKeyword: string) => {
    const clean = normalizeKeyword(rawKeyword);
    if (!clean) return;
    const current = getClientSnapshot();
    if (current.blockedKeywords.some((k) => k.toLowerCase() === clean.toLowerCase())) return;
    persistSettings({
      ...current,
      blockedKeywords: [...current.blockedKeywords, clean],
    });
  }, []);

  const removeBlockedKeyword = useCallback((keyword: string) => {
    const current = getClientSnapshot();
    persistSettings({
      ...current,
      blockedKeywords: current.blockedKeywords.filter(
        (k) => k.toLowerCase() !== keyword.toLowerCase()
      ),
    });
  }, []);

  const blockChannel = useCallback((channelKey: string) => {
    const clean = channelKey.trim().slice(0, 80);
    if (!clean) return;
    const current = getClientSnapshot();
    if (current.blockedChannelIds.some((c) => c.toLowerCase() === clean.toLowerCase())) return;
    persistSettings({
      ...current,
      blockedChannelIds: [...current.blockedChannelIds, clean],
    });
  }, []);

  const unblockChannel = useCallback((channelKey: string) => {
    const current = getClientSnapshot();
    persistSettings({
      ...current,
      blockedChannelIds: current.blockedChannelIds.filter(
        (c) => c.toLowerCase() !== channelKey.toLowerCase()
      ),
    });
  }, []);

  const resetContentFilter = useCallback(() => {
    persistSettings(DEFAULT_CONTENT_FILTER_SETTINGS);
  }, []);

  return {
    contentFilter: settings,
    updateContentFilter: updateSettings,
    addBlockedKeyword,
    removeBlockedKeyword,
    blockChannel,
    unblockChannel,
    resetContentFilter,
  };
}
