'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Video,
  Channel,
  Comment,
  User,
  LocalProfile,
  NotificationItem,
  PageView,
  SettingsTab,
  SponsorBlockSettings,
  SponsorCategory,
  DeArrowSettings,
  ThemeMode,
  AppSettings,
  AppearanceSettings,
  PlaybackSettings,
  InterfaceSettings,
  Playlist,
} from '@/types';
import { INITIAL_VIDEOS } from '@/data/videos';
import { INITIAL_SHORTS } from '@/data/shorts';
import { ThemeSettingsProvider, useThemeSettings } from './ThemeSettingsContext';
import { ProfileProvider, useProfile } from './ProfileContext';
import { LibraryProvider, useLibrary } from './LibraryContext';
import { validateImportPayload } from '@/lib/validation/importExport';

interface AppContextType {
  // Profile
  user: User | null;
  setUser: (user: User | null) => void;
  profiles: LocalProfile[];
  createLocalProfile: (input: { name: string; avatar?: string; handle?: string }) => LocalProfile | null;
  updateLocalProfile: (partial: Partial<LocalProfile>) => void;
  switchLocalProfile: (profileId: string) => void;
  deleteLocalProfile: (profileId: string) => void;
  resetLocalProfile: () => void;
  signInDemoUser: () => void;
  signOut: () => void;
  isLoginModalOpen: boolean;
  setIsLoginModalOpen: (open: boolean) => void;

  // Videos & Feeds
  videos: Video[];
  shorts: Video[];
  fetchShorts: (query?: string, isAppend?: boolean) => Promise<void>;
  searchResults: Video[];
  activeVideo: Video | null;
  setActiveVideo: (video: Video | null) => void;
  playVideoById: (id: string, fallbackVideo?: Video) => void;
  playDirectYouTubeVideo: (youtubeIdOrUrl: string) => Promise<void>;
  addNewVideo: (video: Omit<Video, 'id' | 'views' | 'likes' | 'dislikes' | 'uploadedAt' | 'commentsCount'>) => void;
  searchYouTube: (query: string) => Promise<Video[]>;
  videoError: string | null;
  clearVideoError: () => void;

  // Mini Floating PiP Player & Playback
  isMiniPlayerDismissed: boolean;
  dismissMiniPlayer: () => void;
  restoreWatchPage: () => void;
  isPlayerPlaying: boolean;
  setIsPlayerPlaying: (playing: boolean) => void;
  togglePlayerPlay: () => void;
  playerCurrentTime: number;
  setPlayerCurrentTime: React.Dispatch<React.SetStateAction<number>>;
  playerDuration: number;
  setPlayerDuration: React.Dispatch<React.SetStateAction<number>>;
  isTheaterMode: boolean;
  setIsTheaterMode: (theater: boolean) => void;
  toggleTheaterMode: () => void;

  // Settings & Theme
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  appSettings: AppSettings;
  updateAppearanceSettings: (partial: Partial<AppearanceSettings>) => void;
  updatePlaybackSettings: (partial: Partial<PlaybackSettings>) => void;
  updateInterfaceSettings: (partial: Partial<InterfaceSettings>) => void;
  resetAllSettings: () => void;
  sponsorBlockSettings: SponsorBlockSettings;
  setSponsorBlockSettings: React.Dispatch<React.SetStateAction<SponsorBlockSettings>>;
  updateSponsorBlockSettings: (partial: Partial<SponsorBlockSettings>) => void;
  toggleSponsorCategory: (category: SponsorCategory) => void;
  deArrowSettings: DeArrowSettings;
  setDeArrowSettings: React.Dispatch<React.SetStateAction<DeArrowSettings>>;
  updateDeArrowSettings: (partial: Partial<DeArrowSettings>) => void;
  resetDeArrowSettings: () => void;

  // Navigation
  currentView: PageView;
  setCurrentView: (view: PageView) => void;
  previousView: PageView;
  setPreviousView: (view: PageView) => void;
  settingsTab: SettingsTab;
  setSettingsTab: (tab: SettingsTab) => void;
  openSettingsSection: (tab: SettingsTab) => void;

  // Channel
  activeChannel: Channel | null;
  setActiveChannel: (channel: Channel | null) => void;
  openChannel: (channelOrTitle: Channel | string, fallbackAvatar?: string, channelId?: string, handle?: string) => void;
  updateChannelInState: (updated: Channel) => void;
  minimizeWatchToPopUp: () => void;

  // Search & Filter
  selectedCategory: string;
  setSelectedCategory: (category: string) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  searchHistory: string[];
  addSearchHistory: (query: string) => void;
  removeSearchHistory: (query: string) => void;
  clearSearchHistory: () => void;

  // Library & Subscriptions
  channels: Channel[];
  subscribedChannelIds: string[];
  toggleSubscribe: (channelId: string) => void;
  likedVideoIds: string[];
  dislikedVideoIds: string[];
  toggleLikeVideo: (videoId: string, videoObj?: Video) => void;
  toggleDislikeVideo: (videoId: string) => void;
  watchLaterIds: string[];
  toggleWatchLater: (videoId: string, videoObj?: Video) => void;
  removeWatchLater: (videoId: string) => void;
  historyVideoIds: string[];
  removeHistoryItem: (videoId: string) => void;
  clearHistory: () => void;
  playlists: Playlist[];
  createPlaylist: (title: string, description?: string, initialVideo?: Video) => Playlist | null;
  renamePlaylist: (playlistId: string, title: string, description?: string) => void;
  deletePlaylist: (playlistId: string) => void;
  addVideoToPlaylist: (playlistId: string, video: Video) => void;
  removeVideoFromPlaylist: (playlistId: string, videoId: string) => void;
  playlistModalVideo: Video | null;
  setPlaylistModalVideo: (video: Video | null) => void;
  hiddenVideoIds: string[];
  hideVideo: (videoId: string) => void;
  unhideAllVideos: () => void;
  savedVideosMap: Record<string, Video>;

  // Data Backup & Clear
  exportAllUserData: () => string;
  importAllUserData: (jsonText: string) => { ok: boolean; error?: string };
  clearAllLocalData: () => void;

  // Comments
  comments: Record<string, Comment[]>;
  addComment: (videoId: string, text: string) => void;
  toggleCommentLike: (videoId: string, commentId: string) => void;

  // UI Chrome
  isSidebarOpen: boolean;
  setIsSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  isDarkMode: boolean;
  setIsDarkMode: (dark: boolean) => void;
  toggleDarkMode: () => void;
  isVoiceModalOpen: boolean;
  setIsVoiceModalOpen: (open: boolean) => void;
  isMobileSearchOpen: boolean;
  setIsMobileSearchOpen: (open: boolean) => void;
  isUploadModalOpen: boolean;
  setIsUploadModalOpen: (open: boolean) => void;
  isLoadingVideos: boolean;
  setIsLoadingVideos: (loading: boolean) => void;
  fetchTrendingVideos: (isSilent?: boolean, category?: string, forceRefresh?: boolean) => Promise<void>;
  loadMoreVideos: () => Promise<void>;
  isFetchingMore: boolean;
  shareModalVideo: Video | null;
  setShareModalVideo: (video: Video | null) => void;

  // Notifications
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  markNotificationsAsRead: () => void;
  markNotificationAsRead: (id: string) => void;
  removeNotification: (id: string) => void;
  clearAllNotifications: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const AppInnerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const themeCtx = useThemeSettings();
  const profileCtx = useProfile();
  const libraryCtx = useLibrary();

  const [videos, setVideos] = useState<Video[]>(INITIAL_VIDEOS);
  const [shorts, setShorts] = useState<Video[]>(INITIAL_SHORTS);
  const [searchResults, setSearchResults] = useState<Video[]>([]);
  const [activeVideo, setActiveVideo] = useState<Video | null>(null);
  const [currentView, setCurrentView] = useState<PageView>('home');
  const [previousView, setPreviousView] = useState<PageView>('home');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('appearance');
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState<boolean>(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState<boolean>(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);
  const [isLoadingVideos, setIsLoadingVideos] = useState<boolean>(true);
  const [isFetchingMore, setIsFetchingMore] = useState<boolean>(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [recommendationPage, setRecommendationPage] = useState<number>(1);
  const [shareModalVideo, setShareModalVideo] = useState<Video | null>(null);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [dismissedNotificationIds, setDismissedNotificationIds] = useState<string[]>([]);

  // Floating Mini Player state
  const [isMiniPlayerDismissed, setIsMiniPlayerDismissed] = useState<boolean>(false);
  const [isPlayerPlaying, setIsPlayerPlaying] = useState<boolean>(true);
  const [playerCurrentTime, setPlayerCurrentTime] = useState<number>(0);
  const [playerDuration, setPlayerDuration] = useState<number>(0);

  // Initialize sidebar behavior + URL ?view= query support (for PWA shortcuts!)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const behavior = themeCtx.appSettings.interface.sidebarBehavior;
    if (behavior === 'expanded') {
      setIsSidebarOpen(window.innerWidth >= 768);
    } else if (behavior === 'collapsed') {
      setIsSidebarOpen(false);
    } else {
      setIsSidebarOpen(window.innerWidth >= 1024);
    }

    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view') as PageView | null;
    const validViews: PageView[] = [
      'home',
      'shorts',
      'trending',
      'subscriptions',
      'library',
      'history',
      'watchLater',
      'liked',
      'playlists',
      'settings',
    ];
    if (viewParam && validViews.includes(viewParam)) {
      setCurrentView(viewParam);
    }
  }, [themeCtx.appSettings.interface.sidebarBehavior]);

  const dismissMiniPlayer = useCallback(() => setIsMiniPlayerDismissed(true), []);
  const restoreWatchPage = useCallback(() => {
    setIsMiniPlayerDismissed(false);
    setCurrentView('watch');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);
  const togglePlayerPlay = useCallback(() => setIsPlayerPlaying((p) => !p), []);
  const toggleSidebar = useCallback(() => setIsSidebarOpen((p) => !p), []);
  const clearVideoError = useCallback(() => setVideoError(null), []);

  const openSettingsSection = useCallback((tab: SettingsTab) => {
    setSettingsTab(tab);
    setCurrentView('settings');
    setActiveVideo((curr) => curr);
  }, []);

  // Fetch trending shorts
  const fetchShorts = useCallback(async (query?: string, isAppend: boolean = false) => {
    try {
      const url = query && query.trim() ? `/api/youtube/shorts?q=${encodeURIComponent(query)}` : '/api/youtube/shorts';
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.results) && data.results.length > 0) {
        setShorts((prev) => {
          if (!isAppend || prev.length === 0) return data.results;
          const existingIds = new Set(prev.map((s) => s.id));
          const newItems = data.results.filter((r: Video) => !existingIds.has(r.id));
          return [...prev, ...newItems];
        });
      }
    } catch (e) {
      console.warn('Shorts fetch notice:', e);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/youtube/shorts')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.results) && data.results.length > 0) {
          setShorts(data.results);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch trending feed
  const fetchTrendingVideos = useCallback(async (isSilent = false, category?: string, forceRefresh = false) => {
    try {
      if (!isSilent) setIsLoadingVideos(true);
      setVideoError(null);
      const catParam = category && category !== 'All' ? `&category=${encodeURIComponent(category)}` : '';
      const refreshParam = forceRefresh ? '&refresh=true' : '';
      const res = await fetch(`/api/youtube/trending?_t=${Date.now()}${catParam}${refreshParam}`);
      if (!res.ok) {
        throw new Error(`Feed request returned ${res.status}`);
      }
      const data = await res.json();
      if (Array.isArray(data.results) && data.results.length > 0) {
        const freshTrending = data.results as Video[];
        setVideos((prev) => {
          const userUploads = prev.filter((v) => v.id.startsWith('v-') || v.id.startsWith('custom-'));
          return [...userUploads, ...freshTrending];
        });
      }
    } catch {
      if (!isSilent) {
        setVideoError('Could not refresh the live feed. Showing cached or starter videos.');
      }
    } finally {
      setIsLoadingVideos(false);
    }
  }, []);

  const loadMoreVideos = useCallback(async () => {
    if (isFetchingMore) return;
    setIsFetchingMore(true);
    try {
      const nextPage = recommendationPage + 1;
      const catParam = selectedCategory && selectedCategory !== 'All' ? `&category=${encodeURIComponent(selectedCategory)}` : '';
      const res = await fetch(`/api/youtube/trending?page=${nextPage}${catParam}&_t=${Date.now()}`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.results) && data.results.length > 0) {
        setVideos((prev) => {
          const existingIds = new Set(prev.map((v) => v.id));
          const newUnique = (data.results as Video[]).filter((v) => !existingIds.has(v.id));
          return [...prev, ...newUnique];
        });
        setRecommendationPage(nextPage);
      }
    } catch (err) {
      console.warn('Error loading more recommendations:', err);
    } finally {
      setIsFetchingMore(false);
    }
  }, [isFetchingMore, recommendationPage, selectedCategory]);

  useEffect(() => {
    let isMounted = true;
    const timer = setTimeout(() => {
      if (isMounted) fetchTrendingVideos(true, undefined, true);
    }, 0);
    const interval = setInterval(() => {
      if (isMounted) fetchTrendingVideos(true);
    }, 5 * 60 * 1000);
    return () => {
      isMounted = false;
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [fetchTrendingVideos]);

  // Search
  const searchYouTube = useCallback(async (query: string): Promise<Video[]> => {
    if (!query.trim()) return [];
    setIsLoadingVideos(true);
    setVideoError(null);
    try {
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(query.trim())}`);
      if (!res.ok) throw new Error('Search request failed');
      const data = await res.json();
      const results: Video[] = Array.isArray(data.results) ? data.results : [];
      setSearchResults(results);
      setVideos((prev) => {
        const existingIds = new Set(prev.map((v) => v.id));
        const newItems = results.filter((r) => !existingIds.has(r.id));
        return [...prev, ...newItems];
      });
      return results;
    } catch {
      setVideoError('Search failed due to a network error. Please try again.');
      return [];
    } finally {
      setIsLoadingVideos(false);
    }
  }, []);

  const lastSearchedRef = useRef<string>('');
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      const resetTimer = setTimeout(() => setSearchResults([]), 0);
      lastSearchedRef.current = '';
      return () => clearTimeout(resetTimer);
    }
    if (trimmed === lastSearchedRef.current) return;
    lastSearchedRef.current = trimmed;
    setIsLoadingVideos(true);
    const timer = setTimeout(() => {
      searchYouTube(trimmed);
    }, 100);
    return () => clearTimeout(timer);
  }, [searchQuery, searchYouTube]);

  const lastCategoryRef = useRef<string>('All');
  useEffect(() => {
    if (selectedCategory === 'All' || searchQuery.trim()) return;
    if (selectedCategory === lastCategoryRef.current) return;
    lastCategoryRef.current = selectedCategory;
    setIsLoadingVideos(true);

    let targetQuery = `${selectedCategory} latest video`;
    if (selectedCategory.includes('Viral') || selectedCategory.includes('Rame')) {
      targetQuery = 'trending viral videos today';
    } else if (selectedCategory === 'TikTok Hits') {
      targetQuery = 'viral tiktok hits terbaru indonesia';
    } else if (selectedCategory === 'Trending') {
      targetQuery = 'trending youtube indonesia hari ini';
    } else if (selectedCategory === 'Live Replay') {
      targetQuery = 'live stream replay';
    }

    fetch(`/api/youtube/search?q=${encodeURIComponent(targetQuery)}&limit=16`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.results) && data.results.length > 0) {
          setVideos((prev) => {
            const existingIds = new Set(prev.map((v) => v.id));
            const newItems = data.results.filter((r: Video) => !existingIds.has(r.id));
            return [...newItems, ...prev];
          });
        }
      })
      .catch(() => {})
      .finally(() => setIsLoadingVideos(false));
  }, [selectedCategory, searchQuery]);

  const playVideoById = useCallback(
    (id: string, fallbackVideo?: Video) => {
      let found: Video | undefined =
        libraryCtx.savedVideosMap[id] ||
        videos.find((v) => v.id === id) ||
        shorts.find((s) => s.id === id) ||
        searchResults.find((v) => v.id === id);

      if (!found && fallbackVideo && fallbackVideo.id === id) {
        found = fallbackVideo;
        setVideos((prev) => [fallbackVideo, ...prev]);
      }

      if (!found && id.startsWith('yt-')) {
        const ytId = id.replace(/^yt-/, '');
        found = {
          id,
          youtubeId: ytId,
          title: 'YouTube Video',
          description: '',
          channelTitle: 'YouTube Creator',
          channelId: `c-${ytId}`,
          channelAvatar: '',
          subscriberCount: '',
          verified: false,
          thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
          views: 0,
          likes: 0,
          dislikes: 0,
          uploadedAt: '',
          duration: '',
          category: 'YouTube',
          tags: [],
          commentsCount: 0,
        };
        setVideos((prev) => [found!, ...prev]);
      }

      if (found) {
        if (activeVideo?.id !== id) setPlayerCurrentTime(0);
        setPreviousView(currentView === 'watch' ? previousView : currentView);
        setActiveVideo(found);
        setIsMiniPlayerDismissed(false);
        setIsPlayerPlaying(true);
        setCurrentView('watch');
        libraryCtx.recordHistoryItem(found);
        if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [libraryCtx, videos, shorts, searchResults, activeVideo?.id, currentView, previousView]
  );

  const playDirectYouTubeVideo = useCallback(
    async (input: string) => {
      if (!input.trim()) return;
      setIsLoadingVideos(true);
      try {
        const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(input.trim())}`);
        const data = await res.json();
        if (Array.isArray(data.results) && data.results.length > 0) {
          const targetVideo = data.results[0] as Video;
          setVideos((prev) => (prev.some((v) => v.id === targetVideo.id) ? prev : [targetVideo, ...prev]));
          if (activeVideo?.id !== targetVideo.id) setPlayerCurrentTime(0);
          setActiveVideo(targetVideo);
          setIsMiniPlayerDismissed(false);
          setIsPlayerPlaying(true);
          setCurrentView('watch');
          libraryCtx.recordHistoryItem(targetVideo);
        }
      } catch (e) {
        console.error('Failed to play direct YouTube link:', e);
      } finally {
        setIsLoadingVideos(false);
      }
    },
    [activeVideo?.id, libraryCtx]
  );

  const addNewVideo = useCallback(
    (newVid: Omit<Video, 'id' | 'views' | 'likes' | 'dislikes' | 'uploadedAt' | 'commentsCount'>) => {
      const newVideoItem: Video = {
        ...newVid,
        id: `v-${Date.now()}`,
        views: 0,
        likes: 0,
        dislikes: 0,
        uploadedAt: 'Just now',
        commentsCount: 0,
      };
      setVideos((prev) => [newVideoItem, ...prev]);
      libraryCtx.cacheSavedVideo(newVideoItem);
      setIsUploadModalOpen(false);
    },
    [libraryCtx]
  );

  const toggleSubscribe = useCallback(
    (channelId: string) => {
      const matchingVideo =
        videos.find((v) => v.channelId === channelId || v.channelTitle.toLowerCase() === channelId.toLowerCase()) ||
        (activeVideo &&
        (activeVideo.channelId === channelId || activeVideo.channelTitle.toLowerCase() === channelId.toLowerCase())
          ? activeVideo
          : null);
      libraryCtx.toggleSubscribe(channelId, matchingVideo);
      setActiveChannel((prev) => {
        if (prev && (prev.id === channelId || prev.title.toLowerCase() === channelId.toLowerCase())) {
          return { ...prev, isSubscribed: !prev.isSubscribed };
        }
        return prev;
      });
    },
    [videos, activeVideo, libraryCtx]
  );

  const toggleLikeVideo = useCallback(
    (videoId: string, videoObj?: Video) => {
      const target =
        videoObj ||
        (activeVideo && activeVideo.id === videoId ? activeVideo : undefined) ||
        videos.find((v) => v.id === videoId) ||
        shorts.find((s) => s.id === videoId) ||
        searchResults.find((s) => s.id === videoId) ||
        libraryCtx.savedVideosMap[videoId];
      libraryCtx.toggleLikeVideo(videoId, target);
    },
    [activeVideo, videos, shorts, searchResults, libraryCtx]
  );

  const toggleWatchLater = useCallback(
    (videoId: string, videoObj?: Video) => {
      const target =
        videoObj ||
        (activeVideo && activeVideo.id === videoId ? activeVideo : undefined) ||
        videos.find((v) => v.id === videoId) ||
        shorts.find((s) => s.id === videoId) ||
        searchResults.find((s) => s.id === videoId) ||
        libraryCtx.savedVideosMap[videoId];
      libraryCtx.toggleWatchLater(videoId, target);
    },
    [activeVideo, videos, shorts, searchResults, libraryCtx]
  );

  const addComment = useCallback(
    (videoId: string, text: string) => {
      libraryCtx.addComment(videoId, text, {
        name: profileCtx.user?.name || 'Local Viewer',
        avatar: profileCtx.user?.avatar || '/friends/saddam.jpg',
      });
    },
    [libraryCtx, profileCtx.user]
  );

  const updateChannelInState = useCallback(
    (updated: Channel) => {
      libraryCtx.updateChannelInState(updated);
      setActiveChannel((prev) => {
        if (prev && (prev.id === updated.id || prev.title.toLowerCase() === updated.title.toLowerCase())) {
          return { ...prev, ...updated };
        }
        return prev;
      });
    },
    [libraryCtx]
  );

  const openChannel = useCallback(
    (
      channelOrTitle: Channel | string,
      fallbackAvatar?: string,
      channelId?: string,
      handle?: string
    ) => {
      let matchedChannel: Channel | null = null;
      if (typeof channelOrTitle === 'object' && channelOrTitle !== null) {
        matchedChannel = channelOrTitle;
      } else {
        const titleOrId = String(channelOrTitle).trim();
        const candidateId = channelId || (titleOrId.startsWith('c-') || titleOrId.startsWith('UC') ? titleOrId : '');

        matchedChannel =
          libraryCtx.channels.find(
            (c) =>
              (candidateId && c.id === candidateId) ||
              c.id === titleOrId ||
              c.title.toLowerCase() === titleOrId.toLowerCase() ||
              (c.handle && c.handle.toLowerCase() === titleOrId.toLowerCase()) ||
              (handle && c.handle && c.handle.toLowerCase() === handle.toLowerCase())
          ) || null;

        if (!matchedChannel) {
          const cleanTitle = titleOrId.replace(/^c-/, '');
          const finalHandle = handle || `@${cleanTitle.replace(/\s+/g, '').toLowerCase()}`;
          const finalId = channelId || `c-${cleanTitle.replace(/\s+/g, '-').toLowerCase()}`;
          const matchingVideo =
            videos.find((v) => v.channelId === finalId || v.channelTitle.toLowerCase() === cleanTitle.toLowerCase()) ||
            (activeVideo &&
            (activeVideo.channelId === finalId || activeVideo.channelTitle.toLowerCase() === cleanTitle.toLowerCase())
              ? activeVideo
              : null);

          matchedChannel = {
            id: finalId,
            title: cleanTitle,
            avatar: fallbackAvatar || matchingVideo?.channelAvatar || '',
            banner: '',
            handle: finalHandle,
            subscribers: matchingVideo?.subscriberCount || '',
            verified: matchingVideo?.verified ?? false,
            isSubscribed: libraryCtx.subscribedChannelIds.includes(finalId),
            videosCount: 0,
            description: '',
            joinedDate: '',
            viewsCount: '',
          };
          libraryCtx.setChannels((prev) => [matchedChannel!, ...prev]);
        }
      }

      if (matchedChannel) {
        matchedChannel = {
          ...matchedChannel,
          isSubscribed: libraryCtx.subscribedChannelIds.includes(matchedChannel.id),
        };

        const query = matchedChannel.handle || matchedChannel.title || matchedChannel.id;
        fetch(`/api/youtube/channel?q=${encodeURIComponent(query)}`)
          .then((res) => res.json())
          .then((data) => {
            if (data?.channel) {
              const liveChannel: Channel = {
                ...matchedChannel!,
                ...data.channel,
                isSubscribed: libraryCtx.subscribedChannelIds.includes(matchedChannel!.id),
              };
              updateChannelInState(liveChannel);
            }
          })
          .catch(() => {});
      }

      setActiveChannel(matchedChannel);
      setPreviousView(currentView);
      setCurrentView('channel');
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [libraryCtx, currentView, videos, activeVideo, updateChannelInState]
  );

  const minimizeWatchToPopUp = useCallback(() => {
    if (currentView === 'watch') {
      setIsMiniPlayerDismissed(false);
      setCurrentView(previousView === 'watch' ? 'home' : previousView);
    }
  }, [currentView, previousView]);

  // Notifications from subscribed channels
  const notifications: NotificationItem[] = useMemo(() => {
    if (libraryCtx.subscribedChannelIds.length === 0) return [];
    const allContent = [...videos, ...shorts, ...Object.values(libraryCtx.savedVideosMap)];
    const subscribedContent = allContent.filter((item) => {
      if (!item || !item.id) return false;
      const notifId = `notif-${item.id}`;
      if (dismissedNotificationIds.includes(notifId) || dismissedNotificationIds.includes(item.id)) return false;
      const chId = item.channelId;
      const chTitle = item.channelTitle?.toLowerCase();
      return libraryCtx.subscribedChannelIds.some(
        (subId) => subId === chId || (chTitle && subId.toLowerCase() === chTitle)
      );
    });

    const readSet = new Set(readNotificationIds);
    return subscribedContent.slice(0, 25).map((item) => {
      const isVT = item.duration === 'Shorts' || item.category === 'Shorts' || item.tags?.includes('Shorts');
      const notifId = `notif-${item.id}`;
      return {
        id: notifId,
        title: `${item.channelTitle} uploaded: "${item.title}"`,
        channelName: item.channelTitle,
        channelAvatar: item.channelAvatar,
        channelId: item.channelId,
        timeAgo: item.uploadedAt || 'Recently',
        thumbnail: item.thumbnailUrl,
        isRead: readSet.has(notifId) || readSet.has(item.id),
        videoId: item.id,
        type: isVT ? ('shorts' as const) : ('video' as const),
      };
    });
  }, [libraryCtx.subscribedChannelIds, videos, shorts, libraryCtx.savedVideosMap, readNotificationIds, dismissedNotificationIds]);

  const unreadNotificationCount = notifications.filter((n) => !n.isRead).length;
  const markNotificationsAsRead = useCallback(() => {
    setReadNotificationIds((prev) => Array.from(new Set([...prev, ...notifications.map((n) => n.id)])));
  }, [notifications]);
  const markNotificationAsRead = useCallback((id: string) => {
    setReadNotificationIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);
  const removeNotification = useCallback((id: string) => {
    setDismissedNotificationIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);
  const clearAllNotifications = useCallback(() => {
    setDismissedNotificationIds((prev) => Array.from(new Set([...prev, ...notifications.map((n) => n.id)])));
  }, [notifications]);

  // Export & Import JSON safely
  const exportAllUserData = useCallback(() => {
    const payload = {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      profile: profileCtx.user,
      profiles: profileCtx.profiles,
      settings: themeCtx.appSettings,
      sponsorBlock: themeCtx.sponsorBlockSettings,
      deArrow: themeCtx.deArrowSettings,
      subscribedChannelIds: libraryCtx.subscribedChannelIds,
      likedVideoIds: libraryCtx.likedVideoIds,
      watchLaterIds: libraryCtx.watchLaterIds,
      historyVideoIds: libraryCtx.historyVideoIds,
      playlists: libraryCtx.playlists,
      savedVideosMap: libraryCtx.savedVideosMap,
    };
    return JSON.stringify(payload, null, 2);
  }, [profileCtx, themeCtx, libraryCtx]);

  const importAllUserData = useCallback(
    (jsonText: string): { ok: boolean; error?: string } => {
      const validation = validateImportPayload(jsonText);
      if (!validation.ok) return { ok: false, error: validation.error };
      const data = validation.data;
      if (data.profile || data.profiles) profileCtx.replaceProfiles(data.profile || null, data.profiles);
      if (data.settings) themeCtx.replaceAppSettings(data.settings);
      if (data.sponsorBlock) themeCtx.updateSponsorBlockSettings(data.sponsorBlock);
      if (data.deArrow) themeCtx.updateDeArrowSettings(data.deArrow);
      if (data.subscribedChannelIds) libraryCtx.setSubscribedChannelIds(data.subscribedChannelIds);
      if (data.likedVideoIds) libraryCtx.setLikedVideoIds(data.likedVideoIds);
      if (data.watchLaterIds) libraryCtx.setWatchLaterIds(data.watchLaterIds);
      if (data.historyVideoIds) libraryCtx.setHistoryVideoIds(data.historyVideoIds);
      if (data.playlists) libraryCtx.setPlaylists(data.playlists);
      if (data.savedVideosMap) {
        libraryCtx.setSavedVideosMap((prev) => ({ ...prev, ...data.savedVideosMap }));
      }
      return { ok: true };
    },
    [profileCtx, themeCtx, libraryCtx]
  );

  const clearAllLocalData = useCallback(() => {
    libraryCtx.clearAllLibraryData();
    themeCtx.resetAllSettings();
    profileCtx.resetLocalProfile();
    if (typeof window !== 'undefined') {
      try {
        Object.keys(localStorage)
          .filter((k) => k.startsWith('nexttube_'))
          .forEach((k) => localStorage.removeItem(k));
      } catch {}
    }
  }, [libraryCtx, themeCtx, profileCtx]);

  return (
    <AppContext.Provider
      value={{
        user: profileCtx.user,
        setUser: profileCtx.setUser,
        profiles: profileCtx.profiles,
        createLocalProfile: profileCtx.createLocalProfile,
        updateLocalProfile: profileCtx.updateLocalProfile,
        switchLocalProfile: profileCtx.switchLocalProfile,
        deleteLocalProfile: profileCtx.deleteLocalProfile,
        resetLocalProfile: profileCtx.resetLocalProfile,
        signInDemoUser: profileCtx.signInDemoUser,
        signOut: profileCtx.signOut,
        isLoginModalOpen: profileCtx.isLoginModalOpen,
        setIsLoginModalOpen: profileCtx.setIsLoginModalOpen,

        videos,
        shorts,
        fetchShorts,
        searchResults,
        activeVideo,
        setActiveVideo,
        playVideoById,
        playDirectYouTubeVideo,
        addNewVideo,
        searchYouTube,
        videoError,
        clearVideoError,

        isMiniPlayerDismissed,
        dismissMiniPlayer,
        restoreWatchPage,
        isPlayerPlaying,
        setIsPlayerPlaying,
        togglePlayerPlay,
        playerCurrentTime,
        setPlayerCurrentTime,
        playerDuration,
        setPlayerDuration,
        isTheaterMode: themeCtx.isTheaterMode,
        setIsTheaterMode: themeCtx.setIsTheaterMode,
        toggleTheaterMode: themeCtx.toggleTheaterMode,

        themeMode: themeCtx.themeMode,
        setThemeMode: themeCtx.setThemeMode,
        appSettings: themeCtx.appSettings,
        updateAppearanceSettings: themeCtx.updateAppearanceSettings,
        updatePlaybackSettings: themeCtx.updatePlaybackSettings,
        updateInterfaceSettings: themeCtx.updateInterfaceSettings,
        resetAllSettings: themeCtx.resetAllSettings,
        sponsorBlockSettings: themeCtx.sponsorBlockSettings,
        setSponsorBlockSettings: themeCtx.setSponsorBlockSettings,
        updateSponsorBlockSettings: themeCtx.updateSponsorBlockSettings,
        toggleSponsorCategory: themeCtx.toggleSponsorCategory,
        deArrowSettings: themeCtx.deArrowSettings,
        setDeArrowSettings: themeCtx.setDeArrowSettings,
        updateDeArrowSettings: themeCtx.updateDeArrowSettings,
        resetDeArrowSettings: themeCtx.resetDeArrowSettings,

        currentView,
        setCurrentView,
        previousView,
        setPreviousView,
        settingsTab,
        setSettingsTab,
        openSettingsSection,

        activeChannel,
        setActiveChannel,
        openChannel,
        updateChannelInState,
        minimizeWatchToPopUp,

        selectedCategory,
        setSelectedCategory,
        searchQuery,
        setSearchQuery,
        searchHistory: libraryCtx.searchHistory,
        addSearchHistory: libraryCtx.addSearchHistory,
        removeSearchHistory: libraryCtx.removeSearchHistory,
        clearSearchHistory: libraryCtx.clearSearchHistory,

        channels: libraryCtx.channels,
        subscribedChannelIds: libraryCtx.subscribedChannelIds,
        toggleSubscribe,
        likedVideoIds: libraryCtx.likedVideoIds,
        dislikedVideoIds: libraryCtx.dislikedVideoIds,
        toggleLikeVideo,
        toggleDislikeVideo: libraryCtx.toggleDislikeVideo,
        watchLaterIds: libraryCtx.watchLaterIds,
        toggleWatchLater,
        removeWatchLater: libraryCtx.removeWatchLater,
        historyVideoIds: libraryCtx.historyVideoIds,
        removeHistoryItem: libraryCtx.removeHistoryItem,
        clearHistory: libraryCtx.clearHistory,
        playlists: libraryCtx.playlists,
        createPlaylist: libraryCtx.createPlaylist,
        renamePlaylist: libraryCtx.renamePlaylist,
        deletePlaylist: libraryCtx.deletePlaylist,
        addVideoToPlaylist: libraryCtx.addVideoToPlaylist,
        removeVideoFromPlaylist: libraryCtx.removeVideoFromPlaylist,
        playlistModalVideo: libraryCtx.playlistModalVideo,
        setPlaylistModalVideo: libraryCtx.setPlaylistModalVideo,
        hiddenVideoIds: libraryCtx.hiddenVideoIds,
        hideVideo: libraryCtx.hideVideo,
        unhideAllVideos: libraryCtx.unhideAllVideos,
        savedVideosMap: libraryCtx.savedVideosMap,

        exportAllUserData,
        importAllUserData,
        clearAllLocalData,

        comments: libraryCtx.comments,
        addComment,
        toggleCommentLike: libraryCtx.toggleCommentLike,

        isSidebarOpen,
        setIsSidebarOpen,
        toggleSidebar,
        isDarkMode: themeCtx.isDarkMode,
        setIsDarkMode: themeCtx.setIsDarkMode,
        toggleDarkMode: themeCtx.toggleDarkMode,
        isVoiceModalOpen,
        setIsVoiceModalOpen,
        isMobileSearchOpen,
        setIsMobileSearchOpen,
        isUploadModalOpen,
        setIsUploadModalOpen,
        isLoadingVideos,
        setIsLoadingVideos,
        fetchTrendingVideos,
        loadMoreVideos,
        isFetchingMore,
        shareModalVideo,
        setShareModalVideo,

        notifications,
        unreadNotificationCount,
        markNotificationsAsRead,
        markNotificationAsRead,
        removeNotification,
        clearAllNotifications,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <ThemeSettingsProvider>
      <ProfileProvider>
        <LibraryProvider>
          <AppInnerProvider>{children}</AppInnerProvider>
        </LibraryProvider>
      </ProfileProvider>
    </ThemeSettingsProvider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
