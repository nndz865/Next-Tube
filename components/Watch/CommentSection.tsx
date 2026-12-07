'use client';

import React, { useState } from 'react';
import { ThumbsUp, MessageSquare, Pin, ArrowUpDown, Send } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Comment } from '@/types';
import { ChannelAvatar, Button } from '@/components/common';

interface CommentSectionProps {
  videoId: string;
  commentsCount: number;
}

export const CommentSection: React.FC<CommentSectionProps> = ({ videoId, commentsCount }) => {
  const { comments, addComment, toggleCommentLike } = useApp();
  const [newCommentText, setNewCommentText] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [sortBy, setSortBy] = useState<'top' | 'newest'>('top');

  const videoComments: Comment[] = comments[videoId] || [];

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;
    addComment(videoId, newCommentText.trim());
    setNewCommentText('');
    setIsFocused(false);
  };

  const sortedComments = [...videoComments].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    if (sortBy === 'top') return b.likes - a.likes;
    return b.id.localeCompare(a.id);
  });

  const totalDisplayed = videoComments.length > 0 ? Math.max(videoComments.length, commentsCount) : commentsCount;

  return (
    <section id="video-comments-section" className="mt-6 pt-6 border-t border-[var(--border-default)]">
      <div className="flex items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-2.5">
          <MessageSquare className="w-5 h-5 text-[#FF0033] shrink-0" />
          <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
            {totalDisplayed > 0 ? `${totalDisplayed.toLocaleString()} Comments` : 'Local Notes & Comments'}
          </h3>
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

      {/* Add Local Comment */}
      <div className="mb-6 p-3.5 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] focus-within:border-[var(--focus-ring)]">
        <form onSubmit={handleAddComment} className="w-full">
          <textarea
            id="add-comment-textarea"
            rows={isFocused ? 3 : 2}
            value={newCommentText}
            onFocus={() => setIsFocused(true)}
            onChange={(e) => setNewCommentText(e.target.value)}
            placeholder="Write a local comment or video note..."
            className="w-full bg-transparent border-0 focus:outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] resize-none"
          />

          <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] mt-2">
            <span className="text-[11px] text-[var(--text-secondary)]">
              Saved locally in this browser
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
                <span>Post</span>
              </Button>
            </div>
          </div>
        </form>
      </div>

      {/* List */}
      <div className="space-y-3">
        {sortedComments.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
            No local comments yet. Add a note or comment above.
          </p>
        ) : (
          sortedComments.map((comment) => (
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
                  <span className="text-xs font-bold text-[var(--text-primary)]">{comment.authorName}</span>
                  <span className="text-[11px] text-[var(--text-secondary)]">&bull; {comment.createdAt}</span>
                </div>

                <p className="text-xs sm:text-sm text-[var(--text-primary)] mt-1 leading-relaxed whitespace-pre-wrap break-words">
                  {comment.text}
                </p>

                <div className="flex items-center gap-4 mt-2">
                  <button
                    id={`like-comment-${comment.id}`}
                    type="button"
                    onClick={() => toggleCommentLike(videoId, comment.id)}
                    className={`flex items-center gap-1.5 text-xs cursor-pointer ${
                      comment.isLiked ? 'text-[#FF0033] font-bold' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
    </section>
  );
};
