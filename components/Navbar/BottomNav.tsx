'use client';

import React from 'react';
import { Home, Tv, FolderHeart, Settings } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { PageView } from '@/types';
import { ShortsIcon } from '@/components/Icons/ShortsIcon';

export const BottomNav: React.FC = () => {
  const {
    currentView,
    setCurrentView,
    activeVideo,
    setActiveVideo,
    setSelectedCategory,
    setSearchQuery,
    subscribedChannelIds,
  } = useApp();

  const handleNavClick = (view: PageView) => {
    setCurrentView(view);
    if (view !== 'watch') {
      setActiveVideo(null);
    }
    if (view === 'home') {
      setSelectedCategory('All');
      setSearchQuery('');
    }
  };

  const navItems = [
    {
      id: 'bottom-nav-home',
      label: 'Home',
      icon: Home,
      view: 'home' as PageView,
      isActive: currentView === 'home' && !activeVideo,
    },
    {
      id: 'bottom-nav-shorts',
      label: 'Shorts',
      customIcon: ShortsIcon,
      view: 'shorts' as PageView,
      isActive: currentView === 'shorts',
    },
    {
      id: 'bottom-nav-subscriptions',
      label: 'Subs',
      icon: Tv,
      view: 'subscriptions' as PageView,
      isActive: currentView === 'subscriptions',
      badge: subscribedChannelIds.length > 0 ? subscribedChannelIds.length : null,
    },
    {
      id: 'bottom-nav-library',
      label: 'Library',
      icon: FolderHeart,
      view: 'library' as PageView,
      isActive:
        currentView === 'library' ||
        currentView === 'history' ||
        currentView === 'watchLater' ||
        currentView === 'liked' ||
        currentView === 'playlists',
    },
    {
      id: 'bottom-nav-settings',
      label: 'Settings',
      icon: Settings,
      view: 'settings' as PageView,
      isActive: currentView === 'settings',
    },
  ];

  return (
    <nav
      id="mobile-bottom-navigation"
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-main)]/95 backdrop-blur-lg border-t border-[var(--border-default)] pt-1 px-1 safe-area-bottom select-none"
    >
      <div className="flex items-center justify-around h-13 max-w-lg mx-auto">
        {navItems.map((item) => {
          const active = item.isActive;
          const Icon = item.icon;
          const CustomIcon = item.customIcon;

          return (
            <button
              key={item.id}
              id={item.id}
              type="button"
              onClick={() => handleNavClick(item.view)}
              aria-current={active ? 'page' : undefined}
              className={`flex-1 flex flex-col items-center justify-center py-1 min-w-[48px] min-h-[44px] rounded-lg transition-colors touch-manipulation cursor-pointer ${
                active
                  ? 'text-[#FF0033] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <div className="relative flex items-center justify-center">
                {CustomIcon ? (
                  <CustomIcon className="w-5 h-5" isActive={active} />
                ) : Icon ? (
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : 'stroke-[1.8]'}`} />
                ) : null}

                {item.badge && !active && (
                  <span className="absolute -top-1 -right-2 w-2 h-2 rounded-full bg-[#FF0033]" />
                )}
              </div>
              <span className="text-[10px] tracking-tight mt-1 leading-none font-medium">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
