'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  MessageSquareText,
  ChevronDown,
  ChevronUp,
  Loader2,
  Shield,
  Crown,
  Sparkles,
  ArrowDownToLine,
  Radio,
  Search,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import {
  formatOffsetMs,
  getVisibleReplayMessages,
  LiveChatMessage,
  LiveChatReplayPage,
  mergeLiveChatMessages,
} from '@/lib/live-chat';

interface LiveChatReplayPanelProps {
  youtubeId: string;
  currentTime: number;
  onSeekTo: (seconds: number) => void;
}

export const LiveChatReplayPanel: React.FC<LiveChatReplayPanelProps> = ({
  youtubeId,
  currentTime,
  onSeekTo,
}) => {
  const { t } = useLanguage();
  const [status, setStatus] = useState<'idle' | 'loading' | 'available' | 'unavailable'>('idle');
  const [isReplay, setIsReplay] = useState(true);
  const [isOpen, setIsOpen] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [continuation, setContinuation] = useState<string | null>(null);
  const [seekContinuation, setSeekContinuation] = useState<string | null>(null);
  const [lastOffsetMs, setLastOffsetMs] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [chatSearch, setChatSearch] = useState('');
  const [chatFilter, setChatFilter] = useState<'all' | 'superchat' | 'highlight'>('all');

  const listRef = useRef<HTMLDivElement>(null);
  const isFetchingRef = useRef(false);
  const fetchedKeysRef = useRef<Set<string>>(new Set());

  const currentTimeMs = Math.max(0, Math.floor((Number.isFinite(currentTime) ? currentTime : 0) * 1000));

  // Initial fetch to check whether this video has a Live Chat / Live Chat Replay
  useEffect(() => {
    if (!youtubeId) return;
    let cancelled = false;
    const controller = new AbortController();
    fetchedKeysRef.current.clear();
    isFetchingRef.current = true;

    const loadInitial = async () => {
      setStatus('loading');
      try {
        const res = await fetch(
          `/api/youtube/live-chat?videoId=${encodeURIComponent(youtubeId)}&offsetMs=0`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          if (!cancelled) setStatus('unavailable');
          return;
        }
        const data = (await res.json()) as LiveChatReplayPage;
        if (cancelled) return;
        if (!data.available) {
          setStatus('unavailable');
          return;
        }
        setIsReplay(data.isReplay);
        setMessages(data.messages || []);
        setContinuation(data.continuation || null);
        setSeekContinuation(data.seekContinuation || null);
        setLastOffsetMs(data.lastOffsetMs || 0);
        setStatus('available');
      } catch {
        if (!cancelled) setStatus('unavailable');
      } finally {
        isFetchingRef.current = false;
      }
    };

    void loadInitial();

    return () => {
      cancelled = true;
      controller.abort();
      isFetchingRef.current = false;
    };
  }, [youtubeId]);

  const fetchNextChunk = useCallback(
    async (token: string, offsetMsParam: number) => {
      const fetchKey = `${token.slice(0, 64)}::${Math.floor(offsetMsParam / 5000)}`;
      if (isFetchingRef.current || fetchedKeysRef.current.has(fetchKey)) return;
      isFetchingRef.current = true;
      fetchedKeysRef.current.add(fetchKey);
      setIsLoadingMore(true);

      try {
        const params = new URLSearchParams({
          videoId: youtubeId,
          continuation: token,
          offsetMs: String(Math.max(0, Math.floor(offsetMsParam))),
        });
        const res = await fetch(`/api/youtube/live-chat?${params.toString()}`);
        if (!res.ok) return;
        const data = (await res.json()) as LiveChatReplayPage;
        if (Array.isArray(data.messages) && data.messages.length > 0) {
          setMessages((prev) => mergeLiveChatMessages(prev, data.messages));
        }
        setContinuation(data.continuation || null);
        if (data.seekContinuation) setSeekContinuation(data.seekContinuation);
        if (data.lastOffsetMs > 0) {
          setLastOffsetMs((prev) => Math.max(prev, data.lastOffsetMs));
        }
      } catch {
        // Ignore transient network errors during replay pagination
      } finally {
        isFetchingRef.current = false;
        setIsLoadingMore(false);
      }
    },
    [youtubeId]
  );

  // Auto-paginate ahead of currentTimeMs (and handle forward seeks via seekContinuation)
  useEffect(() => {
    if (status !== 'available' || !isOpen || !isReplay) return;
    if (isFetchingRef.current) return;

    let targetToken: string | null = null;
    if (seekContinuation && lastOffsetMs > 0 && currentTimeMs > lastOffsetMs + 45_000) {
      targetToken = seekContinuation;
    } else if (continuation && (lastOffsetMs === 0 || currentTimeMs >= lastOffsetMs - 15_000)) {
      targetToken = continuation;
    }

    if (!targetToken) return;
    const tokenToFetch = targetToken;
    const timer = window.setTimeout(() => {
      void fetchNextChunk(tokenToFetch, currentTimeMs);
    }, 150);

    return () => window.clearTimeout(timer);
  }, [
    status,
    isOpen,
    isReplay,
    currentTimeMs,
    lastOffsetMs,
    continuation,
    seekContinuation,
    fetchNextChunk,
  ]);

  const visibleMessages = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    const isFiltering = Boolean(q) || chatFilter !== 'all';

    // When filtering/searching, scan all synced messages first so older Super Chats / matches aren't clipped
    const base = isReplay
      ? getVisibleReplayMessages(messages, currentTimeMs, isFiltering ? messages.length : 150)
      : isFiltering
      ? messages
      : messages.slice(-150);

    if (!isFiltering) return base;

    const filtered = base.filter((msg) => {
      if (chatFilter === 'superchat' && msg.kind !== 'superchat' && msg.kind !== 'membership') {
        return false;
      }
      if (
        chatFilter === 'highlight' &&
        !msg.badges.includes('owner') &&
        !msg.badges.includes('moderator')
      ) {
        return false;
      }
      if (q) {
        return (
          msg.message.toLowerCase().includes(q) || msg.authorName.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return filtered.slice(-150);
  }, [messages, currentTimeMs, isReplay, chatSearch, chatFilter]);

  // Smoothly keep chat pinned to the newest synced message when autoScroll is enabled
  useEffect(() => {
    if (!autoScroll || !isOpen || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [visibleMessages.length, autoScroll, isOpen]);

  // Don't clutter normal non-live videos
  if (status !== 'available') {
    return null;
  }

  return (
    <div
      id="watch-live-chat-panel"
      className="rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] overflow-hidden shadow-xs"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-[var(--border-default)]">
        <button
          id="watch-live-chat-toggle-btn"
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
        >
          {isReplay ? (
            <MessageSquareText className="w-4 h-4 accent-text shrink-0" />
          ) : (
            <Radio className="w-4 h-4 text-red-500 animate-pulse shrink-0" />
          )}
          <span className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white truncate">
            {isReplay ? t('livechat.replayTitle') : t('livechat.liveTitle')}
          </span>
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-500 dark:text-gray-400 tabular-nums shrink-0">
            {visibleMessages.length}
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {isOpen && (
            <button
              id="watch-live-chat-autoscroll-btn"
              type="button"
              onClick={() => setAutoScroll((prev) => !prev)}
              title={t('livechat.autoScroll')}
              aria-pressed={autoScroll}
              className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                autoScroll
                  ? 'accent-soft-bg accent-text'
                  : 'text-gray-500 hover:bg-[var(--bg-hover)]'
              }`}
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label={isOpen ? 'Collapse live chat' : 'Expand live chat'}
            className="p-1.5 rounded-lg text-gray-500 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Chat Stream Body */}
      {isOpen && (
        <>
          {/* Search & Filter Toolbar */}
          <div className="px-3 py-2 border-b border-[var(--border-default)] bg-[var(--bg-secondary)] space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="watch-live-chat-search-input"
                type="text"
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder={t('livechat.searchPlaceholder')}
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: t('livechat.filterAll') },
                  { id: 'superchat', label: t('livechat.filterSuperchat') },
                  { id: 'highlight', label: t('livechat.filterHighlight') },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setChatFilter(chip.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                    chatFilter === chip.id
                      ? 'accent-bg text-white'
                      : 'bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-600 dark:text-gray-300 hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <div
            ref={listRef}
            onScroll={() => {
              const el = listRef.current;
              if (!el) return;
              const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 36;
              if (!isNearBottom && autoScroll) {
                setAutoScroll(false);
              }
            }}
            className="h-80 lg:h-[420px] overflow-y-auto px-3 py-2.5 space-y-2 bg-[var(--bg-main)]/60"
          >
            {visibleMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 text-xs text-gray-500 dark:text-gray-400 gap-2">
                <MessageSquareText className="w-7 h-7 opacity-40" />
                <p>
                  {chatSearch.trim() || chatFilter !== 'all'
                    ? t('livechat.noMatch')
                    : t('livechat.waitingSync')}
                </p>
              </div>
            ) : (
              visibleMessages.map((msg) => {
                const isOwner = msg.badges.includes('owner');
                const isMod = msg.badges.includes('moderator');
                const isMember = msg.badges.includes('member');

                if (msg.kind === 'superchat' || msg.kind === 'membership') {
                  return (
                    <div
                      key={msg.id}
                      className="rounded-xl p-2.5 text-xs border shadow-2xs"
                      style={{
                        borderColor: msg.accentColor || '#f59e0b',
                        backgroundColor:
                          msg.kind === 'membership'
                            ? 'rgba(16, 185, 129, 0.12)'
                            : 'rgba(245, 158, 11, 0.12)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {msg.authorAvatar && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={msg.authorAvatar}
                              alt={msg.authorName}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-5 h-5 rounded-full object-cover shrink-0"
                            />
                          )}
                          <span className="font-bold text-gray-900 dark:text-white truncate">
                            {msg.authorName}
                          </span>
                          {msg.amountText && (
                            <span
                              className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold text-white shrink-0"
                              style={{ backgroundColor: msg.accentColor || '#d97706' }}
                            >
                              {msg.amountText}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onSeekTo(Math.floor(msg.offsetMs / 1000))}
                          className="text-[10px] font-mono text-gray-500 dark:text-gray-400 hover:underline tabular-nums shrink-0 cursor-pointer"
                        >
                          {msg.timestampText || formatOffsetMs(msg.offsetMs)}
                        </button>
                      </div>
                      <p className="text-gray-800 dark:text-gray-100 leading-snug break-words">
                        {msg.message}
                      </p>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className="flex items-start gap-2 text-xs leading-snug hover:bg-[var(--bg-hover)]/60 rounded-lg px-1.5 py-1 transition-colors"
                  >
                    {msg.authorAvatar ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={msg.authorAvatar}
                        alt={msg.authorName}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-5 h-5 rounded-full object-cover shrink-0 mt-0.5"
                      />
                    ) : (
                      <div className="w-5 h-5 rounded-full bg-gray-300 dark:bg-[#333] text-[10px] font-bold flex items-center justify-center text-gray-700 dark:text-gray-200 shrink-0 mt-0.5">
                        {msg.authorName.charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div className="flex-1 min-w-0 break-words">
                      <button
                        type="button"
                        onClick={() => onSeekTo(Math.floor(msg.offsetMs / 1000))}
                        className="mr-1.5 text-[10px] font-mono text-gray-400 hover:text-[var(--accent)] tabular-nums cursor-pointer"
                      >
                        {msg.timestampText || formatOffsetMs(msg.offsetMs)}
                      </button>

                      <span
                        className={`inline-flex items-center gap-0.5 font-semibold mr-1.5 ${
                          isOwner
                            ? 'px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-700 dark:text-amber-300'
                            : isMod
                            ? 'text-blue-600 dark:text-blue-400'
                            : isMember
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-gray-600 dark:text-gray-400'
                        }`}
                      >
                        {isOwner && <Crown className="w-3 h-3 inline shrink-0" />}
                        {isMod && <Shield className="w-3 h-3 inline shrink-0" />}
                        {isMember && !isOwner && !isMod && (
                          <Sparkles className="w-3 h-3 inline shrink-0" />
                        )}
                        <span>{msg.authorName}</span>
                      </span>

                      <span className="text-gray-900 dark:text-gray-100">{msg.message}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer status bar */}
          <div className="px-3.5 py-2 border-t border-[var(--border-default)] flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400">
            <span className="truncate">
              {isLoadingMore ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="w-3 h-3 animate-spin accent-text" />
                  <span>{t('livechat.loadingMore')}</span>
                </span>
              ) : (
                t('livechat.syncedHint')
              )}
            </span>
            {continuation && !isLoadingMore && (
              <button
                type="button"
                onClick={() => void fetchNextChunk(continuation, currentTimeMs)}
                className="font-semibold accent-text hover:underline shrink-0 ml-2 cursor-pointer"
              >
                {t('livechat.loadMore')}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
