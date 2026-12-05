'use client';

import React, { useMemo, useState } from 'react';
import {
  History,
  Clock,
  Heart,
  ListVideo,
  Plus,
  Trash2,
  Edit3,
  Play,
  FolderHeart,
  ArrowLeft,
  X,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { Video, Playlist } from '@/types';
import {
  Button,
  ConfirmDialog,
  Dialog,
  EmptyState,
  SearchInput,
  useToast,
} from '@/components/common';
import { VideoCard } from '@/components/Feed/VideoCard';

type LibraryTab = 'overview' | 'history' | 'watchLater' | 'liked' | 'playlists';

export const LibraryView: React.FC = () => {
  const {
    currentView,
    setCurrentView,
    videos,
    shorts,
    searchResults,
    savedVideosMap,
    historyVideoIds,
    removeHistoryItem,
    clearHistory,
    watchLaterIds,
    removeWatchLater,
    likedVideoIds,
    toggleLikeVideo,
    playlists,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    removeVideoFromPlaylist,
    playVideoById,
  } = useApp();

  const { showToast } = useToast();
  const [libraryQuery, setLibraryQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'views'>('recent');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmDeletePlaylist, setConfirmDeletePlaylist] = useState<Playlist | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<Playlist | null>(null);
  const [playlistTitleInput, setPlaylistTitleInput] = useState('');
  const [playlistDescInput, setPlaylistDescInput] = useState('');

  const activeTab: LibraryTab = useMemo(() => {
    if (currentView === 'history') return 'history';
    if (currentView === 'watchLater') return 'watchLater';
    if (currentView === 'liked') return 'liked';
    if (currentView === 'playlists') return 'playlists';
    return 'overview';
  }, [currentView]);

  const resolveVideo = useMemo(() => {
    return (id: string): Video | undefined => {
      if (savedVideosMap[id]) return savedVideosMap[id];
      return (
        videos.find((v) => v.id === id) ||
        shorts.find((s) => s.id === id) ||
        searchResults.find((v) => v.id === id)
      );
    };
  }, [savedVideosMap, videos, shorts, searchResults]);

  const filterAndSort = (list: Video[]) => {
    let result = [...list];
    if (libraryQuery.trim()) {
      const q = libraryQuery.toLowerCase();
      result = result.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          v.channelTitle.toLowerCase().includes(q)
      );
    }
    if (sortBy === 'title') {
      result.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortBy === 'views') {
      result.sort((a, b) => (b.views || 0) - (a.views || 0));
    }
    return result;
  };

  const historyVideos = useMemo(
    () =>
      filterAndSort(
        historyVideoIds.map(resolveVideo).filter((v): v is Video => Boolean(v))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [historyVideoIds, resolveVideo, libraryQuery, sortBy]
  );

  const watchLaterVideos = useMemo(
    () =>
      filterAndSort(
        watchLaterIds.map(resolveVideo).filter((v): v is Video => Boolean(v))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [watchLaterIds, resolveVideo, libraryQuery, sortBy]
  );

  const favoriteVideos = useMemo(
    () =>
      filterAndSort(
        likedVideoIds.map(resolveVideo).filter((v): v is Video => Boolean(v))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [likedVideoIds, resolveVideo, libraryQuery, sortBy]
  );

  const selectedPlaylist = useMemo(
    () => playlists.find((p) => p.id === selectedPlaylistId) || null,
    [playlists, selectedPlaylistId]
  );

  const selectedPlaylistVideos = useMemo(() => {
    if (!selectedPlaylist) return [];
    return filterAndSort(
      (selectedPlaylist.videoIds || [])
        .map(resolveVideo)
        .filter((v): v is Video => Boolean(v))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPlaylist, resolveVideo, libraryQuery, sortBy]);

  const handleSavePlaylistForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlistTitleInput.trim()) return;
    if (editingPlaylist) {
      renamePlaylist(editingPlaylist.id, playlistTitleInput.trim(), playlistDescInput);
      showToast('Playlist updated', 'success');
      setEditingPlaylist(null);
    } else {
      const created = createPlaylist(playlistTitleInput.trim(), playlistDescInput);
      if (created) showToast(`Playlist "${created.title}" created`, 'success');
      setCreateDialogOpen(false);
    }
    setPlaylistTitleInput('');
    setPlaylistDescInput('');
  };

  const renderVideoListWithRemove = (
    list: Video[],
    onRemove: (id: string) => void,
    removeLabel: string
  ) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-x-4 gap-y-7">
      {list.map((video) => (
        <div key={video.id} className="relative group/lib">
          <VideoCard video={video} />
          <button
            type="button"
            onClick={() => {
              onRemove(video.id);
              showToast(removeLabel, 'info');
            }}
            aria-label={`${removeLabel}: ${video.title}`}
            title={removeLabel}
            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-red-500 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Remove</span>
          </button>
        </div>
      ))}
    </div>
  );

  const tabs: { key: LibraryTab; view: 'library' | 'history' | 'watchLater' | 'liked' | 'playlists'; label: string; icon: React.ReactNode; count?: number }[] = [
    { key: 'overview', view: 'library', label: 'Overview', icon: <FolderHeart className="w-4 h-4" /> },
    { key: 'history', view: 'history', label: 'History', icon: <History className="w-4 h-4" />, count: historyVideoIds.length },
    { key: 'watchLater', view: 'watchLater', label: 'Watch Later', icon: <Clock className="w-4 h-4" />, count: watchLaterIds.length },
    { key: 'liked', view: 'liked', label: 'Favorites', icon: <Heart className="w-4 h-4" />, count: likedVideoIds.length },
    { key: 'playlists', view: 'playlists', label: 'Playlists', icon: <ListVideo className="w-4 h-4" />, count: playlists.length },
  ];

  return (
    <div className="p-4 sm:p-6 w-full max-w-[1920px] mx-auto min-h-[calc(100vh-8rem)] space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[var(--border-default)]">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
            Your Library
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
            Local watch history, saved playlists, Watch Later, and favorites stored in this browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full sm:w-64">
            <SearchInput
              value={libraryQuery}
              onChange={setLibraryQuery}
              placeholder="Filter library..."
              containerClassName="w-full"
              className="text-xs"
            />
          </div>

          <select
            aria-label="Sort library items"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'recent' | 'title' | 'views')}
            className="h-10 px-3 rounded-full bg-[var(--bg-secondary)] border border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--focus-ring)] cursor-pointer"
          >
            <option value="recent">Recently Added</option>
            <option value="title">Title (A-Z)</option>
            <option value="views">Most Views</option>
          </select>

          <Button
            id="library-new-playlist-btn"
            variant="primary"
            size="md"
            onClick={() => {
              setEditingPlaylist(null);
              setPlaylistTitleInput('');
              setPlaylistDescInput('');
              setCreateDialogOpen(true);
            }}
          >
            <Plus className="w-4 h-4" />
            <span>New Playlist</span>
          </Button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist">
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSelectedPlaylistId(null);
                setCurrentView(tab.view);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--text-primary)] text-[var(--bg-main)]'
                  : 'bg-[var(--bg-chip)] hover:bg-[var(--bg-chip-hover)] text-[var(--text-primary)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span className={`text-[11px] font-mono ${active ? 'opacity-80' : 'text-[var(--text-secondary)]'}`}>
                  ({tab.count})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          {/* Recently Watched */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                <History className="w-5 h-5 text-[#FF0033]" />
                <span>Recently Watched</span>
              </h2>
              {historyVideos.length > 0 && (
                <Button variant="ghost" size="xs" onClick={() => setCurrentView('history')}>
                  View all
                </Button>
              )}
            </div>
            {historyVideos.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-center text-xs text-[var(--text-secondary)]">
                Videos you watch will appear here automatically.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {historyVideos.slice(0, 4).map((video) => (
                  <VideoCard key={`ov-hist-${video.id}`} video={video} />
                ))}
              </div>
            )}
          </section>

          {/* Watch Later */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                <Clock className="w-5 h-5 text-emerald-500" />
                <span>Watch Later</span>
              </h2>
              {watchLaterVideos.length > 0 && (
                <Button variant="ghost" size="xs" onClick={() => setCurrentView('watchLater')}>
                  View all
                </Button>
              )}
            </div>
            {watchLaterVideos.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-center text-xs text-[var(--text-secondary)]">
                Save videos to Watch Later from any card or watch page.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {watchLaterVideos.slice(0, 4).map((video) => (
                  <VideoCard key={`ov-wl-${video.id}`} video={video} />
                ))}
              </div>
            )}
          </section>

          {/* Playlists */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                <ListVideo className="w-5 h-5 text-blue-500" />
                <span>Playlists</span>
              </h2>
              {playlists.length > 0 && (
                <Button variant="ghost" size="xs" onClick={() => setCurrentView('playlists')}>
                  Manage all
                </Button>
              )}
            </div>
            {playlists.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-center text-xs text-[var(--text-secondary)]">
                No playlists created yet. Click &ldquo;New Playlist&rdquo; to organize videos.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {playlists.slice(0, 4).map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => {
                      setSelectedPlaylistId(pl.id);
                      setCurrentView('playlists');
                    }}
                    className="text-left p-4 rounded-2xl bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-default)] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <ListVideo className="w-5 h-5 text-[#FF0033]" />
                      <span className="text-xs font-mono text-[var(--text-secondary)]">
                        {pl.videoIds?.length || 0} videos
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[var(--text-primary)] truncate">{pl.title}</p>
                    {pl.description && (
                      <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{pl.description}</p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[var(--text-secondary)]">
              {historyVideos.length} {historyVideos.length === 1 ? 'video' : 'videos'} in watch history
            </p>
            {historyVideoIds.length > 0 && (
              <Button
                id="clear-watch-history-btn"
                variant="danger"
                size="sm"
                onClick={() => setConfirmClearOpen(true)}
              >
                <Trash2 className="w-4 h-4" />
                <span>Clear History</span>
              </Button>
            )}
          </div>

          {historyVideos.length === 0 ? (
            <EmptyState
              icon={<History className="w-7 h-7" />}
              title="No watch history"
              description={libraryQuery ? 'No history entries match your filter.' : 'Videos you watch will be logged locally here.'}
              actionLabel={libraryQuery ? 'Clear filter' : 'Browse Home'}
              onAction={() => (libraryQuery ? setLibraryQuery('') : setCurrentView('home'))}
            />
          ) : (
            renderVideoListWithRemove(historyVideos, removeHistoryItem, 'Removed from history')
          )}
        </div>
      )}

      {/* WATCH LATER */}
      {activeTab === 'watchLater' && (
        <div className="space-y-4">
          {watchLaterVideos.length === 0 ? (
            <EmptyState
              icon={<Clock className="w-7 h-7" />}
              title="Watch Later is empty"
              description={libraryQuery ? 'No Watch Later entries match your filter.' : 'Save videos to watch them when you have time.'}
              actionLabel={libraryQuery ? 'Clear filter' : 'Browse Home'}
              onAction={() => (libraryQuery ? setLibraryQuery('') : setCurrentView('home'))}
            />
          ) : (
            renderVideoListWithRemove(watchLaterVideos, removeWatchLater, 'Removed from Watch Later')
          )}
        </div>
      )}

      {/* FAVORITES / LIKED */}
      {activeTab === 'liked' && (
        <div className="space-y-4">
          {favoriteVideos.length === 0 ? (
            <EmptyState
              icon={<Heart className="w-7 h-7" />}
              title="No favorite videos yet"
              description={libraryQuery ? 'No favorite videos match your filter.' : 'Videos you like will appear in Favorites.'}
              actionLabel={libraryQuery ? 'Clear filter' : 'Explore Trending'}
              onAction={() => (libraryQuery ? setLibraryQuery('') : setCurrentView('trending'))}
            />
          ) : (
            renderVideoListWithRemove(favoriteVideos, (id) => toggleLikeVideo(id), 'Removed from Favorites')
          )}
        </div>
      )}

      {/* PLAYLISTS */}
      {activeTab === 'playlists' && (
        <div>
          {selectedPlaylist ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)]">
                <div className="flex items-center gap-3 min-w-0">
                  <Button variant="ghost" size="sm" onClick={() => setSelectedPlaylistId(null)}>
                    <ArrowLeft className="w-4 h-4" />
                    <span>All Playlists</span>
                  </Button>
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-[var(--text-primary)] truncate">
                      {selectedPlaylist.title}
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {selectedPlaylistVideos.length} {selectedPlaylistVideos.length === 1 ? 'video' : 'videos'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {selectedPlaylistVideos.length > 0 && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => playVideoById(selectedPlaylistVideos[0].id, selectedPlaylistVideos[0])}
                    >
                      <Play className="w-4 h-4" />
                      <span>Play First</span>
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setEditingPlaylist(selectedPlaylist);
                      setPlaylistTitleInput(selectedPlaylist.title);
                      setPlaylistDescInput(selectedPlaylist.description || '');
                    }}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Rename</span>
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setConfirmDeletePlaylist(selectedPlaylist)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </Button>
                </div>
              </div>

              {selectedPlaylistVideos.length === 0 ? (
                <EmptyState
                  icon={<ListVideo className="w-7 h-7" />}
                  title="This playlist is empty"
                  description="Use the menu on any video card or Watch page to add videos to this playlist."
                  actionLabel="Browse Home"
                  onAction={() => setCurrentView('home')}
                />
              ) : (
                renderVideoListWithRemove(
                  selectedPlaylistVideos,
                  (vidId) => removeVideoFromPlaylist(selectedPlaylist.id, vidId),
                  `Removed from "${selectedPlaylist.title}"`
                )
              )}
            </div>
          ) : playlists.length === 0 ? (
            <EmptyState
              icon={<ListVideo className="w-7 h-7" />}
              title="No playlists yet"
              description="Create local playlists to group tutorials, music, or watchlists."
              actionLabel="Create Playlist"
              onAction={() => {
                setEditingPlaylist(null);
                setPlaylistTitleInput('');
                setPlaylistDescInput('');
                setCreateDialogOpen(true);
              }}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {playlists.map((pl) => {
                const count = pl.videoIds?.length || 0;
                const firstVid = pl.videoIds?.[0] ? resolveVideo(pl.videoIds[0]) : undefined;
                const thumb = firstVid?.thumbnailUrl || pl.thumbnailUrl;
                return (
                  <div
                    key={pl.id}
                    className="rounded-2xl overflow-hidden bg-[var(--bg-secondary)] border border-[var(--border-default)] flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPlaylistId(pl.id)}
                      className="relative aspect-video bg-neutral-900 w-full text-left cursor-pointer group overflow-hidden"
                    >
                      {thumb ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumb}
                          alt={pl.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[var(--text-secondary)]">
                          <ListVideo className="w-10 h-10 opacity-40" />
                        </div>
                      )}
                      <div className="absolute inset-y-0 right-0 w-24 bg-black/75 backdrop-blur-xs text-white flex flex-col items-center justify-center">
                        <ListVideo className="w-5 h-5 mb-1" />
                        <span className="text-xs font-bold">{count}</span>
                        <span className="text-[10px] opacity-80">videos</span>
                      </div>
                    </button>

                    <div className="p-3.5 flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedPlaylistId(pl.id)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">{pl.title}</h3>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                          {pl.description || `${count} ${count === 1 ? 'video' : 'videos'}`}
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPlaylist(pl);
                            setPlaylistTitleInput(pl.title);
                            setPlaylistDescInput(pl.description || '');
                          }}
                          aria-label={`Rename ${pl.title}`}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePlaylist(pl)}
                          aria-label={`Delete ${pl.title}`}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Create / Rename Playlist Dialog */}
      <Dialog
        isOpen={createDialogOpen || Boolean(editingPlaylist)}
        onClose={() => {
          setCreateDialogOpen(false);
          setEditingPlaylist(null);
        }}
        title={editingPlaylist ? 'Edit Playlist' : 'Create Playlist'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSavePlaylistForm} className="p-5 space-y-4">
          <div>
            <label
              htmlFor="playlist-title-input"
              className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
            >
              Playlist Name
            </label>
            <input
              id="playlist-title-input"
              type="text"
              required
              autoFocus
              maxLength={100}
              value={playlistTitleInput}
              onChange={(e) => setPlaylistTitleInput(e.target.value)}
              placeholder="e.g. Frontend Deep Dives"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--focus-ring)]"
            />
          </div>

          <div>
            <label
              htmlFor="playlist-desc-input"
              className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
            >
              Description (optional)
            </label>
            <textarea
              id="playlist-desc-input"
              rows={2}
              maxLength={300}
              value={playlistDescInput}
              onChange={(e) => setPlaylistDescInput(e.target.value)}
              placeholder="Notes about this playlist..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--focus-ring)] resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setCreateDialogOpen(false);
                setEditingPlaylist(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={!playlistTitleInput.trim()}>
              {editingPlaylist ? 'Save Changes' : 'Create Playlist'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Clear History Confirmation */}
      <ConfirmDialog
        isOpen={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          clearHistory();
          showToast('Watch history cleared', 'info');
        }}
        title="Clear watch history?"
        message="This will permanently remove all watch history items stored in this browser."
        confirmLabel="Clear History"
      />

      {/* Delete Playlist Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(confirmDeletePlaylist)}
        onClose={() => setConfirmDeletePlaylist(null)}
        onConfirm={() => {
          if (confirmDeletePlaylist) {
            deletePlaylist(confirmDeletePlaylist.id);
            if (selectedPlaylistId === confirmDeletePlaylist.id) {
              setSelectedPlaylistId(null);
            }
            showToast(`Deleted playlist "${confirmDeletePlaylist.title}"`, 'info');
          }
        }}
        title="Delete playlist?"
        message={`Are you sure you want to delete "${confirmDeletePlaylist?.title}"? Videos in Watch Later or History will not be affected.`}
        confirmLabel="Delete Playlist"
      />
    </div>
  );
};
