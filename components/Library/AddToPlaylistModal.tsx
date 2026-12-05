'use client';

import React, { useState } from 'react';
import { ListPlus, Check, Plus, Clock } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Button, Dialog, useToast } from '@/components/common';

export const AddToPlaylistModal: React.FC = () => {
  const {
    playlistModalVideo,
    setPlaylistModalVideo,
    playlists,
    createPlaylist,
    addVideoToPlaylist,
    removeVideoFromPlaylist,
    watchLaterIds,
    toggleWatchLater,
  } = useApp();
  const { showToast } = useToast();
  const [newTitle, setNewTitle] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  if (!playlistModalVideo) return null;

  const isInWatchLater = watchLaterIds.includes(playlistModalVideo.id);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const pl = createPlaylist(newTitle.trim(), undefined, playlistModalVideo);
    if (pl) {
      showToast(`Created "${pl.title}" and added video`, 'success');
      setNewTitle('');
      setShowCreateForm(false);
    }
  };

  return (
    <Dialog
      isOpen={Boolean(playlistModalVideo)}
      onClose={() => setPlaylistModalVideo(null)}
      title="Save video to..."
      maxWidthClass="max-w-sm"
    >
      <div className="p-4 space-y-3">
        {/* Watch Later quick toggle */}
        <button
          type="button"
          onClick={() => {
            toggleWatchLater(playlistModalVideo.id, playlistModalVideo);
            showToast(
              isInWatchLater ? 'Removed from Watch Later' : 'Saved to Watch Later',
              'info'
            );
          }}
          className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-default)] text-sm font-medium text-[var(--text-primary)] cursor-pointer transition-colors"
        >
          <span className="flex items-center gap-3">
            <Clock className="w-4 h-4 text-[var(--text-secondary)]" />
            <span>Watch Later</span>
          </span>
          <span
            className={`w-5 h-5 rounded-md flex items-center justify-center border ${
              isInWatchLater
                ? 'bg-[#FF0033] border-[#FF0033] text-white'
                : 'border-[var(--border-default)]'
            }`}
          >
            {isInWatchLater && <Check className="w-3.5 h-3.5" />}
          </span>
        </button>

        {/* User Playlists */}
        <div className="space-y-1.5 max-h-56 overflow-y-auto">
          {playlists.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] text-center py-4">
              No custom playlists yet. Create one below.
            </p>
          ) : (
            playlists.map((pl) => {
              const inPlaylist = (pl.videoIds || []).includes(playlistModalVideo.id);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    if (inPlaylist) {
                      removeVideoFromPlaylist(pl.id, playlistModalVideo.id);
                      showToast(`Removed from "${pl.title}"`, 'info');
                    } else {
                      addVideoToPlaylist(pl.id, playlistModalVideo);
                      showToast(`Added to "${pl.title}"`, 'success');
                    }
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-sm text-[var(--text-primary)] cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <ListPlus className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                    <span className="truncate font-medium">{pl.title}</span>
                  </span>
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                      inPlaylist
                        ? 'bg-[#FF0033] border-[#FF0033] text-white'
                        : 'border-[var(--border-default)]'
                    }`}
                  >
                    {inPlaylist && <Check className="w-3.5 h-3.5" />}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Create new playlist inline */}
        <div className="pt-2 border-t border-[var(--border-default)]">
          {showCreateForm ? (
            <form onSubmit={handleCreate} className="space-y-2.5">
              <input
                type="text"
                autoFocus
                maxLength={100}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Enter playlist name..."
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--focus-ring)]"
              />
              <div className="flex items-center justify-end gap-2">
                <Button variant="ghost" size="xs" onClick={() => setShowCreateForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="xs" disabled={!newTitle.trim()}>
                  Create
                </Button>
              </div>
            </form>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => setShowCreateForm(true)}
            >
              <Plus className="w-4 h-4" />
              <span>Create New Playlist</span>
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
};
