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
  SponsorBlockSettings,
  SponsorCategory,
  DeArrowSettings,
  PersonalizationSettings,
  SidebarConfig,
  CategoryPreferences,
  HomepageSectionConfig,
  PlaybackPreferences,
  WatchProgressEntry,
  SearchHistoryEntry,
  CustomPlaylist,
  PlaylistFolder,
} from '@/types';
import { INITIAL_VIDEOS, INITIAL_COMMENTS } from '@/data/videos';
import { INITIAL_CHANNELS } from '@/data/channels';
import { INITIAL_SHORTS } from '@/data/shorts';
import { DEFAULT_SPONSORBLOCK_SETTINGS } from '@/lib/sponsorblock';
import { DEFAULT_DEARROW_SETTINGS } from '@/lib/dearrow';
import { getStoredItem, setStoredItem } from '@/lib/indexedDB';
import {
  DEFAULT_PERSONALIZATION_SETTINGS,
  DEFAULT_PLAYBACK_PREFERENCES,
  normalizePersonalizationSettings,
  normalizePlaybackPreferences,
  applyPersonalizationToDocument,
} from '@/lib/preferences';
import { deduplicateListByYoutubeId } from '@/lib/library';
import { BackupPayloadV2, createBackupPayload } from '@/lib/backup';
import {
  enqueueVideo,
  enqueuePlayNext,
  removeFromQueue as removeQueueId,
  moveQueueItem,
  popNextFromQueue,
} from '@/lib/queue';
import { parseUrlState, buildAppUrl } from '@/lib/url-state';
import { ProfileProvider, useProfile } from './ProfileContext';

export type PlayerCommandType =
  | 'toggle-play'
  | 'play'
  | 'pause'
  | 'seek-delta'
  | 'seek-to'
  | 'toggle-mute'
  | 'set-rate'
  | 'toggle-fullscreen';

export interface SearchFilterParams {
  uploadDate?: 'any' | 'hour' | 'today' | 'week' | 'month' | 'year';
  duration?: 'any' | 'short' | 'medium' | 'long';
  type?: 'any' | 'video' | 'shorts' | 'live';
  sort?: 'relevance' | 'date' | 'views' | 'rating';
}

export interface PlayerCommand {
  type: PlayerCommandType;
  value?: number;
  ts: number;
}

interface AppContextType {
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

  videos: Video[];
  shorts: Video[];
  shortsFeedOverride: { videos: Video[]; label: string; returnView: PageView } | null;
  clearShortsFeedOverride: () => void;
  openShortVideo: (short: Video, playlistShorts?: Video[], sourceLabel?: string) => void;
  fetchShorts: (query?: string, isAppend?: boolean) => Promise<void>;
  searchResults: Video[];
  activeVideo: Video | null;
  setActiveVideo: (video: Video | null) => void;
  playVideoById: (id: string, fallbackVideo?: Video) => void;
  updateVideoMetadata: (videoId: string, partial: Partial<Video>) => void;
  playDirectYouTubeVideo: (youtubeIdOrUrl: string) => Promise<void>;
  addNewVideo: (video: Omit<Video, 'id' | 'views' | 'likes' | 'dislikes' | 'uploadedAt' | 'commentsCount'>) => void;
  searchYouTube: (query: string, filters?: SearchFilterParams) => Promise<Video[]>;

  // Mini Floating PiP Player
  isMiniPlayerDismissed: boolean;
  dismissMiniPlayer: () => void;
  restoreWatchPage: () => void;
  isPlayerPlaying: boolean;
  setIsPlayerPlaying: (playing: boolean) => void;
  togglePlayerPlay: () => void;
  playerCurrentTime: number;
  setPlayerCurrentTime: React.Dispatch<React.SetStateAction<number>>;
  livePlayerTimeRef: React.MutableRefObject<number>;
  playerDuration: number;
  setPlayerDuration: React.Dispatch<React.SetStateAction<number>>;

  sponsorBlockSettings: SponsorBlockSettings;
  setSponsorBlockSettings: React.Dispatch<React.SetStateAction<SponsorBlockSettings>>;
  updateSponsorBlockSettings: (partial: Partial<SponsorBlockSettings>) => void;
  toggleSponsorCategory: (category: SponsorCategory) => void;

  deArrowSettings: DeArrowSettings;
  setDeArrowSettings: React.Dispatch<React.SetStateAction<DeArrowSettings>>;
  updateDeArrowSettings: (partial: Partial<DeArrowSettings>) => void;
  resetDeArrowSettings: () => void;

  currentView: PageView;
  setCurrentView: (view: PageView) => void;
  previousView: PageView;
  setPreviousView: (view: PageView) => void;

  activeChannel: Channel | null;
  setActiveChannel: (channel: Channel | null) => void;
  openChannel: (channelOrTitle: Channel | string, fallbackAvatar?: string, channelId?: string, handle?: string) => void;
  updateChannelInState: (updated: Channel, previousId?: string) => void;
  minimizeWatchToPopUp: () => void;

  selectedCategory: string;
  setSelectedCategory: (category: string) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  searchHistory: string[];
  searchHistoryEntries: SearchHistoryEntry[];
  addSearchHistory: (query: string) => void;
  removeSearchHistory: (query: string) => void;
  togglePinSearchHistory: (query: string) => void;
  clearSearchHistory: () => void;

  // Discovery error & network state
  feedError: string | null;
  setFeedError: (error: string | null) => void;
  retryCurrentFeed: () => Promise<void>;
  isOnline: boolean;

  // Personalization
  personalization: PersonalizationSettings;
  updatePersonalization: (partial: Partial<PersonalizationSettings>) => void;
  updateSidebarConfig: (partial: Partial<SidebarConfig>) => void;
  updateCategoryPreferences: (partial: Partial<CategoryPreferences>) => void;
  updateHomepageSections: (sections: HomepageSectionConfig[]) => void;
  resetPersonalization: () => void;

  // Playback Preferences, Resume & Player Command Bus
  playbackPreferences: PlaybackPreferences;
  updatePlaybackPreferences: (partial: Partial<PlaybackPreferences>) => void;
  resetPlaybackPreferences: () => void;
  toggleTheaterMode: () => void;
  watchProgressMap: Record<string, WatchProgressEntry>;
  updateWatchProgress: (videoId: string, currentTime: number, duration: number, videoObj?: Video) => void;
  clearWatchProgress: (videoId?: string) => void;
  playerCommand: PlayerCommand | null;
  dispatchPlayerCommand: (type: PlayerCommandType, value?: number) => void;
  isShortcutsModalOpen: boolean;
  setIsShortcutsModalOpen: (open: boolean) => void;

  // Advanced Library (Playlists, Folders, Deduplication, Backup/Restore, Storage)
  playlists: CustomPlaylist[];
  playlistFolders: PlaylistFolder[];
  createFolder: (name: string, color?: string) => PlaylistFolder;
  renameFolder: (folderId: string, name: string, color?: string) => void;
  deleteFolder: (folderId: string) => void;
  createPlaylist: (title: string, folderId?: string | null, description?: string) => CustomPlaylist;
  updatePlaylist: (playlistId: string, partial: Partial<Pick<CustomPlaylist, 'title' | 'description' | 'folderId'>>) => void;
  deletePlaylist: (playlistId: string) => void;
  addVideoToPlaylist: (playlistId: string, video: Video) => void;
  removeVideoFromPlaylist: (playlistId: string, videoId: string) => void;
  playlistModalVideo: Video | null;
  setPlaylistModalVideo: (video: Video | null) => void;
  deduplicateLibrary: () => number;
  exportFullBackup: () => BackupPayloadV2;
  importValidatedBackup: (data: Partial<BackupPayloadV2['data']>, mode: 'merge' | 'replace') => void;
  pruneUnusedSavedVideos: () => number;

  // Up Next Playback Queue
  queueVideoIds: string[];
  addToQueue: (video: Video) => void;
  playNextInQueue: (video: Video) => void;
  removeFromQueue: (videoId: string) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  consumeNextInQueue: () => Video | null;

  // External Subscription Importer (YouTube Takeout CSV / NewPipe / FreeTube)
  importSubscriptions: (importedChannels: Channel[]) => {
    addedCount: number;
    alreadySubscribedCount: number;
  };

  channels: Channel[];
  subscribedChannelIds: string[];
  toggleSubscribe: (channelId: string, aliasChannelId?: string) => void;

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

  savedVideosMap: Record<string, Video>;

  comments: Record<string, Comment[]>;
  addComment: (videoId: string, text: string) => void;
  toggleCommentLike: (videoId: string, commentId: string) => void;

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

  notifications: NotificationItem[];
  unreadNotificationCount: number;
  markNotificationsAsRead: () => void;
  markNotificationAsRead: (id: string) => void;
  removeNotification: (id: string) => void;
  clearAllNotifications: () => void;
}

const DEFAULT_USER: User = {
  id: 'user-default',
  name: 'Developer Account',
  email: 'developer@nexttube.app',
  avatar: '/friends/saddam.jpg',
  handle: '@nexttube_creator',
};

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'n-1',
    title: 'freeCodeCamp.org uploaded: Next.js 15 Full Tutorial & App Router',
    channelName: 'freeCodeCamp.org',
    channelAvatar: '/images/freecodecomp.png',
    timeAgo: '2 hours ago',
    thumbnail: 'https://i.ytimg.com/vi/1WmNXEVia8I/hqdefault.jpg',
    isRead: false,
    videoId: 'v-1',
  },
  {
    id: 'n-2',
    title: 'Programming with Mosh is live: Master Modern TypeScript & React',
    channelName: 'Programming with Mosh',
    channelAvatar: '/images/mos.jpg',
    timeAgo: '5 hours ago',
    thumbnail: 'https://i.ytimg.com/vi/Ke90Tje7VS0/hqdefault.jpg',
    isRead: false,
    videoId: 'v-4',
  },
  {
    id: 'n-3',
    title: 'Harvard CS50 posted new lecture materials: CS50 AI Algorithms',
    channelName: 'Harvard CS50',
    channelAvatar: '/images/cs.png',
    timeAgo: '1 day ago',
    thumbnail: 'https://i.ytimg.com/vi/jS4aFq5-91M/hqdefault.jpg',
    isRead: true,
    videoId: 'v-6',
  },
];

const AppContext = createContext<AppContextType | undefined>(undefined);

const AppProviderInner: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    setUser,
    profiles,
    createLocalProfile,
    updateLocalProfile,
    switchLocalProfile,
    deleteLocalProfile,
    resetLocalProfile,
    signInDemoUser,
    signOut,
    isLoginModalOpen,
    setIsLoginModalOpen,
  } = useProfile();
  const [videos, setVideos] = useState<Video[]>(INITIAL_VIDEOS);
  const [shorts, setShorts] = useState<Video[]>(INITIAL_SHORTS);
  const [shortsFeedOverride, setShortsFeedOverride] = useState<{
    videos: Video[];
    label: string;
    returnView: PageView;
  } | null>(null);
  const clearShortsFeedOverride = useCallback(() => {
    setShortsFeedOverride(null);
  }, []);
  const [searchResults, setSearchResults] = useState<Video[]>([]);
  const [activeVideo, setActiveVideo] = useState<Video | null>(null);
  const [currentView, setCurrentView] = useState<PageView>('home');
  const [previousView, setPreviousView] = useState<PageView>('home');
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchHistoryEntries, setSearchHistoryEntries] = useState<SearchHistoryEntry[]>([]);
  const searchHistory = useMemo(
    () =>
      [...searchHistoryEntries]
        .sort((a, b) => {
          if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
          return b.searchedAt - a.searchedAt;
        })
        .map((e) => e.query),
    [searchHistoryEntries]
  );
  const [feedError, setFeedError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [personalization, setPersonalization] = useState<PersonalizationSettings>(
    DEFAULT_PERSONALIZATION_SETTINGS
  );
  const [playbackPreferences, setPlaybackPreferences] = useState<PlaybackPreferences>(
    DEFAULT_PLAYBACK_PREFERENCES
  );
  const [watchProgressMap, setWatchProgressMap] = useState<Record<string, WatchProgressEntry>>({});
  const [playerCommand, setPlayerCommand] = useState<PlayerCommand | null>(null);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState<boolean>(false);
  const [playlists, setPlaylists] = useState<CustomPlaylist[]>([]);
  const [playlistFolders, setPlaylistFolders] = useState<PlaylistFolder[]>([]);
  const [playlistModalVideo, setPlaylistModalVideo] = useState<Video | null>(null);
  const [queueVideoIds, setQueueVideoIds] = useState<string[]>([]);
  const isHandlingPopStateRef = useRef<boolean>(false);
  const urlInitializedRef = useRef<boolean>(false);

  // Floating PiP Miniplayer states
  const [isMiniPlayerDismissed, setIsMiniPlayerDismissed] = useState<boolean>(false);
  const [isPlayerPlaying, setIsPlayerPlaying] = useState<boolean>(true);
  const [playerCurrentTime, setPlayerCurrentTime] = useState<number>(0);
  const livePlayerTimeRef = useRef<number>(0);
  const [playerDuration, setPlayerDuration] = useState<number>(0);
  const [channels, setChannels] = useState<Channel[]>(INITIAL_CHANNELS);
  const [subscribedChannelIds, setSubscribedChannelIds] = useState<string[]>([
    'c-sebastian-tedy',
    'c-windah-basudara',
    'c-gadgetin',
    'c-kompas-tv',
  ]);
  const [likedVideoIds, setLikedVideoIds] = useState<string[]>([]);
  const [dislikedVideoIds, setDislikedVideoIds] = useState<string[]>([]);
  const [watchLaterIds, setWatchLaterIds] = useState<string[]>([]);
  const [historyVideoIds, setHistoryVideoIds] = useState<string[]>([]);
  const [savedVideosMap, setSavedVideosMap] = useState<Record<string, Video>>({});
  const [comments, setComments] = useState<Record<string, Comment[]>>(INITIAL_COMMENTS);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(true);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState<boolean>(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState<boolean>(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);
  const [isLoadingVideos, setIsLoadingVideos] = useState<boolean>(true);
  const [isFetchingMore, setIsFetchingMore] = useState<boolean>(false);
  const [recPageState, setRecPageState] = useState<{ category: string; page: number }>({
    category: 'All',
    page: 1,
  });
  const recommendationPage =
    recPageState.category === selectedCategory ? recPageState.page : 1;
  const [shareModalVideo, setShareModalVideo] = useState<Video | null>(null);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [dismissedNotificationIds, setDismissedNotificationIds] = useState<string[]>([]);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  // Initialize and load persistent user data from IndexedDB

  useEffect(() => {
    let isCancelled = false;

    const hydrateFromIndexedDB = async () => {
      try {
        const todayKey = new Date().toDateString();
        const [
          savedSubs,
          savedCustomChannels,
          savedLikes,
          savedDislikes,
          savedWatchLater,
          savedHistory,
          savedSavedVideos,
          savedDark,
          savedSearchHist,
          savedSearchEntries,
          savedPersonalization,
          savedPlayback,
          savedWatchProgress,
          savedPlaylists,
          savedFolders,
          savedQueue,
        ] = await Promise.all([
          getStoredItem<string[]>('subscribedChannelIds', []),
          getStoredItem<Channel[]>('channels', INITIAL_CHANNELS),
          getStoredItem<string[]>('likedVideoIds', []),
          getStoredItem<string[]>('dislikedVideoIds', []),
          getStoredItem<string[]>('watchLaterIds', []),
          getStoredItem<string[]>('historyVideoIds', []),
          getStoredItem<Record<string, Video>>('savedVideosMap', {}),
          getStoredItem<boolean | null>('isDarkMode', null),
          getStoredItem<string[]>('searchHistory', []),
          getStoredItem<SearchHistoryEntry[] | null>('searchHistoryEntries', null),
          getStoredItem<PersonalizationSettings | null>('personalization', null),
          getStoredItem<PlaybackPreferences | null>('playbackPreferences', null),
          getStoredItem<Record<string, WatchProgressEntry>>('watchProgressMap', {}),
          getStoredItem<CustomPlaylist[]>('playlists', []),
          getStoredItem<PlaylistFolder[]>('playlistFolders', []),
          getStoredItem<string[]>('playbackQueueIds', []),
        ]);

        if (!isCancelled) {
          const subs = Array.isArray(savedSubs) ? savedSubs : [];
          setSubscribedChannelIds(subs);

          // Merge default channels with saved channels from IndexedDB, cleaning any legacy dummy data
          const channelMap = new Map<string, Channel>();
          INITIAL_CHANNELS.forEach((c) => channelMap.set(c.id, { ...c, isSubscribed: subs.includes(c.id) }));
          if (Array.isArray(savedCustomChannels)) {
            savedCustomChannels.forEach((c) => {
              if (c && c.id) {
                const isDummy = c.subscribers === '120K+' || c.subscribers === '100K+' || (c.banner && c.banner.includes('photo-1618005182384'));
                channelMap.set(c.id, {
                  ...c,
                  banner: isDummy ? '' : c.banner,
                  subscribers: isDummy ? '' : c.subscribers,
                  description: isDummy ? '' : c.description,
                  isSubscribed: subs.includes(c.id),
                });
              }
            });
          }
          const mergedChannels = Array.from(channelMap.values());
          setChannels(mergedChannels);

          // Proactively sync live YouTube data for any subscribed channels in the background
          if (subs.length > 0) {
            subs.forEach((subId) => {
              const matched = mergedChannels.find((c) => c.id === subId || c.title.toLowerCase() === subId.toLowerCase());
              const query = matched?.title || subId.replace(/^c-/, '');
              if (query && (!matched?.subscribers || matched.subscribers === '120K+' || !matched?.banner)) {
                fetch(`/api/youtube/channel?q=${encodeURIComponent(query)}`)
                  .then((res) => res.json())
                  .then((data) => {
                    if (data?.channel) {
                      setChannels((curr) => {
                        const idx = curr.findIndex((item) => item.id === subId || item.id === data.channel.id || item.title.toLowerCase() === data.channel.title.toLowerCase());
                        if (idx >= 0) {
                          const updated = [...curr];
                          updated[idx] = {
                            ...updated[idx],
                            ...data.channel,
                            isSubscribed: true,
                          };
                          return updated;
                        }
                        return [{ ...data.channel, isSubscribed: true }, ...curr];
                      });
                    }
                  })
                  .catch(() => {});
              }
            });
          }

          if (Array.isArray(savedLikes)) setLikedVideoIds(savedLikes);
          if (Array.isArray(savedDislikes)) setDislikedVideoIds(savedDislikes);
          if (Array.isArray(savedWatchLater)) setWatchLaterIds(savedWatchLater);
          if (Array.isArray(savedHistory)) setHistoryVideoIds(savedHistory);
          if (savedSavedVideos && typeof savedSavedVideos === 'object') setSavedVideosMap(savedSavedVideos);
          if (typeof savedDark === 'boolean') {
            setIsDarkMode(savedDark);
          } else {
            try {
              const localDark = localStorage.getItem('nexttube_dark_mode');
              if (localDark === 'false') {
                setIsDarkMode(false);
              } else {
                setIsDarkMode(true);
              }
            } catch {
              setIsDarkMode(true);
            }
          }
          if (Array.isArray(savedSearchEntries) && savedSearchEntries.length > 0) {
            setSearchHistoryEntries(savedSearchEntries);
          } else if (Array.isArray(savedSearchHist)) {
            // Migrate legacy string[] search history cleanly
            const cleanedHistory = savedSearchHist.filter(
              (item) =>
                item &&
                typeof item === 'string' &&
                item !== 'Next.js 15 Full Course' &&
                item !== 'React Hooks' &&
                item !== 'CS50 AI' &&
                item !== 'TypeScript Crash Course'
            );
            setSearchHistoryEntries(
              cleanedHistory.map((q, idx) => ({
                query: q,
                searchedAt: Date.now() - idx * 1000,
                count: 1,
                pinned: false,
              }))
            );
          }

          const normalizedPersonalization = normalizePersonalizationSettings(savedPersonalization);
          setPersonalization(normalizedPersonalization);
          setPlaybackPreferences(normalizePlaybackPreferences(savedPlayback));
          if (savedWatchProgress && typeof savedWatchProgress === 'object') {
            setWatchProgressMap(savedWatchProgress);
          }
          if (Array.isArray(savedPlaylists)) setPlaylists(savedPlaylists);
          if (Array.isArray(savedFolders)) setPlaylistFolders(savedFolders);
          if (Array.isArray(savedQueue)) setQueueVideoIds(savedQueue);

          if (typeof window !== 'undefined') {
            setIsOnline(navigator.onLine);
            setIsSidebarOpen(
              window.innerWidth >= 1024 ? normalizedPersonalization.sidebar.defaultExpanded : false
            );

            // Restore deep-linked URL state (?v=, ?q=, ?channel=, ?view=, ?cat=)
            const urlState = parseUrlState(window.location.search);
            if (urlState.videoId) {
              const ytId = urlState.videoId;
              const existing =
                (savedSavedVideos && savedSavedVideos[`yt-${ytId}`]) ||
                INITIAL_VIDEOS.find((v) => v.youtubeId === ytId || v.id === `yt-${ytId}`);
              const initialVid: Video = existing || {
                id: `yt-${ytId}`,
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
                uploadedAt: 'Recently',
                duration: '0:00',
                category: 'YouTube',
                tags: [],
                commentsCount: 0,
              };
              setActiveVideo(initialVid);
              setHistoryVideoIds((prev) => [initialVid.id, ...prev.filter((h) => h !== initialVid.id)]);
              setSavedVideosMap((prev) => (prev[initialVid.id] ? prev : { ...prev, [initialVid.id]: initialVid }));
              setIsMiniPlayerDismissed(false);
              setIsPlayerPlaying(true);
              setCurrentView('watch');
            } else if (urlState.searchQuery) {
              setSearchQuery(urlState.searchQuery);
              setCurrentView('home');
            } else if (urlState.channel) {
              const chParam = urlState.channel;
              const matched = mergedChannels.find(
                (c) =>
                  c.id.toLowerCase() === chParam.toLowerCase() ||
                  c.title.toLowerCase() === chParam.toLowerCase() ||
                  (c.handle && c.handle.toLowerCase() === chParam.toLowerCase())
              );
              const fallbackTitle = chParam.replace(/^@/, '').replace(/^c-/, '');
              setActiveChannel(
                matched || {
                  id: chParam.startsWith('UC') ? chParam : `c-${fallbackTitle.toLowerCase().replace(/\s+/g, '-')}`,
                  title: fallbackTitle,
                  avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(fallbackTitle)}`,
                  banner: '',
                  handle: chParam.startsWith('@') ? chParam : '',
                  subscribers: '',
                  verified: false,
                  isSubscribed: subs.includes(chParam),
                  videosCount: 0,
                  description: '',
                }
              );
              setCurrentView('channel');
            } else {
              if (urlState.view) setCurrentView(urlState.view);
              if (urlState.category) setSelectedCategory(urlState.category);
            }
            urlInitializedRef.current = true;
          }

          setIsHydrated(true);
        }
      } catch (e) {
        console.warn('IndexedDB initial load note:', e);
        if (!isCancelled) setIsHydrated(true);
      }
    };

    hydrateFromIndexedDB();

    return () => {
      isCancelled = true;
    };
  }, []);

  // Save changes to IndexedDB when user updates state
  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('subscribedChannelIds', subscribedChannelIds);
  }, [subscribedChannelIds, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('channels', channels);
  }, [channels, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('likedVideoIds', likedVideoIds);
  }, [likedVideoIds, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('dislikedVideoIds', dislikedVideoIds);
  }, [dislikedVideoIds, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('watchLaterIds', watchLaterIds);
  }, [watchLaterIds, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('historyVideoIds', historyVideoIds);
  }, [historyVideoIds, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('savedVideosMap', savedVideosMap);
  }, [savedVideosMap, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('isDarkMode', isDarkMode);
  }, [isDarkMode, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('searchHistory', searchHistory);
    setStoredItem('searchHistoryEntries', searchHistoryEntries);
  }, [searchHistory, searchHistoryEntries, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('personalization', personalization);
    try {
      localStorage.setItem('nexttube_personalization', JSON.stringify(personalization));
    } catch {}
  }, [personalization, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('playbackPreferences', playbackPreferences);
  }, [playbackPreferences, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('watchProgressMap', watchProgressMap);
  }, [watchProgressMap, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('playlists', playlists);
  }, [playlists, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('playlistFolders', playlistFolders);
  }, [playlistFolders, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('playbackQueueIds', queueVideoIds);
  }, [queueVideoIds, isHydrated]);

  // Apply personalization tokens (accent color, density, reduced motion) to DOM
  useEffect(() => {
    applyPersonalizationToDocument(personalization, isDarkMode);
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleMotionChange = () => applyPersonalizationToDocument(personalization, isDarkMode);
    mq.addEventListener?.('change', handleMotionChange);
    return () => mq.removeEventListener?.('change', handleMotionChange);
  }, [personalization, isDarkMode]);

  // Track online / offline connectivity
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      setIsOnline(true);
      setFeedError(null);
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const addSearchHistory = useCallback((query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchHistoryEntries((prev) => {
      const existing = prev.find((item) => item.query.toLowerCase() === trimmed.toLowerCase());
      const rest = prev.filter((item) => item.query.toLowerCase() !== trimmed.toLowerCase());
      const nextEntry: SearchHistoryEntry = {
        query: trimmed,
        searchedAt: Date.now(),
        count: (existing?.count || 0) + 1,
        pinned: existing?.pinned || false,
      };
      return [nextEntry, ...rest].slice(0, 40);
    });
  }, []);

  const removeSearchHistory = useCallback((query: string) => {
    setSearchHistoryEntries((prev) =>
      prev.filter((item) => item.query.toLowerCase() !== query.toLowerCase())
    );
  }, []);

  const togglePinSearchHistory = useCallback((query: string) => {
    setSearchHistoryEntries((prev) =>
      prev.map((item) =>
        item.query.toLowerCase() === query.toLowerCase()
          ? { ...item, pinned: !item.pinned }
          : item
      )
    );
  }, []);

  const clearSearchHistory = useCallback(() => {
    setSearchHistoryEntries([]);
  }, []);

  // Personalization updaters
  const updatePersonalization = useCallback((partial: Partial<PersonalizationSettings>) => {
    setPersonalization((prev) => normalizePersonalizationSettings({ ...prev, ...partial }));
  }, []);

  const updateSidebarConfig = useCallback((partial: Partial<SidebarConfig>) => {
    setPersonalization((prev) =>
      normalizePersonalizationSettings({
        ...prev,
        sidebar: { ...prev.sidebar, ...partial },
      })
    );
  }, []);

  const updateCategoryPreferences = useCallback((partial: Partial<CategoryPreferences>) => {
    setPersonalization((prev) =>
      normalizePersonalizationSettings({
        ...prev,
        categories: { ...prev.categories, ...partial },
      })
    );
  }, []);

  const updateHomepageSections = useCallback((sections: HomepageSectionConfig[]) => {
    setPersonalization((prev) =>
      normalizePersonalizationSettings({
        ...prev,
        homepageSections: sections,
      })
    );
  }, []);

  const resetPersonalization = useCallback(() => {
    setPersonalization(DEFAULT_PERSONALIZATION_SETTINGS);
  }, []);

  // Playback preference updaters & Watch progress
  const updatePlaybackPreferences = useCallback((partial: Partial<PlaybackPreferences>) => {
    setPlaybackPreferences((prev) => normalizePlaybackPreferences({ ...prev, ...partial }));
  }, []);

  const resetPlaybackPreferences = useCallback(() => {
    setPlaybackPreferences(DEFAULT_PLAYBACK_PREFERENCES);
  }, []);

  const toggleTheaterMode = useCallback(() => {
    setPlaybackPreferences((prev) => ({ ...prev, theaterMode: !prev.theaterMode }));
  }, []);

  const updateWatchProgress = useCallback(
    (videoId: string, currentTime: number, duration: number, videoObj?: Video) => {
      if (!videoId || !Number.isFinite(currentTime) || currentTime < 0) return;
      setWatchProgressMap((prev) => {
        const next: Record<string, WatchProgressEntry> = {
          ...prev,
          [videoId]: {
            videoId,
            currentTime,
            duration: Number.isFinite(duration) && duration > 0 ? duration : prev[videoId]?.duration || 0,
            updatedAt: Date.now(),
          },
        };
        // Keep last 150 progress entries to prevent unbounded storage growth
        const keys = Object.keys(next);
        if (keys.length > 150) {
          keys
            .sort((a, b) => next[a].updatedAt - next[b].updatedAt)
            .slice(0, keys.length - 150)
            .forEach((k) => delete next[k]);
        }
        return next;
      });
      if (videoObj) {
        setSavedVideosMap((prev) => (prev[videoId] ? prev : { ...prev, [videoId]: videoObj }));
      }
    },
    []
  );

  const clearWatchProgress = useCallback((videoId?: string) => {
    if (!videoId) {
      setWatchProgressMap({});
    } else {
      setWatchProgressMap((prev) => {
        const next = { ...prev };
        delete next[videoId];
        return next;
      });
    }
  }, []);

  const dispatchPlayerCommand = useCallback((type: PlayerCommandType, value?: number) => {
    const cmd: PlayerCommand = { type, value, ts: Date.now() };
    setPlayerCommand(cmd);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nexttube-player-command', { detail: cmd }));
    }
  }, []);

  // Advanced Library: Folders & Playlists
  const createFolder = useCallback((name: string, color = '#3b82f6'): PlaylistFolder => {
    const now = Date.now();
    const folder: PlaylistFolder = {
      id: `fld-${now}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim().slice(0, 80) || 'Untitled Folder',
      color,
      createdAt: now,
      updatedAt: now,
    };
    setPlaylistFolders((prev) => [folder, ...prev]);
    return folder;
  }, []);

  const renameFolder = useCallback((folderId: string, name: string, color?: string) => {
    const clean = name.trim().slice(0, 80);
    if (!clean) return;
    setPlaylistFolders((prev) =>
      prev.map((f) =>
        f.id === folderId ? { ...f, name: clean, color: color ?? f.color, updatedAt: Date.now() } : f
      )
    );
  }, []);

  const deleteFolder = useCallback((folderId: string) => {
    setPlaylistFolders((prev) => prev.filter((f) => f.id !== folderId));
    setPlaylists((prev) =>
      prev.map((p) => (p.folderId === folderId ? { ...p, folderId: null, updatedAt: Date.now() } : p))
    );
  }, []);

  const createPlaylist = useCallback(
    (title: string, folderId: string | null = null, description?: string): CustomPlaylist => {
      const now = Date.now();
      const playlist: CustomPlaylist = {
        id: `pl-${now}-${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim().slice(0, 120) || 'Untitled Playlist',
        description: description?.trim().slice(0, 500) || undefined,
        folderId,
        videoIds: [],
        createdAt: now,
        updatedAt: now,
      };
      setPlaylists((prev) => [playlist, ...prev]);
      return playlist;
    },
    []
  );

  const updatePlaylist = useCallback(
    (
      playlistId: string,
      partial: Partial<Pick<CustomPlaylist, 'title' | 'description' | 'folderId'>>
    ) => {
      setPlaylists((prev) =>
        prev.map((p) =>
          p.id === playlistId
            ? {
                ...p,
                ...partial,
                title: partial.title !== undefined ? partial.title.trim().slice(0, 120) || p.title : p.title,
                updatedAt: Date.now(),
              }
            : p
        )
      );
    },
    []
  );

  const deletePlaylist = useCallback((playlistId: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
  }, []);

  const addVideoToPlaylist = useCallback((playlistId: string, video: Video) => {
    if (!playlistId || !video?.id) return;
    setSavedVideosMap((prev) => ({ ...prev, [video.id]: video }));
    setPlaylists((prev) =>
      prev.map((p) => {
        if (p.id !== playlistId) return p;
        if (p.videoIds.includes(video.id)) return p;
        return { ...p, videoIds: [video.id, ...p.videoIds], updatedAt: Date.now() };
      })
    );
  }, []);

  const removeVideoFromPlaylist = useCallback((playlistId: string, videoId: string) => {
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === playlistId
          ? { ...p, videoIds: p.videoIds.filter((id) => id !== videoId), updatedAt: Date.now() }
          : p
      )
    );
  }, []);

  const deduplicateLibrary = useCallback((): number => {
    const nextWatchLater = deduplicateListByYoutubeId(watchLaterIds, savedVideosMap);
    const nextLiked = deduplicateListByYoutubeId(likedVideoIds, savedVideosMap);
    const nextHistory = deduplicateListByYoutubeId(historyVideoIds, savedVideosMap);

    let removed =
      (watchLaterIds.length - nextWatchLater.length) +
      (likedVideoIds.length - nextLiked.length) +
      (historyVideoIds.length - nextHistory.length);

    const nextPlaylists = playlists.map((p) => {
      const nextIds = deduplicateListByYoutubeId(p.videoIds, savedVideosMap);
      if (nextIds.length !== p.videoIds.length) {
        removed += p.videoIds.length - nextIds.length;
        return { ...p, videoIds: nextIds, updatedAt: Date.now() };
      }
      return p;
    });

    if (nextWatchLater.length !== watchLaterIds.length) setWatchLaterIds(nextWatchLater);
    if (nextLiked.length !== likedVideoIds.length) setLikedVideoIds(nextLiked);
    if (nextHistory.length !== historyVideoIds.length) setHistoryVideoIds(nextHistory);
    if (removed > 0) setPlaylists(nextPlaylists);

    return removed;
  }, [watchLaterIds, likedVideoIds, historyVideoIds, playlists, savedVideosMap]);

  const pruneUnusedSavedVideos = useCallback((): number => {
    const referenced = new Set<string>([
      ...historyVideoIds,
      ...watchLaterIds,
      ...likedVideoIds,
      ...queueVideoIds,
      ...Object.keys(watchProgressMap),
      ...playlists.flatMap((p) => p.videoIds),
    ]);
    if (activeVideo?.id) referenced.add(activeVideo.id);

    const next: Record<string, Video> = {};
    let removedCount = 0;
    for (const [k, v] of Object.entries(savedVideosMap)) {
      if (referenced.has(k)) {
        next[k] = v;
      } else {
        removedCount += 1;
      }
    }
    if (removedCount > 0) {
      setSavedVideosMap(next);
    }
    return removedCount;
  }, [historyVideoIds, watchLaterIds, likedVideoIds, queueVideoIds, watchProgressMap, playlists, activeVideo, savedVideosMap]);

  // Floating PiP Miniplayer actions
  const dismissMiniPlayer = useCallback(() => {
    setIsMiniPlayerDismissed(true);
  }, []);

  const restoreWatchPage = useCallback(() => {
    setIsMiniPlayerDismissed(false);
    setCurrentView('watch');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const togglePlayerPlay = useCallback(() => {
    setIsPlayerPlaying((prev) => !prev);
  }, []);

  // Fetch real trending YouTube shorts
  const fetchShorts = useCallback(async (query?: string, isAppend: boolean = false) => {
    try {
      const url =
        query && query.trim()
          ? `/api/youtube/shorts?q=${encodeURIComponent(query)}`
          : !isAppend
          ? '/api/youtube/shorts?fresh=1'
          : '/api/youtube/shorts';
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.results) && data.results.length > 0) {
        setShorts((prev) => {
          if (!isAppend || prev.length === 0) {
            return data.results;
          }
          const existingIds = new Set(prev.map((s) => s.id));
          const newItems = data.results.filter((r: Video) => !existingIds.has(r.id));
          return [...prev, ...newItems];
        });
      }
    } catch (e) {
      console.log('Shorts fetch notice:', e);
    }
  }, []);

  // Load initial live shorts on mount
  useEffect(() => {
    let isCancelled = false;

    const loadLiveShorts = async () => {
      try {
        const res = await fetch('/api/youtube/shorts');
        if (!res.ok || isCancelled) return;
        const data = await res.json();
        if (Array.isArray(data.results) && data.results.length > 0 && !isCancelled) {
          setShorts(data.results);
        }
      } catch (e) {
        console.log('Shorts initial fetch notice:', e);
      }
    };

    loadLiveShorts();

    return () => {
      isCancelled = true;
    };
  }, []);

  // SponsorBlock user preferences
  const [sponsorBlockSettings, setSponsorBlockSettings] = useState<SponsorBlockSettings>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nexttube_sponsorblock_settings');
        if (saved) {
          const parsed = JSON.parse(saved);
          return {
            ...DEFAULT_SPONSORBLOCK_SETTINGS,
            ...parsed,
            categories: {
              ...DEFAULT_SPONSORBLOCK_SETTINGS.categories,
              ...(parsed.categories || {}),
            },
          };
        }
      } catch {}
    }
    return DEFAULT_SPONSORBLOCK_SETTINGS;
  });

  // Save SponsorBlock settings on update
  const updateSponsorBlockSettings = useCallback((partial: Partial<SponsorBlockSettings>) => {
    setSponsorBlockSettings((prev) => {
      const next = { ...prev, ...partial };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('nexttube_sponsorblock_settings', JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  }, []);

  const toggleSponsorCategory = useCallback((category: SponsorCategory) => {
    setSponsorBlockSettings((prev) => {
      const next = {
        ...prev,
        categories: {
          ...prev.categories,
          [category]: !prev.categories[category],
        },
      };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('nexttube_sponsorblock_settings', JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  }, []);

  // DeArrow user preferences
  const [deArrowSettings, setDeArrowSettings] = useState<DeArrowSettings>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('nexttube_dearrow_settings');
        if (saved) {
          const parsed = JSON.parse(saved);
          return {
            ...DEFAULT_DEARROW_SETTINGS,
            ...parsed,
          };
        }
      } catch {}
    }
    return DEFAULT_DEARROW_SETTINGS;
  });

  // Save DeArrow settings on update
  const updateDeArrowSettings = useCallback((partial: Partial<DeArrowSettings>) => {
    setDeArrowSettings((prev) => {
      const next = { ...prev, ...partial };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('nexttube_dearrow_settings', JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  }, []);

  const resetDeArrowSettings = useCallback(() => {
    setDeArrowSettings(DEFAULT_DEARROW_SETTINGS);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('nexttube_dearrow_settings', JSON.stringify(DEFAULT_DEARROW_SETTINGS));
      } catch {}
    }
  }, []);

  // Sync dark mode class with HTML element
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      try {
        localStorage.setItem('nexttube_dark_mode', 'true');
      } catch {}
    } else {
      document.documentElement.classList.remove('dark');
      try {
        localStorage.setItem('nexttube_dark_mode', 'false');
      } catch {}
    }
  }, [isDarkMode]);

  // Load and auto-update live YouTube recommendations for Home feed
  const fetchTrendingVideos = useCallback(async (isSilent = false, category?: string, forceRefresh = false) => {
    try {
      if (!isSilent) {
        setIsLoadingVideos(true);
        setFeedError(null);
      }
      const catParam = category && category !== 'All' ? `&category=${encodeURIComponent(category)}` : '';
      const refreshParam = forceRefresh ? '&refresh=true' : '';
      const res = await fetch(`/api/youtube/trending?_t=${Date.now()}${catParam}${refreshParam}`);
      if (!res.ok) {
        if (!isSilent) {
          setFeedError('Could not load videos from the discovery service. Showing cached/local content.');
        }
        return;
      }
      const data = await res.json();
      if (Array.isArray(data.results) && data.results.length > 0) {
        const freshTrending: Video[] = data.results as Video[];
        setVideos((prev) => {
          // Keep user custom uploads
          const userUploads = prev.filter((v) => v.id.startsWith('v-') || v.id.startsWith('custom-'));
          return [...userUploads, ...freshTrending];
        });
        setFeedError(null);
      }
    } catch (e) {
      console.log('Daily trending sync notice:', e);
      if (!isSilent) {
        setFeedError(
          typeof navigator !== 'undefined' && !navigator.onLine
            ? 'You are currently offline. Saved library items remain available locally.'
            : 'Network error while fetching videos. Check your connection and try again.'
        );
      }
    } finally {
      setIsLoadingVideos(false);
    }
  },
  []);

  // Load more recommendations for infinite scroll
  const selectedCategoryRef = useRef<string>(selectedCategory);
  const recommendationPageRef = useRef<number>(recommendationPage);
  useEffect(() => {
    selectedCategoryRef.current = selectedCategory;
  }, [selectedCategory]);
  useEffect(() => {
    recommendationPageRef.current = recommendationPage;
  }, [recommendationPage]);

  const loadMoreVideos = useCallback(async () => {
    if (isFetchingMore) return;
    const requestedCategory = selectedCategory;
    setIsFetchingMore(true);
    try {
      const nextPage = recommendationPage + 1;
      const catParam = requestedCategory && requestedCategory !== 'All' ? `&category=${encodeURIComponent(requestedCategory)}` : '';
      const res = await fetch(`/api/youtube/trending?page=${nextPage}${catParam}&_t=${Date.now()}`);
      if (!res.ok) return;
      const data = await res.json();
      if (selectedCategoryRef.current !== requestedCategory) return;
      if (Array.isArray(data.results) && data.results.length > 0) {
        setVideos((prev) => {
          const existingIds = new Set(prev.map((v) => v.id));
          const newUnique = (data.results as Video[]).filter((v) => !existingIds.has(v.id));
          return [...prev, ...newUnique];
        });
        setRecPageState({ category: requestedCategory, page: nextPage });
      }
    } catch (err) {
      console.warn('Error loading more recommendations:', err);
    } finally {
      setIsFetchingMore(false);
    }
  }, [isFetchingMore, recommendationPage, selectedCategory]);

  // Fetch fresh recommendations on mount and sync periodically only when on default Home page 1
  useEffect(() => {
    let isMounted = true;
    const timer = setTimeout(() => {
      if (isMounted) {
        fetchTrendingVideos(true, undefined, true);
      }
    }, 0);

    const interval = setInterval(() => {
      if (isMounted && selectedCategoryRef.current === 'All' && recommendationPageRef.current === 1) {
        fetchTrendingVideos(true);
      }
    }, 5 * 60 * 1000);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [fetchTrendingVideos]);

  // Live YouTube search function with AbortController + sequence guard
  const searchAbortRef = useRef<AbortController | null>(null);
  const searchReqIdRef = useRef<number>(0);

  const searchYouTube = useCallback(
    async (query: string, filters?: SearchFilterParams): Promise<Video[]> => {
      if (!query.trim()) return [];
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      const reqId = ++searchReqIdRef.current;

      setIsLoadingVideos(true);
      setFeedError(null);

      try {
        const params = new URLSearchParams({ q: query.trim() });
        if (filters?.uploadDate && filters.uploadDate !== 'any') {
          params.set('uploadDate', filters.uploadDate);
        }
        if (filters?.duration && filters.duration !== 'any') {
          params.set('duration', filters.duration);
        }
        if (filters?.type && filters.type !== 'any') {
          params.set('type', filters.type);
        }
        if (filters?.sort && filters.sort !== 'relevance') {
          params.set('sort', filters.sort);
        }

        const res = await fetch(`/api/youtube/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Search service unavailable');
        const data = await res.json();
        if (reqId !== searchReqIdRef.current) return [];

        const results: Video[] = Array.isArray(data.results) ? data.results : [];
        setSearchResults(results);

        setVideos((prev) => {
          const existingIds = new Set(prev.map((v) => v.id));
          const newItems = results.filter((r) => !existingIds.has(r.id));
          return [...prev, ...newItems];
        });

        return results;
      } catch (err) {
        if (controller.signal.aborted || reqId !== searchReqIdRef.current) {
          return [];
        }
        console.error('Failed to perform YouTube search:', err);
        setFeedError(
          typeof navigator !== 'undefined' && !navigator.onLine
            ? 'Offline mode: Showing matching videos from your local library only.'
            : 'Search service is temporarily unavailable. Showing local matches if available.'
        );
        return [];
      } finally {
        if (reqId === searchReqIdRef.current) {
          setIsLoadingVideos(false);
        }
      }
    },
    []
  );

  const retryCurrentFeed = useCallback(async () => {
    setFeedError(null);
    if (searchQuery.trim()) {
      await searchYouTube(searchQuery.trim());
    } else {
      await fetchTrendingVideos(false, selectedCategory, true);
    }
  }, [searchQuery, searchYouTube, fetchTrendingVideos, selectedCategory]);

  // Effect to automatically search YouTube whenever searchQuery changes
  const lastSearchedRef = useRef<string>('');
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      searchAbortRef.current?.abort();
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

  // Effect to fetch real YouTube videos when a specific category is clicked (single unified path with AbortController)
  const lastCategoryRef = useRef<string>('All');
  useEffect(() => {
    if (searchQuery.trim()) return;
    if (selectedCategory === 'All') {
      lastCategoryRef.current = 'All';
      return;
    }
    if (selectedCategory === lastCategoryRef.current) return;
    lastCategoryRef.current = selectedCategory;

    const controller = new AbortController();
    setIsLoadingVideos(true);

    let targetQuery = `${selectedCategory} video terbaru`;
    if (selectedCategory === '🔥 Rame & Viral' || selectedCategory.includes('Rame')) {
      targetQuery = 'video viral yang lagi rame hari ini';
    } else if (selectedCategory === 'TikTok Hits') {
      targetQuery = 'viral tiktok hits terbaru indonesia';
    } else if (selectedCategory === 'Trending') {
      targetQuery = 'trending youtube indonesia hari ini';
    } else if (selectedCategory === 'Live Replay') {
      targetQuery = 'live stream replay viral';
    }

    fetch(`/api/youtube/search?q=${encodeURIComponent(targetQuery)}&limit=18`, {
      signal: controller.signal,
    })
      .then((res) => res.json())
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data.results) && data.results.length > 0) {
          setVideos((prev) => {
            const existingIds = new Set(prev.map((v) => v.id));
            const newItems = data.results.filter((r: Video) => !existingIds.has(r.id));
            return [...newItems, ...prev];
          });
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          console.log('Category auto-fill note:', e);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingVideos(false);
        }
      });

    return () => controller.abort();
  }, [selectedCategory, searchQuery]);

  const toggleSidebar = () => {
    setIsSidebarOpen((prev) => !prev);
  };

  const toggleDarkMode = () => {
    setIsDarkMode((prev) => !prev);
  };

  const updateVideoMetadata = useCallback((videoId: string, partial: Partial<Video>) => {
    if (!videoId || !partial) return;
    const mergeVideo = (existing: Video): Video => ({
      ...existing,
      title: partial.title && partial.title !== 'YouTube Video' ? partial.title : existing.title,
      description: partial.description || existing.description,
      channelTitle:
        partial.channelTitle && partial.channelTitle !== 'YouTube Creator'
          ? partial.channelTitle
          : existing.channelTitle,
      channelId:
        partial.channelId && partial.channelId.startsWith('UC') && partial.channelId.length === 24
          ? partial.channelId
          : existing.channelId,
      channelHandle: partial.channelHandle || existing.channelHandle,
      channelUrl: partial.channelUrl || existing.channelUrl,
      channelAvatar:
        partial.channelAvatar && !partial.channelAvatar.includes('picsum.photos')
          ? partial.channelAvatar
          : existing.channelAvatar,
      subscriberCount: partial.subscriberCount || existing.subscriberCount,
      verified: partial.verified !== undefined ? partial.verified : existing.verified,
      thumbnailUrl: partial.thumbnailUrl || existing.thumbnailUrl,
      views: typeof partial.views === 'number' && partial.views > 0 ? partial.views : existing.views,
      likes: typeof partial.likes === 'number' && partial.likes > 0 ? partial.likes : existing.likes,
      uploadedAt: partial.uploadedAt && partial.uploadedAt !== 'Recently' ? partial.uploadedAt : existing.uploadedAt,
      duration: partial.duration && partial.duration !== '0:00' ? partial.duration : existing.duration,
      commentsCount:
        typeof partial.commentsCount === 'number' && partial.commentsCount > 0
          ? partial.commentsCount
          : existing.commentsCount,
    });

    setActiveVideo((prev) => (prev && prev.id === videoId ? mergeVideo(prev) : prev));
    setSavedVideosMap((prev) =>
      prev[videoId] ? { ...prev, [videoId]: mergeVideo(prev[videoId]) } : prev
    );
    setVideos((prev) => prev.map((v) => (v.id === videoId ? mergeVideo(v) : v)));
  }, []);

  const playVideoById = useCallback(
    (id: string, fallbackVideo?: Video) => {
      // Search in savedVideosMap, videos, shorts, searchResults, or use provided fallback
      let found: Video | undefined = savedVideosMap[id] || videos.find((v) => v.id === id);
      if (!found) {
        found = shorts.find((s) => s.id === id);
      }
      if (!found) {
        found = searchResults.find((v) => v.id === id);
      }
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
          uploadedAt: 'Recently',
          duration: '0:00',
          category: 'YouTube',
          tags: [],
          commentsCount: 0,
        };
        setVideos((prev) => [found!, ...prev]);
      }

      if (found) {
        if (activeVideo?.id !== id) {
          const savedProgress = playbackPreferences.resumePlayback ? watchProgressMap[id] : undefined;
          const canResume =
            savedProgress &&
            savedProgress.currentTime > 5 &&
            (savedProgress.duration <= 0 || savedProgress.currentTime < savedProgress.duration - 15);
          const resumeSec = canResume ? Math.floor(savedProgress.currentTime) : 0;
          livePlayerTimeRef.current = resumeSec;
          setPlayerCurrentTime(resumeSec);
        }
        setActiveVideo(found);
        setIsMiniPlayerDismissed(false);
        setIsPlayerPlaying(true);
        setCurrentView('watch');

        // Save video object to persistent map
        setSavedVideosMap((prev) => ({
          ...prev,
          [id]: found!,
        }));

        // Add to history (newest first)
        setHistoryVideoIds((prev) => {
          const filtered = prev.filter((item) => item !== id);
          return [id, ...filtered];
        });
        // Increment view count
        setVideos((prev) =>
          prev.map((v) => (v.id === id ? { ...v, views: v.views + 1 } : v))
        );
        // Scroll to top
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [
      savedVideosMap,
      videos,
      shorts,
      searchResults,
      activeVideo?.id,
      playbackPreferences.resumePlayback,
      watchProgressMap,
    ]
  );

  const openShortVideo = useCallback(
    (short: Video, playlistShorts?: Video[], sourceLabel?: string) => {
      if (!short) return;

      // Record in local metadata map & watch history
      setSavedVideosMap((prev) => ({ ...prev, [short.id]: short }));
      setHistoryVideoIds((prev) => [short.id, ...prev.filter((item) => item !== short.id)]);

      // Dismiss floating mini player so it never overlaps the vertical Shorts player
      setIsMiniPlayerDismissed(true);
      setActiveVideo(short);

      if (Array.isArray(playlistShorts) && playlistShorts.length > 0) {
        const seen = new Set<string>();
        const normalized: Video[] = [];
        for (const item of playlistShorts) {
          const key = item.youtubeId || item.id;
          if (!seen.has(key)) {
            seen.add(key);
            normalized.push(item);
          }
        }
        const clickedKey = short.youtubeId || short.id;
        if (!seen.has(clickedKey)) {
          normalized.unshift(short);
        }
        setShortsFeedOverride({
          videos: normalized,
          label: sourceLabel || short.channelTitle || 'Channel Shorts',
          returnView: currentView === 'shorts' ? previousView : currentView,
        });
      } else {
        setShortsFeedOverride(null);
        // Ensure clicked Short exists in global shorts feed
        setShorts((prev) => {
          const exists = prev.some(
            (s) => s.id === short.id || (s.youtubeId && s.youtubeId === short.youtubeId)
          );
          return exists ? prev : [short, ...prev];
        });
      }

      setCurrentView('shorts');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [currentView, previousView]
  );

  const playDirectYouTubeVideo = async (input: string) => {
    if (!input.trim()) return;
    setIsLoadingVideos(true);
    try {
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(input.trim())}`);
      const data = await res.json();
      if (Array.isArray(data.results) && data.results.length > 0) {
        const targetVideo = data.results[0];
        setVideos((prev) => {
          const exists = prev.some((v) => v.id === targetVideo.id);
          return exists ? prev : [targetVideo, ...prev];
        });
        if (activeVideo?.id !== targetVideo.id) {
          setPlayerCurrentTime(0);
        }
        setActiveVideo(targetVideo);
        setIsMiniPlayerDismissed(false);
        setIsPlayerPlaying(true);
        setCurrentView('watch');
        setHistoryVideoIds((prev) => [targetVideo.id, ...prev.filter((id) => id !== targetVideo.id)]);
      }
    } catch (e) {
      console.error('Failed to play direct YouTube link:', e);
    } finally {
      setIsLoadingVideos(false);
    }
  };

  const addNewVideo = (
    newVid: Omit<Video, 'id' | 'views' | 'likes' | 'dislikes' | 'uploadedAt' | 'commentsCount'>
  ) => {
    const newVideoItem: Video = {
      ...newVid,
      id: `v-${Date.now()}`,
      views: 1,
      likes: 1,
      dislikes: 0,
      uploadedAt: 'Just now',
      commentsCount: 0,
    };
    setVideos((prev) => [newVideoItem, ...prev]);
    setIsUploadModalOpen(false);
  };

  const toggleSubscribe = (channelId: string, aliasChannelId?: string) => {
    if (!channelId) return;

    const matchingIds = new Set([channelId, ...(aliasChannelId ? [aliasChannelId] : [])]);
    const isCurrentlySubscribed = subscribedChannelIds.some((id) => matchingIds.has(id));
    const nextSubscribed = isCurrentlySubscribed
      ? subscribedChannelIds.filter((id) => !matchingIds.has(id))
      : [channelId, ...subscribedChannelIds.filter((id) => !matchingIds.has(id))];

    setSubscribedChannelIds(nextSubscribed);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('nexttube_subscribedChannelIds', JSON.stringify(nextSubscribed));
        localStorage.setItem('nexttube_subscriptions', JSON.stringify(nextSubscribed));
      } catch {}
    }
    void setStoredItem('subscribedChannelIds', nextSubscribed);

    const existingIndex = channels.findIndex(
      (c) =>
        matchingIds.has(c.id) ||
        c.title.toLowerCase() === channelId.toLowerCase()
    );

    if (existingIndex >= 0) {
      const nextChannels = channels.map((c, i) =>
        i === existingIndex ? { ...c, isSubscribed: !isCurrentlySubscribed } : c
      );
      setChannels(nextChannels);
      void setStoredItem('channels', nextChannels);
    } else if (!isCurrentlySubscribed) {
      const matchingVideo =
        videos.find((v) => matchingIds.has(v.channelId) || v.channelTitle.toLowerCase() === channelId.toLowerCase()) ||
        (activeVideo && (matchingIds.has(activeVideo.channelId) || activeVideo.channelTitle.toLowerCase() === channelId.toLowerCase()) ? activeVideo : null);

      const cleanTitle = matchingVideo?.channelTitle || channelId.replace(/^c-/, '');
      const realUcId = channelId.startsWith('UC') && channelId.length === 24 ? channelId : '';
      const newChannel: Channel = {
        id: channelId,
        title: cleanTitle,
        avatar:
          matchingVideo?.channelAvatar ||
          `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(cleanTitle)}&backgroundColor=e11d48,2563eb,d97706`,
        banner: '',
        handle: matchingVideo?.channelHandle || '',
        subscribers: matchingVideo?.subscriberCount || '',
        verified: matchingVideo?.verified ?? false,
        isSubscribed: true,
        videosCount: 0,
        description: '',
        joinedDate: 'Bergabung di YouTube',
        viewsCount: '',
      };
      const nextChannels = [newChannel, ...channels];
      setChannels(nextChannels);
      void setStoredItem('channels', nextChannels);

      const subParams = new URLSearchParams();
      if (realUcId) subParams.set('channelId', realUcId);
      if (matchingVideo?.channelHandle) subParams.set('handle', matchingVideo.channelHandle);
      if (cleanTitle) subParams.set('title', cleanTitle);
      if (subParams.toString()) {
        fetch(`/api/youtube/channel?${subParams.toString()}`)
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data?.channel) {
              updateChannelInState({ ...data.channel, isSubscribed: true }, channelId);
            }
          })
          .catch(() => {});
      }
    }

    setActiveChannel((prev) => {
      if (prev && (matchingIds.has(prev.id) || prev.title.toLowerCase() === channelId.toLowerCase())) {
        return { ...prev, isSubscribed: !isCurrentlySubscribed };
      }
      return prev;
    });
  };

  const toggleLikeVideo = (videoId: string, videoObj?: Video) => {
    const isLiked = likedVideoIds.includes(videoId);
    if (isLiked) {
      setLikedVideoIds((prev) => prev.filter((id) => id !== videoId));
      setVideos((prev) =>
        prev.map((v) => (v.id === videoId ? { ...v, likes: Math.max(0, v.likes - 1) } : v))
      );
    } else {
      setLikedVideoIds((prev) => [videoId, ...prev.filter((id) => id !== videoId)]);
      setDislikedVideoIds((prev) => prev.filter((id) => id !== videoId));
      setVideos((prev) =>
        prev.map((v) => (v.id === videoId ? { ...v, likes: v.likes + 1 } : v))
      );

      // Save video object to persistent map
      const target =
        videoObj ||
        (activeVideo && activeVideo.id === videoId ? activeVideo : null) ||
        videos.find((v) => v.id === videoId) ||
        shorts.find((s) => s.id === videoId) ||
        searchResults.find((s) => s.id === videoId) ||
        savedVideosMap[videoId];

      if (target) {
        setSavedVideosMap((prev) => ({ ...prev, [videoId]: target }));
      }
    }
  };

  const toggleDislikeVideo = (videoId: string) => {
    const isDisliked = dislikedVideoIds.includes(videoId);
    if (isDisliked) {
      setDislikedVideoIds((prev) => prev.filter((id) => id !== videoId));
    } else {
      setDislikedVideoIds((prev) => [...prev, videoId]);
      setLikedVideoIds((prev) => prev.filter((id) => id !== videoId));
    }
  };

  const toggleWatchLater = (videoId: string, videoObj?: Video) => {
    setWatchLaterIds((prev) => {
      if (prev.includes(videoId)) {
        return prev.filter((id) => id !== videoId);
      }
      return [videoId, ...prev.filter((id) => id !== videoId)];
    });

    const target =
      videoObj ||
      (activeVideo && activeVideo.id === videoId ? activeVideo : null) ||
      videos.find((v) => v.id === videoId) ||
      shorts.find((s) => s.id === videoId) ||
      searchResults.find((s) => s.id === videoId) ||
      savedVideosMap[videoId];

    if (target) {
      setSavedVideosMap((prev) => ({ ...prev, [videoId]: target }));
    }
  };

  const removeWatchLater = (videoId: string) => {
    setWatchLaterIds((prev) => prev.filter((id) => id !== videoId));
  };

  const removeHistoryItem = (videoId: string) => {
    setHistoryVideoIds((prev) => prev.filter((id) => id !== videoId));
  };

  const clearHistory = () => {
    setHistoryVideoIds([]);
  };

  const addComment = (videoId: string, text: string) => {
    if (!text.trim()) return;
    const newComment: Comment = {
      id: `comm-${Date.now()}`,
      videoId,
      authorName: user?.name || 'Guest User',
      authorAvatar: user?.avatar || '/friends/saddam.jpg',
      text: text.trim(),
      likes: 0,
      createdAt: 'Just now',
    };

    setComments((prev) => ({
      ...prev,
      [videoId]: [newComment, ...(prev[videoId] || [])],
    }));

    setVideos((prev) =>
      prev.map((v) => (v.id === videoId ? { ...v, commentsCount: v.commentsCount + 1 } : v))
    );
  };

  const toggleCommentLike = (videoId: string, commentId: string) => {
    setComments((prev) => {
      const vidComments = prev[videoId] || [];
      const updated = vidComments.map((c) => {
        if (c.id === commentId) {
          const isLiked = c.isLiked;
          return {
            ...c,
            isLiked: !isLiked,
            likes: isLiked ? c.likes - 1 : c.likes + 1,
          };
        }
        return c;
      });
      return { ...prev, [videoId]: updated };
    });
  };

  const updateChannelInState = useCallback((updated: Channel, previousId?: string) => {
    if (!updated || !updated.id) return;
    const norm = (s?: string) => (s || '').replace(/^@/, '').trim().toLowerCase();
    const matchesChannel = (c: Channel) =>
      c.id === updated.id ||
      (previousId && c.id === previousId) ||
      norm(c.title) === norm(updated.title) ||
      (Boolean(c.handle) && Boolean(updated.handle) && norm(c.handle) === norm(updated.handle)) ||
      (Boolean(updated.handle) && norm(c.title) === norm(updated.handle));

    const safeMergeChannel = (existing: Channel, incoming: Channel): Channel => ({
      ...existing,
      id: incoming.id.startsWith('UC') && incoming.id.length === 24 ? incoming.id : existing.id || incoming.id,
      title: incoming.title && incoming.title !== 'Channel' && incoming.title !== 'YouTube Creator' ? incoming.title : existing.title,
      avatar:
        incoming.avatar && !incoming.avatar.includes('dicebear') && !incoming.avatar.includes('picsum')
          ? incoming.avatar
          : existing.avatar || incoming.avatar,
      banner: incoming.banner || existing.banner,
      handle: incoming.handle && incoming.handle.startsWith('@') ? incoming.handle : existing.handle,
      subscribers: incoming.subscribers || existing.subscribers,
      verified: incoming.verified !== undefined ? incoming.verified : existing.verified,
      isSubscribed: incoming.isSubscribed !== undefined ? incoming.isSubscribed : existing.isSubscribed,
      videosCount: incoming.videosCount > 0 ? incoming.videosCount : existing.videosCount,
      description: incoming.description || existing.description,
      joinedDate:
        incoming.joinedDate && incoming.joinedDate !== 'Bergabung di YouTube'
          ? incoming.joinedDate
          : existing.joinedDate || incoming.joinedDate,
      viewsCount: incoming.viewsCount || existing.viewsCount,
      links: incoming.links && incoming.links.length > 0 ? incoming.links : existing.links,
    });

    if (previousId && previousId !== updated.id && updated.id.startsWith('UC') && updated.id.length === 24) {
      setSubscribedChannelIds((prev) => {
        if (!prev.includes(previousId)) return prev;
        const migrated = Array.from(new Set(prev.map((id) => (id === previousId ? updated.id : id))));
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('nexttube_subscribedChannelIds', JSON.stringify(migrated));
            localStorage.setItem('nexttube_subscriptions', JSON.stringify(migrated));
          } catch {}
        }
        void setStoredItem('subscribedChannelIds', migrated);
        return migrated;
      });
    }

    setChannels((prev) => {
      const index = prev.findIndex(matchesChannel);
      if (index >= 0) {
        const next = [...prev];
        next[index] = safeMergeChannel(next[index], updated);
        return next;
      }
      return [updated, ...prev];
    });

    setActiveChannel((prev) => {
      if (prev && matchesChannel(prev)) {
        return safeMergeChannel(prev, updated);
      }
      return prev;
    });
  }, []);

  const openChannel = useCallback(
    (
      channelOrTitle: Channel | string,
      fallbackAvatar?: string,
      channelId?: string,
      handle?: string
    ) => {
      let matchedChannel: Channel | null = null;
      const explicitUcId =
        channelId && channelId.startsWith('UC') && channelId.length === 24 ? channelId : '';
      const explicitRealHandle =
        handle && handle.trim().startsWith('@') ? handle.trim() : '';

      if (typeof channelOrTitle === 'object' && channelOrTitle !== null) {
        matchedChannel = channelOrTitle;
      } else {
        const titleOrId = String(channelOrTitle).trim();
        const candidateId =
          explicitUcId ||
          channelId ||
          (titleOrId.startsWith('c-') || titleOrId.startsWith('UC') ? titleOrId : '');

        matchedChannel =
          channels.find(
            (c) =>
              (explicitUcId && c.id === explicitUcId) ||
              (candidateId && c.id === candidateId) ||
              c.id === titleOrId ||
              c.title.toLowerCase() === titleOrId.toLowerCase() ||
              (c.handle && c.handle.toLowerCase() === titleOrId.toLowerCase()) ||
              (explicitRealHandle && c.handle && c.handle.toLowerCase() === explicitRealHandle.toLowerCase())
          ) || null;

        if (matchedChannel) {
          // Upgrade cached/initial channel entry when caller provides authentic UC... ID or real @handle
          const upgradedId =
            explicitUcId ||
            (matchedChannel.id.startsWith('UC') && matchedChannel.id.length === 24
              ? matchedChannel.id
              : matchedChannel.id);
          matchedChannel = {
            ...matchedChannel,
            id: upgradedId,
            handle: explicitRealHandle || matchedChannel.handle || '',
            avatar:
              fallbackAvatar && !fallbackAvatar.includes('dicebear') && !fallbackAvatar.includes('picsum')
                ? fallbackAvatar
                : matchedChannel.avatar,
          };
        } else {
          const cleanTitle = titleOrId.replace(/^c-/, '');
          const finalId =
            explicitUcId || channelId || `c-${cleanTitle.replace(/\s+/g, '-').toLowerCase()}`;

          // Find if we have real UC ID, handle, or avatar from an existing video
          const matchingVideo =
            videos.find(
              (v) =>
                (explicitUcId && v.channelId === explicitUcId) ||
                v.channelId === finalId ||
                v.channelTitle.toLowerCase() === cleanTitle.toLowerCase()
            ) ||
            (activeVideo &&
            ((explicitUcId && activeVideo.channelId === explicitUcId) ||
              activeVideo.channelId === finalId ||
              activeVideo.channelTitle.toLowerCase() === cleanTitle.toLowerCase())
              ? activeVideo
              : null);

          const resolvedId =
            explicitUcId ||
            (matchingVideo?.channelId?.startsWith('UC') && matchingVideo.channelId.length === 24
              ? matchingVideo.channelId
              : finalId);
          const resolvedHandle =
            explicitRealHandle ||
            (matchingVideo?.channelHandle?.startsWith('@') ? matchingVideo.channelHandle : '');

          matchedChannel = {
            id: resolvedId,
            title: cleanTitle,
            avatar:
              fallbackAvatar ||
              matchingVideo?.channelAvatar ||
              `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(cleanTitle)}&backgroundColor=e11d48,2563eb,d97706`,
            banner: '',
            handle: resolvedHandle,
            subscribers: matchingVideo?.subscriberCount || '',
            verified: matchingVideo?.verified ?? true,
            isSubscribed: subscribedChannelIds.includes(resolvedId),
            videosCount: 0,
            description: '',
            joinedDate: 'Bergabung di YouTube',
            viewsCount: '',
          };
          setChannels((prev) => [matchedChannel!, ...prev]);
        }
      }

      // Sync subscribed state with subscribedChannelIds
      if (matchedChannel) {
        setShortsFeedOverride(null);
        matchedChannel = {
          ...matchedChannel,
          isSubscribed: subscribedChannelIds.includes(matchedChannel.id),
        };

        // Proactively fetch live YouTube channel details prioritizing exact UC... ID (never fabricated handle)
        const chParams = new URLSearchParams();
        if (matchedChannel.id.startsWith('UC') && matchedChannel.id.length === 24) {
          chParams.set('channelId', matchedChannel.id);
        }
        if (matchedChannel.handle && matchedChannel.handle.startsWith('@')) {
          chParams.set('handle', matchedChannel.handle);
        }
        if (matchedChannel.title && matchedChannel.title !== 'Channel') {
          chParams.set('title', matchedChannel.title);
        }

        const requestedTarget = matchedChannel;
        fetch(`/api/youtube/channel?${chParams.toString()}`)
          .then((res) => res.json())
          .then((data) => {
            if (data?.channel) {
              const liveChannel: Channel = {
                ...requestedTarget,
                ...data.channel,
                isSubscribed:
                  subscribedChannelIds.includes(data.channel.id) ||
                  subscribedChannelIds.includes(requestedTarget.id),
              };
              updateChannelInState(liveChannel, requestedTarget.id);
            }
          })
          .catch(() => {});
      }

      setActiveChannel(matchedChannel);
      setPreviousView(currentView);
      setCurrentView('channel');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [channels, currentView, subscribedChannelIds, videos, activeVideo, updateChannelInState]
  );

  const minimizeWatchToPopUp = useCallback(() => {
    if (currentView === 'watch') {
      setIsMiniPlayerDismissed(false);
      setCurrentView(previousView === 'watch' ? 'home' : previousView);
    }
  }, [currentView, previousView]);

  // Compute dynamic notifications from subscribed channels
  const notifications: NotificationItem[] = useMemo(() => {
    if (subscribedChannelIds.length === 0) {
      return [];
    }

    const allContent = [...videos, ...shorts, ...Object.values(savedVideosMap)];
    const subscribedContent = allContent.filter((item) => {
      if (!item || !item.id) return false;
      const notifId = `notif-${item.id}`;
      if (dismissedNotificationIds.includes(notifId) || dismissedNotificationIds.includes(item.id)) {
        return false;
      }
      const chId = item.channelId;
      const chTitle = item.channelTitle?.toLowerCase();
      return subscribedChannelIds.some(
        (subId) => subId === chId || (chTitle && subId.toLowerCase() === chTitle)
      );
    });

    const readSet = new Set(readNotificationIds);

    return subscribedContent.slice(0, 25).map((item) => {
      const isVT = item.duration === 'Shorts' || item.category === 'Shorts' || item.tags?.includes('Shorts');
      const notifId = `notif-${item.id}`;
      return {
        id: notifId,
        title: isVT
          ? `${item.channelTitle} mengupload VT (Shorts) baru: "${item.title}"`
          : `${item.channelTitle} mengupload video baru: "${item.title}"`,
        channelName: item.channelTitle,
        channelAvatar: item.channelAvatar,
        channelId: item.channelId,
        timeAgo: item.uploadedAt || 'Baru saja',
        thumbnail: item.thumbnailUrl,
        isRead: readSet.has(notifId) || readSet.has(item.id),
        videoId: item.id,
        type: isVT ? ('shorts' as const) : ('video' as const),
      };
    });
  }, [subscribedChannelIds, videos, shorts, savedVideosMap, readNotificationIds, dismissedNotificationIds]);

  const unreadNotificationCount = notifications.filter((n) => !n.isRead).length;

  const markNotificationsAsRead = useCallback(() => {
    setReadNotificationIds((prev) => {
      const currentIds = notifications.map((n) => n.id);
      return Array.from(new Set([...prev, ...currentIds]));
    });
  }, [notifications]);

  const markNotificationAsRead = useCallback((id: string) => {
    setReadNotificationIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const removeNotification = useCallback((id: string) => {
    setDismissedNotificationIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const clearAllNotifications = useCallback(() => {
    setDismissedNotificationIds((prev) => {
      const currentIds = notifications.map((n) => n.id);
      return Array.from(new Set([...prev, ...currentIds]));
    });
  }, [notifications]);

  const exportFullBackup = useCallback((): BackupPayloadV2 => {
    return createBackupPayload({
      subscribedChannelIds,
      channels,
      likedVideoIds,
      dislikedVideoIds,
      watchLaterIds,
      historyVideoIds,
      searchHistoryEntries,
      savedVideosMap,
      playlists,
      playlistFolders,
      watchProgressMap,
      isDarkMode,
      sponsorBlock: sponsorBlockSettings,
      deArrow: deArrowSettings,
      personalization,
      playback: playbackPreferences,
    });
  }, [
    subscribedChannelIds,
    channels,
    likedVideoIds,
    dislikedVideoIds,
    watchLaterIds,
    historyVideoIds,
    searchHistoryEntries,
    savedVideosMap,
    playlists,
    playlistFolders,
    watchProgressMap,
    isDarkMode,
    sponsorBlockSettings,
    deArrowSettings,
    personalization,
    playbackPreferences,
  ]);

  const importValidatedBackup = useCallback(
    (data: Partial<BackupPayloadV2['data']>, mode: 'merge' | 'replace') => {
      const mergeStrArr = (prev: string[], next?: string[]) => {
        if (!next) return prev;
        return mode === 'replace' ? next : Array.from(new Set([...next, ...prev]));
      };

      if (data.subscribedChannelIds) {
        setSubscribedChannelIds((prev) => mergeStrArr(prev, data.subscribedChannelIds));
      }
      if (data.likedVideoIds) {
        setLikedVideoIds((prev) => mergeStrArr(prev, data.likedVideoIds));
      }
      if (data.dislikedVideoIds) {
        setDislikedVideoIds((prev) => mergeStrArr(prev, data.dislikedVideoIds));
      }
      if (data.watchLaterIds) {
        setWatchLaterIds((prev) => mergeStrArr(prev, data.watchLaterIds));
      }
      if (data.historyVideoIds) {
        setHistoryVideoIds((prev) => mergeStrArr(prev, data.historyVideoIds));
      }
      if (data.channels) {
        setChannels((prev) => {
          if (mode === 'replace') return data.channels!;
          const map = new Map<string, Channel>();
          prev.forEach((c) => map.set(c.id, c));
          data.channels!.forEach((c) => map.set(c.id, c));
          return Array.from(map.values());
        });
      }
      if (data.savedVideosMap) {
        setSavedVideosMap((prev) =>
          mode === 'replace' ? data.savedVideosMap! : { ...prev, ...data.savedVideosMap! }
        );
      }
      if (data.watchProgressMap) {
        setWatchProgressMap((prev) =>
          mode === 'replace' ? data.watchProgressMap! : { ...prev, ...data.watchProgressMap! }
        );
      }
      if (data.playlistFolders) {
        setPlaylistFolders((prev) => {
          if (mode === 'replace') return data.playlistFolders!;
          const map = new Map<string, PlaylistFolder>();
          prev.forEach((f) => map.set(f.id, f));
          data.playlistFolders!.forEach((f) => map.set(f.id, f));
          return Array.from(map.values());
        });
      }
      if (data.playlists) {
        setPlaylists((prev) => {
          if (mode === 'replace') return data.playlists!;
          const map = new Map<string, CustomPlaylist>();
          prev.forEach((p) => map.set(p.id, p));
          data.playlists!.forEach((p) => map.set(p.id, p));
          return Array.from(map.values());
        });
      }
      if (data.searchHistoryEntries) {
        setSearchHistoryEntries((prev) => {
          if (mode === 'replace') return data.searchHistoryEntries!;
          const map = new Map<string, SearchHistoryEntry>();
          prev.forEach((e) => map.set(e.query.toLowerCase(), e));
          data.searchHistoryEntries!.forEach((e) => map.set(e.query.toLowerCase(), e));
          return Array.from(map.values()).slice(0, 40);
        });
      }
      if (typeof data.isDarkMode === 'boolean') {
        setIsDarkMode(data.isDarkMode);
      }
      if (data.sponsorBlock) {
        updateSponsorBlockSettings(data.sponsorBlock);
      }
      if (data.deArrow) {
        updateDeArrowSettings(data.deArrow);
      }
      if (data.personalization) {
        setPersonalization(normalizePersonalizationSettings(data.personalization));
      }
      if (data.playback) {
        setPlaybackPreferences(normalizePlaybackPreferences(data.playback));
      }
    },
    [updateSponsorBlockSettings, updateDeArrowSettings]
  );

  // Up Next Playback Queue actions
  const addToQueue = useCallback((video: Video) => {
    if (!video?.id) return;
    setSavedVideosMap((prev) => ({ ...prev, [video.id]: video }));
    setQueueVideoIds((prev) => enqueueVideo(prev, video.id));
  }, []);

  const playNextInQueue = useCallback((video: Video) => {
    if (!video?.id) return;
    setSavedVideosMap((prev) => ({ ...prev, [video.id]: video }));
    setQueueVideoIds((prev) => enqueuePlayNext(prev, video.id));
  }, []);

  const removeFromQueue = useCallback((videoId: string) => {
    setQueueVideoIds((prev) => removeQueueId(prev, videoId));
  }, []);

  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    setQueueVideoIds((prev) => moveQueueItem(prev, fromIndex, toIndex));
  }, []);

  const clearQueue = useCallback(() => {
    setQueueVideoIds([]);
  }, []);

  const consumeNextInQueue = useCallback((): Video | null => {
    const { nextId, remaining } = popNextFromQueue(queueVideoIds);
    if (!nextId) return null;
    setQueueVideoIds(remaining);
    const resolved =
      savedVideosMap[nextId] ||
      videos.find((v) => v.id === nextId) ||
      shorts.find((s) => s.id === nextId) ||
      searchResults.find((v) => v.id === nextId) ||
      null;
    if (resolved) {
      playVideoById(resolved.id, resolved);
      return resolved;
    }
    playVideoById(nextId);
    return null;
  }, [queueVideoIds, savedVideosMap, videos, shorts, searchResults, playVideoById]);

  // External Subscription Importer (YouTube Takeout CSV, NewPipe JSON, FreeTube JSON)
  const importSubscriptions = useCallback(
    (importedChannels: Channel[]): { addedCount: number; alreadySubscribedCount: number } => {
      if (!Array.isArray(importedChannels) || importedChannels.length === 0) {
        return { addedCount: 0, alreadySubscribedCount: 0 };
      }

      const existingSubSet = new Set(subscribedChannelIds.map((id) => id.toLowerCase()));
      const existingTitleSet = new Set(
        channels
          .filter((c) => existingSubSet.has(c.id.toLowerCase()))
          .map((c) => c.title.toLowerCase())
      );

      let addedCount = 0;
      let alreadySubscribedCount = 0;
      const newIds: string[] = [];
      const newChannels: Channel[] = [];

      for (const ch of importedChannels) {
        if (!ch || !ch.id) continue;
        const idLower = ch.id.toLowerCase();
        const titleLower = (ch.title || '').toLowerCase();
        if (existingSubSet.has(idLower) || (titleLower && existingTitleSet.has(titleLower))) {
          alreadySubscribedCount += 1;
          continue;
        }
        existingSubSet.add(idLower);
        if (titleLower) existingTitleSet.add(titleLower);
        newIds.push(ch.id);
        newChannels.push({ ...ch, isSubscribed: true });
        addedCount += 1;
      }

      if (newIds.length > 0) {
        setSubscribedChannelIds((prev) => Array.from(new Set([...newIds, ...prev])));
        setChannels((prev) => {
          const map = new Map<string, Channel>();
          prev.forEach((c) => map.set(c.id, c));
          newChannels.forEach((c) => {
            const existing = map.get(c.id);
            map.set(c.id, existing ? { ...existing, isSubscribed: true } : c);
          });
          return Array.from(map.values());
        });
      }

      return { addedCount, alreadySubscribedCount };
    },
    [subscribedChannelIds, channels]
  );

  // Sync SPA navigation state -> Browser URL (replaceState when upgrading channel param to prevent Back loops)
  const lastUrlViewRef = useRef<PageView>(currentView);
  useEffect(() => {
    if (!isHydrated || !urlInitializedRef.current || typeof window === 'undefined') return;
    if (isHandlingPopStateRef.current) {
      isHandlingPopStateRef.current = false;
      lastUrlViewRef.current = currentView;
      return;
    }

    if (window.location.pathname !== '/') return;

    const nextUrl = buildAppUrl({
      currentView,
      activeVideoYoutubeId: activeVideo?.youtubeId || activeVideo?.id,
      searchQuery,
      activeChannelParam: activeChannel?.handle || activeChannel?.id || activeChannel?.title,
      selectedCategory,
    });
    const currentUrl = window.location.pathname + window.location.search;
    if (nextUrl !== currentUrl) {
      try {
        const isChannelUpgrade =
          currentView === 'channel' &&
          lastUrlViewRef.current === 'channel' &&
          window.location.search.startsWith('?channel=');
        if (isChannelUpgrade) {
          window.history.replaceState({ nexttube: true }, '', nextUrl);
        } else {
          window.history.pushState({ nexttube: true }, '', nextUrl);
        }
      } catch {}
    }
    lastUrlViewRef.current = currentView;
  }, [
    isHydrated,
    currentView,
    activeVideo?.youtubeId,
    activeVideo?.id,
    searchQuery,
    activeChannel?.handle,
    activeChannel?.id,
    activeChannel?.title,
    selectedCategory,
  ]);

  // Listen for browser Back / Forward navigation (popstate)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = () => {
      if (window.location.pathname !== '/') return;
      isHandlingPopStateRef.current = true;
      queueMicrotask(() => {
        isHandlingPopStateRef.current = false;
      });

      const urlState = parseUrlState(window.location.search);
      if (urlState.videoId) {
        const ytId = urlState.videoId;
        playVideoById(`yt-${ytId}`);
      } else if (urlState.searchQuery) {
        setSearchQuery(urlState.searchQuery);
        setSelectedCategory('All');
        setCurrentView('home');
      } else if (urlState.channel) {
        openChannel(urlState.channel);
      } else {
        setSearchQuery('');
        setSelectedCategory(urlState.category || 'All');
        setCurrentView(urlState.view || 'home');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [playVideoById, openChannel]);

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        profiles,
        createLocalProfile,
        updateLocalProfile,
        switchLocalProfile,
        deleteLocalProfile,
        resetLocalProfile,
        signInDemoUser,
        signOut,
        isLoginModalOpen,
        setIsLoginModalOpen,
        videos,
        shorts,
        shortsFeedOverride,
        clearShortsFeedOverride,
        openShortVideo,
        fetchShorts,
        searchResults,
        activeVideo,
        setActiveVideo,
        playVideoById,
        updateVideoMetadata,
        playDirectYouTubeVideo,
        addNewVideo,
        searchYouTube,
        isMiniPlayerDismissed,
        dismissMiniPlayer,
        restoreWatchPage,
        isPlayerPlaying,
        setIsPlayerPlaying,
        togglePlayerPlay,
        playerCurrentTime,
        setPlayerCurrentTime,
        livePlayerTimeRef,
        playerDuration,
        setPlayerDuration,
        currentView,
        setCurrentView,
        previousView,
        setPreviousView,
        activeChannel,
        setActiveChannel,
        openChannel,
        updateChannelInState,
        minimizeWatchToPopUp,
        selectedCategory,
        setSelectedCategory,
        searchQuery,
        setSearchQuery,
        searchHistory,
        searchHistoryEntries,
        addSearchHistory,
        removeSearchHistory,
        togglePinSearchHistory,
        clearSearchHistory,
        feedError,
        setFeedError,
        retryCurrentFeed,
        isOnline,
        personalization,
        updatePersonalization,
        updateSidebarConfig,
        updateCategoryPreferences,
        updateHomepageSections,
        resetPersonalization,
        playbackPreferences,
        updatePlaybackPreferences,
        resetPlaybackPreferences,
        toggleTheaterMode,
        watchProgressMap,
        updateWatchProgress,
        clearWatchProgress,
        playerCommand,
        dispatchPlayerCommand,
        isShortcutsModalOpen,
        setIsShortcutsModalOpen,
        playlists,
        playlistFolders,
        createFolder,
        renameFolder,
        deleteFolder,
        createPlaylist,
        updatePlaylist,
        deletePlaylist,
        addVideoToPlaylist,
        removeVideoFromPlaylist,
        playlistModalVideo,
        setPlaylistModalVideo,
        deduplicateLibrary,
        exportFullBackup,
        importValidatedBackup,
        pruneUnusedSavedVideos,
        queueVideoIds,
        addToQueue,
        playNextInQueue,
        removeFromQueue,
        reorderQueue,
        clearQueue,
        consumeNextInQueue,
        importSubscriptions,
        channels,
        subscribedChannelIds,
        toggleSubscribe,
        likedVideoIds,
        dislikedVideoIds,
        toggleLikeVideo,
        toggleDislikeVideo,
        watchLaterIds,
        toggleWatchLater,
        removeWatchLater,
        historyVideoIds,
        removeHistoryItem,
        clearHistory,
        savedVideosMap,
        comments,
        addComment,
        toggleCommentLike,
        isSidebarOpen,
        setIsSidebarOpen,
        toggleSidebar,
        isDarkMode,
        setIsDarkMode,
        toggleDarkMode,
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
        sponsorBlockSettings,
        setSponsorBlockSettings,
        updateSponsorBlockSettings,
        toggleSponsorCategory,
        deArrowSettings,
        setDeArrowSettings,
        updateDeArrowSettings,
        resetDeArrowSettings,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ProfileProvider>
    <AppProviderInner>{children}</AppProviderInner>
  </ProfileProvider>
);

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
