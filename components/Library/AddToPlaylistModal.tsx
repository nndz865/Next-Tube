'use client';

import React, { useState } from 'react';
import { X, Plus, Folder, ListVideo, Check, Clock } from 'lucide-react';
import { useApp } from '@/context/AppContext';

export const AddToPlaylistModal: React.FC = () => {
  const {
    playlistModalVideo,
    setPlaylistModalVideo,
    playlists,
    playlistFolders,
    watchLaterIds,
    toggleWatchLater,
    createPlaylist,
    addVideoToPlaylist,
    removeVideoFromPlaylist,
  } = useApp();

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState<string>('');

  if (!playlistModalVideo) return null;

  const isWatchLater = watchLaterIds.includes(playlistModalVideo.id);
  const folderNameMap = new Map(playlistFolders.map((f) => [f.id, f]));

  const handleCreateAndAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const created = createPlaylist(trimmed, selectedFolderId || null);
    addVideoToPlaylist(created.id, playlistModalVideo);
    setNewTitle('');
    setSelectedFolderId('');
    setShowCreateForm(false);
  };

  return (
    <div
      id="add-to-playlist-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-to-playlist-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={() => setPlaylistModalVideo(null)}
    >
      <div
        className="bg-[var(--bg-main)] border border-[var(--border-default)] rounded-[var(--radius-card)] max-w-sm w-full p-5 shadow-2xl animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--border-default)]">
          <div className="min-w-0 pr-2">
            <h2 id="add-to-playlist-title" className="text-sm font-bold text-gray-900 dark:text-white">
              Save video to...
            </h2>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
              {playlistModalVideo.title}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPlaylistModalVideo(null)}
            aria-label="Close save to playlist modal"
            className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
          {/* Watch Later Built-in List */}
          <button
            type="button"
            onClick={() => toggleWatchLater(playlistModalVideo.id, playlistModalVideo)}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-emerald-500" />
              <span className="text-xs font-semibold text-gray-900 dark:text-white">Watch Later</span>
            </div>
            <div
              className={`w-4.5 h-4.5 rounded flex items-center justify-center border ${
                isWatchLater
                  ? 'accent-bg accent-border text-white'
                  : 'border-gray-300 dark:border-gray-600'
              }`}
            >
              {isWatchLater && <Check className="w-3 h-3 stroke-[3]" />}
            </div>
          </button>

          {/* Custom Playlists */}
          {playlists.length === 0 ? (
            <p className="text-[11px] text-gray-500 dark:text-gray-400 text-center py-4">
              No custom playlists yet. Create one below.
            </p>
          ) : (
            playlists.map((pl) => {
              const isInPlaylist = pl.videoIds.includes(playlistModalVideo.id);
              const folder = pl.folderId ? folderNameMap.get(pl.folderId) : null;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    if (isInPlaylist) {
                      removeVideoFromPlaylist(pl.id, playlistModalVideo.id);
                    } else {
                      addVideoToPlaylist(pl.id, playlistModalVideo);
                    }
                  }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ListVideo className="w-4 h-4 text-gray-500 shrink-0" />
                    <div className="min-w-0 text-left">
                      <p className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                        {pl.title}
                      </p>
                      <div className="flex items-center gap-1.5 text-[10px] text-gray-500 dark:text-gray-400">
                        <span>{pl.videoIds.length} videos</span>
                        {folder && (
                          <span className="inline-flex items-center gap-0.5">
                            &bull; <Folder className="w-2.5 h-2.5" style={{ color: folder.color }} />{' '}
                            {folder.name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`w-4.5 h-4.5 rounded flex items-center justify-center border shrink-0 ${
                      isInPlaylist
                        ? 'accent-bg accent-border text-white'
                        : 'border-gray-300 dark:border-gray-600'
                    }`}
                  >
                    {isInPlaylist && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Create New Playlist Section */}
        <div className="mt-3 pt-3 border-t border-[var(--border-default)]">
          {showCreateForm ? (
            <form onSubmit={handleCreateAndAdd} className="space-y-2.5">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Playlist name..."
                maxLength={120}
                autoFocus
                className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-[var(--accent)]"
              />
              {playlistFolders.length > 0 && (
                <select
                  value={selectedFolderId}
                  onChange={(e) => setSelectedFolderId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200"
                >
                  <option value="">No folder (Root)</option>
                  {playlistFolders.map((f) => (
                    <option key={f.id} value={f.id}>
                      Folder: {f.name}
                    </option>
                  ))}
                </select>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-3 py-1.5 text-xs font-semibold text-gray-500 hover:text-gray-800 dark:hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newTitle.trim()}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white accent-bg disabled:opacity-40 cursor-pointer"
                >
                  Create &amp; Save
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold text-gray-800 dark:text-gray-200 bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-default)] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create new playlist</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
