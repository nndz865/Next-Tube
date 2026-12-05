'use client';

import React, { useEffect } from 'react';
import {
  Home,
  Flame,
  Tv,
  History,
  Clock,
  Heart,
  Compass,
  ListVideo,
  FolderHeart,
  Palette,
  PlayCircle,
  Shield,
  Info,
  X,
  Download,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { PageView, SettingsTab } from '@/types';
import { NextTubeLogo } from '@/components/Navbar/NextTubeLogo';
import { ShortsIcon } from '@/components/Icons/ShortsIcon';
import { ChannelAvatar } from '@/components/common';
import { usePWAInstall } from '@/hooks/usePWAInstall';

export const Sidebar: React.FC = () => {
  const {
    isSidebarOpen,
    toggleSidebar,
    setIsSidebarOpen,
    currentView,
    setCurrentView,
    activeVideo,
    setActiveVideo,
    likedVideoIds,
    watchLaterIds,
    historyVideoIds,
    playlists,
    setSelectedCategory,
    setSearchQuery,
    channels,
    subscribedChannelIds,
    openChannel,
    settingsTab,
    openSettingsSection,
  } = useApp();

  const { isStandalone, openInstallGuide } = usePWAInstall();

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!isSidebarOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && window.innerWidth < 768) {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isSidebarOpen, setIsSidebarOpen]);

  const handleNavClick = (view: PageView, category?: string) => {
    setCurrentView(view);
    if (view !== 'watch') {
      setActiveVideo(null);
    }
    if (category) {
      setSelectedCategory(category);
    } else if (view === 'home') {
      setSelectedCategory('All');
      setSearchQuery('');
    }
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }
  };

  const handleSettingsNav = (tab: SettingsTab) => {
    openSettingsSection(tab);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }
  };

  const subscribedChannels = subscribedChannelIds
    .map((id) => channels.find((c) => c.id === id || c.title.toLowerCase() === id.toLowerCase()))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  const navButtonClass = (active: boolean) =>
    `w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-sm transition-colors cursor-pointer ${
      active
        ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold'
        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] font-medium'
    }`;

  const sidebarContent = (
    <nav aria-label="Main navigation" className="space-y-4">
      {/* HOME */}
      <div className="space-y-0.5 pb-3 border-b border-[var(--border-default)]">
        <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          Home
        </p>

        <button
          id="sidebar-nav-home"
          type="button"
          onClick={() => handleNavClick('home')}
          aria-current={currentView === 'home' && !activeVideo ? 'page' : undefined}
          className={navButtonClass(currentView === 'home' && !activeVideo)}
        >
          <span className="flex items-center gap-3.5 min-w-0">
            <Home className="w-5 h-5 shrink-0" />
            <span className="truncate">Home</span>
          </span>
        </button>

        <button
          id="sidebar-nav-shorts"
          type="button"
          onClick={() => handleNavClick('shorts')}
          aria-current={currentView === 'shorts' ? 'page' : undefined}
          className={navButtonClass(currentView === 'shorts')}
        >
          <span className="flex items-center gap-3.5 min-w-0">
            <ShortsIcon className="w-5 h-5 shrink-0" isActive={currentView === 'shorts'} />
            <span className="truncate">Shorts</span>
          </span>
        </button>

        <button
          id="sidebar-nav-explore"
          type="button"
          onClick={() => handleNavClick('home', '🔥 Rame & Viral')}
          className={navButtonClass(false)}
        >
          <span className="flex items-center gap-3.5 min-w-0">
            <Compass className="w-5 h-5 shrink-0" />
            <span className="truncate">Explore</span>
          </span>
        </button>

        <button
          id="sidebar-nav-trending"
          type="button"
          onClick={() => handleNavClick('trending')}
          aria-current={currentView === 'trending' ? 'page' : undefined}
          className={navButtonClass(currentView === 'trending')}
        >
          <span className="flex items-center gap-3.5 min-w-0">
            <Flame className="w-5 h-5 shrink-0 text-[#FF0033]" />
            <span className="truncate">Trending</span>
          </span>
        </button>
      </div>

      {/* LIBRARY */}
      <div className="space-y-0.5 pb-3 border-b border-[var(--border-default)]">
        <button
          id="sidebar-nav-library"
          type="button"
          onClick={() => handleNavClick('library')}
          aria-current={currentView === 'library' ? 'page' : undefined}
          className={navButtonClass(currentView === 'library')}
        >
          <span className="flex items-center gap-3.5 min-w-0">
            <FolderHeart className="w-5 h-5 shrink-0" />
            <span className="truncate font-bold">Library</span>
          </span>
        </button>

        <button
          id="sidebar-nav-history"
          type="button"
          onClick={() => handleNavClick('history')}
          aria-current={currentView === 'history' ? 'page' : undefined}
          className={navButtonClass(currentView === 'history')}
        >
          <span className="flex items-center gap-3.5 min-w-0">
            <History className="w-5 h-5 shrink-0" />
            <span className="truncate">History</span>
          </span>
          <span className="text-xs text-[var(--text-secondary)] font-mono shrink-0">{historyVideoIds.length}</span>
        </button>

        <button
          id="sidebar-nav-playlists"
          type="button"
          onClick={() => handleNavClick('playlists')}
          aria-current={currentView === 'playlists' ? 'page' : undefined}
          className={navButtonClass(currentView === 'playlists')}
        >
          <span className="flex items-center gap-3.5 min-w-0">
            <ListVideo className="w-5 h-5 shrink-0" />
            <span className="truncate">Playlists</span>
          </span>
          <span className="text-xs text-[var(--text-secondary)] font-mono shrink-0">{playlists.length}</span>
        </button>

        <button
          id="sidebar-nav-watch-later"
          type="button"
          onClick={() => handleNavClick('watchLater')}
          aria-current={currentView === 'watchLater' ? 'page' : undefined}
          className={navButtonClass(currentView === 'watchLater')}
        >
          <span className="flex items-center gap-3.5 min-w-0">
            <Clock className="w-5 h-5 shrink-0" />
            <span className="truncate">Watch Later</span>
          </span>
          <span className="text-xs text-[var(--text-secondary)] font-mono shrink-0">{watchLaterIds.length}</span>
        </button>

        <button
          id="sidebar-nav-liked"
          type="button"
          onClick={() => handleNavClick('liked')}
          aria-current={currentView === 'liked' ? 'page' : undefined}
          className={navButtonClass(currentView === 'liked')}
        >
          <span className="flex items-center gap-3.5 min-w-0">
            <Heart className="w-5 h-5 shrink-0" />
            <span className="truncate">Favorites</span>
          </span>
          <span className="text-xs text-[var(--text-secondary)] font-mono shrink-0">{likedVideoIds.length}</span>
        </button>
      </div>

      {/* SUBSCRIPTIONS */}
      <div className="space-y-0.5 pb-3 border-b border-[var(--border-default)]">
        <button
          id="sidebar-nav-subscriptions"
          type="button"
          onClick={() => handleNavClick('subscriptions')}
          aria-current={currentView === 'subscriptions' ? 'page' : undefined}
          className={navButtonClass(currentView === 'subscriptions')}
        >
          <span className="flex items-center gap-3.5 min-w-0">
            <Tv className="w-5 h-5 shrink-0" />
            <span className="truncate font-bold">Subscriptions</span>
          </span>
          {subscribedChannelIds.length > 0 && (
            <span className="text-xs px-1.5 py-0.5 rounded-full bg-[var(--bg-chip)] text-[var(--text-primary)] font-semibold shrink-0">
              {subscribedChannelIds.length}
            </span>
          )}
        </button>

        {subscribedChannels.slice(0, 8).map((channel) => (
          <button
            key={channel.id}
            type="button"
            onClick={() => {
              openChannel(channel);
              if (typeof window !== 'undefined' && window.innerWidth < 768) {
                setIsSidebarOpen(false);
              }
            }}
            className="w-full flex items-center gap-3 px-3 py-1.5 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <ChannelAvatar src={channel.avatar} name={channel.title} size="xs" />
            <span className="truncate">{channel.title}</span>
          </button>
        ))}
      </div>

      {/* SETTINGS */}
      <div className="space-y-0.5 pb-3 border-b border-[var(--border-default)]">
        <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          Settings
        </p>

        {[
          { tab: 'appearance' as SettingsTab, label: 'Appearance', icon: Palette },
          { tab: 'playback' as SettingsTab, label: 'Playback', icon: PlayCircle },
          { tab: 'privacy' as SettingsTab, label: 'Privacy', icon: Shield },
          { tab: 'about' as SettingsTab, label: 'About', icon: Info },
        ].map((item) => {
          const active = currentView === 'settings' && settingsTab === item.tab;
          const Icon = item.icon;
          return (
            <button
              key={item.tab}
              id={`sidebar-settings-${item.tab}`}
              type="button"
              onClick={() => handleSettingsNav(item.tab)}
              aria-current={active ? 'page' : undefined}
              className={navButtonClass(active)}
            >
              <span className="flex items-center gap-3.5 min-w-0">
                <Icon className="w-4.5 h-4.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* PWA INSTALL CTA (only if not already standalone) */}
      {!isStandalone && (
        <div className="px-1">
          <button
            id="sidebar-install-app-btn"
            type="button"
            onClick={openInstallGuide}
            className="w-full p-2.5 bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-default)] rounded-xl flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icon-192.png" alt="" className="w-6 h-6 rounded-md shrink-0 object-contain" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--text-primary)] truncate">Install NextTube</p>
                <p className="text-[10px] text-[var(--text-secondary)] truncate">Desktop &amp; Mobile App</p>
              </div>
            </div>
            <Download className="w-4 h-4 text-[#FF0033] shrink-0" />
          </button>
        </div>
      )}

      <div className="px-3 pt-1 pb-16 md:pb-4 text-[11px] text-[var(--text-secondary)] space-y-1">
        <p>Local-First Streaming Client</p>
        <p className="font-mono text-[10px] opacity-75">NextTube V2 &bull; SANN404</p>
      </div>
    </nav>
  );

  return (
    <>
      {/* MOBILE DRAWER */}
      {isSidebarOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            id="mobile-sidebar-backdrop"
            onClick={toggleSidebar}
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
            className="relative w-72 max-w-[82vw] h-full bg-[var(--bg-main)] border-r border-[var(--border-default)] py-3 px-3 overflow-y-auto select-none z-50 flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 mb-2 px-1 border-b border-[var(--border-default)]">
              <NextTubeLogo size="sm" showText={true} />
              <button
                id="close-mobile-sidebar-btn"
                type="button"
                onClick={toggleSidebar}
                aria-label="Close navigation menu"
                className="p-2 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{sidebarContent}</div>
          </aside>
        </div>
      )}

      {/* DESKTOP SIDEBAR */}
      {!isSidebarOpen ? (
        <aside
          aria-label="Compact navigation"
          className="hidden md:flex flex-col items-center w-18 shrink-0 py-3 bg-[var(--bg-main)] border-r border-[var(--border-default)] select-none z-30 gap-1"
        >
          {[
            { icon: Home, label: 'Home', view: 'home' as PageView },
            { customIcon: ShortsIcon, label: 'Shorts', view: 'shorts' as PageView },
            { icon: Tv, label: 'Subscriptions', view: 'subscriptions' as PageView },
            { icon: FolderHeart, label: 'Library', view: 'library' as PageView },
            { icon: Settings, label: 'Settings', view: 'settings' as PageView },
          ].map((item) => {
            const isActive = currentView === item.view && !activeVideo;
            const Icon = item.icon;
            const CustomIcon = item.customIcon;
            return (
              <button
                key={item.label}
                id={`mini-nav-${item.view}`}
                type="button"
                onClick={() => handleNavClick(item.view)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-16 py-3 flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {CustomIcon ? (
                  <CustomIcon className="w-5 h-5 mb-1" isActive={isActive} />
                ) : Icon ? (
                  <Icon className="w-5 h-5 mb-1" />
                ) : null}
                <span className="text-[10px] tracking-tight truncate max-w-14">{item.label}</span>
              </button>
            );
          })}
        </aside>
      ) : (
        <aside
          aria-label="Expanded navigation"
          className="hidden md:block w-60 shrink-0 h-[calc(100vh-3.5rem)] overflow-y-auto bg-[var(--bg-main)] border-r border-[var(--border-default)] py-3 px-2.5 select-none z-30"
        >
          {sidebarContent}
        </aside>
      )}
    </>
  );
};
