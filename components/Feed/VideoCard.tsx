'use client';

import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Clock,
  Share2,
  MoreVertical,
  Play,
  ListPlus,
  Heart,
  EyeOff,
} from 'lucide-react';
import { Video } from '@/types';
import { useApp } from '@/context/AppContext';
import { useDeArrow } from '@/hooks/useDeArrow';
import { formatCompactViews } from '@/lib/youtube-views';
import { SmoothThumbnail } from './SmoothThumbnail';
import { ChannelAvatar, DropdownMenu, useToast } from '@/components/common';

const liveStartTimeCache = new Map<string, number>();

function parseLiveStartTime(uploadedAt: string | undefined, videoId: string): number {
  const now = Date.now();
  if (!uploadedAt) return now - 35000;
  const lower = uploadedAt.toLowerCase();

  const secMatch = lower.match(/(\d+)\s*(detik|seconds?|secs?)/);
  if (secMatch) return now - parseInt(secMatch[1], 10) * 1000;
  const minMatch = lower.match(/(\d+)\s*(menit|minutes?|mins?)/);
  if (minMatch) return now - parseInt(minMatch[1], 10) * 60 * 1000;
  const hrMatch = lower.match(/(\d+)\s*(jam|hours?|hrs?)/);
  if (hrMatch) return now - parseInt(hrMatch[1], 10) * 3600 * 1000;
  const dayMatch = lower.match(/(\d+)\s*(hari|days?)/);
  if (dayMatch) return now - parseInt(dayMatch[1], 10) * 86400 * 1000;

  let hash = 0;
  for (let i = 0; i < videoId.length; i++) {
    hash = (hash << 5) - hash + videoId.charCodeAt(i);
    hash |= 0;
  }
  return now - (15 + Math.abs(hash % 35)) * 1000;
}

function getLiveStartTime(videoId: string, uploadedAt?: string): number {
  if (liveStartTimeCache.has(videoId)) return liveStartTimeCache.get(videoId)!;
  const calculated = parseLiveStartTime(uploadedAt, videoId);
  liveStartTimeCache.set(videoId, calculated);
  return calculated;
}

function formatLiveElapsedTime(elapsedSeconds: number): string {
  if (elapsedSeconds < 60) return `Live ${Math.max(1, elapsedSeconds)}s`;
  const minutes = Math.floor(elapsedSeconds / 60);
  if (minutes < 60) return `Live ${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return `Live ${hours}h ${minutes % 60}m`;
}

interface VideoCardProps {
  video: Video;
}

export const VideoCard: React.FC<VideoCardProps> = ({ video }) => {
  const {
    playVideoById,
    watchLaterIds,
    toggleWatchLater,
    likedVideoIds,
    toggleLikeVideo,
    setShareModalVideo,
    setPlaylistModalVideo,
    hideVideo,
    openChannel,
    appSettings,
  } = useApp();

  const { showToast } = useToast();
  const { title: displayTitle, thumbnailUrl: displayThumbnail } = useDeArrow(video);

  const isWatchLater = watchLaterIds.includes(video.id);
  const isLiked = likedVideoIds.includes(video.id);
  const isCompact =
    appSettings.appearance.density === 'compact' ||
    appSettings.interface.thumbnailPreference === 'compact';

  const isLive = Boolean(
    video.isLive ||
      video.duration?.toUpperCase() === 'LIVE' ||
      (typeof video.title === 'string' &&
        (/\b(LIVE\s+STREAMING|SIARAN\s+LANGSUNG|24\s*JAM\s+NONSTOP)\b/i.test(video.title) ||
          (/(?:^|\s|🔴)LIVE\b/i.test(video.title) &&
            (video.duration === '10:00' || video.duration === '0:00' || !video.duration) &&
            !video.uploadedAt?.toLowerCase().includes('ago') &&
            !video.uploadedAt?.toLowerCase().includes('yang lalu'))))
  );

  const [liveElapsedText, setLiveElapsedText] = useState<string>(() => {
    if (!isLive) return '';
    const startTime = getLiveStartTime(video.id, video.uploadedAt);
    return formatLiveElapsedTime(Math.max(0, Math.floor((Date.now() - startTime) / 1000)));
  });

  useEffect(() => {
    if (!isLive) return;
    const startTime = getLiveStartTime(video.id, video.uploadedAt);
    const interval = setInterval(() => {
      setLiveElapsedText(formatLiveElapsedTime(Math.max(0, Math.floor((Date.now() - startTime) / 1000))));
    }, 5000);
    return () => clearInterval(interval);
  }, [isLive, video.id, video.uploadedAt]);

  const titleText = displayTitle || video.title;
  const hasViews = typeof video.views === 'number' && video.views > 0;
  const hasDate = Boolean(video.uploadedAt && video.uploadedAt.trim().length > 0);

  return (
    <article
      id={`video-card-${video.id}`}
      className="flex flex-col group min-w-0"
    >
      {/* Thumbnail button */}
      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-[var(--bg-secondary)] mb-2.5 border border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => playVideoById(video.id, video)}
          aria-label={`Play ${titleText}`}
          className="block w-full h-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
        >
          <SmoothThumbnail
            src={displayThumbnail || video.thumbnailUrl}
            fallbackSrc={video.thumbnailUrl}
            alt={titleText}
            youtubeId={video.youtubeId}
            className="group-hover:scale-[1.03] transition-transform duration-300"
          />

          <div className="absolute inset-0 bg-black/15 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity pointer-events-none">
            <div className="w-11 h-11 rounded-full bg-black/70 text-white flex items-center justify-center shadow-lg">
              <Play className="w-5 h-5 ml-0.5 fill-white" />
            </div>
          </div>
        </button>

        {isLive ? (
          <div className="absolute top-2 left-2 px-2 py-0.5 bg-[var(--accent)] text-white text-[10px] font-bold uppercase rounded-md tracking-wider flex items-center gap-1 pointer-events-none">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
            <span>LIVE</span>
          </div>
        ) : video.category === 'Live Replay' || video.tags?.includes('Replay') ? (
          <div className="absolute top-2 left-2 px-1.5 py-0.5 bg-red-700/90 text-white text-[10px] font-bold rounded-md tracking-wide pointer-events-none">
            REPLAY
          </div>
        ) : null}

        {!isLive && video.duration && (
          <div className="absolute bottom-2 right-2 px-1.5 py-0.5 bg-black/80 text-white text-[11px] font-semibold rounded-md tracking-tight pointer-events-none">
            {video.duration}
          </div>
        )}

        {/* Quick hover actions */}
        <div className="absolute top-2 right-2 flex flex-col gap-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <button
            id={`card-watch-later-${video.id}`}
            type="button"
            onClick={() => {
              toggleWatchLater(video.id, video);
              showToast(isWatchLater ? 'Removed from Watch Later' : 'Saved to Watch Later', 'info');
            }}
            aria-label={isWatchLater ? 'Remove from Watch Later' : 'Save to Watch Later'}
            title={isWatchLater ? 'Remove from Watch Later' : 'Watch Later'}
            className={`p-1.5 rounded-lg backdrop-blur-sm transition-colors cursor-pointer ${
              isWatchLater ? 'bg-[var(--accent)] text-white' : 'bg-black/75 hover:bg-black text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
          </button>

          <button
            id={`card-playlist-${video.id}`}
            type="button"
            onClick={() => setPlaylistModalVideo(video)}
            aria-label="Add to playlist"
            title="Add to playlist"
            className="p-1.5 rounded-lg bg-black/75 hover:bg-black text-white backdrop-blur-sm transition-colors cursor-pointer"
          >
            <ListPlus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Metadata Row */}
      <div className={`flex items-start px-0.5 ${isCompact ? 'gap-2.5' : 'gap-3'}`}>
        <button
          type="button"
          onClick={() => openChannel(video.channelTitle, video.channelAvatar, video.channelId)}
          aria-label={`Open channel ${video.channelTitle}`}
          className="shrink-0 pt-0.5 cursor-pointer rounded-full"
        >
          <ChannelAvatar
            src={video.channelAvatar}
            name={video.channelTitle}
            size={isCompact ? 'sm' : 'md'}
          />
        </button>

        <div className="min-w-0 flex-1">
          <h3 className="leading-snug">
            <button
              type="button"
              onClick={() => playVideoById(video.id, video)}
              title={titleText}
              className={`text-left font-semibold text-[var(--text-primary)] hover:text-blue-600 dark:hover:text-blue-400 line-clamp-2 transition-colors cursor-pointer w-full ${
                isCompact ? 'text-xs sm:text-[13px]' : 'text-sm'
              }`}
            >
              {titleText}
            </button>
          </h3>

          <button
            type="button"
            onClick={() => openChannel(video.channelTitle, video.channelAvatar, video.channelId)}
            className="mt-1 flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer max-w-full"
          >
            <span className="truncate font-medium">{video.channelTitle}</span>
            {video.verified && <CheckCircle2 className="w-3.5 h-3.5 opacity-70 shrink-0" />}
          </button>

          {(hasViews || hasDate || isLive) && (
            <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] mt-0.5 flex-wrap">
              {hasViews && <span>{formatCompactViews(video.views)} views</span>}
              {hasViews && (hasDate || isLive) && <span aria-hidden="true">&bull;</span>}
              {(isLive || hasDate) && (
                <span className={isLive ? 'text-[var(--accent)] font-medium' : ''}>
                  {isLive ? liveElapsedText || 'Live' : video.uploadedAt}
                </span>
              )}
            </div>
          )}
        </div>

        <DropdownMenu
          align="right"
          trigger={
            <button
              id={`card-menu-btn-${video.id}`}
              type="button"
              aria-label={`More actions for ${titleText}`}
              className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-full hover:bg-[var(--bg-hover)] sm:opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          }
          items={[
            {
              id: `menu-watch-later-${video.id}`,
              label: isWatchLater ? 'Remove from Watch Later' : 'Save to Watch Later',
              icon: <Clock className="w-4 h-4" />,
              onClick: () => {
                toggleWatchLater(video.id, video);
                showToast(isWatchLater ? 'Removed from Watch Later' : 'Saved to Watch Later', 'info');
              },
            },
            {
              id: `menu-playlist-${video.id}`,
              label: 'Save to Playlist',
              icon: <ListPlus className="w-4 h-4" />,
              onClick: () => setPlaylistModalVideo(video),
            },
            {
              id: `menu-like-${video.id}`,
              label: isLiked ? 'Remove from Favorites' : 'Add to Favorites',
              icon: <Heart className="w-4 h-4" />,
              onClick: () => {
                toggleLikeVideo(video.id, video);
                showToast(isLiked ? 'Removed from Favorites' : 'Added to Favorites', 'info');
              },
            },
            {
              id: `menu-share-${video.id}`,
              label: 'Share Video',
              icon: <Share2 className="w-4 h-4" />,
              onClick: () => setShareModalVideo(video),
            },
            {
              id: `menu-hide-${video.id}`,
              label: 'Hide from feed',
              icon: <EyeOff className="w-4 h-4" />,
              onClick: () => {
                hideVideo(video.id);
                showToast('Video hidden from feed', 'info');
              },
            },
          ]}
        />
      </div>
    </article>
  );
};
