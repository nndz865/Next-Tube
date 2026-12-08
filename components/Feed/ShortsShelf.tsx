'use client';

import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Video } from '@/types';
import { ShortsIcon } from '@/components/Icons/ShortsIcon';
import { formatCompactViews } from '@/lib/youtube-views';
import { SmoothThumbnail } from './SmoothThumbnail';
import { Button, IconButton } from '@/components/common';

interface ShortsShelfProps {
  shorts: Video[];
}

export const ShortsShelf: React.FC<ShortsShelfProps> = React.memo(({ shorts }) => {
  const { openShortVideo, fetchShorts } = useApp();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const checkScrollButtons = () => {
    if (scrollContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollContainerRef.current;
      setCanScrollLeft(scrollLeft > 15);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 15);
    }
  };

  const handleScroll = (direction: 'left' | 'right') => {
    if (scrollContainerRef.current) {
      const scrollAmount = direction === 'left' ? -380 : 380;
      scrollContainerRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
      setTimeout(checkScrollButtons, 350);
    }
  };

  const handleRefresh = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsRefreshing(true);
    try {
      await fetchShorts(undefined, false);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleOpenShort = (short: Video) => {
    openShortVideo(short);
  };

  if (!shorts || shorts.length === 0) return null;

  const displayShorts = shorts.slice(0, 15);

  return (
    <section
      id="home-shorts-shelf-container"
      aria-label="Shorts shelf"
      className="w-full my-2 py-4 border-y border-[var(--border-default)]"
    >
      <div className="flex items-center justify-between mb-3 px-0.5">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-[#FF0033]/10 text-[#FF0033]">
            <ShortsIcon className="w-4.5 h-4.5" isActive={true} />
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] tracking-tight">
            Shorts
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            id="refresh-home-shorts-btn"
            variant="ghost"
            size="xs"
            onClick={handleRefresh}
            disabled={isRefreshing}
            title="Refresh Shorts"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#FF0033] ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </Button>

          <IconButton
            id="scroll-shorts-left-btn"
            label="Scroll Shorts left"
            size="sm"
            variant="filled"
            disabled={!canScrollLeft}
            onClick={() => handleScroll('left')}
          >
            <ChevronLeft className="w-4 h-4" />
          </IconButton>

          <IconButton
            id="scroll-shorts-right-btn"
            label="Scroll Shorts right"
            size="sm"
            variant="filled"
            disabled={!canScrollRight}
            onClick={() => handleScroll('right')}
          >
            <ChevronRight className="w-4 h-4" />
          </IconButton>
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        onScroll={checkScrollButtons}
        className="flex gap-3 overflow-x-auto overscroll-x-contain pb-2 pt-1 no-scrollbar snap-x snap-mandatory scroll-smooth"
      >
        {displayShorts.map((short, index) => {
          const hasViews = typeof short.views === 'number' && short.views > 0;
          return (
            <button
              key={short.id || `short-${index}`}
              id={`home-short-item-${short.id || index}`}
              type="button"
              onClick={() => handleOpenShort(short)}
              className="group relative shrink-0 w-[148px] sm:w-[172px] md:w-[190px] lg:w-[205px] aspect-[9/16] rounded-xl overflow-hidden cursor-pointer snap-start bg-neutral-900 border border-[var(--border-subtle)] text-left select-none active:scale-[0.98] transition-transform duration-150"
            >
              <SmoothThumbnail
                src={short.thumbnailUrl}
                alt={short.title}
                aspectRatioClass="aspect-[9/16]"
                youtubeId={short.youtubeId}
                className="transition-transform duration-300 group-hover:scale-105"
              />

              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/30 pointer-events-none" />

              <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center z-10 pointer-events-none">
                <span className="px-2 py-0.5 rounded-full bg-black/65 text-[10px] font-medium text-white truncate max-w-[130px]">
                  {short.channelTitle || 'Creator'}
                </span>
              </div>

              <div className="absolute bottom-0 left-0 right-0 p-3 z-10 flex flex-col justify-end text-white pointer-events-none">
                <h3 className="text-xs sm:text-sm font-semibold leading-snug line-clamp-2 text-white mb-1">
                  {short.title}
                </h3>
                {hasViews && (
                  <p className="text-[11px] font-medium text-neutral-300">
                    {formatCompactViews(short.views)} views
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
});

ShortsShelf.displayName = 'ShortsShelf';
