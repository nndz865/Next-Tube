'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Menu,
  Search,
  Mic,
  Video as VideoPlus,
  Bell,
  Moon,
  Sun,
  Monitor,
  Settings,
  X,
  ArrowLeft,
  Clock,
  Trash2,
  Check,
  User as UserIcon,
  FolderHeart,
  LogOut,
  Shield,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { NextTubeLogo } from './NextTubeLogo';
import { SmoothThumbnail } from '@/components/Feed/SmoothThumbnail';
import { ChannelAvatar, IconButton } from '@/components/common';

export const Navbar: React.FC = () => {
  const {
    toggleSidebar,
    isSidebarOpen,
    searchQuery,
    setSearchQuery,
    searchHistory,
    addSearchHistory,
    removeSearchHistory,
    clearSearchHistory,
    setSelectedCategory,
    setCurrentView,
    setActiveVideo,
    setIsVoiceModalOpen,
    setIsUploadModalOpen,
    user,
    setIsLoginModalOpen,
    themeMode,
    isDarkMode,
    toggleDarkMode,
    isMobileSearchOpen,
    setIsMobileSearchOpen,
    notifications,
    unreadNotificationCount,
    markNotificationsAsRead,
    markNotificationAsRead,
    removeNotification,
    clearAllNotifications,
    playVideoById,
    openSettingsSection,
    signOut,
  } = useApp();

  const [searchInput, setSearchInput] = useState(searchQuery);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [liveSuggestions, setLiveSuggestions] = useState<string[]>([]);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  // Sync search input when external query changes (e.g. voice search or category click)
  useEffect(() => {
    setSearchInput(searchQuery);
  }, [searchQuery]);

  // Fetch live YouTube suggestions as user types
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (!trimmed) {
      setLiveSuggestions([]);
      return;
    }

    const timer = setTimeout(() => {
      fetch(`/api/youtube/suggest?q=${encodeURIComponent(trimmed)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && Array.isArray(data.suggestions)) {
            setLiveSuggestions(data.suggestions);
          }
        })
        .catch(() => {});
    }, 180);

    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (isMobileSearchOpen && mobileInputRef.current) {
      mobileInputRef.current.focus();
    }
  }, [isMobileSearchOpen]);

  // Click outside & Escape key listener
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setIsProfileMenuOpen(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(e.target as Node)) {
        setIsNotificationsOpen(false);
      }
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsProfileMenuOpen(false);
        setIsNotificationsOpen(false);
        setIsSearchFocused(false);
        setIsMobileSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [setIsMobileSearchOpen]);

  const executeSearch = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    addSearchHistory(trimmed);
    setSearchQuery(trimmed);
    setSelectedCategory('All');
    setCurrentView('home');
    setIsSearchFocused(false);
    setIsMobileSearchOpen(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSearch(searchInput);
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setSearchQuery('');
  };

  const handleGoHome = () => {
    setCurrentView('home');
    setActiveVideo(null);
    setSearchQuery('');
    setSearchInput('');
    setSelectedCategory('All');
  };

  const displayedItems = searchInput.trim().length > 0 ? liveSuggestions : searchHistory;

  return (
    <header className="sticky top-0 z-40 w-full h-14 bg-[var(--bg-main)]/95 backdrop-blur-md border-b border-[var(--border-default)] px-2 sm:px-4 flex items-center justify-between gap-2">
      {/* MOBILE SEARCH OVERLAY */}
      {isMobileSearchOpen && (
        <div
          role="dialog"
          aria-label="Mobile search"
          className="md:hidden fixed inset-0 z-50 bg-[var(--bg-main)] text-[var(--text-primary)] flex flex-col h-[100dvh]"
        >
          <div className="flex items-center px-2 gap-1.5 h-14 border-b border-[var(--border-default)] shrink-0">
            <IconButton
              id="mobile-search-back-btn"
              label="Close search"
              onClick={() => setIsMobileSearchOpen(false)}
            >
              <ArrowLeft className="w-5 h-5" />
            </IconButton>

            <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center min-w-0">
              <div className="flex items-center flex-1 h-10 px-3 bg-[var(--bg-secondary)] rounded-full border border-[var(--border-default)] focus-within:border-[var(--focus-ring)] min-w-0">
                <input
                  ref={mobileInputRef}
                  id="navbar-mobile-search-input"
                  type="text"
                  placeholder="Search videos or paste YouTube URL..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none min-w-0"
                />
                {searchInput && (
                  <button
                    type="button"
                    id="navbar-clear-mobile-search-btn"
                    onClick={handleClearSearch}
                    aria-label="Clear search"
                    className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </form>

            <IconButton
              id="navbar-mobile-voice-search-btn"
              label="Search with voice"
              variant="filled"
              onClick={() => {
                setIsMobileSearchOpen(false);
                setIsVoiceModalOpen(true);
              }}
            >
              <Mic className="w-4 h-4" />
            </IconButton>
          </div>

          <div className="flex-1 overflow-y-auto py-1">
            {searchInput.trim().length === 0 && searchHistory.length > 0 && (
              <div className="px-4 py-2 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span className="font-semibold">Recent Searches</span>
                <button
                  type="button"
                  onClick={clearSearchHistory}
                  className="text-xs text-[#FF0033] hover:underline font-semibold cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            )}

            {searchInput.trim().length === 0 && searchHistory.length === 0 && (
              <div className="py-16 px-4 text-center text-[var(--text-secondary)]">
                <Search className="w-10 h-10 mx-auto mb-3 opacity-40" />
                <p className="text-sm font-medium text-[var(--text-primary)]">No recent searches</p>
                <p className="text-xs mt-1">Your local search history will appear here</p>
              </div>
            )}

            {displayedItems.map((item, idx) => {
              const isHistoryItem = searchInput.trim().length === 0;
              return (
                <div
                  key={`mob-sug-${idx}`}
                  className="w-full px-4 py-3 flex items-center justify-between hover:bg-[var(--bg-hover)] text-sm border-b border-[var(--border-subtle)]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput(item);
                      executeSearch(item);
                    }}
                    className="flex-1 flex items-center gap-3.5 text-left truncate cursor-pointer min-w-0"
                  >
                    {isHistoryItem ? (
                      <Clock className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                    ) : (
                      <Search className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                    )}
                    <span className="truncate font-normal">{item}</span>
                  </button>

                  {isHistoryItem && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeSearchHistory(item);
                      }}
                      aria-label={`Remove ${item} from history`}
                      className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* LEFT: Sidebar Toggle & Logo */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        <IconButton
          id="navbar-sidebar-toggle-btn"
          label="Toggle Navigation Menu"
          aria-expanded={isSidebarOpen}
          onClick={toggleSidebar}
        >
          <Menu className="w-5 h-5" />
        </IconButton>

        <button
          id="navbar-logo-btn"
          type="button"
          onClick={handleGoHome}
          className="flex items-center select-none cursor-pointer rounded-lg py-1 pr-1"
          aria-label="NextTube Home"
        >
          <NextTubeLogo size="md" />
        </button>
      </div>

      {/* CENTER: Search Bar & Voice Search (Desktop/Tablet) */}
      <div
        ref={searchContainerRef}
        className="relative max-w-xl w-full mx-2 hidden md:flex items-center justify-center"
      >
        <form onSubmit={handleSearchSubmit} className="flex items-center w-full" role="search">
          <div
            className={`flex items-center flex-1 h-10 px-3.5 bg-[var(--bg-secondary)] border ${
              isSearchFocused ? 'border-[var(--focus-ring)]' : 'border-[var(--border-default)]'
            } rounded-l-full transition-colors min-w-0`}
          >
            {isSearchFocused && (
              <Search className="w-4 h-4 text-[var(--text-secondary)] mr-2.5 shrink-0" aria-hidden="true" />
            )}
            <input
              id="navbar-search-input"
              type="text"
              aria-label="Search videos"
              placeholder="Search videos, channels, or YouTube URLs..."
              value={searchInput}
              onFocus={() => setIsSearchFocused(true)}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none min-w-0"
            />
            {searchInput && (
              <button
                type="button"
                id="navbar-clear-search-btn"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-full hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            id="navbar-search-submit-btn"
            aria-label="Search"
            className="h-10 px-5 bg-[var(--bg-chip)] hover:bg-[var(--bg-chip-hover)] border border-l-0 border-[var(--border-default)] rounded-r-full text-[var(--text-primary)] transition-colors flex items-center justify-center cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" />
          </button>
        </form>

        <IconButton
          id="navbar-voice-search-btn"
          label="Search with voice"
          variant="filled"
          className="ml-2"
          onClick={() => setIsVoiceModalOpen(true)}
        >
          <Mic className="w-4 h-4" />
        </IconButton>

        {/* Suggestions / Recent Searches Dropdown */}
        {isSearchFocused && displayedItems.length > 0 && (
          <div className="absolute top-12 left-0 right-12 bg-[var(--bg-elevated)] rounded-2xl shadow-xl border border-[var(--border-default)] py-2 z-50">
            <div className="px-4 py-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                {searchInput.trim().length > 0 ? 'Suggestions' : 'Recent Searches'}
              </span>
              {searchInput.trim().length === 0 && searchHistory.length > 0 && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    clearSearchHistory();
                  }}
                  className="text-[11px] text-[#FF0033] hover:underline font-semibold cursor-pointer"
                >
                  Clear History
                </button>
              )}
            </div>

            {displayedItems.map((item, idx) => {
              const isHistoryItem = searchInput.trim().length === 0;
              return (
                <div
                  key={`desk-sug-${idx}`}
                  className="w-full px-4 py-2 hover:bg-[var(--bg-hover)] flex items-center justify-between text-sm text-[var(--text-primary)] group"
                >
                  <button
                    id={`search-rec-${item.replace(/\s+/g, '-').toLowerCase()}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setSearchInput(item);
                      executeSearch(item);
                    }}
                    className="flex-1 flex items-center gap-3 text-left truncate cursor-pointer min-w-0"
                  >
                    {isHistoryItem ? (
                      <Clock className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                    ) : (
                      <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                    )}
                    <span className="truncate">{item}</span>
                  </button>

                  {isHistoryItem && (
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        removeSearchHistory(item);
                      }}
                      aria-label={`Remove ${item} from history`}
                      className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* RIGHT: Actions, Notifications, Theme, Local Profile */}
      <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
        <IconButton
          id="navbar-mobile-search-toggle"
          label="Open Search"
          className="md:hidden"
          onClick={() => setIsMobileSearchOpen(true)}
        >
          <Search className="w-5 h-5" />
        </IconButton>

        <IconButton
          id="navbar-create-video-btn"
          label="Add local video entry"
          title="Add YouTube video to feed"
          className="hidden sm:inline-flex"
          onClick={() => setIsUploadModalOpen(true)}
        >
          <VideoPlus className="w-5 h-5" />
        </IconButton>

        {/* Subscription Notifications */}
        <div ref={notificationsRef} className="relative">
          <IconButton
            id="navbar-notifications-btn"
            label="Subscription notifications"
            aria-expanded={isNotificationsOpen}
            onClick={() => setIsNotificationsOpen((prev) => !prev)}
            className="relative"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 bg-[#FF0033] text-white text-[10px] font-bold rounded-full flex items-center justify-center leading-none">
                {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
              </span>
            )}
          </IconButton>

          {isNotificationsOpen && (
            <div className="fixed inset-x-3 sm:inset-auto sm:right-0 sm:top-full top-14 mt-1 sm:mt-2 w-auto sm:w-96 bg-[var(--bg-elevated)] rounded-2xl shadow-2xl border border-[var(--border-default)] py-2 z-50 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[var(--border-default)] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-[var(--text-primary)]">Notifications</span>
                  {unreadNotificationCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FF0033]/10 text-[#FF0033]">
                      {unreadNotificationCount} new
                    </span>
                  )}
                </div>

                {notifications.length > 0 && (
                  <div className="flex items-center gap-1">
                    <button
                      id="notif-mark-all-read-btn"
                      type="button"
                      onClick={markNotificationsAsRead}
                      className="px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-md hover:bg-[var(--bg-hover)] flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark read</span>
                    </button>
                    <button
                      id="notif-clear-all-btn"
                      type="button"
                      onClick={clearAllNotifications}
                      aria-label="Clear all notifications"
                      className="p-1.5 text-[var(--text-secondary)] hover:text-red-500 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="max-h-[65vh] sm:max-h-96 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                {notifications.length === 0 ? (
                  <div className="px-6 py-10 text-center flex flex-col items-center">
                    <Bell className="w-8 h-8 text-[var(--text-secondary)] opacity-50 mb-2" />
                    <p className="text-sm font-semibold text-[var(--text-primary)]">No updates yet</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-[230px]">
                      Recent uploads from channels you subscribe to appear here.
                    </p>
                  </div>
                ) : (
                  notifications.map((notif) => (
                    <div
                      key={notif.id}
                      className={`group flex items-start gap-3 p-3 hover:bg-[var(--bg-hover)] transition-colors relative ${
                        !notif.isRead ? 'bg-blue-500/5' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          markNotificationAsRead(notif.id);
                          if (notif.videoId) playVideoById(notif.videoId);
                          setIsNotificationsOpen(false);
                        }}
                        className="flex-1 flex items-start gap-3 text-left min-w-0 cursor-pointer"
                      >
                        <ChannelAvatar src={notif.channelAvatar} name={notif.channelName} size="md" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-[var(--text-primary)] line-clamp-2 leading-snug font-medium">
                            {notif.title}
                          </p>
                          <span className="text-[11px] text-[var(--text-secondary)] mt-1 block">
                            {notif.timeAgo}
                          </span>
                        </div>
                        {notif.thumbnail && (
                          <div className="w-16 h-9 rounded-md overflow-hidden shrink-0 bg-neutral-900">
                            <SmoothThumbnail src={notif.thumbnail} alt="" className="w-full h-full object-cover" />
                          </div>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => removeNotification(notif.id)}
                        aria-label="Dismiss notification"
                        className="p-1 text-[var(--text-secondary)] hover:text-red-500 rounded-md opacity-70 sm:opacity-0 group-hover:opacity-100 focus:opacity-100 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Theme Switcher */}
        <IconButton
          id="navbar-theme-toggle-btn"
          label={isDarkMode ? 'Switch to Light theme' : 'Switch to Dark theme'}
          title={`Theme: ${themeMode} (click to toggle)`}
          onClick={toggleDarkMode}
        >
          {themeMode === 'system' ? (
            <Monitor className="w-5 h-5" />
          ) : isDarkMode ? (
            <Sun className="w-5 h-5 text-amber-400" />
          ) : (
            <Moon className="w-5 h-5" />
          )}
        </IconButton>

        {/* Local Profile Menu */}
        <div ref={profileMenuRef} className="relative">
          <button
            id="navbar-profile-menu-btn"
            type="button"
            onClick={() => setIsProfileMenuOpen((prev) => !prev)}
            aria-label="Local profile menu"
            aria-expanded={isProfileMenuOpen}
            className="flex items-center gap-2 p-1 rounded-full hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            {user ? (
              <ChannelAvatar src={user.avatar} name={user.name} size="sm" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[var(--bg-chip)] flex items-center justify-center text-[var(--text-secondary)] border border-[var(--border-default)]">
                <UserIcon className="w-4 h-4" />
              </div>
            )}
          </button>

          {isProfileMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 bg-[var(--bg-elevated)] rounded-2xl shadow-2xl border border-[var(--border-default)] py-2 z-50">
              <div className="px-4 py-2.5 border-b border-[var(--border-default)]">
                {user ? (
                  <div className="flex items-center gap-3">
                    <ChannelAvatar src={user.avatar} name={user.name} size="md" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--text-primary)] truncate">{user.name}</p>
                      <p className="text-xs text-[var(--text-secondary)] truncate">{user.handle}</p>
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">Guest Session</p>
                    <p className="text-xs text-[var(--text-secondary)]">No local profile selected</p>
                  </div>
                )}
                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span>Stored locally on this browser</span>
                </div>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileMenuOpen(false);
                    setIsLoginModalOpen(true);
                  }}
                  className="w-full px-4 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-3 cursor-pointer"
                >
                  <UserIcon className="w-4 h-4 text-[var(--text-secondary)]" />
                  <span>{user ? 'Manage Local Profiles' : 'Create / Select Profile'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsProfileMenuOpen(false);
                    setCurrentView('library');
                  }}
                  className="w-full px-4 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-3 cursor-pointer"
                >
                  <FolderHeart className="w-4 h-4 text-[var(--text-secondary)]" />
                  <span>Your Library</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsProfileMenuOpen(false);
                    openSettingsSection('appearance');
                  }}
                  className="w-full px-4 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-3 cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-[var(--text-secondary)]" />
                  <span>Settings</span>
                </button>

                {user && (
                  <button
                    type="button"
                    onClick={() => {
                      signOut();
                      setIsProfileMenuOpen(false);
                    }}
                    className="w-full px-4 py-2.5 text-left text-xs font-medium text-red-500 hover:bg-red-500/10 flex items-center gap-3 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Switch to Guest</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
