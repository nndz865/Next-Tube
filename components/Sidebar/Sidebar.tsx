'use client';

import React from 'react';
import Link from 'next/link';
import {
  Home,
  Flame,
  Tv,
  Settings,
  History,
  Clock,
  ThumbsUp,
  Compass,
  Radio,
  Lightbulb,
  Video,
  ChevronRight,
  Code2,
  X,
  Download,
  FolderHeart,
  ListVideo,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { PageView } from '@/types';
import { NextTubeLogo } from '@/components/Navbar/NextTubeLogo';
import { ShortsIcon } from '@/components/Icons/ShortsIcon';

export const Sidebar: React.FC = () => {
  const {
    isSidebarOpen,
    toggleSidebar,
    currentView,
    setCurrentView,
    setActiveVideo,
    likedVideoIds,
    watchLaterIds,
    historyVideoIds,
    setSelectedCategory,
    setSearchQuery,
    channels,
    subscribedChannelIds,
    openChannel,
    playlists,
    personalization,
    playbackPreferences,
    dismissMiniPlayer,
  } = useApp();
  const { t } = useLanguage();

  const { sidebar: sidebarCfg, density } = personalization;
  const itemPad = density === 'compact' ? 'py-1.5' : 'py-2.5';
  const subItemPad = density === 'compact' ? 'py-1.5' : 'py-2';

  const handleNavClick = (view: PageView, category?: string) => {
    if (
      view === 'shorts' ||
      (currentView === 'watch' && view !== 'watch' && !playbackPreferences.autoMiniPlayer)
    ) {
      dismissMiniPlayer();
    }
    setSearchQuery('');
    setCurrentView(view);
    if (category) {
      setSelectedCategory(category);
    } else if (view === 'home') {
      setSelectedCategory('All');
    }
  };

  const subscribedChannelsPreview = channels
    .filter((c) => subscribedChannelIds.includes(c.id))
    .slice(0, 6);

  const sidebarContent = (
    <>
      {/* SECTION 1: MAIN NAVIGATION */}
      <div className="space-y-1 pb-3 border-b border-gray-200 dark:border-[#272727]">
        <button
          id="sidebar-nav-home"
          onClick={() => handleNavClick('home')}
          className={`w-full flex items-center gap-4 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
            currentView === 'home'
              ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold'
              : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#1f1f1f]'
          }`}
        >
          <Home className="w-5 h-5 shrink-0" />
          <span className="truncate">{t('nav.home')}</span>
        </button>

        <button
          id="sidebar-nav-shorts"
          onClick={() => handleNavClick('shorts')}
          className={`w-full flex items-center gap-4 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
            currentView === 'shorts'
              ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold'
              : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#1f1f1f]'
          }`}
        >
          <ShortsIcon
            className={`w-5 h-5 shrink-0 ${currentView === 'shorts' ? 'text-red-600 dark:text-red-400' : 'text-gray-700 dark:text-gray-300'}`}
            isActive={currentView === 'shorts'}
          />
          <span className="truncate">{t('nav.shorts')}</span>
        </button>

        <button
          id="sidebar-nav-subscriptions"
          onClick={() => handleNavClick('subscriptions')}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
            currentView === 'subscriptions'
              ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold'
              : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#1f1f1f]'
          }`}
        >
          <div className="flex items-center gap-4 min-w-0">
            <Tv className="w-5 h-5 shrink-0 text-blue-500" />
            <span className="truncate">{t('nav.subscriptions')}</span>
          </div>
          {subscribedChannelIds.length > 0 && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-bold shrink-0">
              {subscribedChannelIds.length}
            </span>
          )}
        </button>

        <button
          id="sidebar-nav-trending"
          onClick={() => handleNavClick('trending')}
          className={`w-full flex items-center gap-4 px-3 ${itemPad} rounded-xl text-sm font-medium transition-colors cursor-pointer ${
            currentView === 'trending'
              ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold'
              : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#1f1f1f]'
          }`}
        >
          <Flame className="w-5 h-5 text-red-500 shrink-0" />
          <span className="truncate">{t('nav.trending')}</span>
        </button>

        <button
          id="sidebar-nav-library"
          onClick={() => handleNavClick('library')}
          className={`w-full flex items-center justify-between px-3 ${itemPad} rounded-xl text-sm font-medium transition-colors cursor-pointer ${
            currentView === 'library'
              ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold'
              : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#1f1f1f]'
          }`}
        >
          <div className="flex items-center gap-4 min-w-0">
            <FolderHeart className="w-5 h-5 shrink-0 accent-text" />
            <span className="truncate">{t('nav.library')}</span>
          </div>
          {playlists.length > 0 && (
            <span className="text-xs text-gray-400 font-mono shrink-0">{playlists.length}</span>
          )}
        </button>

        <button
          id="sidebar-nav-settings"
          onClick={() => handleNavClick('settings')}
          className={`w-full flex items-center gap-4 px-3 ${itemPad} rounded-xl text-sm font-medium transition-colors cursor-pointer ${
            currentView === 'settings'
              ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold'
              : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#1f1f1f]'
          }`}
        >
          <Settings className="w-5 h-5 shrink-0" />
          <span className="truncate">{t('nav.settings')}</span>
        </button>
      </div>

      {/* SECTION 2: SAVED & PLAYLISTS (Configurable) */}
      {sidebarCfg.showSavedShortcuts && (
        <div className="pt-3 pb-3 border-b border-gray-200 dark:border-[#272727] space-y-1">
          <div className="px-3 py-1 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
            {t('nav.savedSection')}
          </div>

          <button
            id="sidebar-nav-history"
            onClick={() => handleNavClick('history')}
            className={`w-full flex items-center justify-between px-3 ${subItemPad} rounded-xl text-sm font-medium transition-colors cursor-pointer ${
              currentView === 'history'
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold'
                : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#1f1f1f]'
            }`}
          >
            <div className="flex items-center gap-4 min-w-0">
              <History className="w-5 h-5 shrink-0 text-amber-500" />
              <span className="truncate">{t('nav.history')}</span>
            </div>
            <span className="text-xs text-gray-400 font-mono shrink-0">{historyVideoIds.length}</span>
          </button>

          <button
            id="sidebar-nav-watch-later"
            onClick={() => handleNavClick('watchLater')}
            className={`w-full flex items-center justify-between px-3 ${subItemPad} rounded-xl text-sm font-medium transition-colors cursor-pointer ${
              currentView === 'watchLater'
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold'
                : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#1f1f1f]'
            }`}
          >
            <div className="flex items-center gap-4 min-w-0">
              <Clock className="w-5 h-5 shrink-0 text-emerald-500" />
              <span className="truncate">{t('nav.watchLater')}</span>
            </div>
            <span className="text-xs text-gray-400 font-mono shrink-0">{watchLaterIds.length}</span>
          </button>

          <button
            id="sidebar-nav-liked"
            onClick={() => handleNavClick('liked')}
            className={`w-full flex items-center justify-between px-3 ${subItemPad} rounded-xl text-sm font-medium transition-colors cursor-pointer ${
              currentView === 'liked'
                ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold'
                : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#1f1f1f]'
            }`}
          >
            <div className="flex items-center gap-4 min-w-0">
              <ThumbsUp className="w-5 h-5 shrink-0 text-rose-500" />
              <span className="truncate">{t('nav.liked')}</span>
            </div>
            <span className="text-xs text-gray-400 font-mono shrink-0">{likedVideoIds.length}</span>
          </button>
        </div>
      )}

      {/* SECTION 2B: CUSTOM PLAYLISTS QUICK LIST (Configurable) */}
      {sidebarCfg.showPlaylists && playlists.length > 0 && (
        <div className="pt-3 pb-3 border-b border-gray-200 dark:border-[#272727] space-y-0.5">
          <h4 className="px-3 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
            Playlists
          </h4>
          {playlists.slice(0, 5).map((pl) => (
            <button
              key={`sb-pl-${pl.id}`}
              onClick={() => handleNavClick('library')}
              className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl text-xs font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#1f1f1f] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <ListVideo className="w-4 h-4 text-gray-400 shrink-0" />
                <span className="truncate">{pl.title}</span>
              </div>
              <span className="text-[10px] text-gray-400 font-mono">{pl.videoIds.length}</span>
            </button>
          ))}
        </div>
      )}

      {/* SECTION 2C: SUBSCRIBED CHANNELS QUICK LIST (Configurable) */}
      {sidebarCfg.showSubscribedChannels && subscribedChannelsPreview.length > 0 && (
        <div className="pt-3 pb-3 border-b border-gray-200 dark:border-[#272727] space-y-0.5">
          <h4 className="px-3 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1.5">
            Subscriptions
          </h4>
          {subscribedChannelsPreview.map((ch) => (
            <button
              key={`sb-ch-${ch.id}`}
              onClick={() => openChannel(ch)}
              className="w-full flex items-center gap-3 px-3 py-1.5 rounded-xl text-xs font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#1f1f1f] transition-colors cursor-pointer"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ch.avatar}
                alt={ch.title}
                className="w-5 h-5 rounded-full object-cover shrink-0 border border-[var(--border-default)]"
                referrerPolicy="no-referrer"
              />
              <span className="truncate">{ch.title}</span>
            </button>
          ))}
        </div>
      )}

      {/* SECTION 3: EXPLORE CATEGORIES (Configurable) */}
      {sidebarCfg.showExploreTopics && (
        <div className="pt-3 pb-3 border-b border-gray-200 dark:border-[#272727]">
          <h4 className="px-3 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
            Explore Topics
          </h4>
          <div className="space-y-0.5">
            {[
              { label: 'Trending Viral', icon: Flame, category: 'Trending' },
              { label: 'Coding & Tech', icon: Lightbulb, category: 'Coding' },
              { label: 'Next.js & React', icon: Video, category: 'Next.js' },
              { label: 'AI & Machine Learning', icon: Radio, category: 'Artificial Intelligence' },
              { label: 'Web Development', icon: Compass, category: 'Web Development' },
            ].map((cat) => (
              <button
                key={cat.label}
                id={`explore-cat-${cat.category.replace(/\s+/g, '-').toLowerCase()}`}
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory(cat.category);
                  setCurrentView('home');
                  setActiveVideo(null);
                }}
                className="w-full flex items-center gap-4 px-3 py-2 rounded-xl text-xs font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-[#1f1f1f] transition-colors cursor-pointer"
              >
                <cat.icon className="w-4 h-4 text-gray-500 shrink-0" />
                <span className="truncate">{cat.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* PWA INSTALL PROMPT IN SIDEBAR (Configurable) */}
      {sidebarCfg.showInstallPrompt && (
        <div className="pt-3 px-1">
          <button
            id="sidebar-install-app-btn"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('open-pwa-install'));
              }
            }}
            className="w-full p-2.5 accent-soft-bg border border-[var(--border-default)] hover:border-[var(--accent)] rounded-xl flex items-center justify-between gap-2 group transition-all text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icon.svg" alt="App Icon" className="w-5 h-5 shrink-0 object-contain" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-gray-900 dark:text-white truncate group-hover:text-[var(--accent)] transition-colors">
                  Install NextTube
                </p>
                <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
                  Home Screen / Desktop
                </p>
              </div>
            </div>
            <Download className="w-4 h-4 accent-text shrink-0 group-hover:scale-110 transition-transform" />
          </button>
        </div>
      )}

      {/* DEVELOPER CREDIT IN SIDEBAR */}
      <div className="pt-2 px-1">
        <div className="p-2.5 bg-gray-50 dark:bg-[#181818] border border-gray-200/80 dark:border-[#282828] rounded-xl">
          <div className="flex items-center gap-1.5 mb-0.5 text-gray-500 dark:text-gray-400 font-medium text-[11px]">
            <Code2 className="w-3.5 h-3.5 text-red-500" />
            <span>Developer</span>
          </div>
          <p className="text-xs font-semibold text-gray-900 dark:text-gray-100 truncate">
            SANN404 FORUM GROUP
          </p>
        </div>
      </div>

      {/* FOOTER */}
      <div className="pt-4 px-3 text-[11px] text-gray-400 dark:text-gray-500 space-y-2 pb-16 md:pb-6">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 leading-relaxed">
          <Link href="/terms" className="hover:text-[var(--text-primary)] hover:underline">
            Terms
          </Link>
          <span>&bull;</span>
          <Link href="/privacy" className="hover:text-[var(--text-primary)] hover:underline">
            Privacy
          </Link>
          <span>&bull;</span>
          <a
            href="https://github.com/sannnproject/Next-Tube/issues/new"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[var(--text-primary)] hover:underline"
          >
            Feedback
          </a>
        </div>
        <p className="pt-1 text-gray-500 dark:text-gray-600 font-mono text-[10px]">
          &copy; 2026 SANN404 FORUM GROUP
        </p>
      </div>
    </>
  );

  return (
    <>
      {/* MOBILE DRAWER */}
      {isSidebarOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            id="mobile-sidebar-backdrop"
            onClick={toggleSidebar}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
          />

          {/* Slide-in Drawer Container */}
          <aside
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            className="relative w-72 max-w-[80vw] h-full bg-[var(--bg-main)] border-r border-[var(--border-default)] py-3 px-3 overflow-y-auto select-none z-50 flex flex-col shadow-2xl animate-in slide-in-from-left duration-250 [&::-webkit-scrollbar]:hidden"
          >
            {/* Header with Close and Logo */}
            <div className="flex items-center justify-between pb-3 mb-2 px-1 border-b border-gray-200 dark:border-[#272727]">
              <NextTubeLogo size="sm" showText={true} />

              <button
                id="close-mobile-sidebar-btn"
                onClick={toggleSidebar}
                className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-[#272727] text-gray-600 dark:text-gray-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
              className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden"
              onClick={() => toggleSidebar()}
            >
              {sidebarContent}
            </div>
          </aside>
        </div>
      )}

      {/* DESKTOP SIDEBAR */}
      {!isSidebarOpen ? (
        /* MINI SIDEBAR (desktop collapsed) */
        <aside className="hidden md:flex flex-col items-center w-18 shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] py-3 bg-[var(--bg-main)] border-r border-[var(--border-default)] select-none z-30 transition-all">
          {[
            { icon: Home, label: t('nav.home'), view: 'home' as PageView },
            { customIcon: ShortsIcon, label: t('nav.shorts'), view: 'shorts' as PageView },
            { icon: Tv, label: t('nav.subscriptions'), view: 'subscriptions' as PageView },
            { icon: FolderHeart, label: t('nav.library'), view: 'library' as PageView },
            { icon: Flame, label: t('nav.trending'), view: 'trending' as PageView },
            { icon: Settings, label: t('nav.settings'), view: 'settings' as PageView },
          ].map((item) => {
            const isActive = currentView === item.view;
            const Icon = item.icon;
            const CustomIcon = item.customIcon;
            return (
              <button
                key={item.label}
                id={`mini-nav-${item.view}`}
                onClick={() => handleNavClick(item.view)}
                className={`w-16 py-3 flex flex-col items-center justify-center rounded-xl transition-colors my-0.5 ${
                  isActive
                    ? 'bg-gray-100 dark:bg-[#272727] text-gray-900 dark:text-white font-medium'
                    : 'text-gray-700 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-[#222222]'
                }`}
              >
                {CustomIcon ? (
                  <CustomIcon
                    className={`w-5 h-5 mb-1 ${isActive ? 'text-red-600 dark:text-red-400' : 'text-gray-700 dark:text-gray-400'}`}
                    isActive={isActive}
                  />
                ) : Icon ? (
                  <Icon className="w-5 h-5 mb-1" />
                ) : null}
                <span className="text-[10px] tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </aside>
      ) : (
        /* FULL DESKTOP SIDEBAR */
        <aside
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          className="hidden md:block w-60 shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto overscroll-y-contain bg-[var(--bg-main)] border-r border-[var(--border-default)] py-3 px-2 select-none z-30 [&::-webkit-scrollbar]:hidden"
        >
          {sidebarContent}
        </aside>
      )}
    </>
  );
};
