'use client';

import React, { useState, useMemo, useEffect, useCallback, useSyncExternalStore } from 'react';
import {
  Tv,
  CheckCircle2,
  Compass,
  ExternalLink,
  RefreshCw,
  Clock,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { VideoCard } from '@/components/Feed/VideoCard';
import { VideoCardSkeleton } from '@/components/Feed/VideoCardSkeleton';
import { Video } from '@/types';

// Helper for clean channel avatar fallback
const getChannelInitialFallback = (title: string) => {
  const initial = (title || 'C').charAt(0).toUpperCase();
  const colors = [
    'from-red-600 to-rose-700',
    'from-blue-600 to-indigo-700',
    'from-emerald-600 to-teal-700',
    'from-purple-600 to-violet-700',
    'from-amber-600 to-orange-700',
    'from-pink-600 to-rose-700',
  ];
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = title.charCodeAt(i) + ((hash << 5) - hash);
  }
  const colorIndex = Math.abs(hash) % colors.length;
  return { initial, gradientClass: colors[colorIndex] };
};

const emptySubscribe = () => () => {};
const getClientLastSyncedSnapshot = (): number | null => {
  try {
    const saved = window.localStorage.getItem('nexttube_subs_last_synced');
    const parsed = saved ? Number(saved) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
};
const getServerLastSyncedSnapshot = (): number | null => null;

function isRecentUpload(uploadedAt?: string): boolean {
  if (!uploadedAt) return false;
  const lower = uploadedAt.toLowerCase();
  if (
    lower.includes('detik') ||
    lower.includes('second') ||
    lower.includes('menit') ||
    lower.includes('minute') ||
    lower.includes('jam') ||
    lower.includes('hour') ||
    lower.includes('baru') ||
    lower.includes('today') ||
    lower.includes('hari ini') ||
    lower.includes('live') ||
    lower.includes('sekarang')
  ) {
    return true;
  }
  const dayMatch = lower.match(/(\d+)\s*(hari|days?)/);
  if (dayMatch) {
    const days = parseInt(dayMatch[1], 10);
    return Number.isFinite(days) && days <= 3;
  }
  return false;
}

export const SubscriptionsView: React.FC = () => {
  const {
    channels,
    subscribedChannelIds,
    historyVideoIds,
    videos,
    openChannel,
    isLoadingVideos,
    setCurrentView,
    setSelectedCategory,
  } = useApp();
  const { t } = useLanguage();

  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [selectedChannelFilter, setSelectedChannelFilter] = useState<string | null>(null);
  const [dynamicState, setDynamicState] = useState<{
    channelId: string;
    videos: Video[];
  }>({ channelId: '', videos: [] });
  const [syncedAllVideos, setSyncedAllVideos] = useState<Video[]>([]);
  const [isSyncingAll, setIsSyncingAll] = useState<boolean>(false);
  const storedLastSyncedAt = useSyncExternalStore(
    emptySubscribe,
    getClientLastSyncedSnapshot,
    getServerLastSyncedSnapshot
  );
  const [localLastSyncedAt, setLocalLastSyncedAt] = useState<number | null>(null);
  const lastSyncedAt = localLastSyncedAt ?? storedLastSyncedAt;

  // Subscribed channels list with robust fallback resolution
  const subscribedChannels = useMemo(() => {
    return subscribedChannelIds.map((id) => {
      const found = channels.find((c) => c.id === id || c.title.toLowerCase() === id.toLowerCase());
      if (found) return found;

      const matchVid = videos.find(
        (v) => v.channelId === id || v.channelTitle.toLowerCase() === id.toLowerCase()
      );
      const cleanTitle = matchVid?.channelTitle || id.replace(/^c-/, '');

      return {
        id,
        title: cleanTitle,
        avatar:
          matchVid?.channelAvatar ||
          `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(cleanTitle)}&backgroundColor=e11d48,2563eb,d97706`,
        banner: '',
        handle: `@${cleanTitle.replace(/\s+/g, '').toLowerCase()}`,
        subscribers: matchVid?.subscriberCount || '',
        verified: matchVid?.verified ?? true,
        isSubscribed: true,
        videosCount: 0,
        description: '',
        joinedDate: 'Bergabung di YouTube',
        viewsCount: '',
      };
    });
  }, [channels, subscribedChannelIds, videos]);

  const selectedChannelObj = useMemo(() => {
    if (!selectedChannelFilter) return null;
    return (
      subscribedChannels.find(
        (c) =>
          c.id === selectedChannelFilter ||
          c.title.toLowerCase() === selectedChannelFilter.toLowerCase()
      ) || null
    );
  }, [subscribedChannels, selectedChannelFilter]);

  // Manual on-demand sync of latest uploads from all subscribed channels
  const handleSyncAllSubscriptions = useCallback(async () => {
    if (isSyncingAll || subscribedChannels.length === 0) return;
    setIsSyncingAll(true);
    try {
      const targetChannels = subscribedChannels.slice(0, 8);
      const responses = await Promise.allSettled(
        targetChannels.map(async (ch) => {
          const params = new URLSearchParams({ tab: 'videos' });
          if (ch.id && ch.id.startsWith('UC') && ch.id.length === 24) {
            params.set('channelId', ch.id);
          }
          if (ch.handle) params.set('handle', ch.handle);
          if (ch.title) params.set('title', ch.title);
          if (ch.avatar) params.set('avatar', ch.avatar);

          const res = await fetch(`/api/youtube/channel/videos?${params.toString()}`);
          if (!res.ok) return [] as Video[];
          const data = await res.json();
          return Array.isArray(data.videos) ? (data.videos as Video[]).slice(0, 4) : [];
        })
      );

      const seen = new Set<string>();
      const merged: Video[] = [];
      for (const r of responses) {
        if (r.status === 'fulfilled') {
          for (const v of r.value) {
            const key = v.youtubeId || v.id;
            if (!seen.has(key)) {
              seen.add(key);
              merged.push(v);
            }
          }
        }
      }

      if (merged.length > 0) {
        setSyncedAllVideos(merged);
      }
      const now = Date.now();
      setLocalLastSyncedAt(now);
      try {
        window.localStorage.setItem('nexttube_subs_last_synced', String(now));
      } catch {}
    } finally {
      setIsSyncingAll(false);
    }
  }, [isSyncingAll, subscribedChannels]);

  // Automatically fetch real YouTube uploads when a specific channel is selected (keyed by channel id)
  useEffect(() => {
    let isCancelled = false;

    if (!selectedChannelObj) return;
    const targetId = selectedChannelObj.id;

    const fetchVideosForChannel = async () => {
      try {
        const params = new URLSearchParams({ tab: 'videos' });
        if (selectedChannelObj.id && selectedChannelObj.id.startsWith('UC') && selectedChannelObj.id.length === 24) {
          params.set('channelId', selectedChannelObj.id);
        }
        if (selectedChannelObj.handle) params.set('handle', selectedChannelObj.handle);
        if (selectedChannelObj.title) params.set('title', selectedChannelObj.title);
        if (selectedChannelObj.avatar) params.set('avatar', selectedChannelObj.avatar);

        const chRes = await fetch(`/api/youtube/channel/videos?${params.toString()}`);
        if (chRes.ok) {
          const chData = await chRes.json();
          if (Array.isArray(chData.videos) && chData.videos.length > 0 && !isCancelled) {
            setDynamicState({ channelId: targetId, videos: chData.videos });
            return;
          }
        }

        const res = await fetch(
          `/api/youtube/search?q=${encodeURIComponent(selectedChannelObj.title)}&limit=16`
        );
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.results) && data.results.length > 0 && !isCancelled) {
            const enriched = data.results.map((v: Video) => ({
              ...v,
              channelTitle: selectedChannelObj.title,
              channelAvatar: selectedChannelObj.avatar || v.channelAvatar,
              channelId: selectedChannelObj.id,
            }));
            setDynamicState({ channelId: targetId, videos: enriched });
            return;
          }
        }
      } catch (err) {
        console.warn('Channel dynamic video fetch note:', err);
      }

      if (!isCancelled) {
        setDynamicState({ channelId: targetId, videos: [] });
      }
    };

    fetchVideosForChannel();

    return () => {
      isCancelled = true;
    };
  }, [selectedChannelObj]);

  const isLoadingDynamic = Boolean(
    selectedChannelObj && dynamicState.channelId !== selectedChannelObj.id
  );
  const dynamicChannelVideos = useMemo(
    () =>
      selectedChannelObj && dynamicState.channelId === selectedChannelObj.id
        ? dynamicState.videos
        : [],
    [selectedChannelObj, dynamicState]
  );

  const historySet = useMemo(() => new Set(historyVideoIds), [historyVideoIds]);

  // Videos from subscribed channels
  const subscriptionVideos = useMemo(() => {
    let list: Video[];

    if (selectedChannelObj && dynamicChannelVideos.length > 0) {
      list = [...dynamicChannelVideos];
    } else if (!selectedChannelFilter && syncedAllVideos.length > 0) {
      list = [...syncedAllVideos];
    } else {
      list = videos.filter((v) => {
        if (selectedChannelFilter) {
          const filterLower = selectedChannelFilter.toLowerCase().replace(/^c-/, '').replace(/\s+/g, '');
          const titleLower = v.channelTitle.toLowerCase().replace(/\s+/g, '');
          return (
            v.channelId === selectedChannelFilter ||
            (selectedChannelObj &&
              v.channelTitle.toLowerCase() === selectedChannelObj.title.toLowerCase()) ||
            titleLower.includes(filterLower) ||
            filterLower.includes(titleLower)
          );
        }
        return subscribedChannelIds.some((id) => {
          const idClean = id.toLowerCase().replace(/^c-/, '').replace(/\s+/g, '');
          const chTitleClean = v.channelTitle.toLowerCase().replace(/\s+/g, '');
          return (
            id === v.channelId ||
            chTitleClean.includes(idClean) ||
            idClean.includes(chTitleClean) ||
            channels.find((c) => c.id === id)?.title.toLowerCase() === v.channelTitle.toLowerCase()
          );
        });
      });
    }

    if (activeFilter === 'unwatched') {
      list = list.filter((v) => !historySet.has(v.id) && !historySet.has(`yt-${v.youtubeId}`));
    } else if (activeFilter === 'today') {
      const recent = list.filter((v) => isRecentUpload(v.uploadedAt));
      list = recent.length > 0 ? recent : list.slice(0, 8);
    }

    return list;
  }, [
    videos,
    subscribedChannelIds,
    channels,
    selectedChannelFilter,
    selectedChannelObj,
    dynamicChannelVideos,
    syncedAllVideos,
    activeFilter,
    historySet,
  ]);

  // Recommended videos to supplement the feed
  const recommendedVideos = useMemo(() => {
    const subVideoIds = new Set(subscriptionVideos.map((v) => v.id));
    return videos.filter((v) => !subVideoIds.has(v.id)).slice(0, 10);
  }, [videos, subscriptionVideos]);

  return (
    <div className="p-4 sm:p-6 w-full max-w-[1920px] mx-auto min-h-[calc(100vh-8rem)]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-5 border-b border-gray-200 dark:border-[#272727] gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center shadow-xs">
            <Tv className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
              {t('views.subscriptionsTitle')}
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {t('views.channelsFollowed', { count: subscribedChannels.length })}
            </p>
          </div>
        </div>

        {/* Manual Sync Subscriptions + Last Synced Timestamp */}
        {subscribedChannels.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            {lastSyncedAt && (
              <span
                id="subs-last-synced-badge"
                className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-500 dark:text-gray-400"
              >
                <Clock className="w-3 h-3" />
                <span>
                  Disinkronkan{' '}
                  {new Date(lastSyncedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </span>
            )}
            <button
              id="subs-refresh-sync-btn"
              type="button"
              disabled={isSyncingAll}
              onClick={handleSyncAllSubscriptions}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-1.5 rounded-xl accent-bg text-white shadow-xs transition-opacity disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingAll ? 'animate-spin' : ''}`} />
              <span>{isSyncingAll ? t('views.syncing') : t('views.syncLatestUploads')}</span>
            </button>
          </div>
        )}
      </div>

      {/* TOP SUBSCRIBED CHANNELS BAR (Horizontal Scrollable Avatar Carousel) */}
      {subscribedChannels.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none select-none">
            {/* All channels pill */}
            <button
              id="sub-filter-all-btn"
              onClick={() => setSelectedChannelFilter(null)}
              className={`flex flex-col items-center gap-1.5 px-3 py-2 rounded-2xl transition-all shrink-0 ${
                selectedChannelFilter === null
                  ? 'bg-gray-200 dark:bg-[#2c2c2c] text-gray-900 dark:text-white font-semibold'
                  : 'hover:bg-gray-100 dark:hover:bg-[#1a1a1a] text-gray-600 dark:text-gray-400'
              }`}
            >
              <div className="w-12 h-12 rounded-full bg-red-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                Semua
              </div>
              <span className="text-[11px] font-medium truncate max-w-[70px]">Semua VT</span>
            </button>

            {subscribedChannels.map((c) => {
              const isSelected =
                selectedChannelFilter === c.id ||
                selectedChannelFilter === c.title ||
                selectedChannelObj?.id === c.id;

              return (
                <div
                  key={c.id}
                  id={`sub-channel-avatar-${c.id}`}
                  className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer"
                  onClick={() => {
                    if (isSelected) {
                      openChannel(c);
                    } else {
                      setSelectedChannelFilter(c.id);
                    }
                  }}
                  title={`Klik untuk filter, klik lagi untuk buka profil ${c.title}`}
                >
                  <div
                    className={`relative w-12 h-12 rounded-full p-0.5 transition-all ${
                      isSelected
                        ? 'ring-2 ring-red-600 dark:ring-red-500 scale-105'
                        : 'group-hover:ring-2 group-hover:ring-gray-300 dark:group-hover:ring-gray-600'
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={c.avatar}
                      alt={c.title}
                      className="w-full h-full rounded-full object-cover bg-gray-100 dark:bg-[#222]"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const fallbackInfo = getChannelInitialFallback(c.title);
                        e.currentTarget.style.display = 'none';
                        const parent = e.currentTarget.parentElement;
                        if (parent && !parent.querySelector('.fallback-initial')) {
                          const div = document.createElement('div');
                          div.className = `fallback-initial w-full h-full rounded-full flex items-center justify-center font-bold text-sm text-white bg-gradient-to-tr ${fallbackInfo.gradientClass}`;
                          div.innerText = fallbackInfo.initial;
                          parent.appendChild(div);
                        }
                      }}
                    />
                    <div className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-red-600 border-2 border-white dark:border-[#0f0f0f]" />
                  </div>
                  <span
                    className={`text-[11px] truncate max-w-[80px] text-center ${
                      isSelected
                        ? 'font-bold text-red-600 dark:text-red-400'
                        : 'text-gray-700 dark:text-gray-300 group-hover:text-gray-900 dark:group-hover:text-white'
                    }`}
                  >
                    {c.title}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SELECTED CHANNEL HEADER BANNER (If filtered by specific channel) */}
      {selectedChannelObj && (
        <div className="mb-6 p-4 rounded-2xl bg-gray-50 dark:bg-[#181818] border border-gray-200 dark:border-[#282828] flex flex-col sm:flex-row items-center justify-between gap-4 animate-in fade-in duration-200">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedChannelObj.avatar}
              alt={selectedChannelObj.title}
              className="w-12 h-12 rounded-full object-cover border border-gray-200 dark:border-[#333] shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-base font-bold text-gray-900 dark:text-white truncate">
                  {selectedChannelObj.title}
                </h3>
                {selectedChannelObj.verified && (
                  <CheckCircle2 className="w-4 h-4 text-blue-500 shrink-0" />
                )}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {selectedChannelObj.handle || `@${selectedChannelObj.title.replace(/\s+/g, '').toLowerCase()}`}
                {selectedChannelObj.subscribers && (
                  <span>
                    {' '}&bull;{' '}
                    {selectedChannelObj.subscribers.toLowerCase().includes('sub') || selectedChannelObj.subscribers.toLowerCase().includes('pelanggan')
                      ? selectedChannelObj.subscribers
                      : `${selectedChannelObj.subscribers} subscribers`}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => openChannel(selectedChannelObj)}
              className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{t('views.openChannelProfile')}</span>
            </button>
            <button
              onClick={() => setSelectedChannelFilter(null)}
              className="px-3 py-2 rounded-xl border border-gray-200 dark:border-[#333] hover:bg-gray-100 dark:hover:bg-[#222] text-xs font-medium text-gray-700 dark:text-gray-300"
            >
              {t('views.resetFilter')}
            </button>
          </div>
        </div>
      )}

      {/* FILTER CHIPS (Semua, Terbaru, Belum Ditonton) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6 scrollbar-none">
        {[
          { id: 'all', label: t('views.allVideos') },
          { id: 'today', label: t('views.latest') },
          { id: 'unwatched', label: t('views.unwatched') },
        ].map((tab) => (
          <button
            key={tab.id}
            id={`sub-tab-${tab.id}`}
            onClick={() => setActiveFilter(tab.id)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all shrink-0 ${
              activeFilter === tab.id
                ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900 shadow-xs'
                : 'bg-gray-100 dark:bg-[#222] text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-[#2c2c2c]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* PRIMARY SECTION: Videos from Subscriptions */}
      {subscribedChannels.length === 0 ? (
        /* Empty State when no channels subscribed */
        <div className="bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-[var(--radius-card)] p-8 sm:p-12 text-center max-w-lg mx-auto my-12 shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-red-100 dark:bg-red-950/40 text-red-600 mx-auto flex items-center justify-center mb-4 shadow-xs">
            <Tv className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
            Belum Ada Channel yang Di-Subscribe
          </h3>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mb-6 leading-relaxed">
            Daftar langganan Anda masih kosong. Silakan jelajahi beranda atau tonton video untuk subscribe channel kreator favorit Anda!
          </p>
          <button
            id="empty-sub-explore-home-btn"
            onClick={() => {
              setCurrentView('home');
              setSelectedCategory('All');
            }}
            className="px-6 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold transition-all shadow-md shadow-red-600/20 inline-flex items-center gap-2"
          >
            <Compass className="w-4 h-4" />
            <span>Jelajahi Beranda Sekarang</span>
          </button>
        </div>
      ) : isLoadingVideos || isLoadingDynamic ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-x-4 gap-y-8 mb-10">
          {Array.from({ length: 8 }).map((_, i) => (
            <VideoCardSkeleton key={`sub-skel-${i}`} id={`sub-skeleton-${i}`} />
          ))}
        </div>
      ) : subscriptionVideos.length > 0 ? (
        <div className="mb-12">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <span>
                {selectedChannelObj
                  ? `Video dari ${selectedChannelObj.title}`
                  : 'Video dari Channel Langganan'}
              </span>
              <span className="text-xs font-normal text-gray-500 dark:text-gray-400">
                ({subscriptionVideos.length} VT)
              </span>
            </h2>
          </div>

          <div
            id="subscription-video-grid"
            className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-x-4 gap-y-8 animate-in fade-in duration-200"
          >
            {subscriptionVideos.map((video) => (
              <VideoCard key={`sub-vid-${video.id}`} video={video} />
            ))}
          </div>
        </div>
      ) : (
        /* Empty Video filter state */
        <div className="bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-[var(--radius-card)] p-8 text-center max-w-md mx-auto my-6 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-gray-200 dark:bg-[#252525] text-gray-600 dark:text-gray-300 mx-auto flex items-center justify-center mb-3">
            <Tv className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-gray-900 dark:text-white mb-1">
            Tidak ada video pada filter ini
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-4 leading-relaxed">
            Coba ubah filter atau pilih channel lain dari baris di atas.
          </p>
          <button
            onClick={() => {
              setActiveFilter('all');
              setSelectedChannelFilter(null);
            }}
            className="px-4 py-2 rounded-xl bg-gray-200 dark:bg-[#282828] text-xs font-semibold text-gray-800 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-[#333] transition-colors"
          >
            Tampilkan Semua Video
          </button>
        </div>
      )}
    </div>
  );
};
