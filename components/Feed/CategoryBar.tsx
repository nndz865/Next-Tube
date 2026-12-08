'use client';

import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Pin,
  EyeOff,
  Eye,
  Plus,
  X,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { CATEGORIES } from '@/data/videos';

export const CategoryBar: React.FC = React.memo(() => {
  const {
    selectedCategory,
    setSelectedCategory,
    setSearchQuery,
    setActiveVideo,
    fetchTrendingVideos,
    personalization,
    updateCategoryPreferences,
    searchHistory,
    addSearchHistory,
    removeSearchHistory,
    searchQuery,
  } = useApp();

  const scrollRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  const [newCategoryInput, setNewCategoryInput] = useState('');

  const { pinned, hidden, custom } = personalization.categories;

  // Build ordered visible category list: 'All' first, then pinned, then custom, then remaining standard categories
  const visibleCategories = useMemo(() => {
    const hiddenSet = new Set(hidden.map((h) => h.toLowerCase()));
    const allBase = Array.from(new Set([...CATEGORIES, ...custom]));

    const pinnedValid = pinned.filter(
      (c) => c !== 'All' && !hiddenSet.has(c.toLowerCase()) && allBase.includes(c)
    );
    const pinnedSet = new Set(pinnedValid.map((c) => c.toLowerCase()));

    const rest = allBase.filter(
      (c) =>
        c !== 'All' &&
        !hiddenSet.has(c.toLowerCase()) &&
        !pinnedSet.has(c.toLowerCase())
    );

    return ['All', ...pinnedValid, ...rest];
  }, [pinned, hidden, custom]);

  const allConfigurableCategories = useMemo(
    () => Array.from(new Set([...CATEGORIES.filter((c) => c !== 'All'), ...custom])),
    [custom]
  );

  const updateScrollArrows = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 8);
  }, []);

  useEffect(() => {
    updateScrollArrows();
    window.addEventListener('resize', updateScrollArrows, { passive: true });
    return () => window.removeEventListener('resize', updateScrollArrows);
  }, [updateScrollArrows, visibleCategories.length]);

  useEffect(() => {
    if (!isCustomizeOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsCustomizeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isCustomizeOpen]);

  const handleScroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = direction === 'left' ? -280 : 280;
      scrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
      setTimeout(updateScrollArrows, 300);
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

  const togglePin = (cat: string) => {
    const isPinned = pinned.includes(cat);
    const nextPinned = isPinned ? pinned.filter((c) => c !== cat) : [...pinned, cat];
    const nextHidden = hidden.filter((c) => c !== cat);
    updateCategoryPreferences({ pinned: nextPinned, hidden: nextHidden });
  };

  const toggleHide = (cat: string) => {
    const isHidden = hidden.includes(cat);
    const nextHidden = isHidden ? hidden.filter((c) => c !== cat) : [...hidden, cat];
    const nextPinned = isHidden ? pinned : pinned.filter((c) => c !== cat);
    updateCategoryPreferences({ hidden: nextHidden, pinned: nextPinned });
    if (!isHidden && selectedCategory === cat) {
      setSelectedCategory('All');
    }
  };

  const handleAddCustomCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryInput.trim().slice(0, 32);
    if (!trimmed) return;
    if (allConfigurableCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setNewCategoryInput('');
      return;
    }
    updateCategoryPreferences({
      custom: [...custom, trimmed],
      pinned: [...pinned, trimmed],
    });
    setNewCategoryInput('');
  };

  const removeCustomCategory = (cat: string) => {
    updateCategoryPreferences({
      custom: custom.filter((c) => c !== cat),
      pinned: pinned.filter((c) => c !== cat),
      hidden: hidden.filter((c) => c !== cat),
    });
    if (selectedCategory === cat) setSelectedCategory('All');
  };

  const recentKeywords = useMemo(() => searchHistory.slice(0, 8), [searchHistory]);

  return (
    <div className="sticky top-14 z-20 bg-[var(--bg-main)]/95 backdrop-blur-md border-b border-[var(--border-default)] transition-colors">
      {/* Primary Category Navigation Row */}
      <div className="relative flex items-center py-2 px-3 sm:px-4">
        {/* Scroll Left Button */}
        {canScrollLeft && (
          <button
            id="category-scroll-left-btn"
            onClick={() => handleScroll('left')}
            aria-label="Scroll categories left"
            className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full bg-[var(--bg-secondary)] shadow-md hover:bg-[var(--bg-hover)] text-gray-700 dark:text-gray-200 shrink-0 mr-2 border border-[var(--border-default)] cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        {/* Categories Scroll Container */}
        <div
          ref={scrollRef}
          onScroll={updateScrollArrows}
          role="tablist"
          aria-label="Video categories"
          className="flex items-center gap-2 overflow-x-auto overscroll-x-contain no-scrollbar py-0.5 scroll-smooth flex-1"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {visibleCategories.map((category, idx) => {
            const isSelected = selectedCategory === category && !searchQuery.trim();
            const isPinned = pinned.includes(category);
            return (
              <button
                key={`cat-${category}-${idx}`}
                id={`category-chip-${category.replace(/\s+/g, '-').toLowerCase()}`}
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleSelectCategory(category)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all select-none inline-flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? 'text-white shadow-xs'
                    : 'bg-gray-100 hover:bg-gray-200 text-gray-800 dark:bg-[#272727] dark:hover:bg-[#383838] dark:text-gray-200'
                }`}
                style={isSelected ? { backgroundColor: 'var(--accent)' } : undefined}
              >
                {isPinned && (
                  <Pin className={`w-3 h-3 ${isSelected ? 'text-white/90' : 'opacity-60'}`} />
                )}
                <span>{category}</span>
              </button>
            );
          })}
        </div>

        {/* Scroll Right Button */}
        {canScrollRight && (
          <button
            id="category-scroll-right-btn"
            onClick={() => handleScroll('right')}
            aria-label="Scroll categories right"
            className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full bg-[var(--bg-secondary)] shadow-md hover:bg-[var(--bg-hover)] text-gray-700 dark:text-gray-200 shrink-0 ml-2 border border-[var(--border-default)] cursor-pointer transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}

        {/* Category Preferences Popover Trigger */}
        <div ref={popoverRef} className="relative ml-2 shrink-0">
          <button
            id="category-customize-btn"
            onClick={() => setIsCustomizeOpen((v) => !v)}
            aria-label="Customize categories"
            aria-expanded={isCustomizeOpen}
            title="Pin, hide, or add custom categories"
            className={`w-8 h-8 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
              isCustomizeOpen
                ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border-default)] bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] text-gray-600 dark:text-gray-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          {isCustomizeOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-24px)] bg-[var(--bg-main)] border border-[var(--border-default)] rounded-[var(--radius-card)] shadow-2xl p-3.5 z-50 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-[var(--border-default)]">
                <div>
                  <h3 className="text-xs font-bold text-gray-900 dark:text-white">
                    Category Preferences
                  </h3>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Pin favorites, hide topics, or add custom ones
                  </p>
                </div>
                {(pinned.length > 0 || hidden.length > 0 || custom.length > 0) && (
                  <button
                    type="button"
                    onClick={() => updateCategoryPreferences({ pinned: [], hidden: [], custom: [] })}
                    title="Reset categories to default"
                    className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Add Custom Topic */}
              <form onSubmit={handleAddCustomCategory} className="flex gap-1.5 mb-3">
                <input
                  type="text"
                  value={newCategoryInput}
                  onChange={(e) => setNewCategoryInput(e.target.value)}
                  placeholder="Add custom topic (e.g. Rust, Lo-Fi)..."
                  maxLength={32}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  disabled={!newCategoryInput.trim()}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-40 cursor-pointer flex items-center gap-1"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>

              {/* Category Toggle List */}
              <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5">
                {allConfigurableCategories.map((cat) => {
                  const isPinned = pinned.includes(cat);
                  const isHidden = hidden.includes(cat);
                  const isCustom = custom.includes(cat);
                  return (
                    <div
                      key={cat}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-xs"
                    >
                      <span
                        className={`truncate font-medium ${
                          isHidden
                            ? 'line-through text-gray-400 dark:text-gray-500'
                            : 'text-gray-800 dark:text-gray-200'
                        }`}
                      >
                        {cat}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePin(cat)}
                          title={isPinned ? 'Unpin category' : 'Pin to front'}
                          className={`p-1 rounded-md transition-colors cursor-pointer ${
                            isPinned
                              ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                              : 'text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleHide(cat)}
                          title={isHidden ? 'Show category' : 'Hide category'}
                          className={`p-1 rounded-md transition-colors cursor-pointer ${
                            isHidden
                              ? 'text-amber-500 bg-amber-500/10'
                              : 'text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                          }`}
                        >
                          {isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        {isCustom && (
                          <button
                            type="button"
                            onClick={() => removeCustomCategory(cat)}
                            title="Delete custom category"
                            className="p-1 rounded-md text-gray-400 hover:text-red-500 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recently Searched Keywords Strip (Quick re-discovery when user has search history) */}
      {recentKeywords.length > 0 && !searchQuery.trim() && (
        <div className="flex items-center gap-2 px-3 sm:px-4 pb-2 overflow-x-auto overscroll-x-contain no-scrollbar">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 dark:text-gray-400 shrink-0">
            <Clock className="w-3 h-3" />
            <span>Recent:</span>
          </span>
          {recentKeywords.map((kw) => (
            <div
              key={`recent-kw-${kw}`}
              className="inline-flex items-center rounded-full bg-[var(--bg-secondary)] border border-[var(--border-default)] text-[11px] text-gray-700 dark:text-gray-300 hover:border-[var(--accent)] transition-colors shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  addSearchHistory(kw);
                  setSearchQuery(kw);
                }}
                className="pl-2.5 pr-1.5 py-0.5 hover:text-[var(--accent)] transition-colors cursor-pointer max-w-[140px] truncate"
              >
                {kw}
              </button>
              <button
                type="button"
                onClick={() => removeSearchHistory(kw)}
                aria-label={`Remove "${kw}" from recent searches`}
                className="pr-2 pl-0.5 py-0.5 text-gray-400 hover:text-red-500 cursor-pointer"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

CategoryBar.displayName = 'CategoryBar';
