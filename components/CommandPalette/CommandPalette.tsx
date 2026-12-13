'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Home,
  Film,
  Tv,
  Flame,
  FolderHeart,
  Clock,
  ThumbsUp,
  History,
  Settings,
  Sun,
  Moon,
  Languages,
  Keyboard,
  ListVideo,
  X,
  CornerDownLeft,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';

interface CommandItem {
  id: string;
  label: string;
  group: 'navigation' | 'actions' | 'playlists' | 'searches';
  keywords: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ onClose }) => {
  const {
    setCurrentView,
    setSelectedCategory,
    setSearchQuery,
    addSearchHistory,
    isDarkMode,
    toggleDarkMode,
    setIsShortcutsModalOpen,
    playlists,
    searchHistory,
  } = useApp();
  const { toggleLocale, t } = useLanguage();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Capture focus before open, close on global Escape, and restore focus on unmount
  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onGlobalKeyDown, true);
      previousFocusRef.current?.focus?.();
    };
  }, [onClose]);

  const items = useMemo<CommandItem[]>(() => {
    const navigate = (view: Parameters<typeof setCurrentView>[0]) => {
      setSearchQuery('');
      if (view === 'home') setSelectedCategory('All');
      setCurrentView(view);
      onClose();
    };

    const list: CommandItem[] = [
      {
        id: 'nav-home',
        label: t('nav.home'),
        group: 'navigation',
        keywords: 'home beranda feed start',
        icon: <Home className="w-4 h-4" />,
        run: () => navigate('home'),
      },
      {
        id: 'nav-shorts',
        label: t('nav.shorts'),
        group: 'navigation',
        keywords: 'shorts reels vertical fyp',
        icon: <Film className="w-4 h-4 text-red-500" />,
        run: () => navigate('shorts'),
      },
      {
        id: 'nav-subscriptions',
        label: t('nav.subscriptions'),
        group: 'navigation',
        keywords: 'subscriptions langganan channels',
        icon: <Tv className="w-4 h-4 text-blue-500" />,
        run: () => navigate('subscriptions'),
      },
      {
        id: 'nav-trending',
        label: t('nav.trending'),
        group: 'navigation',
        keywords: 'trending viral popular',
        icon: <Flame className="w-4 h-4 text-orange-500" />,
        run: () => navigate('trending'),
      },
      {
        id: 'nav-library',
        label: t('nav.library'),
        group: 'navigation',
        keywords: 'library koleksi playlists folders sync',
        icon: <FolderHeart className="w-4 h-4 text-purple-500" />,
        run: () => navigate('library'),
      },
      {
        id: 'nav-watchLater',
        label: t('nav.watchLater'),
        group: 'navigation',
        keywords: 'watch later tonton nanti saved',
        icon: <Clock className="w-4 h-4 text-emerald-500" />,
        run: () => navigate('watchLater'),
      },
      {
        id: 'nav-liked',
        label: t('nav.liked'),
        group: 'navigation',
        keywords: 'liked videos disukai',
        icon: <ThumbsUp className="w-4 h-4 text-rose-500" />,
        run: () => navigate('liked'),
      },
      {
        id: 'nav-history',
        label: t('nav.history'),
        group: 'navigation',
        keywords: 'history riwayat watched',
        icon: <History className="w-4 h-4 text-amber-500" />,
        run: () => navigate('history'),
      },
      {
        id: 'nav-settings',
        label: t('nav.settings'),
        group: 'navigation',
        keywords: 'settings pengaturan sponsorblock dearrow theme backup',
        icon: <Settings className="w-4 h-4 text-gray-500" />,
        run: () => navigate('settings'),
      },
      {
        id: 'act-theme',
        label: t('cmd.toggleTheme'),
        group: 'actions',
        keywords: 'dark light mode theme tema gelap terang',
        icon: isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-500" />,
        run: () => {
          toggleDarkMode();
          onClose();
        },
      },
      {
        id: 'act-lang',
        label: t('cmd.toggleLanguage'),
        group: 'actions',
        keywords: 'language bahasa indonesia english id en i18n',
        icon: <Languages className="w-4 h-4 accent-text" />,
        run: () => {
          toggleLocale();
          onClose();
        },
      },
      {
        id: 'act-shortcuts',
        label: t('cmd.openShortcuts'),
        group: 'actions',
        keywords: 'shortcuts keyboard keys hotkeys pintasan',
        icon: <Keyboard className="w-4 h-4 text-gray-500" />,
        run: () => {
          onClose();
          setIsShortcutsModalOpen(true);
        },
      },
    ];

    for (const pl of playlists.slice(0, 6)) {
      list.push({
        id: `pl-${pl.id}`,
        label: pl.title,
        group: 'playlists',
        keywords: `playlist ${pl.title} ${pl.description || ''}`,
        icon: <ListVideo className="w-4 h-4 accent-text" />,
        run: () => navigate('library'),
      });
    }

    for (const kw of searchHistory.slice(0, 5)) {
      list.push({
        id: `search-${kw}`,
        label: kw,
        group: 'searches',
        keywords: `search cari ${kw}`,
        icon: <Search className="w-4 h-4 text-gray-400" />,
        run: () => {
          addSearchHistory(kw);
          setSearchQuery(kw);
          setCurrentView('home');
          onClose();
        },
      });
    }

    return list;
  }, [
    setCurrentView,
    setSelectedCategory,
    setSearchQuery,
    addSearchHistory,
    isDarkMode,
    toggleDarkMode,
    toggleLocale,
    setIsShortcutsModalOpen,
    playlists,
    searchHistory,
    t,
    onClose,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = q
      ? items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q)
        )
      : items;

    if (q) {
      return [
        ...matched,
        {
          id: 'act-search-youtube',
          label: t('cmd.searchYouTube', { query: query.trim() }),
          group: 'actions' as const,
          keywords: q,
          icon: <Search className="w-4 h-4 accent-text" />,
          run: () => {
            const trimmed = query.trim();
            addSearchHistory(trimmed);
            setSearchQuery(trimmed);
            setCurrentView('home');
            onClose();
          },
        },
      ];
    }
    return matched;
  }, [items, query, t, addSearchHistory, setSearchQuery, setCurrentView, onClose]);

  const safeIndex = Math.min(selectedIndex, Math.max(0, filteredItems.length - 1));

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filteredItems.length > 0 ? (prev + 1) % filteredItems.length : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filteredItems.length > 0
          ? (prev - 1 + filteredItems.length) % filteredItems.length
          : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredItems[safeIndex];
      if (target) target.run();
    }
  };

  return (
    <div
      id="command-palette-backdrop"
      className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="command-palette-modal"
        role="dialog"
        aria-modal="true"
        aria-label="NextTube Command Palette"
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl rounded-2xl bg-[var(--bg-main)] border border-[var(--border-default)] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-default)]">
          <Search className="w-4.5 h-4.5 text-gray-400 shrink-0" />
          <input
            ref={inputRef}
            id="command-palette-input"
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder={t('cmd.placeholder')}
            aria-label={t('cmd.placeholder')}
            className="flex-1 bg-transparent text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-0.5">
          {filteredItems.length === 0 ? (
            <p className="py-8 text-center text-xs text-gray-500 dark:text-gray-400">
              {t('cmd.noResults')}
            </p>
          ) : (
            filteredItems.map((item, idx) => {
              const isSelected = idx === safeIndex;
              return (
                <button
                  key={item.id}
                  id={`cmd-item-${item.id}`}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => item.run()}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'accent-soft-bg text-gray-900 dark:text-white font-semibold'
                      : 'text-gray-700 dark:text-gray-200 hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="shrink-0">{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {isSelected && (
                    <CornerDownLeft className="w-3.5 h-3.5 accent-text shrink-0" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-[var(--border-default)] bg-[var(--bg-secondary)] flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400">
          <span>{t('cmd.hintKeys')}</span>
          <span className="font-mono font-semibold">Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};
