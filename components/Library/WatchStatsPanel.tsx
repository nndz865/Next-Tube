'use client';

import React, { useMemo, useState, useEffect } from 'react';
import {
  BarChart3,
  Clock,
  PlayCircle,
  CheckCircle2,
  Bookmark,
  ShieldCheck,
  Tv,
  Tag,
  StickyNote,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import {
  computeLocalWatchInsights,
  formatWatchHours,
  formatWatchHoursEn,
} from '@/lib/watch-stats';
import {
  formatNoteTimestamp,
  loadAllVideoNotes,
  VideoNote,
} from '@/lib/video-notes';

export const WatchStatsPanel: React.FC = () => {
  const {
    historyVideoIds,
    likedVideoIds,
    watchLaterIds,
    subscribedChannelIds,
    playlists,
    savedVideosMap,
    watchProgressMap,
    playVideoById,
  } = useApp();
  const { locale, t } = useLanguage();
  const [allNotes, setAllNotes] = useState<VideoNote[]>([]);

  useEffect(() => {
    let cancelled = false;
    loadAllVideoNotes()
      .then((map) => {
        if (cancelled) return;
        const flat = Object.values(map)
          .flat()
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .slice(0, 20);
        setAllNotes(flat);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const insights = useMemo(
    () =>
      computeLocalWatchInsights({
        historyVideoIds,
        likedVideoIds,
        watchLaterIds,
        subscribedChannelIds,
        playlists,
        savedVideosMap,
        watchProgressMap,
      }),
    [
      historyVideoIds,
      likedVideoIds,
      watchLaterIds,
      subscribedChannelIds,
      playlists,
      savedVideosMap,
      watchProgressMap,
    ]
  );

  const formatTime = locale === 'en' ? formatWatchHoursEn : formatWatchHours;
  const maxChannelCount = insights.topChannels[0]?.videosWatched || 1;

  return (
    <div id="library-insights-panel" className="space-y-5 animate-in fade-in duration-150">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <BarChart3 className="w-5 h-5 accent-text" />
          <span>{t('insights.title')}</span>
        </h2>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{t('insights.privacyBadge')}</span>
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)]">
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-1.5">
            <Clock className="w-4 h-4 text-blue-500" />
            <span>{t('insights.watchTime')}</span>
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-white tabular-nums">
            {formatTime(insights.totalEstimatedSeconds)}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)]">
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-1.5">
            <PlayCircle className="w-4 h-4 accent-text" />
            <span>{t('insights.videosWatched')}</span>
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-white tabular-nums">
            {insights.totalVideosWatched}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)]">
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>{t('insights.completionRate')}</span>
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-white tabular-nums">
            {insights.completionRatePct}%
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)]">
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 mb-1.5">
            <Bookmark className="w-4 h-4 text-amber-500" />
            <span>{t('insights.savedItems')}</span>
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-white tabular-nums">
            {insights.totalWatchLater + insights.totalLiked + insights.totalPlaylists}
          </p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
            {insights.totalSubscriptions} subs &bull; {insights.totalPlaylists} playlists
          </p>
        </div>
      </div>

      {/* Breakdown Grid */}
      {insights.totalVideosWatched === 0 ? (
        <div className="p-8 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-center text-xs text-gray-500 dark:text-gray-400">
          {t('insights.empty')}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Top Channels */}
          <div className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] space-y-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Tv className="w-4 h-4 accent-text" />
              <span>{t('insights.topChannels')}</span>
            </h3>
            <div className="space-y-2.5">
              {insights.topChannels.map((ch) => {
                const widthPct = Math.max(8, Math.round((ch.videosWatched / maxChannelCount) * 100));
                return (
                  <div key={ch.channelId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-gray-900 dark:text-white truncate">
                        {ch.channelTitle}
                      </span>
                      <span className="text-gray-500 dark:text-gray-400 tabular-nums shrink-0">
                        {ch.videosWatched} video &bull; {formatTime(ch.estimatedSeconds)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-main)] overflow-hidden">
                      <div
                        className="h-full rounded-full accent-bg transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top Categories */}
          <div className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] space-y-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Tag className="w-4 h-4 text-purple-500" />
              <span>{t('insights.topCategories')}</span>
            </h3>
            {insights.topCategories.length === 0 ? (
              <p className="text-xs text-gray-500 dark:text-gray-400 py-4 text-center">
                {t('insights.empty')}
              </p>
            ) : (
              <div className="space-y-2.5">
                {insights.topCategories.map((cat) => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-gray-900 dark:text-white truncate">
                        {cat.category}
                      </span>
                      <span className="text-gray-500 dark:text-gray-400 tabular-nums shrink-0">
                        {cat.count} ({cat.percentage}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-main)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-purple-500 transition-all duration-300"
                        style={{ width: `${Math.max(8, cat.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Global Saved Timestamped Video Notes */}
      {allNotes.length > 0 && (
        <div
          id="library-all-notes-section"
          className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <StickyNote className="w-4 h-4 text-amber-500" />
              <span>{t('insights.allNotesTitle')}</span>
            </h3>
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              {t('insights.notesCount', { count: allNotes.length })}
            </span>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {allNotes.map((note) => {
              const vid = savedVideosMap[note.videoId];
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => playVideoById(note.videoId, vid)}
                  className="w-full text-left p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] hover:border-[var(--accent)] transition-colors flex items-start gap-2.5 cursor-pointer"
                >
                  <span className="px-2 py-0.5 rounded-md accent-soft-bg accent-text font-mono text-[11px] font-bold tabular-nums shrink-0 mt-0.5">
                    {formatNoteTimestamp(note.timestamp)}
                  </span>
                  <div className="min-w-0 flex-1">
                    {vid && (
                      <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 truncate">
                        {vid.title}
                      </p>
                    )}
                    <p className="text-xs text-gray-900 dark:text-white leading-snug line-clamp-2">
                      {note.text}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
