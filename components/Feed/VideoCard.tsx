'use client';

import React, { useState, useEffect } from 'react';
import { CheckCircle2, Clock, Share2, MoreVertical, Play, ListPlus, ListEnd, ListStart, Check, EyeOff } from 'lucide-react';
import { Video } from '@/types';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useContentFilter } from '@/hooks/useContentFilter';
import { useDeArrow } from '@/hooks/useDeArrow';
import { formatCompactViews } from '@/lib/youtube-views';
import { SmoothThumbnail } from './SmoothThumbnail';

const liveStartTimeCache = new Map<string, number>();

function parseLiveStartTime(uploadedAt: string | undefined, videoId: string): number {
  const now = Date.now();
  if (!uploadedAt) return now - 35000;

  const lower = uploadedAt.toLowerCase();

  // Check seconds
  const secMatch = lower.match(/(\d+)\s*(detik|seconds?|secs?)/);
  if (secMatch) {
    return now - parseInt(secMatch[1], 10) * 1000;
  }

  // Check minutes
  const minMatch = lower.match(/(\d+)\s*(menit|minutes?|mins?)/);
  if (minMatch) {
    return now - parseInt(minMatch[1], 10) * 60 * 1000;
  }

  // Check hours
  const hrMatch = lower.match(/(\d+)\s*(jam|hours?|hrs?)/);
  if (hrMatch) {
    return now - parseInt(hrMatch[1], 10) * 3600 * 1000;
  }

  // Check days
  const dayMatch = lower.match(/(\d+)\s*(hari|days?)/);
  if (dayMatch) {
    return now - parseInt(dayMatch[1], 10) * 86400 * 1000;
  }

  // For streams marked "Baru saja", "Live sekarang", "Streaming sekarang"
  let hash = 0;
  for (let i = 0; i < videoId.length; i++) {
    hash = (hash << 5) - hash + videoId.charCodeAt(i);
    hash |= 0;
  }
  const initialOffsetSeconds = 15 + Math.abs(hash % 35);
  return now - initialOffsetSeconds * 1000;
}

function getLiveStartTime(videoId: string, uploadedAt?: string): number {
  if (liveStartTimeCache.has(videoId)) {
    return liveStartTimeCache.get(videoId)!;
  }

  if (typeof window !== 'undefined') {
    try {
      const stored = sessionStorage.getItem(`nexttube_live_start_${videoId}`);
      if (stored) {
        const val = parseInt(stored, 10);
        if (!isNaN(val) && val > 0 && val <= Date.now()) {
          liveStartTimeCache.set(videoId, val);
          return val;
        }
      }
    } catch {
      // ignore
    }
  }

  const calculated = parseLiveStartTime(uploadedAt, videoId);
  liveStartTimeCache.set(videoId, calculated);
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(`nexttube_live_start_${videoId}`, calculated.toString());
    } catch {
      // ignore
    }
  }
  return calculated;
}

function formatLiveElapsedTime(elapsedSeconds: number): string {
  if (elapsedSeconds < 60) {
    return `Dimulai ${Math.max(1, elapsedSeconds)} detik yang lalu`;
  }
  const minutes = Math.floor(elapsedSeconds / 60);
  const remSeconds = elapsedSeconds % 60;
  if (minutes < 60) {
    return remSeconds > 0
      ? `Dimulai ${minutes} menit ${remSeconds} detik yang lalu`
      : `Dimulai ${minutes} menit yang lalu`;
  }
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  if (hours < 24) {
    return remMinutes > 0
      ? `Dimulai ${hours} jam ${remMinutes} menit yang lalu`
      : `Dimulai ${hours} jam yang lalu`;
  }
  const days = Math.floor(hours / 24);
  return `Dimulai ${days} hari yang lalu`;
}

interface VideoCardProps {
  video: Video;
  priority?: boolean;
}

const VideoCardComponent: React.FC<VideoCardProps> = ({ video, priority = false }) => {
  const {
    playVideoById,
    watchLaterIds,
    toggleWatchLater,
    likedVideoIds,
    toggleLikeVideo,
    setShareModalVideo,
    setPlaylistModalVideo,
    openChannel,
    watchProgressMap,
    personalization,
    queueVideoIds,
    addToQueue,
    playNextInQueue,
  } = useApp();
  const { t } = useLanguage();
  const { blockChannel } = useContentFilter();

  const { title: displayTitle, thumbnailUrl: displayThumbnail } = useDeArrow(video);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const isWatchLater = watchLaterIds.includes(video.id);
  const isLiked = likedVideoIds.includes(video.id);
  const isQueued = queueVideoIds.includes(video.id);
  const isCompact = personalization.density === 'compact';
  const watchProgress = watchProgressMap[video.id];
  const progressPct =
    watchProgress && watchProgress.duration > 0 && watchProgress.currentTime > 3
      ? Math.min(100, Math.max(3, (watchProgress.currentTime / watchProgress.duration) * 100))
      : 0;

  const isLive = Boolean(
    video.isLive ||
    video.duration?.toUpperCase() === 'LIVE' ||
    (typeof video.title === 'string' &&
      (/\b(LIVE\s+STREAMING|SIARAN\s+LANGSUNG|24\s*JAM\s+NONSTOP)\b/i.test(video.title) ||
       (/(?:^|\s|🔴)LIVE\b/i.test(video.title) &&
        (video.duration === '10:00' ||
         video.duration === '0:00' ||
         !video.duration ||
         video.uploadedAt?.toLowerCase().includes('baru saja') ||
         video.uploadedAt?.toLowerCase().includes('sekarang') ||
         video.uploadedAt?.toLowerCase().includes('live')) &&
        !video.uploadedAt?.toLowerCase().includes('yang lalu')
       ))
    )
  );

  const [liveElapsedText, setLiveElapsedText] = useState<string>('');

  useEffect(() => {
    if (!isLive) return;

    const startTime = getLiveStartTime(video.id, video.uploadedAt);
    const update = () => {
      const elapsed = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
      setLiveElapsedText(formatLiveElapsedTime(elapsed));
    };

    const initTimer = setTimeout(update, 0);
    // Tick every 10s once stream elapsed exceeds 60s to avoid unnecessary 1/sec card re-renders
    const initialElapsed = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
    const interval = setInterval(update, initialElapsed >= 60 ? 10000 : 1000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [isLive, video.id, video.uploadedAt]);

  const formatViews = (views: number): string => {
    return formatCompactViews(views);
  };

  return (
    <div
      id={`video-card-${video.id}`}
      className="cv-card flex flex-col group cursor-pointer transition-transform duration-200 ease-out active:scale-[0.985]"
    >
      {/* Thumbnail Box */}
      <div
        className={`relative w-full aspect-video rounded-[var(--radius-card)] overflow-hidden bg-gray-200 dark:bg-gray-900 ${
          isCompact ? 'mb-2' : 'mb-3'
        } border border-[var(--border-default)] group-hover:shadow-md transition-shadow duration-200`}
        onClick={() => playVideoById(video.id, video)}
      >
        <SmoothThumbnail
          src={displayThumbnail || video.thumbnailUrl}
          fallbackSrc={video.thumbnailUrl}
          alt={displayTitle || video.title}
          youtubeId={video.youtubeId}
          priority={priority}
          className="will-change-transform group-hover:scale-104 transition-transform duration-300 ease-out"
        />

        {/* Play Overlay icon on hover */}
        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
          <div className="w-12 h-12 rounded-full bg-black/60 backdrop-blur-xs text-white flex items-center justify-center shadow-lg">
            <Play className="w-5 h-5 ml-0.5 fill-white" />
          </div>
        </div>

        {/* Single Live Badge di pojok kiri atas */}
        {isLive ? (
          <div className="absolute top-2 left-2 px-2 py-0.5 bg-red-600 text-white text-[10px] font-extrabold uppercase rounded-md tracking-wider flex items-center gap-1 shadow-md animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
            <span>LIVE</span>
          </div>
        ) : video.category === 'Live Replay' || video.tags?.includes('Replay') ? (
          <div className="absolute top-2 left-2 px-1.5 py-0.5 bg-red-700/90 backdrop-blur-xs text-white text-[10px] font-bold rounded-md tracking-wide shadow-md flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-red-300" />
            <span>REPLAY LIVE</span>
          </div>
        ) : null}

        {/* Duration Badge (hanya saat BUKAN live; jika live badge satu saja di pojok kiri atas) */}
        {!isLive && video.duration && (
          <div className="absolute bottom-2 right-2 px-1.5 py-0.5 bg-black/80 backdrop-blur-xs text-white text-[11px] font-semibold rounded-md tracking-tight">
            {video.duration}
          </div>
        )}

        {/* Watch Progress Bar if partially watched */}
        {progressPct > 0 && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-black/50 z-10 pointer-events-none">
            <div
              className="h-full"
              style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent)' }}
            />
          </div>
        )}

        {/* Quick action buttons on top right of thumbnail */}
        <div className="absolute top-2 right-2 flex flex-col gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            id={`card-watch-later-${video.id}`}
            onClick={(e) => {
              e.stopPropagation();
              toggleWatchLater(video.id, video);
            }}
            title={isWatchLater ? 'Remove from Watch Later' : 'Watch Later'}
            className={`p-1.5 rounded-md backdrop-blur-md transition-colors cursor-pointer ${
              isWatchLater
                ? 'bg-blue-600 text-white'
                : 'bg-black/70 hover:bg-black text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
          </button>

          <button
            id={`card-add-playlist-${video.id}`}
            onClick={(e) => {
              e.stopPropagation();
              setPlaylistModalVideo(video);
            }}
            title="Save to Playlist"
            className="p-1.5 rounded-md bg-black/70 hover:bg-black text-white backdrop-blur-md transition-colors cursor-pointer"
          >
            <ListPlus className="w-3.5 h-3.5" />
          </button>

          <button
            id={`card-share-${video.id}`}
            onClick={(e) => {
              e.stopPropagation();
              setShareModalVideo(video);
            }}
            title="Share"
            className="p-1.5 rounded-md bg-black/70 hover:bg-black text-white backdrop-blur-md transition-colors cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Video Details */}
      <div className="flex gap-3 items-start px-0.5">
        {/* Channel Avatar */}
        <div
          className="shrink-0 pt-0.5 cursor-pointer"
          onClick={(e) => {
            e.stopPropagation();
            openChannel(video.channelTitle, video.channelAvatar, video.channelId, video.channelHandle);
          }}
          title={`Go to ${video.channelTitle}'s channel`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={video.channelAvatar}
            alt={video.channelTitle}
            className="w-9 h-9 rounded-full object-cover border border-gray-200 dark:border-[#333] hover:opacity-80 transition-opacity"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(video.channelTitle || 'YT')}&backgroundColor=e11d48,2563eb,d97706`;
            }}
          />
        </div>

        {/* Title & Metadata */}
        <div className="min-w-0 flex-1">
          <h3
            className="text-sm font-semibold text-gray-900 dark:text-gray-100 line-clamp-2 leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors cursor-pointer"
            title={displayTitle || video.title}
            onClick={() => playVideoById(video.id, video)}
          >
            {displayTitle || video.title}
          </h3>

          <div
            className="mt-1 flex items-center gap-1 text-xs text-gray-600 dark:text-gray-400 cursor-pointer group/chan w-fit"
            onClick={(e) => {
              e.stopPropagation();
              openChannel(video.channelTitle, video.channelAvatar, video.channelId, video.channelHandle);
            }}
          >
            <span className="hover:text-gray-900 dark:hover:text-white group-hover/chan:underline transition-colors font-medium">
              {video.channelTitle}
            </span>
            {video.verified && (
              <CheckCircle2 className="w-3.5 h-3.5 text-gray-500 fill-gray-400/20 shrink-0" />
            )}
          </div>

          <div
            className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 mt-0.5 cursor-pointer flex-wrap"
            onClick={() => playVideoById(video.id, video)}
          >
            <span>{formatViews(video.views)} views</span>
            <span>•</span>
            <span className={isLive ? 'text-red-600 dark:text-red-400 font-medium' : ''}>
              {isLive ? (liveElapsedText || 'Baru saja') : video.uploadedAt}
            </span>
          </div>
        </div>

        {/* Action Menu button */}
        <div className="relative shrink-0">
          <button
            id={`card-menu-btn-${video.id}`}
            onClick={(e) => {
              e.stopPropagation();
              setIsMenuOpen(!isMenuOpen);
            }}
            className="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 rounded-full hover:bg-gray-100 dark:hover:bg-[#252525] opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {isMenuOpen && (
            <div
              className="absolute right-0 top-6 w-44 bg-[var(--bg-main)] rounded-[var(--radius-card)] shadow-xl border border-[var(--border-default)] py-1 z-30 animate-in fade-in zoom-in-95 duration-150"
              onMouseLeave={() => setIsMenuOpen(false)}
            >
              <button
                id={`menu-watch-later-${video.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleWatchLater(video.id, video);
                  setIsMenuOpen(false);
                }}
                className="w-full px-3 py-2 text-left text-xs text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-[#303030] flex items-center gap-2.5"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{isWatchLater ? 'Remove Watch Later' : 'Save to Watch Later'}</span>
              </button>

              <button
                id={`menu-like-${video.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleLikeVideo(video.id, video);
                  setIsMenuOpen(false);
                }}
                className="w-full px-3 py-2 text-left text-xs text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-[#303030] flex items-center gap-2.5"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{isLiked ? 'Unlike Video' : 'Like Video'}</span>
              </button>

              <button
                id={`menu-queue-${video.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  addToQueue(video);
                  setIsMenuOpen(false);
                }}
                className="w-full px-3 py-2 text-left text-xs text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-[#303030] flex items-center gap-2.5 cursor-pointer"
              >
                {isQueued ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <ListEnd className="w-3.5 h-3.5" />}
                <span>{isQueued ? 'In Playback Queue' : 'Add to Queue'}</span>
              </button>

              <button
                id={`menu-play-next-${video.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  playNextInQueue(video);
                  setIsMenuOpen(false);
                }}
                className="w-full px-3 py-2 text-left text-xs text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-[#303030] flex items-center gap-2.5 cursor-pointer"
              >
                <ListStart className="w-3.5 h-3.5" />
                <span>Play Next</span>
              </button>

              <button
                id={`menu-playlist-${video.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setPlaylistModalVideo(video);
                  setIsMenuOpen(false);
                }}
                className="w-full px-3 py-2 text-left text-xs text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-[#303030] flex items-center gap-2.5 cursor-pointer"
              >
                <ListPlus className="w-3.5 h-3.5" />
                <span>Add to Playlist</span>
              </button>

              <button
                id={`menu-share-${video.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setShareModalVideo(video);
                  setIsMenuOpen(false);
                }}
                className="w-full px-3 py-2 text-left text-xs text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-[#303030] flex items-center gap-2.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share Video</span>
              </button>

              <button
                id={`menu-mute-channel-${video.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  blockChannel(video.channelTitle || video.channelId);
                  setIsMenuOpen(false);
                }}
                className="w-full px-3 py-2 text-left text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2.5 border-t border-[var(--border-default)] mt-1 pt-2 cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>{t('filter.muteChannel')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const VideoCard = React.memo(VideoCardComponent);
