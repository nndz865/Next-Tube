'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ThumbsUp,
  MessageSquare,
  Pin,
  ArrowUpDown,
  Send,
  Heart,
  Loader2,
  Bookmark,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Comment } from '@/types';
import { ChannelAvatar, Button } from '@/components/common';
import { parseTimestampToSeconds } from '@/lib/chapters';

interface RemoteYouTubeComment {
  id: string;
  authorName: string;
  authorAvatar: string;
  authorHandle?: string;
  authorIsChannelOwner?: boolean;
  text: string;
  likes: number;
  likesText?: string;
  publishedTime: string;
  replyCount: number;
  pinned?: boolean;
  hearted?: boolean;
}

interface CommentSectionProps {
  videoId: string;
  youtubeId?: string;
  commentsCount: number;
  onSeekSeconds?: (seconds: number) => void;
}

const TIMESTAMP_SPLIT_RE = /(\b(?:\d{1,2}:)?[0-5]?\d:[0-5]\d\b)/g;

function renderCommentTextWithTimestamps(
  text: string,
  onSeekSeconds?: (seconds: number) => void
): React.ReactNode {
  if (!onSeekSeconds) return text;
  const parts = text.split(TIMESTAMP_SPLIT_RE);
  return parts.map((part, idx) => {
    const secs = parseTimestampToSeconds(part);
    if (secs !== null) {
      return (
        <button
          key={`ts-${idx}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSeekSeconds(secs);
          }}
          className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
        >
          {part}
        </button>
      );
    }
    return <React.Fragment key={`txt-${idx}`}>{part}</React.Fragment>;
  });
}

export const CommentSection: React.FC<CommentSectionProps> = ({
  videoId,
  youtubeId,
  commentsCount,
  onSeekSeconds,
}) => {
  const { comments, addComment, toggleCommentLike } = useApp();
  const [activeTab, setActiveTab] = useState<'youtube' | 'local'>('youtube');
  const [newCommentText, setNewCommentText] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [sortBy, setSortBy] = useState<'top' | 'newest'>('top');

  const resolvedYtId = useMemo(() => {
    const candidate = (youtubeId || videoId || '')
      .replace(/^short-yt-/, '')
      .replace(/^yt-/, '')
      .trim();
    return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
  }, [youtubeId, videoId]);

  const fetchKey = `${resolvedYtId || 'none'}::${sortBy}`;
  const [remoteState, setRemoteState] = useState<{
    key: string;
    items: RemoteYouTubeComment[];
    continuation: string | null;
    totalCountText?: string;
    loadingMore: boolean;
    error: boolean;
  }>({
    key: '',
    items: [],
    continuation: null,
    totalCountText: undefined,
    loadingMore: false,
    error: false,
  });

  useEffect(() => {
    if (!resolvedYtId) return;
    let cancelled = false;

    const loadComments = async () => {
      try {
        const res = await fetch(
          `/api/youtube/comments?videoId=${encodeURIComponent(resolvedYtId)}&sort=${sortBy}`
        );
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        if (!cancelled) {
          setRemoteState({
            key: fetchKey,
            items: Array.isArray(data.comments) ? data.comments : [],
            continuation: typeof data.continuation === 'string' ? data.continuation : null,
            totalCountText: typeof data.totalCountText === 'string' ? data.totalCountText : undefined,
            loadingMore: false,
            error: false,
          });
        }
      } catch {
        if (!cancelled) {
          setRemoteState({
            key: fetchKey,
            items: [],
            continuation: null,
            totalCountText: undefined,
            loadingMore: false,
            error: true,
          });
        }
      }
    };

    loadComments();
    return () => {
      cancelled = true;
    };
  }, [resolvedYtId, sortBy, fetchKey]);

  const handleLoadMore = useCallback(async () => {
    if (!resolvedYtId || !remoteState.continuation || remoteState.loadingMore) return;
    const currentKey = fetchKey;
    const token = remoteState.continuation;
    setRemoteState((prev) => ({ ...prev, loadingMore: true }));
    try {
      const res = await fetch(
        `/api/youtube/comments?videoId=${encodeURIComponent(resolvedYtId)}&sort=${sortBy}&continuation=${encodeURIComponent(token)}`
      );
      if (res.ok) {
        const data = await res.json();
        setRemoteState((prev) => {
          if (prev.key !== currentKey) return prev;
          const seen = new Set(prev.items.map((c) => c.id));
          const merged = [...prev.items];
          if (Array.isArray(data.comments)) {
            for (const c of data.comments as RemoteYouTubeComment[]) {
              if (!seen.has(c.id)) {
                seen.add(c.id);
                merged.push(c);
              }
            }
          }
          return {
            ...prev,
            items: merged,
            continuation: typeof data.continuation === 'string' ? data.continuation : null,
            loadingMore: false,
          };
        });
        return;
      }
    } catch {
      // ignore transient error
    }
    setRemoteState((prev) => ({ ...prev, loadingMore: false }));
  }, [resolvedYtId, remoteState.continuation, remoteState.loadingMore, fetchKey, sortBy]);

  const isLoadingRemote = Boolean(resolvedYtId) && remoteState.key !== fetchKey;
  const remoteComments = remoteState.key === fetchKey ? remoteState.items : [];
  const remoteContinuation = remoteState.key === fetchKey ? remoteState.continuation : null;
  const remoteTotalLabel = remoteState.key === fetchKey ? remoteState.totalCountText : undefined;

  const localComments: Comment[] = comments[videoId] || [];

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;
    addComment(videoId, newCommentText.trim());
    setNewCommentText('');
    setIsFocused(false);
    setActiveTab('local');
  };

  const sortedLocalComments = [...localComments].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    if (sortBy === 'top') return b.likes - a.likes;
    return b.id.localeCompare(a.id);
  });

  const headerCountText =
    remoteTotalLabel ||
    (commentsCount > 0 ? `${commentsCount.toLocaleString()} Comments` : 'Comments');

  return (
    <section
      id="video-comments-section"
      className="mt-6 pt-6 border-t border-[var(--border-default)]"
    >
      {/* Header + Tabs + Sort */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 flex-wrap">
          <MessageSquare className="w-5 h-5 text-[#FF0033] shrink-0" />
          <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
            {headerCountText}
          </h3>

          <div className="inline-flex items-center p-0.5 rounded-full bg-[var(--bg-secondary)] border border-[var(--border-default)]">
            <button
              id="comments-tab-youtube"
              type="button"
              onClick={() => setActiveTab('youtube')}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'youtube'
                  ? 'accent-bg text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              YouTube{remoteComments.length > 0 ? ` (${remoteComments.length}${remoteContinuation ? '+' : ''})` : ''}
            </button>
            <button
              id="comments-tab-local"
              type="button"
              onClick={() => setActiveTab('local')}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                activeTab === 'local'
                  ? 'accent-bg text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Bookmark className="w-3 h-3" />
              <span>Local Notes ({localComments.length})</span>
            </button>
          </div>
        </div>

        <button
          id="comments-sort-toggle-btn"
          type="button"
          onClick={() => setSortBy(sortBy === 'top' ? 'newest' : 'top')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <ArrowUpDown className="w-3.5 h-3.5" />
          <span>{sortBy === 'top' ? 'Top' : 'Newest'}</span>
        </button>
      </div>

      {/* Local Note / Comment Composer */}
      <div className="mb-5 p-3.5 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] focus-within:border-[var(--focus-ring)]">
        <form onSubmit={handleAddComment} className="w-full">
          <textarea
            id="add-comment-textarea"
            rows={isFocused ? 3 : 2}
            value={newCommentText}
            onFocus={() => setIsFocused(true)}
            onChange={(e) => setNewCommentText(e.target.value)}
            placeholder="Write a local note or timestamped comment (e.g. 02:30 great part)..."
            className="w-full bg-transparent border-0 focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] resize-none"
          />

          <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] mt-2">
            <span className="text-[11px] text-[var(--text-secondary)]">
              Saved privately in your browser (Local Notes)
            </span>

            <div className="flex items-center gap-2">
              {isFocused && (
                <Button
                  id="cancel-comment-btn"
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setNewCommentText('');
                    setIsFocused(false);
                  }}
                >
                  Cancel
                </Button>
              )}
              <Button
                type="submit"
                id="submit-comment-btn"
                variant="primary"
                size="xs"
                disabled={!newCommentText.trim()}
              >
                <Send className="w-3.5 h-3.5" />
                <span>Save Note</span>
              </Button>
            </div>
          </div>
        </form>
      </div>

      {/* Tab 1: Authentic YouTube Comments */}
      {activeTab === 'youtube' ? (
        <div className="space-y-3">
          {isLoadingRemote ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={`yt-comment-skel-${idx}`} className="flex gap-3 p-3 animate-pulse">
                  <div className="w-8 h-8 rounded-full bg-[var(--bg-hover)] shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 bg-[var(--bg-hover)] rounded w-1/4" />
                    <div className="h-3.5 bg-[var(--bg-hover)] rounded w-11/12" />
                    <div className="h-3.5 bg-[var(--bg-hover)] rounded w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : remoteComments.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-xs text-[var(--text-secondary)]">
                {remoteState.error
                  ? 'Could not load YouTube comments right now.'
                  : 'Comments are turned off or unavailable for this video.'}
              </p>
              {localComments.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('local')}
                  className="text-xs font-semibold accent-text hover:underline cursor-pointer"
                >
                  View your {localComments.length} local notes instead
                </button>
              )}
            </div>
          ) : (
            <>
              {remoteComments.map((comment) => (
                <div
                  key={`yt-c-${comment.id}`}
                  className="cv-row p-3 rounded-xl hover:bg-[var(--bg-secondary)] transition-colors flex items-start gap-3"
                >
                  <ChannelAvatar src={comment.authorAvatar} name={comment.authorName} size="sm" />
                  <div className="flex-1 min-w-0">
                    {comment.pinned && (
                      <div className="flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                        <Pin className="w-3 h-3" />
                        <span>Pinned by creator</span>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-xs font-bold inline-flex items-center gap-1 ${
                          comment.authorIsChannelOwner
                            ? 'px-2 py-0.5 rounded-full bg-[var(--bg-active)] text-[var(--text-primary)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        <span>{comment.authorName}</span>
                        {comment.authorIsChannelOwner && (
                          <CheckCircle2 className="w-3 h-3 text-[var(--accent)]" />
                        )}
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        &bull; {comment.publishedTime}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-[var(--text-primary)] mt-1 leading-relaxed whitespace-pre-wrap break-words">
                      {renderCommentTextWithTimestamps(comment.text, onSeekSeconds)}
                    </p>

                    <div className="flex items-center gap-4 mt-2 text-xs text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <ThumbsUp className="w-3.5 h-3.5" />
                        <span>{comment.likesText || (comment.likes > 0 ? comment.likes.toLocaleString() : '0')}</span>
                      </span>

                      {comment.hearted && (
                        <span
                          className="inline-flex items-center gap-1 text-red-500 font-medium"
                          title="Hearted by creator"
                        >
                          <Heart className="w-3.5 h-3.5 fill-red-500" />
                        </span>
                      )}

                      {comment.replyCount > 0 && (
                        <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                          {comment.replyCount} {comment.replyCount === 1 ? 'reply' : 'replies'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {remoteContinuation && (
                <div className="flex justify-center pt-2">
                  <button
                    id="comments-load-more-btn"
                    type="button"
                    disabled={remoteState.loadingMore}
                    onClick={handleLoadMore}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-semibold bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-default)] text-[var(--text-primary)] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {remoteState.loadingMore ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Loading more comments...</span>
                      </>
                    ) : (
                      <span>Load More Comments</span>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* Tab 2: Local Notes & Comments */
        <div className="space-y-3">
          {sortedLocalComments.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
              No local notes yet. Add a private note or timestamped bookmark above.
            </p>
          ) : (
            sortedLocalComments.map((comment) => (
              <div
                key={comment.id}
                id={`comment-${comment.id}`}
                className="p-3 rounded-xl hover:bg-[var(--bg-secondary)] transition-colors flex items-start gap-3"
              >
                <ChannelAvatar src={comment.authorAvatar} name={comment.authorName} size="sm" />
                <div className="flex-1 min-w-0">
                  {comment.pinned && (
                    <div className="flex items-center gap-1 text-[11px] font-semibold text-[#FF0033] mb-1">
                      <Pin className="w-3 h-3" />
                      <span>Pinned</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {comment.authorName}
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      &bull; {comment.createdAt}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-[var(--text-primary)] mt-1 leading-relaxed whitespace-pre-wrap break-words">
                    {renderCommentTextWithTimestamps(comment.text, onSeekSeconds)}
                  </p>

                  <div className="flex items-center gap-4 mt-2">
                    <button
                      id={`like-comment-${comment.id}`}
                      type="button"
                      onClick={() => toggleCommentLike(videoId, comment.id)}
                      className={`flex items-center gap-1.5 text-xs cursor-pointer ${
                        comment.isLiked
                          ? 'text-[#FF0033] font-bold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <ThumbsUp className={`w-3.5 h-3.5 ${comment.isLiked ? 'fill-current' : ''}`} />
                      {comment.likes > 0 && <span>{comment.likes}</span>}
                    </button>

                    <button
                      id={`reply-comment-${comment.id}`}
                      type="button"
                      onClick={() => {
                        setNewCommentText(`@${comment.authorName} `);
                        setIsFocused(true);
                        document.getElementById('add-comment-textarea')?.focus();
                      }}
                      className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Reply
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
};
