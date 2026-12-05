'use client';

import React, { useState } from 'react';
import { Link as LinkIcon, Check, Info } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { CATEGORIES } from '@/data/videos';
import { Button, Dialog, useToast } from '@/components/common';

export const UploadModal: React.FC = () => {
  const { isUploadModalOpen, setIsUploadModalOpen, addNewVideo, user } = useApp();
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [youtubeUrlOrId, setYoutubeUrlOrId] = useState('');
  const [category, setCategory] = useState('Tech');
  const [tags, setTags] = useState('Tech, Video');
  const [duration, setDuration] = useState('');
  const [error, setError] = useState<string | null>(null);

  const parseYoutubeId = (input: string): string | null => {
    const trimmed = input.trim();
    if (!trimmed) return null;
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    const match = trimmed.match(
      /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/
    );
    return match ? match[1] : null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Please enter a video title.');
      return;
    }

    const ytId = parseYoutubeId(youtubeUrlOrId);
    if (!ytId) {
      setError('Please enter a valid 11-character YouTube video ID or URL.');
      return;
    }

    addNewVideo({
      youtubeId: ytId,
      title: title.trim(),
      description: description.trim() || `Added locally by ${user?.name || 'Local Viewer'}`,
      channelTitle: user?.name || 'Local Viewer',
      channelId: user?.id || 'c-local-user',
      channelAvatar: user?.avatar || '/friends/saddam.jpg',
      subscriberCount: '',
      verified: false,
      thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
      duration: duration.trim() || 'Video',
      category,
      tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
    });

    showToast('Added video entry to your local feed', 'success');
    setTitle('');
    setDescription('');
    setYoutubeUrlOrId('');
  };

  return (
    <Dialog
      isOpen={isUploadModalOpen}
      onClose={() => setIsUploadModalOpen(false)}
      title="Add Video to Local Feed"
      description="Reference any YouTube video URL or ID to add it to your local browser feed."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-500 font-medium">
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="upload-video-title-input"
            className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
          >
            Title (required)
          </label>
          <input
            id="upload-video-title-input"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Next.js 15 App Router Architecture"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] focus:outline-none focus:border-[var(--focus-ring)] text-sm text-[var(--text-primary)]"
          />
        </div>

        <div>
          <label
            htmlFor="upload-video-url-input"
            className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5 flex items-center justify-between"
          >
            <span>YouTube URL or Video ID (required)</span>
            <span className="text-[11px] font-normal text-blue-500 flex items-center gap-1">
              <LinkIcon className="w-3 h-3" /> 11-char ID or URL
            </span>
          </label>
          <input
            id="upload-video-url-input"
            type="text"
            required
            value={youtubeUrlOrId}
            onChange={(e) => setYoutubeUrlOrId(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=1WmNXEVia8I"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] focus:outline-none focus:border-[var(--focus-ring)] text-sm text-[var(--text-primary)]"
          />
        </div>

        <div>
          <label
            htmlFor="upload-video-desc-input"
            className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
          >
            Notes / Description
          </label>
          <textarea
            id="upload-video-desc-input"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional notes about this video..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] focus:outline-none focus:border-[var(--focus-ring)] text-sm text-[var(--text-primary)] resize-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="upload-video-category-select"
              className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
            >
              Category
            </label>
            <select
              id="upload-video-category-select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] focus:outline-none focus:border-[var(--focus-ring)] text-sm text-[var(--text-primary)]"
            >
              {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="upload-video-duration-input"
              className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
            >
              Duration (optional)
            </label>
            <input
              id="upload-video-duration-input"
              type="text"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="e.g. 12:30"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] focus:outline-none focus:border-[var(--focus-ring)] text-sm text-[var(--text-primary)]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="upload-video-tags-input"
            className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
          >
            Tags (comma-separated)
          </label>
          <input
            id="upload-video-tags-input"
            type="text"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] focus:outline-none focus:border-[var(--focus-ring)] text-sm text-[var(--text-primary)]"
          />
        </div>

        <div className="p-3 bg-[var(--bg-secondary)] rounded-xl border border-[var(--border-default)] flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-500" />
          <span>Local feed entry only: this adds a shortcut in your current browser session without uploading files to YouTube.</span>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-default)]">
          <Button id="upload-cancel-btn" variant="ghost" size="sm" onClick={() => setIsUploadModalOpen(false)}>
            Cancel
          </Button>
          <Button id="upload-publish-btn" type="submit" variant="primary" size="sm">
            <Check className="w-4 h-4" />
            <span>Add to Feed</span>
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
