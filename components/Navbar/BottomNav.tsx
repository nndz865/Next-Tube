'use client';

import React from 'react';
import { Home, Flame, Tv, FolderHeart } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { PageView } from '@/types';
import { ShortsIcon } from '@/components/Icons/ShortsIcon';

export const BottomNav: React.FC = () => {
  const {
    currentView,
    setCurrentView,
    setSelectedCategory,
    setSearchQuery,
    subscribedChannelIds,
    playbackPreferences,
    dismissMiniPlayer,
  } = useApp();
  const { t } = useLanguage();

  const handleNavClick = (view: PageView) => {
    if (
      view === 'shorts' ||
      (currentView === 'watch' && view !== 'watch' && !playbackPreferences.autoMiniPlayer)
    ) {
      dismissMiniPlayer();
    }
    setSearchQuery('');
    setCurrentView(view);
    if (view === 'home') {
      setSelectedCategory('All');
    }
  };

  const navItems = [
    {
      id: 'bottom-nav-home',
      label: t('nav.home'),
      icon: Home,
      view: 'home' as PageView,
      isActive: currentView === 'home',
      onClick: () => handleNavClick('home'),
    },
    {
      id: 'bottom-nav-shorts',
      label: t('nav.shorts'),
      customIcon: ShortsIcon,
      view: 'shorts' as PageView,
      isActive: currentView === 'shorts',
      onClick: () => handleNavClick('shorts'),
    },
    {
      id: 'bottom-nav-subscriptions',
      label: t('nav.subscriptions'),
      icon: Tv,
      view: 'subscriptions' as PageView,
      isActive: currentView === 'subscriptions',
      badge: subscribedChannelIds.length > 0 ? subscribedChannelIds.length : null,
      onClick: () => handleNavClick('subscriptions'),
    },
    {
      id: 'bottom-nav-trending',
      label: t('nav.trending'),
      icon: Flame,
      view: 'trending' as PageView,
      isActive: currentView === 'trending',
      onClick: () => handleNavClick('trending'),
    },
    {
      id: 'bottom-nav-library',
      label: t('nav.library'),
      icon: FolderHeart,
      view: 'library' as PageView,
      isActive: currentView === 'library',
      onClick: () => handleNavClick('library'),
    },
  ];

  return (
    <nav
      id="mobile-bottom-navigation"
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0f0f0f]/95 backdrop-blur-lg border-t border-gray-200/80 dark:border-[#272727] py-1 px-2 safe-area-bottom select-none transition-colors"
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
              onClick={item.onClick}
              className={`flex-1 flex flex-col items-center justify-center py-1 min-w-[48px] min-h-[44px] rounded-lg transition-colors touch-manipulation active:scale-95 ${
                active
                  ? 'text-red-600 dark:text-red-400 font-semibold'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
              }`}
            >
              <div className="relative flex items-center justify-center">
                {CustomIcon ? (
                  <CustomIcon
                    className={`w-5 h-5 ${active ? 'text-red-600 dark:text-red-400' : 'text-gray-600 dark:text-gray-400'}`}
                    isActive={active}
                  />
                ) : Icon ? (
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : 'stroke-[1.8]'}`} />
                ) : null}

                {item.badge && !active && (
                  <span className="absolute -top-1 -right-2 w-2 h-2 rounded-full bg-red-600" />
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
