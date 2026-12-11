'use client';

import React, { useState, useEffect, useMemo, useRef, useDeferredValue } from 'react';
import {
  CheckCircle2,
  Bell,
  Share2,
  Search,
  Play,
  Flame,
  Clock,
  Sparkles,
  Info,
  ExternalLink,
  ChevronRight,
  SlidersHorizontal,
  X,
  Radio,
  Layers,
  ArrowLeft,
  Tv,
  Calendar,
  MessageSquare,
  ListVideo,
  Loader2,
  Check,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { Video, Channel } from '@/types';
import { VideoCard } from '@/components/Feed/VideoCard';
import { parseDurationToSeconds } from '@/lib/library';

export const ChannelView: React.FC = () => {
  const {
    activeChannel,
    setCurrentView,
    previousView,
    videos,
    shorts,
    subscribedChannelIds,
    toggleSubscribe,
    playVideoById,
    openShortVideo,
    addToQueue,
    setShareModalVideo,
    searchYouTube,
    updateChannelInState,
  } = useApp();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<'home' | 'videos' | 'shorts' | 'live' | 'playlists' | 'about'>('home');
  const [videoSort, setVideoSort] = useState<'latest' | 'popular' | 'oldest'>('latest');
  const [liveSort, setLiveSort] = useState<'latest' | 'popular' | 'longest'>('latest');
  const [liveFilterCategory, setLiveFilterCategory] = useState<'all' | 'stream' | 'podcast' | 'gaming'>('all');
  const [channelSearch, setChannelSearch] = useState('');
  const deferredChannelSearch = useDeferredValue(channelSearch);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [videosState, setVideosState] = useState<{
    key: string;
    videos: Video[];
    continuation: string | null;
    loadingMore: boolean;
  }>({
    key: '',
    videos: [],
    continuation: null,
    loadingMore: false,
  });
  const [liveReplaysState, setLiveReplaysState] = useState<{
    key: string;
    videos: Video[];
  }>({
    key: '',
    videos: [],
  });
  const [bellState, setBellState] = useState<'all' | 'personalized' | 'none'>('all');
  const [isBellMenuOpen, setIsBellMenuOpen] = useState(false);
  const [liveMetaState, setLiveMetaState] = useState<{
    key: string;
    data: {
      id?: string;
      title?: string;
      avatar?: string;
      banner?: string;
      subscribers?: string;
      description?: string;
      videosCount?: number;
      viewsCount?: string;
      joinedDate?: string;
      handle?: string;
      verified?: boolean;
    };
  } | null>(null);

  // If no active channel selected, fallback gracefully without dummy numbers/images
  const baseChannel: Channel = useMemo(
    () =>
      activeChannel || {
        id: 'c-default',
        title: 'Channel',
        avatar: '',
        banner: '',
        handle: '',
        subscribers: '',
        verified: true,
        videosCount: 0,
        description: '',
        joinedDate: 'Bergabung di YouTube',
        viewsCount: '',
      },
    [activeChannel]
  );

  // Stable primitive identity key so metadata updates never bleed across channels or cause re-fetch loops
  const baseChannelId = baseChannel.id;
  const baseChannelHandle = baseChannel.handle;
  const baseChannelTitle = baseChannel.title;
  const channelFetchKey = `${baseChannelId}|${baseChannelHandle}|${baseChannelTitle}`;
  const liveMeta = liveMetaState?.key === channelFetchKey ? liveMetaState.data : null;

  const channel: Channel = useMemo(
    () => ({
      ...baseChannel,
      id: liveMeta?.id || baseChannel.id,
      title: liveMeta?.title || baseChannel.title,
      avatar: liveMeta?.avatar || baseChannel.avatar,
      banner: liveMeta?.banner || (baseChannel.banner && !baseChannel.banner.includes('photo-1618005182384') ? baseChannel.banner : ''),
      subscribers: liveMeta?.subscribers || (baseChannel.subscribers !== '120K+' && baseChannel.subscribers !== '100K+' ? baseChannel.subscribers : ''),
      description: liveMeta?.description || baseChannel.description,
      videosCount: liveMeta?.videosCount !== undefined ? liveMeta.videosCount : baseChannel.videosCount,
      viewsCount: liveMeta?.viewsCount || baseChannel.viewsCount,
      joinedDate: liveMeta?.joinedDate || baseChannel.joinedDate,
      handle: liveMeta?.handle || baseChannel.handle,
      verified: liveMeta?.verified !== undefined ? liveMeta.verified : baseChannel.verified,
    }),
    [baseChannel, liveMeta]
  );

  const isSubscribed =
    subscribedChannelIds.includes(channel.id) || subscribedChannelIds.includes(baseChannel.id);

  const fetchedMetaKeyRef = useRef<string | null>(null);
  const videosRef = useRef(videos);
  const shortsRef = useRef(shorts);
  useEffect(() => {
    videosRef.current = videos;
    shortsRef.current = shorts;
  }, [videos, shorts]);

  // Fetch real YouTube channel metadata ONCE per channel (prioritizing exact UC... ID)
  useEffect(() => {
    if (fetchedMetaKeyRef.current === channelFetchKey) return;
    if ((!baseChannelId || baseChannelId === 'c-default') && (!baseChannelTitle || baseChannelTitle === 'Channel')) return;
    fetchedMetaKeyRef.current = channelFetchKey;

    let isCancelled = false;

    const fetchLiveChannelInfo = async () => {
      try {
        const params = new URLSearchParams();
        if (baseChannelId && baseChannelId.startsWith('UC') && baseChannelId.length === 24) {
          params.set('channelId', baseChannelId);
        }
        if (baseChannelHandle && baseChannelHandle.startsWith('@')) {
          params.set('handle', baseChannelHandle);
        }
        if (baseChannelTitle && baseChannelTitle !== 'Channel') {
          params.set('title', baseChannelTitle);
        }
        if (!params.toString()) return;

        const res = await fetch(`/api/youtube/channel?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          if (data?.channel && !isCancelled) {
            setLiveMetaState({
              key: channelFetchKey,
              data: {
                id: data.channel.id,
                title: data.channel.title,
                avatar: data.channel.avatar,
                banner: data.channel.banner,
                subscribers: data.channel.subscribers,
                description: data.channel.description,
                videosCount: data.channel.videosCount,
                viewsCount: data.channel.viewsCount,
                joinedDate: data.channel.joinedDate,
                handle: data.channel.handle,
                verified: data.channel.verified,
              },
            });

            updateChannelInState(
              {
                ...baseChannel,
                ...data.channel,
                isSubscribed:
                  subscribedChannelIds.includes(data.channel.id) ||
                  subscribedChannelIds.includes(baseChannelId),
              },
              baseChannelId
            );
          }
        }
      } catch {
        // graceful fallback
      }
    };

    fetchLiveChannelInfo();

    return () => {
      isCancelled = true;
    };
    // Intentionally keyed only on stable channel identity to prevent re-fetch loops when updateChannelInState runs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelFetchKey]);

  // Fetch authentic videos directly from this YouTube channel's /videos tab (with continuation pagination)
  useEffect(() => {
    let isCancelled = false;
    const requestKey = channelFetchKey;

    const loadChannelContent = async () => {
      try {
        const params = new URLSearchParams({ tab: 'videos' });
        if (baseChannelId && baseChannelId.startsWith('UC') && baseChannelId.length === 24) {
          params.set('channelId', baseChannelId);
        }
        if (baseChannelHandle) {
          params.set('handle', baseChannelHandle);
        }
        if (baseChannelTitle) {
          params.set('title', baseChannelTitle);
        }
        if (baseChannel.avatar) {
          params.set('avatar', baseChannel.avatar);
        }

        const res = await fetch(`/api/youtube/channel/videos?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.videos) && data.videos.length > 0 && !isCancelled) {
            setVideosState({
              key: requestKey,
              videos: data.videos,
              continuation: data.continuation || null,
              loadingMore: false,
            });
            return;
          }
        }
      } catch (e) {
        console.warn('Authentic channel videos fetch note:', e);
      }

      // Graceful local fallback only if remote YouTube browse is unreachable
      if (!isCancelled) {
        const localMatches = videosRef.current.filter(
          (v) =>
            (v.channelTitle && v.channelTitle.toLowerCase() === baseChannelTitle.toLowerCase()) ||
            (v.channelId && v.channelId === baseChannelId)
        );
        setVideosState({
          key: requestKey,
          videos: localMatches,
          continuation: null,
          loadingMore: false,
        });
      }
    };

    loadChannelContent();

    return () => {
      isCancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelFetchKey]);

  const isLoadingChannelVideos = videosState.key !== channelFetchKey;
  const channelVideos = useMemo(
    () => (videosState.key === channelFetchKey ? videosState.videos : []),
    [videosState, channelFetchKey]
  );
  const channelVideosContinuation =
    videosState.key === channelFetchKey ? videosState.continuation : null;
  const isLoadingMoreVideos =
    videosState.key === channelFetchKey && videosState.loadingMore;

  const handleLoadMoreChannelVideos = async () => {
    const requestKey = channelFetchKey;
    if (
      videosState.key !== requestKey ||
      !videosState.continuation ||
      videosState.loadingMore
    ) {
      return;
    }
    setVideosState((prev) =>
      prev.key === requestKey ? { ...prev, loadingMore: true } : prev
    );
    try {
      const params = new URLSearchParams({
        tab: 'videos',
        continuation: videosState.continuation,
      });
      if (channel.id && channel.id.startsWith('UC') && channel.id.length === 24) {
        params.set('channelId', channel.id);
      }
      if (channel.handle) params.set('handle', channel.handle);
      if (channel.title) params.set('title', channel.title);
      if (channel.avatar) params.set('avatar', channel.avatar);

      const res = await fetch(`/api/youtube/channel/videos?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.videos)) {
          setVideosState((prev) => {
            if (prev.key !== requestKey) return prev;
            const seen = new Set(prev.videos.map((v) => v.youtubeId));
            const merged = [...prev.videos];
            for (const v of data.videos as Video[]) {
              if (!seen.has(v.youtubeId)) {
                seen.add(v.youtubeId);
                merged.push(v);
              }
            }
            return {
              ...prev,
              videos: merged,
              continuation: data.continuation || null,
              loadingMore: false,
            };
          });
          return;
        }
      }
    } catch {
      // ignore transient network error
    }
    setVideosState((prev) =>
      prev.key === requestKey ? { ...prev, loadingMore: false } : prev
    );
  };

  // Dedicated Channel Shorts state (keyed by channelFetchKey so it never gets stuck in loading state)
  const [shortsState, setShortsState] = useState<{
    key: string;
    videos: Video[];
    continuation: string | null;
    loadingMore: boolean;
  }>({
    key: '',
    videos: [],
    continuation: null,
    loadingMore: false,
  });

  useEffect(() => {
    let isCancelled = false;

    const loadChannelShorts = async () => {
      const localMatchedShorts = shortsRef.current.filter(
        (s) =>
          (s.channelTitle && s.channelTitle.toLowerCase() === baseChannelTitle.toLowerCase()) ||
          (s.channelId && s.channelId === baseChannelId)
      );

      try {
        const params = new URLSearchParams({ tab: 'shorts' });
        if (baseChannelId && baseChannelId.startsWith('UC') && baseChannelId.length === 24) {
          params.set('channelId', baseChannelId);
        }
        if (baseChannelHandle) params.set('handle', baseChannelHandle);
        if (baseChannelTitle) params.set('title', baseChannelTitle);
        if (baseChannel.avatar) params.set('avatar', baseChannel.avatar);

        const res = await fetch(`/api/youtube/channel/videos?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          if (!isCancelled) {
            const remoteShorts = Array.isArray(data.videos) ? (data.videos as Video[]) : [];
            setShortsState({
              key: channelFetchKey,
              videos: remoteShorts.length > 0 ? remoteShorts : localMatchedShorts,
              continuation: data.continuation || null,
              loadingMore: false,
            });
            return;
          }
        }
      } catch (err) {
        console.warn('Channel shorts fetch error:', err);
      }

      if (!isCancelled) {
        setShortsState({
          key: channelFetchKey,
          videos: localMatchedShorts,
          continuation: null,
          loadingMore: false,
        });
      }
    };

    loadChannelShorts();

    return () => {
      isCancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelFetchKey]);

  const handleLoadMoreChannelShorts = async () => {
    if (
      shortsState.key !== channelFetchKey ||
      !shortsState.continuation ||
      shortsState.loadingMore
    ) {
      return;
    }

    setShortsState((prev) => ({ ...prev, loadingMore: true }));
    try {
      const params = new URLSearchParams({
        tab: 'shorts',
        continuation: shortsState.continuation,
      });
      if (channel.id && channel.id.startsWith('UC') && channel.id.length === 24) {
        params.set('channelId', channel.id);
      }
      if (channel.handle) params.set('handle', channel.handle);
      if (channel.title) params.set('title', channel.title);
      if (channel.avatar) params.set('avatar', channel.avatar);

      const res = await fetch(`/api/youtube/channel/videos?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.videos)) {
          setShortsState((prev) => {
            if (prev.key !== channelFetchKey) return prev;
            const seen = new Set(prev.videos.map((v) => v.youtubeId));
            const merged = [...prev.videos];
            for (const v of data.videos as Video[]) {
              if (!seen.has(v.youtubeId)) {
                seen.add(v.youtubeId);
                merged.push(v);
              }
            }
            return {
              ...prev,
              videos: merged,
              continuation: data.continuation || null,
              loadingMore: false,
            };
          });
          return;
        }
      }
    } catch {
      // ignore transient network error
    }
    setShortsState((prev) => ({ ...prev, loadingMore: false }));
  };

  const isLoadingShorts = shortsState.key !== channelFetchKey;
  const channelShorts = useMemo(
    () => (shortsState.key === channelFetchKey ? shortsState.videos : []),
    [shortsState, channelFetchKey]
  );
  const channelShortsContinuation =
    shortsState.key === channelFetchKey ? shortsState.continuation : null;

  // Authentic Channel Playlists state (keyed by channelFetchKey)
  const [playlistsState, setPlaylistsState] = useState<{
    key: string;
    items: {
      playlistId: string;
      title: string;
      videoCount: number;
      videoCountText: string;
      thumbnailUrl: string;
      firstVideoId?: string;
      updatedText?: string;
    }[];
    continuation: string | null;
    loadingMore: boolean;
  }>({
    key: '',
    items: [],
    continuation: null,
    loadingMore: false,
  });
  const [loadingPlaylistId, setLoadingPlaylistId] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab !== 'playlists') return;
    if (playlistsState.key === channelFetchKey) return;
    let cancelled = false;

    const loadPlaylists = async () => {
      try {
        const params = new URLSearchParams();
        if (baseChannelId && baseChannelId.startsWith('UC') && baseChannelId.length === 24) {
          params.set('channelId', baseChannelId);
        }
        if (baseChannelHandle) params.set('handle', baseChannelHandle);
        if (baseChannelTitle) params.set('title', baseChannelTitle);

        const res = await fetch(`/api/youtube/channel/playlists?${params.toString()}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          setPlaylistsState({
            key: channelFetchKey,
            items: Array.isArray(data.playlists) ? data.playlists : [],
            continuation: typeof data.continuation === 'string' ? data.continuation : null,
            loadingMore: false,
          });
          return;
        }
      } catch {}
      if (!cancelled) {
        setPlaylistsState({
          key: channelFetchKey,
          items: [],
          continuation: null,
          loadingMore: false,
        });
      }
    };

    loadPlaylists();
    return () => {
      cancelled = true;
    };
  }, [activeTab, channelFetchKey, baseChannelId, baseChannelHandle, baseChannelTitle, playlistsState.key]);

  const handlePlayChannelPlaylist = async (playlistId: string, fallbackFirstVideoId?: string) => {
    if (loadingPlaylistId) return;
    setLoadingPlaylistId(playlistId);
    try {
      const res = await fetch(
        `/api/youtube/channel/playlists?playlistId=${encodeURIComponent(playlistId)}&limit=35`
      );
      if (res.ok) {
        const data = await res.json();
        const vids: Video[] = Array.isArray(data.videos) ? data.videos : [];
        if (vids.length > 0) {
          playVideoById(vids[0].id, vids[0]);
          for (let i = 1; i < vids.length; i += 1) {
            addToQueue(vids[i]);
          }
          return;
        }
      }
      if (fallbackFirstVideoId) {
        playVideoById(`yt-${fallbackFirstVideoId}`);
      }
    } catch {
      if (fallbackFirstVideoId) {
        playVideoById(`yt-${fallbackFirstVideoId}`);
      }
    } finally {
      setLoadingPlaylistId(null);
    }
  };

  const isLoadingPlaylists = activeTab === 'playlists' && playlistsState.key !== channelFetchKey;
  const channelPlaylists = playlistsState.key === channelFetchKey ? playlistsState.items : [];

  // Fetch Live Streams and Live Replays for this specific channel (keyed by channelFetchKey)
  useEffect(() => {
    let isCancelled = false;
    const requestKey = channelFetchKey;
    const queryTitle = baseChannelTitle && baseChannelTitle !== 'Channel' ? baseChannelTitle : '';

    const loadLiveReplays = async () => {
      if (!queryTitle) {
        if (!isCancelled) {
          setLiveReplaysState({ key: requestKey, videos: [] });
        }
        return;
      }

      try {
        const res = await fetch(`/api/youtube/live?channel=${encodeURIComponent(queryTitle)}&limit=16`);
        if (res.ok) {
          const data = await res.json();
          if (!isCancelled) {
            setLiveReplaysState({
              key: requestKey,
              videos: Array.isArray(data.results) ? data.results : [],
            });
            return;
          }
        }
      } catch (err) {
        console.warn('Channel live replays fetch error:', err);
      }

      if (!isCancelled) {
        setLiveReplaysState({ key: requestKey, videos: [] });
      }
    };

    loadLiveReplays();

    return () => {
      isCancelled = true;
    };
  }, [channelFetchKey, baseChannelTitle]);

  const isLoadingLiveReplays = liveReplaysState.key !== channelFetchKey;
  const channelLiveReplays = useMemo(
    () => (liveReplaysState.key === channelFetchKey ? liveReplaysState.videos : []),
    [liveReplaysState, channelFetchKey]
  );

  // Filter and sort Live Replays
  const sortedLiveReplays = useMemo(() => {
    let list = [...channelLiveReplays];

    if (deferredChannelSearch.trim()) {
      const q = deferredChannelSearch.toLowerCase();
      list = list.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          (v.description && v.description.toLowerCase().includes(q))
      );
    }

    if (liveFilterCategory === 'podcast') {
      list = list.filter((v) => v.title.toLowerCase().includes('podcast') || v.title.toLowerCase().includes('talk') || v.title.toLowerCase().includes('ngobrol'));
    } else if (liveFilterCategory === 'gaming') {
      list = list.filter((v) => v.title.toLowerCase().includes('game') || v.title.toLowerCase().includes('play') || v.title.toLowerCase().includes('mabar'));
    }

    if (liveSort === 'popular') {
      list.sort((a, b) => b.views - a.views);
    } else if (liveSort === 'longest') {
      list.sort((a, b) => parseDurationToSeconds(b.duration) - parseDurationToSeconds(a.duration));
    }
    return list;
  }, [channelLiveReplays, liveSort, liveFilterCategory, deferredChannelSearch]);

  // Filter and sort videos
  const sortedVideos = useMemo(() => {
    let list = [...channelVideos];

    if (deferredChannelSearch.trim()) {
      const q = deferredChannelSearch.toLowerCase();
      list = list.filter((v) => v.title.toLowerCase().includes(q) || (v.description && v.description.toLowerCase().includes(q)));
    }

    if (videoSort === 'popular') {
      list.sort((a, b) => b.views - a.views);
    } else if (videoSort === 'oldest') {
      list.reverse();
    }
    return list;
  }, [channelVideos, videoSort, deferredChannelSearch]);

  const featuredVideo = sortedVideos[0] || null;

  return (
    <div id="channel-page-container" className="w-full min-h-screen bg-[var(--bg-main)] text-gray-900 dark:text-gray-100 pb-20">
      {/* Top Mobile Back Bar */}
      <div className="sticky top-14 z-20 flex items-center justify-between px-3 py-2.5 bg-white/95 dark:bg-[#0f0f0f]/95 backdrop-blur-md border-b border-gray-200 dark:border-[#272727] md:hidden">
        <button
          onClick={() => setCurrentView(previousView === 'channel' ? 'home' : previousView)}
          className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-[#272727] text-gray-700 dark:text-gray-200"
          aria-label="Go back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <span className="font-semibold text-sm truncate max-w-[200px]">{channel.title}</span>
        <button
          onClick={() => setIsAboutModalOpen(true)}
          className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-[#272727] text-gray-700 dark:text-gray-200"
          aria-label="Channel Info"
        >
          <Info className="w-5 h-5" />
        </button>
      </div>

      {/* 1. CHANNEL BANNER HEADER */}
      <div className="relative w-full h-32 sm:h-48 md:h-64 lg:h-72 bg-gradient-to-r from-[#181818] via-[#222222] to-[#141414] overflow-hidden select-none">
        {channel.banner && !channel.banner.includes('photo-1618005182384') ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            key={`banner-${channel.id}-${channel.banner}`}
            src={channel.banner}
            alt={`${channel.title} Banner`}
            className="w-full h-full object-cover transition-opacity duration-300"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.style.display = 'none';
            }}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-r from-[#181818] via-[#232323] to-[#161616]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20 pointer-events-none" />
      </div>

      {/* 2. CHANNEL PROFILE INFO SECTION (YouTube Format) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6 pb-6 border-b border-gray-200 dark:border-[#272727]">
          {/* Big Channel Avatar */}
          <div
            key={`avatar-wrap-${channel.id}-${channel.avatar || ''}`}
            className="relative shrink-0 -mt-12 sm:-mt-16 ring-4 ring-white dark:ring-[#0f0f0f] rounded-full overflow-hidden shadow-xl bg-gray-800"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={channel.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(channel.title || 'YT')}&backgroundColor=e11d48,2563eb,d97706`}
              alt={channel.title}
              className="w-24 h-24 sm:w-32 sm:h-32 md:w-36 md:h-36 object-cover rounded-full bg-gray-900 shadow-md"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.style.display = 'none';
                const parent = e.currentTarget.parentElement;
                if (parent && !parent.querySelector('.channel-header-fallback')) {
                  const div = document.createElement('div');
                  div.className =
                    'channel-header-fallback w-24 h-24 sm:w-32 sm:h-32 md:w-36 md:h-36 rounded-full flex items-center justify-center font-black text-4xl text-white bg-gradient-to-tr from-red-600 to-rose-700 shadow-md';
                  div.innerText = (channel.title || 'C').charAt(0).toUpperCase();
                  parent.appendChild(div);
                }
              }}
            />
          </div>

          {/* Channel Name, Handle, Sub Count & Bio */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">
                {channel.title}
              </h1>
              {channel.verified && (
                <span title="Verified Creator">
                  <CheckCircle2 className="w-5 h-5 text-gray-500 fill-gray-400/20" />
                </span>
              )}
            </div>

            {/* Handle & Stats Line */}
            <div className="flex items-center gap-2 text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1 flex-wrap font-medium">
              {channel.handle && (
                <>
                  <span className="font-semibold text-gray-900 dark:text-gray-200">
                    {channel.handle}
                  </span>
                  <span>&bull;</span>
                </>
              )}
              {channel.subscribers ? (
                <span>
                  {channel.subscribers.toLowerCase().includes('sub') || channel.subscribers.toLowerCase().includes('pelanggan')
                    ? channel.subscribers
                    : `${channel.subscribers} subscribers`}
                </span>
              ) : (
                <span className="inline-block w-20 h-4 bg-gray-200 dark:bg-[#282828] rounded animate-pulse align-middle" />
              )}
              <span>&bull;</span>
              {channel.videosCount > 0 ? (
                <span>{channel.videosCount} videos</span>
              ) : channelVideos.length > 0 ? (
                <span>{channelVideos.length} videos</span>
              ) : (
                <span className="inline-block w-14 h-4 bg-gray-200 dark:bg-[#282828] rounded animate-pulse align-middle" />
              )}
            </div>

            {/* Description Excerpt */}
            <div
              onClick={() => setIsAboutModalOpen(true)}
              className="mt-2 text-xs sm:text-sm text-gray-600 dark:text-gray-300 line-clamp-2 max-w-3xl cursor-pointer hover:text-gray-900 dark:hover:text-white transition-colors group flex items-baseline gap-1"
            >
              {channel.description ? (
                <span>{channel.description}</span>
              ) : (
                <span className="inline-block w-64 h-3.5 bg-gray-200 dark:bg-[#282828] rounded animate-pulse align-middle" />
              )}
              {channel.description && (
                <span className="font-bold text-gray-800 dark:text-gray-200 group-hover:underline inline-flex items-center text-xs">
                  ...more <ChevronRight className="w-3.5 h-3.5 inline" />
                </span>
              )}
            </div>

            {/* Action Buttons: Subscribe, Bell, Share */}
            <div className="mt-4 flex items-center gap-2.5 flex-wrap">
              {/* Subscribe Button */}
              {isSubscribed ? (
                <div className="relative flex items-center bg-gray-100 dark:bg-[#272727] rounded-full border border-gray-300 dark:border-[#383838]">
                  <button
                    id="channel-page-subscribe-btn"
                    onClick={() => toggleSubscribe(channel.id, baseChannel.id)}
                    className="px-4 py-2 text-sm font-semibold text-gray-800 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-[#333] rounded-l-full transition-colors"
                  >
                    {t('actions.subscribed')}
                  </button>
                  <div className="h-4 w-px bg-gray-300 dark:bg-gray-600" />
                  <button
                    id="channel-page-bell-btn"
                    onClick={() => setIsBellMenuOpen(!isBellMenuOpen)}
                    className="px-3 py-2 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-[#333] rounded-r-full transition-colors"
                    title="Notification preferences"
                    aria-label="Notification preferences"
                  >
                    <Bell className={`w-4 h-4 ${bellState === 'all' ? 'fill-current text-blue-500' : ''}`} />
                  </button>

                  {/* Bell Menu Dropdown */}
                  {isBellMenuOpen && (
                    <div className="absolute left-0 top-full mt-2 w-48 bg-[var(--bg-main)] rounded-[var(--radius-card)] shadow-xl border border-[var(--border-default)] py-1.5 z-30 animate-in fade-in">
                      <button
                        onClick={() => {
                          setBellState('all');
                          setIsBellMenuOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center gap-2 hover:bg-gray-100 dark:hover:bg-[#333] ${
                          bellState === 'all' ? 'text-blue-500' : 'text-gray-700 dark:text-gray-300'
                        }`}
                      >
                        <Bell className="w-3.5 h-3.5 fill-current" />
                        <span>All Notifications</span>
                      </button>
                      <button
                        onClick={() => {
                          setBellState('personalized');
                          setIsBellMenuOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center gap-2 hover:bg-gray-100 dark:hover:bg-[#333] ${
                          bellState === 'personalized' ? 'text-blue-500' : 'text-gray-700 dark:text-gray-300'
                        }`}
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>Personalized</span>
                      </button>
                      <button
                        onClick={() => {
                          setBellState('none');
                          setIsBellMenuOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center gap-2 hover:bg-gray-100 dark:hover:bg-[#333] ${
                          bellState === 'none' ? 'text-blue-500' : 'text-gray-700 dark:text-gray-300'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>None</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  id="channel-page-subscribe-btn"
                  onClick={() => toggleSubscribe(channel.id, baseChannel.id)}
                  className="px-5 py-2 rounded-full text-sm font-semibold bg-black text-white dark:bg-white dark:text-black hover:opacity-90 active:scale-95 transition-all shadow-xs"
                >
                  {t('actions.subscribe')}
                </button>
              )}

              {/* Share Channel Button */}
              <button
                id="channel-page-share-btn"
                onClick={async () => {
                  const shareUrl = window.location.href;
                  if (navigator.share) {
                    try {
                      await navigator.share({
                        title: channel.title,
                        text: `Check out ${channel.title} on NextTube!`,
                        url: shareUrl,
                      });
                      return;
                    } catch {
                      // Fall through to clipboard copy if user dismissed or Web Share failed
                    }
                  }
                  try {
                    await navigator.clipboard.writeText(shareUrl);
                    setShareCopied(true);
                    setTimeout(() => setShareCopied(false), 2500);
                  } catch {
                    // Clipboard API unavailable in insecure context
                  }
                }}
                className="px-4 py-2 rounded-full border border-gray-300 dark:border-[#383838] hover:bg-gray-100 dark:hover:bg-[#272727] text-gray-800 dark:text-gray-200 text-sm font-semibold transition-colors flex items-center gap-2 cursor-pointer"
              >
                {shareCopied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-500" />
                    <span>Link disalin</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <span>{t('actions.share')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* 3. YOUTUBE CHANNEL NAVIGATION TABS */}
        <div className="flex items-center justify-between mt-3 mb-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 sm:gap-2">
            {[
              { key: 'home', label: 'HOME' },
              { key: 'videos', label: 'VIDEOS' },
              { key: 'shorts', label: 'SHORTS' },
              { key: 'live', label: 'REPLAY LIVE', isLiveBadge: true },
              { key: 'playlists', label: 'PLAYLISTS' },
              { key: 'about', label: 'ABOUT' },
            ].map((tab) => (
              <button
                key={tab.key}
                id={`channel-tab-${tab.key}`}
                onClick={() => {
                  setActiveTab(tab.key as any);
                  setChannelSearch('');
                }}
                className={`py-2 px-3.5 sm:px-4 rounded-xl text-xs sm:text-sm font-bold tracking-wide transition-all whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === tab.key
                    ? 'bg-gray-900 text-white dark:bg-white dark:text-black shadow-xs'
                    : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#222] hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                {tab.isLiveBadge && (
                  <span className={`w-2 h-2 rounded-full ${activeTab === 'live' ? 'bg-red-500 animate-ping' : 'bg-red-600'}`} />
                )}
                <span>{tab.label}</span>
                {tab.isLiveBadge && channelLiveReplays.length > 0 && (
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${activeTab === 'live' ? 'bg-white/20 dark:bg-black/20 text-white dark:text-black' : 'bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400'}`}>
                    {channelLiveReplays.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Search within channel button */}
          <div className="relative flex items-center pl-2">
            {isSearchOpen ? (
              <div className="flex items-center bg-gray-100 dark:bg-[#222] rounded-full px-3 py-1.5 border border-gray-300 dark:border-[#383838]">
                <Search className="w-3.5 h-3.5 text-gray-400 mr-2 shrink-0" />
                <input
                  type="text"
                  placeholder={`Search ${channel.title}...`}
                  value={channelSearch}
                  onChange={(e) => setChannelSearch(e.target.value)}
                  className="bg-transparent text-xs text-gray-900 dark:text-white focus:outline-none w-32 sm:w-48"
                  autoFocus
                />
                <button
                  onClick={() => {
                    setIsSearchOpen(false);
                    setChannelSearch('');
                  }}
                  className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 ml-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setIsSearchOpen(true)}
                className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-[#272727] text-gray-600 dark:text-gray-400 transition-colors"
                title={`Search within ${channel.title}`}
              >
                <Search className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* 4. TAB CONTENTS */}
        <div className="mt-6">
          {/* TAB 1: HOME */}
          {activeTab === 'home' && (
            <div className="space-y-8">
              {/* Featured Video Highlight Banner */}
              {featuredVideo && !channelSearch && (
                <div
                  id="channel-featured-video"
                  onClick={() => playVideoById(featuredVideo.id, featuredVideo)}
                  className="group cursor-pointer flex flex-col md:flex-row gap-6 p-4 sm:p-5 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] hover:border-gray-300 dark:hover:border-[#3d3d3d] transition-all"
                >
                  <div className="relative w-full md:w-80 lg:w-96 aspect-video rounded-xl overflow-hidden bg-black shrink-0 shadow-md">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={featuredVideo.thumbnailUrl}
                      alt={featuredVideo.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 flex items-center justify-center transition-all">
                      <div className="w-12 h-12 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                        <Play className="w-5 h-5 ml-0.5 fill-white" />
                      </div>
                    </div>
                    <div className="absolute bottom-2 right-2 px-1.5 py-0.5 bg-black/80 text-white text-[11px] font-semibold rounded-md">
                      {featuredVideo.duration}
                    </div>
                  </div>

                  <div className="flex-1 flex flex-col justify-center min-w-0">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 mb-1">
                      Featured Upload
                    </span>
                    <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white line-clamp-2 leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      {featuredVideo.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-2 line-clamp-2">
                      {featuredVideo.description || 'Stream and learn directly on NextTube with full SponsorBlock and DeArrow support.'}
                    </p>
                    <div className="flex items-center gap-3 text-xs text-gray-400 dark:text-gray-500 mt-3 font-medium">
                      <span>{new Intl.NumberFormat().format(featuredVideo.views)} views</span>
                      <span>&bull;</span>
                      <span>{featuredVideo.uploadedAt}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Latest Uploads Section */}
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-blue-500" />
                    <span>Latest Uploads</span>
                  </h2>
                  <button
                    onClick={() => setActiveTab('videos')}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    View all
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
                  {sortedVideos.slice(0, 12).map((video) => (
                    <VideoCard key={video.id} video={video} />
                  ))}
                </div>
              </div>

              {/* Shorts on Home */}
              {channelShorts.length > 0 && (
                <div className="pt-4 border-t border-gray-200 dark:border-[#272727]">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                      <Flame className="w-4 h-4 text-red-500" />
                      <span>{channel.title} Shorts</span>
                    </h2>
                    <button
                      onClick={() => setActiveTab('shorts')}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      View all shorts
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                    {channelShorts.slice(0, 6).map((short) => (
                      <div
                        key={short.id}
                        onClick={() => openShortVideo(short, channelShorts, channel.title)}
                        className="group cursor-pointer flex flex-col"
                      >
                        <div className="relative aspect-[9/16] rounded-xl overflow-hidden bg-black shadow-xs group-hover:scale-102 transition-transform">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={short.thumbnailUrl}
                            alt={short.title}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-2.5">
                            <p className="text-white text-xs font-bold line-clamp-2 leading-tight drop-shadow-sm">
                              {short.title}
                            </p>
                            <span className="text-gray-300 text-[10px] mt-1 font-medium">
                              {short.views
                                ? `${new Intl.NumberFormat('en', { notation: 'compact' }).format(short.views)} views`
                                : 'Shorts'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Live Streams & Replays on Home */}
              {channelLiveReplays.length > 0 && (
                <div className="pt-4 border-t border-gray-200 dark:border-[#272727]">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                      <Radio className="w-4 h-4 text-red-600 animate-pulse" />
                      <span>Replay Live & Siaran Langsung</span>
                    </h2>
                    <button
                      onClick={() => setActiveTab('live')}
                      className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline flex items-center gap-1"
                    >
                      <span>Lihat semua replay ({channelLiveReplays.length})</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
                    {channelLiveReplays.slice(0, 4).map((replay) => (
                      <VideoCard key={replay.id} video={replay} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: VIDEOS */}
          {activeTab === 'videos' && (
            <div>
              {/* Sort Filter Chips */}
              <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-1">
                {[
                  { key: 'latest', label: 'Latest' },
                  { key: 'popular', label: 'Popular' },
                  { key: 'oldest', label: 'Oldest' },
                ].map((sortOption) => (
                  <button
                    key={sortOption.key}
                    id={`sort-tab-${sortOption.key}`}
                    onClick={() => setVideoSort(sortOption.key as any)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      videoSort === sortOption.key
                        ? 'bg-gray-900 dark:bg-white text-white dark:text-black font-semibold'
                        : 'bg-gray-100 dark:bg-[#272727] text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-[#333]'
                    }`}
                  >
                    {sortOption.label}
                  </button>
                ))}
              </div>

              {/* Videos Grid */}
              {isLoadingChannelVideos && sortedVideos.length === 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div key={`ch-all-skel-${idx}`} className="animate-pulse space-y-2.5">
                      <div className="aspect-video rounded-xl bg-gray-200 dark:bg-[#242424]" />
                      <div className="h-4 bg-gray-200 dark:bg-[#242424] rounded w-11/12" />
                      <div className="h-3 bg-gray-200 dark:bg-[#242424] rounded w-2/3" />
                    </div>
                  ))}
                </div>
              ) : sortedVideos.length === 0 ? (
                <div className="text-center py-16 text-gray-500">
                  <p className="text-base font-semibold">No videos found for this search</p>
                  <p className="text-xs mt-1">Try searching with different keywords</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
                    {sortedVideos.map((video) => (
                      <VideoCard key={video.id} video={video} />
                    ))}
                  </div>

                  {channelVideosContinuation && (
                    <div className="flex justify-center mt-8">
                      <button
                        id="channel-load-more-videos-btn"
                        type="button"
                        disabled={isLoadingMoreVideos}
                        onClick={handleLoadMoreChannelVideos}
                        className="px-6 py-2.5 rounded-full text-xs sm:text-sm font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-[#272727] dark:hover:bg-[#333] text-gray-900 dark:text-white border border-gray-200 dark:border-[#383838] transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {isLoadingMoreVideos
                          ? 'Memuat lebih banyak video...'
                          : `Muat Lebih Banyak Video (${sortedVideos.length} dimuat)`}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 3: SHORTS */}
          {activeTab === 'shorts' && (
            <div>
              {isLoadingShorts ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="relative aspect-[9/16] rounded-xl overflow-hidden bg-gray-200 dark:bg-[#202020] animate-pulse" />
                  ))}
                </div>
              ) : channelShorts.length === 0 ? (
                <div className="text-center py-16 text-gray-500">
                  <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-[#202020] flex items-center justify-center mx-auto mb-3 text-red-500">
                    <Flame className="w-6 h-6" />
                  </div>
                  <p className="text-base font-semibold text-gray-800 dark:text-gray-200">Belum ada Shorts dari {channel.title}</p>
                  <p className="text-xs mt-1 text-gray-500 dark:text-gray-400">Kreator ini belum membagikan video berformat Shorts.</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
                    {channelShorts.map((short) => (
                      <div
                        key={short.id}
                        onClick={() => openShortVideo(short, channelShorts, channel.title)}
                        className="group cursor-pointer flex flex-col"
                      >
                        <div className="relative aspect-[9/16] rounded-xl overflow-hidden bg-black shadow-xs group-hover:scale-102 transition-transform">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={short.thumbnailUrl}
                            alt={short.title}
                            loading="lazy"
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = `https://i.ytimg.com/vi/${short.youtubeId}/hqdefault.jpg`;
                            }}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-2.5">
                            <p className="text-white text-xs font-bold line-clamp-2 leading-tight drop-shadow-sm">
                              {short.title}
                            </p>
                            <span className="text-gray-300 text-[10px] mt-1 font-medium">
                              {short.views
                                ? `${new Intl.NumberFormat('en', { notation: 'compact' }).format(short.views)} views`
                                : 'Shorts'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {channelShortsContinuation && (
                    <div className="flex justify-center mt-8">
                      <button
                        id="channel-load-more-shorts-btn"
                        type="button"
                        disabled={shortsState.loadingMore}
                        onClick={handleLoadMoreChannelShorts}
                        className="px-6 py-2.5 rounded-full text-xs sm:text-sm font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-[#272727] dark:hover:bg-[#333] text-gray-900 dark:text-white border border-gray-200 dark:border-[#383838] transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {shortsState.loadingMore
                          ? 'Memuat lebih banyak Shorts...'
                          : `Muat Lebih Banyak Shorts (${channelShorts.length} dimuat)`}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 4: REPLAY LIVE (LIVE STREAMS & REPLAYS) */}
          {activeTab === 'live' && (
            <div className="space-y-6">
              {/* Featured / Most Recent Live Replay Spotlight */}
              {sortedLiveReplays.length > 0 && !channelSearch && (
                <div
                  id="channel-featured-live-replay"
                  onClick={() => playVideoById(sortedLiveReplays[0].id, sortedLiveReplays[0])}
                  className="group cursor-pointer flex flex-col md:flex-row gap-6 p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-red-950/20 via-gray-50 to-gray-50 dark:from-red-950/30 dark:via-[#181818] dark:to-[#181818] border border-red-200/60 dark:border-red-900/30 hover:border-red-400 dark:hover:border-red-700/60 transition-all shadow-xs"
                >
                  <div className="relative w-full md:w-80 lg:w-96 aspect-video rounded-xl overflow-hidden bg-black shrink-0 shadow-md">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={sortedLiveReplays[0].thumbnailUrl}
                      alt={sortedLiveReplays[0].title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-600 text-white text-xs font-black uppercase tracking-wider shadow-lg">
                      <Radio className="w-3.5 h-3.5 animate-pulse" />
                      <span>{sortedLiveReplays[0].isLive ? 'LIVE NOW' : 'REPLAY LIVE'}</span>
                    </div>
                    <div className="absolute bottom-2.5 right-2.5 px-2 py-0.5 bg-black/85 backdrop-blur-xs text-white text-xs font-semibold rounded-md">
                      {sortedLiveReplays[0].duration || '1:34:00'}
                    </div>
                    <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 flex items-center justify-center transition-all">
                      <div className="w-13 h-13 rounded-full bg-red-600 text-white flex items-center justify-center shadow-xl group-hover:scale-110 transition-transform">
                        <Play className="w-6 h-6 ml-0.5 fill-white" />
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 flex flex-col justify-center min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1">
                        <Radio className="w-3.5 h-3.5" />
                        <span>Siaran Langsung Unggulan</span>
                      </span>
                      <span className="text-gray-400">•</span>
                      <span className="text-xs text-gray-500 dark:text-gray-400 font-medium flex items-center gap-1">
                        <MessageSquare className="w-3 h-3" />
                        <span>Live Chat Replay Tersedia</span>
                      </span>
                    </div>

                    <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white line-clamp-2 leading-snug group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors">
                      {sortedLiveReplays[0].title}
                    </h3>

                    <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-2 line-clamp-2 leading-relaxed">
                      {sortedLiveReplays[0].description || 'Tonton rekaman siaran langsung lengkap tanpa potongan iklan berlebihan, didukung SponsorBlock dan playback mulus.'}
                    </p>

                    <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400 mt-3.5 font-medium flex-wrap">
                      <span className="font-semibold text-gray-800 dark:text-gray-200">
                        {new Intl.NumberFormat().format(sortedLiveReplays[0].views)} total tontonan
                      </span>
                      <span>&bull;</span>
                      <span>{sortedLiveReplays[0].uploadedAt}</span>
                      <span>&bull;</span>
                      <span className="text-red-600 dark:text-red-400 font-semibold flex items-center gap-1">
                        <Play className="w-3 h-3 fill-current" />
                        <span>Tonton Replay</span>
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Filter and Sort Controls Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                {/* Sort Chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {[
                    { key: 'latest', label: 'Siaran Terbaru' },
                    { key: 'popular', label: 'Terpopuler' },
                    { key: 'longest', label: 'Durasi Terpanjang' },
                  ].map((sortOpt) => (
                    <button
                      key={sortOpt.key}
                      id={`live-sort-${sortOpt.key}`}
                      onClick={() => setLiveSort(sortOpt.key as any)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        liveSort === sortOpt.key
                          ? 'bg-red-600 text-white font-semibold shadow-xs'
                          : 'bg-gray-100 dark:bg-[#272727] text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-[#333]'
                      }`}
                    >
                      {sortOpt.label}
                    </button>
                  ))}
                </div>

                {/* Category Filter Chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {[
                    { key: 'all', label: 'Semua Replay' },
                    { key: 'podcast', label: 'Podcast / Talk' },
                    { key: 'gaming', label: 'Gaming Stream' },
                  ].map((cat) => (
                    <button
                      key={cat.key}
                      id={`live-cat-${cat.key}`}
                      onClick={() => setLiveFilterCategory(cat.key as any)}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap border ${
                        liveFilterCategory === cat.key
                          ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 dark:border-red-500 font-bold'
                          : 'border-gray-200 dark:border-[#383838] text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-[#222]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Replays Grid */}
              {isLoadingLiveReplays ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div key={idx} className="flex flex-col gap-2.5 animate-pulse">
                      <div className="w-full aspect-video rounded-xl bg-gray-200 dark:bg-[#202020]" />
                      <div className="h-4 bg-gray-200 dark:bg-[#202020] rounded-md w-4/5" />
                      <div className="h-3 bg-gray-200 dark:bg-[#202020] rounded-md w-1/2" />
                    </div>
                  ))}
                </div>
              ) : sortedLiveReplays.length === 0 ? (
                <div className="text-center py-16 text-gray-500 rounded-2xl border border-dashed border-gray-200 dark:border-[#272727] p-8">
                  <div className="w-14 h-14 rounded-full bg-red-100 dark:bg-red-950/50 flex items-center justify-center mx-auto mb-3 text-red-600 dark:text-red-400">
                    <Radio className="w-7 h-7" />
                  </div>
                  <p className="text-base font-bold text-gray-900 dark:text-white">
                    Tidak ada Replay Live untuk &quot;{channel.title}&quot;
                  </p>
                  <p className="text-xs mt-1 text-gray-500 dark:text-gray-400 max-w-md mx-auto">
                    Kreator ini belum memiliki rekaman siaran live publik atau cobalah ubah filter pencarian di atas.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-6">
                  {sortedLiveReplays.map((replay) => (
                    <VideoCard key={replay.id} video={replay} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: PLAYLISTS (Authentic YouTube Channel Playlists) */}
          {activeTab === 'playlists' && (
            <div className="space-y-4">
              {isLoadingPlaylists ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div key={`pl-skel-${idx}`} className="animate-pulse space-y-2.5">
                      <div className="aspect-video rounded-xl bg-gray-200 dark:bg-[#202020]" />
                      <div className="h-4 bg-gray-200 dark:bg-[#202020] rounded w-4/5" />
                      <div className="h-3 bg-gray-200 dark:bg-[#202020] rounded w-1/2" />
                    </div>
                  ))}
                </div>
              ) : channelPlaylists.length === 0 ? (
                <div className="text-center py-16 text-gray-500 rounded-2xl border border-dashed border-gray-200 dark:border-[#272727] p-8">
                  <div className="w-14 h-14 rounded-full bg-gray-100 dark:bg-[#222] flex items-center justify-center mx-auto mb-3 text-gray-500">
                    <ListVideo className="w-7 h-7" />
                  </div>
                  <p className="text-base font-bold text-gray-900 dark:text-white">
                    Belum ada playlist publik untuk &quot;{channel.title}&quot;
                  </p>
                  <p className="text-xs mt-1 text-gray-500 dark:text-gray-400">
                    Channel ini belum mempublikasikan playlist atau playlist sedang tidak tersedia.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                  {channelPlaylists.map((pl) => {
                    const isOpening = loadingPlaylistId === pl.playlistId;
                    return (
                      <div
                        key={pl.playlistId}
                        onClick={() => handlePlayChannelPlaylist(pl.playlistId, pl.firstVideoId)}
                        className="cv-card group cursor-pointer flex flex-col rounded-xl overflow-hidden bg-gray-50 dark:bg-[#181818] border border-gray-200 dark:border-[#272727] hover:shadow-md active:scale-[0.985] transition-all"
                      >
                        <div className="relative aspect-video bg-black overflow-hidden">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={pl.thumbnailUrl || channel.avatar}
                            alt={pl.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-y-0 right-0 w-24 bg-black/80 backdrop-blur-xs flex flex-col items-center justify-center text-white p-2 text-center">
                            {isOpening ? (
                              <Loader2 className="w-5 h-5 animate-spin text-red-500 mb-1" />
                            ) : (
                              <Layers className="w-5 h-5 mb-1" />
                            )}
                            <span className="text-xs font-bold line-clamp-1">
                              {pl.videoCount > 0 ? pl.videoCount : pl.videoCountText}
                            </span>
                            <span className="text-[10px] uppercase tracking-wider text-gray-300">
                              {isOpening ? 'Memuat...' : 'Playlist'}
                            </span>
                          </div>
                        </div>
                        <div className="p-3 flex-1 flex flex-col justify-between">
                          <h4
                            className="font-bold text-sm text-gray-900 dark:text-white line-clamp-2 group-hover:text-[var(--accent)] transition-colors"
                            title={pl.title}
                          >
                            {pl.title}
                          </h4>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5 flex items-center justify-between gap-2">
                            <span className="truncate">{pl.updatedText || channel.title}</span>
                            <span className="text-[11px] font-semibold accent-text shrink-0">
                              Putar &amp; Antrekan
                            </span>
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 6: ABOUT */}
          {activeTab === 'about' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Left Column: Bio & Description */}
              <div className="lg:col-span-2 space-y-6">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white mb-2">Description</h3>
                  <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-line">
                    {channel.description || 'Belum ada deskripsi publik untuk channel ini.'}
                  </p>
                </div>

                {channel.links && channel.links.length > 0 && (
                  <div className="pt-4 border-t border-gray-200 dark:border-[#272727]">
                    <h3 className="text-base font-bold text-gray-900 dark:text-white mb-3">Links</h3>
                    <div className="space-y-2">
                      {channel.links.map((link, i) => (
                        <a
                          key={i}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 text-sm text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          <ExternalLink className="w-4 h-4" />
                          <span>{link.title}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Channel Stats & Details */}
              <div className="p-5 rounded-2xl bg-gray-50 dark:bg-[#181818] border border-gray-200 dark:border-[#272727] space-y-4 h-fit">
                <h3 className="font-bold text-sm text-gray-900 dark:text-white uppercase tracking-wider">
                  Stats
                </h3>
                <div className="space-y-3 text-xs sm:text-sm text-gray-700 dark:text-gray-300">
                  {channel.joinedDate && (
                    <div className="flex justify-between py-1 border-b border-gray-200 dark:border-[#272727]">
                      <span className="text-gray-500">Joined</span>
                      <span className="font-medium">{channel.joinedDate}</span>
                    </div>
                  )}
                  {channel.viewsCount && (
                    <div className="flex justify-between py-1 border-b border-gray-200 dark:border-[#272727]">
                      <span className="text-gray-500">Total Views</span>
                      <span className="font-medium">{channel.viewsCount}</span>
                    </div>
                  )}
                  <div className="flex justify-between py-1 border-b border-gray-200 dark:border-[#272727]">
                    <span className="text-gray-500">Subscribers</span>
                    <span className="font-medium">{channel.subscribers || '—'}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-gray-500">Videos</span>
                    <span className="font-medium">
                      {channel.videosCount > 0
                        ? channel.videosCount
                        : channelVideos.length > 0
                        ? channelVideos.length
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ABOUT MODAL (when clicking ...more) */}
      {isAboutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-lg bg-[var(--bg-main)] rounded-[var(--radius-card)] p-6 shadow-2xl border border-[var(--border-default)] max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-gray-200 dark:border-[#2f2f2f]">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">About {channel.title}</h3>
              <button
                onClick={() => setIsAboutModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-gray-100 dark:hover:bg-[#2f2f2f] text-gray-500 dark:text-gray-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm text-gray-700 dark:text-gray-300 leading-relaxed">
              <p>{channel.description || 'Belum ada deskripsi publik untuk channel ini.'}</p>

              <div className="pt-4 border-t border-gray-200 dark:border-[#2f2f2f] space-y-2">
                <h4 className="font-bold text-gray-900 dark:text-white text-xs uppercase tracking-wider">Channel details</h4>
                <p className="text-xs text-gray-500">
                  {channel.subscribers && (
                    <>
                      <span className="font-semibold text-gray-700 dark:text-gray-300">{channel.subscribers}</span>
                      {' • '}
                    </>
                  )}
                  {(channel.videosCount > 0 || channelVideos.length > 0) && (
                    <>
                      <span className="font-semibold text-gray-700 dark:text-gray-300">
                        {channel.videosCount || channelVideos.length}
                      </span>{' '}
                      videos
                    </>
                  )}
                  {channel.viewsCount && (
                    <>
                      {' • '}
                      <span className="font-semibold text-gray-700 dark:text-gray-300">{channel.viewsCount}</span>
                    </>
                  )}
                </p>
                {channel.joinedDate && (
                  <p className="text-xs text-gray-500">{channel.joinedDate}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
