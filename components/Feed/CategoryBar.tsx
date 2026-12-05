'use client';

import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { CATEGORIES } from '@/data/videos';
import { CategoryChip, IconButton } from '@/components/common';

export const CategoryBar: React.FC = () => {
  const { selectedCategory, setSelectedCategory, setSearchQuery, setActiveVideo, fetchTrendingVideos } = useApp();
  const scrollRef = useRef<HTMLDivElement>(null);

  const handleScroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = direction === 'left' ? -250 : 250;
      scrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleSelectCategory = (category: string) => {
    setSelectedCategory(category);
    setSearchQuery('');
    setActiveVideo(null);
    if (category !== selectedCategory) {
      fetchTrendingVideos(false, category);
    }
  };

  return (
    <div
      role="region"
      aria-label="Category filters"
      className="relative flex items-center bg-[var(--bg-main)]/95 backdrop-blur-sm py-2 px-3 sm:px-4 sticky top-0 z-20 border-b border-[var(--border-subtle)]"
    >
      <IconButton
        id="category-scroll-left-btn"
        label="Scroll categories left"
        size="sm"
        variant="filled"
        onClick={() => handleScroll('left')}
        className="hidden sm:inline-flex mr-2 shrink-0"
      >
        <ChevronLeft className="w-4 h-4" />
      </IconButton>

      <div
        ref={scrollRef}
        className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 scroll-smooth flex-1 min-w-0"
      >
        {CATEGORIES.map((category, idx) => (
          <CategoryChip
            key={`cat-${category}-${idx}`}
            id={`category-chip-${category.replace(/\s+/g, '-').toLowerCase()}`}
            label={category}
            active={selectedCategory === category}
            onClick={() => handleSelectCategory(category)}
          />
        ))}
      </div>

      <IconButton
        id="category-scroll-right-btn"
        label="Scroll categories right"
        size="sm"
        variant="filled"
        onClick={() => handleScroll('right')}
        className="hidden sm:inline-flex ml-2 shrink-0"
      >
        <ChevronRight className="w-4 h-4" />
      </IconButton>
    </div>
  );
};
