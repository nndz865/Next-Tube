'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  ThumbsUp,
  ThumbsDown,
  Share2,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ListPlus,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { CommentSection } from './CommentSection';
import { YouTubePlayer } from './YouTubePlayer';
import { Video } from '@/types';
import { useDeArrow } from '@/hooks/useDeArrow';
import { formatCompactViews, formatExactViews } from '@/lib/youtube-views';
import { ChannelAvatar, Button, useToast } from '@/components/common';
import { sanitizeExternalUrl } from '@/lib/validation/importExport';

const RelatedVideoRow: React.FC<{
  video: Video;
  onPlay: (video: Video) => void;
  onOpenChannel: (channelTitle: string, channelAvatar: string, channelId: string) => void;
}> = ({ video, onPlay, onOpenChannel }) => {
  const { title: displayTitle, thumbnailUrl: displayThumbnail } = useDeArrow(video);
  const titleText = displayTitle || video.title;
  const hasViews = typeof video.views === 'number' && video.views > 0;

  return (
    <article
      id={`related-video-${video.id}`}
      className="flex gap-3 group p-1.5 rounded-xl hover:bg-[var(--bg-hover)] transition-colors"
    >
      <button
        type="button"
        onClick={() => onPlay(video)}
        aria-label={`Play ${titleText}`}
        className="relative w-40 aspect-video rounded-lg overflow-hidden bg-black shrink-0 cursor-pointer"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={displayThumbnail || video.thumbnailUrl}
          alt={titleText}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={(e) => {
            const target = e.currentTarget;
            if (target.src !== video.thumbnailUrl && video.thumbnailUrl) {
              target.src = video.thumbnailUrl;
            } else if (video.youtubeId && !target.src.includes('hqdefault')) {
              target.src = `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`;
            }
          }}
        />
        {video.isLive || video.duration?.toUpperCase() === 'LIVE' ? (
          <div className="absolute top-1 left-1 px-1.5 py-0.5 bg-[#FF0033] text-white text-[9px] font-bold rounded-xs uppercase">
            LIVE
          </div>
        ) : video.duration ? (
          <div className="absolute bottom-1 right-1 px-1 py-0.5 bg-black/80 text-white text-[10px] font-semibold rounded-sm">
            {video.duration}
          </div>
        ) : null}
      </button>

      <div className="min-w-0 flex-1 flex flex-col justify-start">
        <h4 className="leading-tight">
          <button
            type="button"
            onClick={() => onPlay(video)}
            title={titleText}
            className="text-left text-xs sm:text-sm font-semibold text-[var(--text-primary)] line-clamp-2 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer w-full"
          >
            {titleText}
          </button>
        </h4>

        <button
          type="button"
          onClick={() => onOpenChannel(video.channelTitle, video.channelAvatar, video.channelId)}
          className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] mt-1 cursor-pointer w-fit max-w-full"
        >
          <span className="truncate hover:underline">{video.channelTitle}</span>
          {video.verified && <CheckCircle2 className="w-3 h-3 shrink-0 opacity-70" />}
        </button>

        {(hasViews || video.uploadedAt) && (
          <span className="text-[11px] text-[var(--text-secondary)] mt-0.5">
            {hasViews ? `${formatCompactViews(video.views)} views` : ''}
            {hasViews && video.uploadedAt ? ' • ' : ''}
            {video.uploadedAt || ''}
          </span>
        )}
      </div>
    </article>
  );
};

const formatSubscriberCount = (subText: string | undefined): string => {
  if (!subText || subText === 'Subscribers') return 'Subscribers unavailable';
  const clean = subText.trim();
  if (/(?:subscribers?|pelanggan|pengikut|abonnés|suscriptores)$/i.test(clean)) return clean;
  return `${clean} subscribers`;
};

const renderDescriptionText = (text: string) => {
  if (!text) return 'No description available.';
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);
  return parts.map((part, index) => {
    if (part.match(urlRegex)) {
      const safeUrl = sanitizeExternalUrl(part);
      if (safeUrl) {
        return (
          <a
            key={index}
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="text-blue-600 dark:text-blue-400 hover:underline break-all font-medium"
          >
            {part}
          </a>
        );
      }
    }
    return part;
  });
};

export const WatchPage: React.FC = () => {
  const {
    activeVideo,
    videos,
    playVideoById,
    subscribedChannelIds,
    toggleSubscribe,
    likedVideoIds,
    dislikedVideoIds,
    toggleLikeVideo,
    toggleDislikeVideo,
    watchLaterIds,
    toggleWatchLater,
    setShareModalVideo,
    setPlaylistModalVideo,
    sponsorBlockSettings,
    openChannel,
    minimizeWatchToPopUp,
    isTheaterMode,
    appSettings,
    updatePlaybackSettings,
  } = useApp();

  const { showToast } = useToast();
  const { title: watchVideoTitle } = useDeArrow(activeVideo);
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const [dynamicRelated, setDynamicRelated] = useState<Video[]>([]);
  const [isLoadingRelated, setIsLoadingRelated] = useState(false);
  const [liveDetails, setLiveDetails] = useState<Partial<Video> | null>(null);

  const isAutoplay = appSettings.playback.autoplayNext;
  const activeVideoId = activeVideo?.id;
  const activeYoutubeId = activeVideo?.youtubeId;
  const activeChannelId = activeVideo?.channelId;
  const activeChannelTitle = activeVideo?.channelTitle;
  const activeVideoTitle = activeVideo?.title;

  useEffect(() => {
    if (!activeVideoId) return;
    let isSubscribed = true;
    setLiveDetails(null);
    setIsDescExpanded(false);

    const rawYtId = activeYoutubeId || (activeVideoId.startsWith('yt-') ? activeVideoId.replace(/^yt-/, '') : '');
    if (!rawYtId) return;

    fetch(`/api/youtube/details?videoId=${encodeURIComponent(rawYtId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isSubscribed && data?.video) {
          setLiveDetails(data.video);
        }
      })
      .catch(() => {});

    return () => {
      isSubscribed = false;
    };
  }, [activeVideoId, activeYoutubeId]);

  useEffect(() => {
    if (!activeVideoId) return;
    let isSubscribed = true;
    const query = activeChannelTitle || activeChannelId || '';
    if (query) {
      fetch(`/api/youtube/channel?q=${encodeURIComponent(query)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (isSubscribed && data?.channel) {
            setLiveDetails((prev) => ({
              ...prev,
              subscriberCount: data.channel.subscribers || prev?.subscriberCount,
              channelAvatar: data.channel.avatar || prev?.channelAvatar,
            }));
          }
        })
        .catch(() => {});
    }
    return () => {
      isSubscribed = false;
    };
  }, [activeVideoId, activeChannelId, activeChannelTitle]);

  const localRelevantVideos = useMemo(() => {
    if (!activeVideo) return [];
    const pool = videos.filter((v) => v.id !== activeVideo.id);
    const activeKeywords = (activeVideo.title + ' ' + (activeVideo.tags || []).join(' '))
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3);

    return pool
      .map((v) => {
        let score = 0;
        if (v.channelTitle && v.channelTitle === activeVideo.channelTitle) score += 60;
        if (v.category && activeVideo.category && v.category === activeVideo.category) score += 30;
        const targetText = (v.title + ' ' + (v.tags || []).join(' ')).toLowerCase();
        for (const kw of activeKeywords) {
          if (targetText.includes(kw)) score += 15;
        }
        return { video: v, score };
      })
      .sort((a, b) => b.score - a.score)
      .map((item) => item.video);
  }, [activeVideo, videos]);

  useEffect(() => {
    if (!activeVideoId) return;
    let isSubscribed = true;
    setIsLoadingRelated(true);

    const rawYtId = activeYoutubeId || (activeVideoId.startsWith('yt-') ? activeVideoId.replace(/^yt-/, '') : '');
    fetch(
      `/api/youtube/related?videoId=${encodeURIComponent(rawYtId)}&title=${encodeURIComponent(
        activeVideoTitle || ''
      )}&channel=${encodeURIComponent(activeChannelTitle || '')}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (isSubscribed && data && Array.isArray(data.results) && data.results.length > 0) {
          setDynamicRelated(data.results);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (isSubscribed) setIsLoadingRelated(false);
      });

    return () => {
      isSubscribed = false;
    };
  }, [activeVideoId, activeYoutubeId, activeVideoTitle, activeChannelTitle]);

  if (!activeVideo) return null;

  const isSubscribed = subscribedChannelIds.includes(activeVideo.channelId);
  const isLiked = likedVideoIds.includes(activeVideo.id);
  const isDisliked = dislikedVideoIds.includes(activeVideo.id);
  const isSaved = watchLaterIds.includes(activeVideo.id);

  const isPlaceholderAvatar = (url?: string) => !url || url.includes('picsum.photos') || url.includes('dicebear.com');
  const isPlaceholderSubs = (sub?: string) =>
    !sub || sub === '100K+' || sub === '500K+' || sub === 'Subscribers' || sub === '100K';

  const displayViews = liveDetails?.views && liveDetails.views > 0 ? liveDetails.views : activeVideo.views;
  const displayLikes = liveDetails?.likes && liveDetails.likes > 0 ? liveDetails.likes : activeVideo.likes;

  const displaySubsRaw =
    liveDetails?.subscriberCount && !isPlaceholderSubs(liveDetails.subscriberCount)
      ? liveDetails.subscriberCount
      : !isPlaceholderSubs(activeVideo.subscriberCount)
      ? activeVideo.subscriberCount
      : liveDetails?.subscriberCount || '';

  const displaySubs = formatSubscriberCount(displaySubsRaw);
  const displayUploadedAt =
    liveDetails?.uploadedAt && liveDetails.uploadedAt !== 'Recently'
      ? liveDetails.uploadedAt
      : activeVideo.uploadedAt;
  const displayDescription =
    liveDetails?.description && liveDetails.description.trim().length > 0
      ? liveDetails.description
      : activeVideo.description;

  const displayAvatar =
    liveDetails?.channelAvatar && !isPlaceholderAvatar(liveDetails.channelAvatar)
      ? liveDetails.channelAvatar
      : !isPlaceholderAvatar(activeVideo.channelAvatar)
      ? activeVideo.channelAvatar
      : liveDetails?.channelAvatar || activeVideo.channelAvatar;

  const relatedVideos = dynamicRelated.length > 0 ? dynamicRelated : localRelevantVideos;

  const handleVideoEnded = () => {
    if (isAutoplay && relatedVideos.length > 0) {
      playVideoById(relatedVideos[0].id, relatedVideos[0]);
    }
  };

  const metadataAndComments = (
    <>
      <h1 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] mt-4 leading-snug">
        {watchVideoTitle || activeVideo.title}
      </h1>

      <div className="flex flex-wrap items-center justify-between gap-4 mt-3 pb-3 border-b border-[var(--border-default)]">
        {/* Channel & Subscribe */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => openChannel(activeVideo.channelTitle, displayAvatar, activeVideo.channelId)}
            className="flex items-center gap-3 text-left cursor-pointer group/chan min-w-0"
          >
            <ChannelAvatar src={displayAvatar} name={activeVideo.channelTitle} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm text-[var(--text-primary)] group-hover/chan:underline truncate">
                  {activeVideo.channelTitle}
                </span>
                {activeVideo.verified && <CheckCircle2 className="w-4 h-4 opacity-70 shrink-0" />}
              </div>
              <span className="text-xs text-[var(--text-secondary)] block truncate">{displaySubs}</span>
            </div>
          </button>

          <Button
            id="watch-subscribe-btn"
            variant={isSubscribed ? 'secondary' : 'solid'}
            size="md"
            onClick={() => {
              toggleSubscribe(activeVideo.channelId);
              showToast(
                isSubscribed
                  ? `Unsubscribed from ${activeVideo.channelTitle}`
                  : `Subscribed to ${activeVideo.channelTitle}`,
                'info'
              );
            }}
          >
            {isSubscribed ? 'Subscribed' : 'Subscribe'}
          </Button>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          <div className="flex items-center rounded-full bg-[var(--bg-chip)] border border-[var(--border-default)]">
            <button
              id="watch-like-btn"
              type="button"
              onClick={() => toggleLikeVideo(activeVideo.id, activeVideo)}
              aria-pressed={isLiked}
              aria-label="Like video"
              className={`flex items-center gap-2 px-3.5 py-2 rounded-l-full text-xs font-semibold hover:bg-[var(--bg-chip-hover)] cursor-pointer ${
                isLiked ? 'text-blue-500' : 'text-[var(--text-primary)]'
              }`}
            >
              <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
              {displayLikes > 0 && <span>{formatCompactViews(displayLikes + (isLiked ? 1 : 0))}</span>}
            </button>
            <div className="w-px h-5 bg-[var(--border-default)]" />
            <button
              id="watch-dislike-btn"
              type="button"
              onClick={() => toggleDislikeVideo(activeVideo.id)}
              aria-pressed={isDisliked}
              aria-label="Dislike video"
              className={`px-3 py-2 rounded-r-full text-xs font-semibold hover:bg-[var(--bg-chip-hover)] cursor-pointer ${
                isDisliked ? 'text-red-500' : 'text-[var(--text-primary)]'
              }`}
            >
              <ThumbsDown className={`w-4 h-4 ${isDisliked ? 'fill-current' : ''}`} />
            </button>
          </div>

          <Button id="watch-share-btn" variant="secondary" size="md" onClick={() => setShareModalVideo(activeVideo)}>
            <Share2 className="w-4 h-4" />
            <span>Share</span>
          </Button>

          <Button
            id="watch-save-btn"
            variant={isSaved ? 'primary' : 'secondary'}
            size="md"
            onClick={() => {
              toggleWatchLater(activeVideo.id, activeVideo);
              showToast(isSaved ? 'Removed from Watch Later' : 'Saved to Watch Later', 'info');
            }}
          >
            {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            <span>{isSaved ? 'Watch Later' : 'Save'}</span>
          </Button>

          <Button
            id="watch-add-playlist-btn"
            variant="secondary"
            size="md"
            onClick={() => setPlaylistModalVideo(activeVideo)}
          >
            <ListPlus className="w-4 h-4" />
            <span>Playlist</span>
          </Button>
        </div>
      </div>

      {/* Description */}
      <div
        id="watch-video-description-card"
        className="mt-4 p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-xs sm:text-sm text-[var(--text-primary)]"
      >
        <div className="flex items-center gap-2 font-bold mb-2 flex-wrap">
          {displayViews > 0 && <span>{formatExactViews(displayViews)} views</span>}
          {displayViews > 0 && displayUploadedAt && <span className="text-[var(--text-secondary)]">&bull;</span>}
          {displayUploadedAt && <span>{displayUploadedAt}</span>}
          {activeVideo.category && (
            <span className="px-2 py-0.5 bg-[var(--bg-chip)] text-[var(--text-secondary)] rounded-md text-xs font-medium">
              {activeVideo.category}
            </span>
          )}
        </div>

        <div
          className={`leading-relaxed whitespace-pre-wrap break-words text-[var(--text-primary)] ${
            isDescExpanded ? '' : 'line-clamp-3'
          }`}
        >
          {renderDescriptionText(displayDescription)}
        </div>

        <button
          id="watch-toggle-desc-btn"
          type="button"
          className="mt-3 text-xs font-bold text-[var(--text-primary)] hover:text-[#FF0033] inline-flex items-center gap-1 cursor-pointer"
          onClick={() => setIsDescExpanded((prev) => !prev)}
        >
          {isDescExpanded ? (
            <>
              <span>Show less</span>
              <ChevronUp className="w-4 h-4" />
            </>
          ) : (
            <>
              <span>Show more</span>
              <ChevronDown className="w-4 h-4" />
            </>
          )}
        </button>
      </div>

      <CommentSection videoId={activeVideo.id} commentsCount={activeVideo.commentsCount} />
    </>
  );

  const upNextSidebar = (
    <aside aria-label="Related videos" className="w-full lg:w-96 shrink-0 space-y-3">
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="text-sm font-bold text-[var(--text-primary)]">Up next</span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--text-secondary)]">Autoplay</span>
          <button
            id="watch-toggle-autoplay-btn"
            type="button"
            role="switch"
            aria-checked={isAutoplay}
            aria-label="Toggle autoplay next video"
            onClick={() => updatePlaybackSettings({ autoplayNext: !isAutoplay })}
            className={`w-9 h-5 rounded-full transition-colors relative cursor-pointer ${
              isAutoplay ? 'bg-[#FF0033]' : 'bg-neutral-400 dark:bg-[#404040]'
            }`}
          >
            <div
              className={`w-3.5 h-3.5 rounded-full bg-white transition-transform absolute top-0.75 ${
                isAutoplay ? 'right-0.75' : 'left-0.75'
              }`}
            />
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {isLoadingRelated && relatedVideos.length === 0 && (
          <div className="flex items-center justify-center py-6 gap-2 text-xs text-[var(--text-secondary)]">
            <Loader2 className="w-4 h-4 animate-spin text-[#FF0033]" />
            <span>Loading related videos...</span>
          </div>
        )}
        {relatedVideos.map((video, idx) => (
          <RelatedVideoRow
            key={`related-${video.id}-${idx}`}
            video={video}
            onPlay={(v) => playVideoById(v.id, v)}
            onOpenChannel={(title, avatar, chId) => openChannel(title, avatar, chId)}
          />
        ))}
      </div>
    </aside>
  );

  return (
    <div className="w-full max-w-[1920px] mx-auto p-3 sm:p-5 lg:px-8 space-y-4">
      <div className="flex items-center justify-between">
        <Button id="watch-minimize-to-popup-btn" variant="secondary" size="sm" onClick={minimizeWatchToPopUp}>
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Browse (Mini Player)</span>
        </Button>
      </div>

      {isTheaterMode ? (
        <div className="space-y-6">
          <YouTubePlayer
            key={activeVideo.id}
            video={activeVideo}
            settings={sponsorBlockSettings}
            onEnded={handleVideoEnded}
          />
          <div className="flex flex-col lg:flex-row gap-6">
            <div className="flex-1 min-w-0">{metadataAndComments}</div>
            {upNextSidebar}
          </div>
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row gap-6">
          <div className="flex-1 min-w-0">
            <YouTubePlayer
              key={activeVideo.id}
              video={activeVideo}
              settings={sponsorBlockSettings}
              onEnded={handleVideoEnded}
            />
            {metadataAndComments}
          </div>
          {upNextSidebar}
        </div>
      )}
    </div>
  );
};
