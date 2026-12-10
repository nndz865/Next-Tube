'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import { Video, Comment } from '@/types';
import { X, Send, ThumbsUp, Heart, Pin, Loader2, CheckCircle2 } from 'lucide-react';
import Image from 'next/image';

interface RemoteShortComment {
  id: string;
  authorName: string;
  authorAvatar: string;
  authorIsChannelOwner?: boolean;
  text: string;
  likes: number;
  likesText?: string;
  publishedTime: string;
  replyCount: number;
  pinned?: boolean;
  hearted?: boolean;
}

interface ShortsCommentsModalProps {
  short: Video;
  isOpen: boolean;
  onClose: () => void;
}

export const ShortsCommentsModal: React.FC<ShortsCommentsModalProps> = ({
  short,
  isOpen,
  onClose,
}) => {
  const { comments, addComment, toggleCommentLike, user } = useApp();
  const [commentText, setCommentText] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerElementRef = useRef<HTMLElement | null>(null);

  const ytId = short.youtubeId || '';
  const [remoteState, setRemoteState] = useState<{
    videoId: string;
    items: RemoteShortComment[];
    continuation: string | null;
    totalCountText?: string;
    loadingMore: boolean;
  }>({
    videoId: '',
    items: [],
    continuation: null,
    loadingMore: false,
  });

  // Restore focus to trigger element on close & handle Escape key
  useEffect(() => {
    if (!isOpen) return;
    triggerElementRef.current = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      triggerElementRef.current?.focus?.();
    };
  }, [isOpen, onClose]);

  // Fetch authentic YouTube comments for this Short
  useEffect(() => {
    if (!isOpen || !ytId || !/^[a-zA-Z0-9_-]{11}$/.test(ytId)) return;
    let cancelled = false;

    fetch(`/api/youtube/comments?videoId=${encodeURIComponent(ytId)}&sort=top`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) {
          setRemoteState({
            videoId: ytId,
            items: Array.isArray(data?.comments) ? data.comments : [],
            continuation: typeof data?.continuation === 'string' ? data.continuation : null,
            totalCountText: typeof data?.totalCountText === 'string' ? data.totalCountText : undefined,
            loadingMore: false,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRemoteState({
            videoId: ytId,
            items: [],
            continuation: null,
            loadingMore: false,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, ytId]);

  const handleLoadMore = useCallback(async () => {
    if (!ytId || !remoteState.continuation || remoteState.loadingMore) return;
    const token = remoteState.continuation;
    setRemoteState((prev) => ({ ...prev, loadingMore: true }));
    try {
      const res = await fetch(
        `/api/youtube/comments?videoId=${encodeURIComponent(ytId)}&sort=top&continuation=${encodeURIComponent(token)}`
      );
      if (res.ok) {
        const data = await res.json();
        setRemoteState((prev) => {
          if (prev.videoId !== ytId) return prev;
          const seen = new Set(prev.items.map((c) => c.id));
          const merged = [...prev.items];
          if (Array.isArray(data.comments)) {
            for (const c of data.comments as RemoteShortComment[]) {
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
    } catch {}
    setRemoteState((prev) => ({ ...prev, loadingMore: false }));
  }, [ytId, remoteState.continuation, remoteState.loadingMore]);

  if (!isOpen) return null;

  const isLoading = Boolean(ytId) && remoteState.videoId !== ytId;
  const remoteComments = remoteState.videoId === ytId ? remoteState.items : [];
  const localComments: Comment[] = comments[short.id] || [];
  const totalDisplayed =
    remoteState.totalCountText ||
    String(remoteComments.length + localComments.length || short.commentsCount || 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    addComment(short.id, commentText.trim());
    setCommentText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Shorts Comments"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-lg bg-[var(--bg-main)] rounded-t-[var(--radius-card)] sm:rounded-[var(--radius-card)] shadow-2xl border border-[var(--border-default)] flex flex-col max-h-[75vh] sm:max-h-[600px] overflow-hidden animate-in slide-in-from-bottom-6 duration-200 focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 dark:border-[#262626]">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-base text-gray-900 dark:text-white">Comments</h3>
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-[#262626] px-2 py-0.5 rounded-full">
              {totalDisplayed}
            </span>
          </div>

          <button
            id="shorts-comments-close-btn"
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="w-8 h-8 rounded-full flex items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#262626] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Comments List */}
        <div className="flex-1 overflow-y-auto overscroll-y-contain p-4 space-y-4 divide-y divide-gray-100 dark:divide-[#222222]">
          {/* User's own local comments appear at the top */}
          {localComments.map((comment) => (
            <div key={comment.id} className="pt-3 first:pt-0 flex gap-3">
              <div className="relative w-8 h-8 rounded-full overflow-hidden shrink-0 border border-gray-200 dark:border-[#333]">
                <Image
                  src={comment.authorAvatar}
                  alt={comment.authorName}
                  fill
                  className="object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-gray-900 dark:text-gray-200">
                    {comment.authorName}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] font-semibold">
                    Local
                  </span>
                  <span className="text-[10px] text-gray-400">{comment.createdAt}</span>
                </div>

                <p className="text-xs text-gray-800 dark:text-gray-300 mt-1 leading-relaxed whitespace-pre-wrap break-words">
                  {comment.text}
                </p>

                <div className="flex items-center gap-3 mt-2">
                  <button
                    type="button"
                    onClick={() => toggleCommentLike(short.id, comment.id)}
                    className={`flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      comment.isLiked
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                    }`}
                  >
                    <ThumbsUp className={`w-3.5 h-3.5 ${comment.isLiked ? 'fill-current' : ''}`} />
                    <span>{comment.likes}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}

          {/* Real YouTube Comments */}
          {isLoading ? (
            <div className="pt-4 flex items-center justify-center gap-2 text-xs text-gray-400 py-8">
              <Loader2 className="w-4 h-4 animate-spin text-red-500" />
              <span>Memuat komentar YouTube...</span>
            </div>
          ) : remoteComments.length === 0 && localComments.length === 0 ? (
            <p className="py-8 text-center text-xs text-gray-400">
              Belum ada komentar atau komentar dinonaktifkan pada Short ini.
            </p>
          ) : (
            <>
              {remoteComments.map((comment) => (
                <div key={`yt-short-c-${comment.id}`} className="pt-3 first:pt-0 flex gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={comment.authorAvatar}
                    alt={comment.authorName}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover shrink-0 border border-gray-200 dark:border-[#333]"
                    onError={(e) => {
                      e.currentTarget.src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(comment.authorName)}`;
                    }}
                  />

                  <div className="flex-1 min-w-0">
                    {comment.pinned && (
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-gray-400 mb-0.5">
                        <Pin className="w-2.5 h-2.5" />
                        <span>Pinned</span>
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold text-gray-900 dark:text-gray-200 inline-flex items-center gap-1">
                        <span>{comment.authorName}</span>
                        {comment.authorIsChannelOwner && (
                          <CheckCircle2 className="w-3 h-3 text-red-500" />
                        )}
                      </span>
                      <span className="text-[10px] text-gray-400">{comment.publishedTime}</span>
                    </div>

                    <p className="text-xs text-gray-800 dark:text-gray-300 mt-1 leading-relaxed whitespace-pre-wrap break-words">
                      {comment.text}
                    </p>

                    <div className="flex items-center gap-3 mt-1.5 text-[11px] text-gray-500 dark:text-gray-400">
                      <span className="inline-flex items-center gap-1">
                        <ThumbsUp className="w-3 h-3" />
                        <span>{comment.likesText || comment.likes}</span>
                      </span>
                      {comment.hearted && <Heart className="w-3 h-3 text-red-500 fill-red-500" />}
                      {comment.replyCount > 0 && (
                        <span className="text-blue-500 font-medium">
                          {comment.replyCount} balasan
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {remoteState.continuation && (
                <div className="pt-3 flex justify-center">
                  <button
                    type="button"
                    disabled={remoteState.loadingMore}
                    onClick={handleLoadMore}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-default)] text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                  >
                    {remoteState.loadingMore ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Memuat...</span>
                      </>
                    ) : (
                      <span>Muat lebih banyak komentar</span>
                    )}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Comment Input */}
        <form
          onSubmit={handleSubmit}
          className="p-3 bg-gray-50 dark:bg-[#121212] border-t border-gray-100 dark:border-[#262626] flex items-center gap-2"
        >
          <div className="relative w-7 h-7 rounded-full overflow-hidden shrink-0 border border-gray-300 dark:border-[#444]">
            <Image
              src={user?.avatar || 'https://picsum.photos/seed/user/80/80'}
              alt={user?.name || 'User'}
              fill
              className="object-cover"
              referrerPolicy="no-referrer"
            />
          </div>

          <input
            type="text"
            id="shorts-comment-input"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Tulis catatan komentar lokal..."
            className="flex-1 bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-full px-3.5 py-2 text-xs text-gray-900 dark:text-white placeholder-gray-400 focus:outline-hidden focus:ring-1 focus:ring-red-500"
          />

          <button
            type="submit"
            id="shorts-comment-submit-btn"
            disabled={!commentText.trim()}
            className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
