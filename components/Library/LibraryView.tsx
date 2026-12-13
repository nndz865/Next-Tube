'use client';

import React, { useState, useMemo, useEffect, useCallback, useDeferredValue } from 'react';
import {
  FolderHeart,
  FolderPlus,
  Folder,
  ListVideo,
  Plus,
  Trash2,
  Sparkles,
  Clock,
  ThumbsUp,
  History,
  Radio,
  Tv,
  Bookmark,
  Search,
  ArrowUpDown,
  Filter,
  CopyCheck,
  HardDrive,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Play,
  ArrowLeft,
  Pencil,
  X,
  RefreshCw,
  Users,
  Lock,
  Unlock,
  QrCode,
  BarChart3,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import {
  CustomPlaylist,
  DurationFilter,
  LibrarySortOption,
  SmartCollection,
  Video,
  WatchedFilter,
} from '@/types';
import {
  computeSmartCollections,
  detectDuplicates,
  sortAndFilterVideos,
} from '@/lib/library';
import {
  BackupValidationResult,
  validateAndParseBackup,
} from '@/lib/backup';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  EncryptedBackupEnvelope,
  isEncryptedBackupPayload,
} from '@/lib/crypto-backup';
import {
  parseExternalSubscriptions,
  SubscriptionImportFormat,
  SubscriptionImportResult,
} from '@/lib/subscription-import';
import { getStorageUsageReport, StorageEstimateReport } from '@/lib/indexedDB';
import { VideoCard } from '@/components/Feed/VideoCard';
import { SmoothThumbnail } from '@/components/Feed/SmoothThumbnail';
import { DeviceSyncModal } from '@/components/Library/DeviceSyncModal';
import { WatchStatsPanel } from '@/components/Library/WatchStatsPanel';

type LibraryTab = 'playlists' | 'smart' | 'all' | 'insights' | 'tools';

const FOLDER_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899'];

const SUB_IMPORT_FORMAT_LABELS: Record<SubscriptionImportFormat, string> = {
  'youtube-takeout-csv': 'YouTube Takeout (CSV)',
  'newpipe-json': 'NewPipe (JSON)',
  'freetube-json': 'FreeTube (JSON / DB)',
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const LibraryView: React.FC = () => {
  const {
    videos,
    savedVideosMap,
    historyVideoIds,
    watchLaterIds,
    likedVideoIds,
    watchProgressMap,
    playlists,
    playlistFolders,
    createFolder,
    renameFolder,
    deleteFolder,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
    removeVideoFromPlaylist,
    playVideoById,
    deduplicateLibrary,
    exportFullBackup,
    importValidatedBackup,
    importSubscriptions,
    pruneUnusedSavedVideos,
    clearHistory,
    clearSearchHistory,
    searchHistoryEntries,
    setCurrentView,
    setSearchQuery,
    personalization,
  } = useApp();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<LibraryTab>('playlists');
  const [isDeviceSyncOpen, setIsDeviceSyncOpen] = useState(false);
  const [selectedFolderId, setSelectedFolderId] = useState<string | 'all' | 'root'>('all');
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [activeSmartId, setActiveSmartId] = useState<string | null>(null);

  // Create Folder / Playlist inline forms
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState(FOLDER_COLORS[1]);
  const [showNewPlaylist, setShowNewPlaylist] = useState(false);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [newPlaylistFolder, setNewPlaylistFolder] = useState<string>('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');

  // Sorting & filtering state
  const [filterQuery, setFilterQuery] = useState('');
  const deferredFilterQuery = useDeferredValue(filterQuery);
  const [sortBy, setSortBy] = useState<LibrarySortOption>('recent');
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [watchedFilter, setWatchedFilter] = useState<WatchedFilter>('all');

  // Tools state (duplicates, backup/restore, encrypted backup, storage)
  const [toolNotice, setToolNotice] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<BackupValidationResult | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [useEncryptedExport, setUseEncryptedExport] = useState(false);
  const [exportPassphrase, setExportPassphrase] = useState('');
  const [isExportingEncrypted, setIsExportingEncrypted] = useState(false);
  const [pendingEncryptedBackup, setPendingEncryptedBackup] = useState<EncryptedBackupEnvelope | null>(null);
  const [importPassphrase, setImportPassphrase] = useState('');
  const [decryptError, setDecryptError] = useState<string | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [subImportPreview, setSubImportPreview] = useState<SubscriptionImportResult | null>(null);
  const [storageReport, setStorageReport] = useState<StorageEstimateReport | null>(null);
  const [isLoadingStorage, setIsLoadingStorage] = useState(false);

  const isCompact = personalization.density === 'compact';
  const gridClass = isCompact
    ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3'
    : 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5';

  const videosById = useMemo(() => {
    const map = new Map<string, Video>();
    for (const v of videos) {
      map.set(v.id, v);
    }
    return map;
  }, [videos]);

  const resolveVideo = useCallback(
    (id: string): Video | undefined => {
      return savedVideosMap[id] || videosById.get(id);
    },
    [savedVideosMap, videosById]
  );

  // All local library videos deduplicated by id
  const allLibraryVideos = useMemo(() => {
    const allIds = Array.from(
      new Set([
        ...watchLaterIds,
        ...likedVideoIds,
        ...historyVideoIds,
        ...playlists.flatMap((p) => p.videoIds),
      ])
    );
    return allIds.map(resolveVideo).filter((v): v is Video => Boolean(v));
  }, [watchLaterIds, likedVideoIds, historyVideoIds, playlists, resolveVideo]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    allLibraryVideos.forEach((v) => {
      if (v.category) set.add(v.category);
    });
    return Array.from(set).sort();
  }, [allLibraryVideos]);

  const historySet = useMemo(() => new Set(historyVideoIds), [historyVideoIds]);

  const filteredAllVideos = useMemo(
    () =>
      sortAndFilterVideos(allLibraryVideos, {
        query: deferredFilterQuery,
        sortBy,
        durationFilter,
        categoryFilter,
        watchedFilter,
        historyIds: historySet,
      }),
    [allLibraryVideos, deferredFilterQuery, sortBy, durationFilter, categoryFilter, watchedFilter, historySet]
  );

  const smartCollections = useMemo(
    () =>
      computeSmartCollections({
        savedVideosMap,
        historyVideoIds,
        likedVideoIds,
        watchLaterIds,
        watchProgressMap,
      }),
    [savedVideosMap, historyVideoIds, likedVideoIds, watchLaterIds, watchProgressMap]
  );

  const duplicateReport = useMemo(
    () =>
      detectDuplicates({
        historyVideoIds,
        watchLaterIds,
        likedVideoIds,
        playlists,
        savedVideosMap,
      }),
    [historyVideoIds, watchLaterIds, likedVideoIds, playlists, savedVideosMap]
  );

  const activePlaylist: CustomPlaylist | null = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) || null,
    [playlists, activePlaylistId]
  );

  const activeSmartCollection: SmartCollection | null = useMemo(
    () => smartCollections.find((c) => c.id === activeSmartId) || null,
    [smartCollections, activeSmartId]
  );

  const visiblePlaylists = useMemo(() => {
    if (selectedFolderId === 'all') return playlists;
    if (selectedFolderId === 'root') return playlists.filter((p) => !p.folderId);
    return playlists.filter((p) => p.folderId === selectedFolderId);
  }, [playlists, selectedFolderId]);

  const refreshStorageReport = useCallback(async () => {
    setIsLoadingStorage(true);
    try {
      const report = await getStorageUsageReport();
      setStorageReport(report);
    } finally {
      setIsLoadingStorage(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'tools') return;
    let cancelled = false;
    getStorageUsageReport()
      .then((report) => {
        if (!cancelled) setStorageReport(report);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const flashNotice = (msg: string) => {
    setToolNotice(msg);
    setTimeout(() => setToolNotice(null), 4000);
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    createFolder(newFolderName.trim(), newFolderColor);
    setNewFolderName('');
    setShowNewFolder(false);
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistTitle.trim()) return;
    createPlaylist(
      newPlaylistTitle.trim(),
      newPlaylistFolder || (selectedFolderId !== 'all' && selectedFolderId !== 'root' ? selectedFolderId : null),
      newPlaylistDesc.trim() || undefined
    );
    setNewPlaylistTitle('');
    setNewPlaylistDesc('');
    setNewPlaylistFolder('');
    setShowNewPlaylist(false);
  };

  const handleExportJson = async () => {
    const payload = exportFullBackup();
    const rawJson = JSON.stringify(payload, null, 2);
    const dateStamp = new Date().toISOString().slice(0, 10);

    if (useEncryptedExport) {
      if (exportPassphrase.trim().length < 4) {
        flashNotice('Enter a passphrase of at least 4 characters for encrypted backup.');
        return;
      }
      setIsExportingEncrypted(true);
      try {
        const envelope = await encryptBackupPayload(rawJson, exportPassphrase);
        const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `nexttube_backup_${dateStamp}.enc.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        setExportPassphrase('');
        flashNotice('AES-256-GCM encrypted backup exported locally.');
      } catch (err) {
        flashNotice(err instanceof Error ? err.message : 'Encryption failed.');
      } finally {
        setIsExportingEncrypted(false);
      }
      return;
    }

    const blob = new Blob([rawJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexttube_backup_${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    flashNotice('Full local backup exported successfully.');
  };

  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setDecryptError(null);
      setPendingEncryptedBackup(null);
      setImportPassphrase('');
      try {
        const parsed = JSON.parse(text);
        if (isEncryptedBackupPayload(parsed)) {
          setImportPreview(null);
          setPendingEncryptedBackup(parsed);
          return;
        }
      } catch {
        // Fall through to standard validator for clean error reporting
      }
      const validation = validateAndParseBackup(text);
      setImportPreview(validation);
    };
    reader.onerror = () => {
      setImportPreview({ ok: false, error: 'Could not read the selected file.' });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDecryptPendingBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEncryptedBackup) return;
    setIsDecrypting(true);
    setDecryptError(null);
    try {
      const plaintext = await decryptBackupPayload(pendingEncryptedBackup, importPassphrase);
      const validation = validateAndParseBackup(plaintext);
      setImportPreview(validation);
      if (validation.ok) {
        setPendingEncryptedBackup(null);
        setImportPassphrase('');
      }
    } catch (err) {
      setDecryptError(err instanceof Error ? err.message : 'Decryption failed.');
    } finally {
      setIsDecrypting(false);
    }
  };

  const handleConfirmImport = () => {
    if (!importPreview || !importPreview.ok) return;
    importValidatedBackup(importPreview.data, importMode);
    setImportPreview(null);
    flashNotice(`Backup restored using ${importMode === 'merge' ? 'Merge' : 'Replace'} mode.`);
    refreshStorageReport();
  };

  const handleSubImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setSubImportPreview(parseExternalSubscriptions(text, file.name));
    };
    reader.onerror = () => {
      setSubImportPreview({ ok: false, error: 'Could not read the selected subscription file.' });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmSubImport = () => {
    if (!subImportPreview || !subImportPreview.ok) return;
    const result = importSubscriptions(subImportPreview.channels);
    setSubImportPreview(null);
    flashNotice(
      result.addedCount > 0
        ? `Imported ${result.addedCount} new channel subscription${result.addedCount === 1 ? '' : 's'}${
            result.alreadySubscribedCount > 0
              ? ` (${result.alreadySubscribedCount} already subscribed)`
              : ''
          }.`
        : `All ${result.alreadySubscribedCount} channels in that file are already subscribed.`
    );
    refreshStorageReport();
  };

  const renderSmartIcon = (icon: SmartCollection['icon']) => {
    switch (icon) {
      case 'clock':
        return <Clock className="w-4 h-4 text-amber-500" />;
      case 'sparkles':
        return <Sparkles className="w-4 h-4 text-purple-500" />;
      case 'history':
        return <History className="w-4 h-4 text-blue-500" />;
      case 'bookmark':
        return <Bookmark className="w-4 h-4 text-emerald-500" />;
      case 'radio':
        return <Radio className="w-4 h-4 text-red-500" />;
      case 'tv':
        return <Tv className="w-4 h-4 text-indigo-500" />;
      default:
        return <Sparkles className="w-4 h-4 accent-text" />;
    }
  };

  // Detail view for an open Custom Playlist (independent of Tab 3 filter controls)
  if (activePlaylist) {
    const plVideos = activePlaylist.videoIds
      .map(resolveVideo)
      .filter((v): v is Video => Boolean(v));

    return (
      <div className="p-4 sm:p-6 max-w-[1920px] mx-auto min-h-[calc(100vh-8rem)]">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-[var(--border-default)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActivePlaylistId(null)}
              className="p-2 rounded-full hover:bg-[var(--bg-hover)] text-gray-700 dark:text-gray-200 cursor-pointer"
              aria-label="Back to playlists"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-gray-900 dark:text-white truncate">
                {activePlaylist.title}
              </h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {activePlaylist.videoIds.length} videos
                {activePlaylist.description ? ` • ${activePlaylist.description}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {playlistFolders.length > 0 && (
              <select
                aria-label="Move playlist to folder"
                value={activePlaylist.folderId || ''}
                onChange={(e) =>
                  updatePlaylist(activePlaylist.id, { folderId: e.target.value || null })
                }
                className="px-3 py-1.5 text-xs rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200"
              >
                <option value="">No Folder (Root)</option>
                {playlistFolders.map((f) => (
                  <option key={f.id} value={f.id}>
                    Folder: {f.name}
                  </option>
                ))}
              </select>
            )}
            {plVideos.length > 0 && (
              <button
                type="button"
                onClick={() => playVideoById(plVideos[0].id, plVideos[0])}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold text-white accent-bg cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Play First</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                deletePlaylist(activePlaylist.id);
                setActivePlaylistId(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {plVideos.length === 0 ? (
          <div className="py-16 text-center text-xs text-gray-500 dark:text-gray-400">
            <ListVideo className="w-10 h-10 mx-auto mb-2 opacity-40" />
            <p className="font-semibold text-sm text-gray-800 dark:text-gray-200">Playlist is empty</p>
            <p className="mt-1">Use the &quot;Add to Playlist&quot; button on any video card or watch page.</p>
          </div>
        ) : (
          <div className={gridClass}>
            {plVideos.map((v) => (
              <div key={`plv-${v.id}`} className="relative group/plitem">
                <VideoCard video={v} />
                <button
                  type="button"
                  onClick={() => removeVideoFromPlaylist(activePlaylist.id, v.id)}
                  title="Remove from playlist"
                  className="mt-1.5 text-[11px] font-medium text-gray-500 hover:text-red-500 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove from playlist</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Detail view for an open Smart Collection (independent of Tab 3 filter controls)
  if (activeSmartCollection) {
    const colVideos = activeSmartCollection.videos;

    return (
      <div className="p-4 sm:p-6 max-w-[1920px] mx-auto min-h-[calc(100vh-8rem)]">
        <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-[var(--border-default)]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveSmartId(null)}
              className="p-2 rounded-full hover:bg-[var(--bg-hover)] text-gray-700 dark:text-gray-200 cursor-pointer"
              aria-label="Back to smart collections"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                {renderSmartIcon(activeSmartCollection.icon)}
                <span>{activeSmartCollection.title}</span>
              </h1>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {activeSmartCollection.subtitle} &bull; {colVideos.length} videos
              </p>
            </div>
          </div>
        </div>

        <div className={gridClass}>
          {colVideos.map((v) => (
            <VideoCard key={`smartv-${v.id}`} video={v} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-[1920px] mx-auto min-h-[calc(100vh-8rem)]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-5 border-b border-[var(--border-default)] gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl accent-soft-bg accent-text flex items-center justify-center">
            <FolderHeart className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
              {t('views.libraryTitle')}
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {playlists.length} playlists &bull; {playlistFolders.length} folders &bull; {allLibraryVideos.length} local videos
            </p>
          </div>
        </div>

        {/* Quick Links to Built-in Lists */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            id="library-open-device-sync-btn"
            onClick={() => setIsDeviceSyncOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl accent-bg text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>{t('sync.openBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setCurrentView('watchLater');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-xs font-semibold text-gray-800 dark:text-gray-200 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-emerald-500" />
            <span>{t('views.watchLater')} ({watchLaterIds.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setCurrentView('liked');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-xs font-semibold text-gray-800 dark:text-gray-200 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ThumbsUp className="w-3.5 h-3.5 text-rose-500" />
            <span>{t('nav.liked')} ({likedVideoIds.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setCurrentView('history');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-xs font-semibold text-gray-800 dark:text-gray-200 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-amber-500" />
            <span>{t('nav.history')} ({historyVideoIds.length})</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-5 scrollbar-none">
        {[
          { id: 'playlists' as LibraryTab, label: t('views.playlistsFolders'), icon: ListVideo },
          { id: 'smart' as LibraryTab, label: `${t('views.smartCollections')} (${smartCollections.length})`, icon: Sparkles },
          { id: 'all' as LibraryTab, label: `${t('views.allLocalVideos')} (${allLibraryVideos.length})`, icon: Filter },
          { id: 'insights' as LibraryTab, label: t('insights.tab'), icon: BarChart3 },
          {
            id: 'tools' as LibraryTab,
            label:
              duplicateReport.totalDuplicates > 0
                ? `${t('views.maintenanceBackup')} (${duplicateReport.totalDuplicates})`
                : t('views.maintenanceBackup'),
            icon: HardDrive,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`library-tab-${tab.id}`}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? 'text-white shadow-xs accent-bg'
                  : 'bg-[var(--bg-secondary)] text-gray-700 dark:text-gray-300 border border-[var(--border-default)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PLAYLISTS & FOLDERS */}
      {activeTab === 'playlists' && (
        <div className="space-y-6">
          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedFolderId('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  selectedFolderId === 'all'
                    ? 'accent-soft-bg accent-text border accent-border'
                    : 'bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-700 dark:text-gray-300'
                }`}
              >
                All ({playlists.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedFolderId('root')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  selectedFolderId === 'root'
                    ? 'accent-soft-bg accent-text border accent-border'
                    : 'bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-700 dark:text-gray-300'
                }`}
              >
                Unfiled ({playlists.filter((p) => !p.folderId).length})
              </button>
              {playlistFolders.map((folder) => {
                const count = playlists.filter((p) => p.folderId === folder.id).length;
                const isSelected = selectedFolderId === folder.id;
                return (
                  <div
                    key={folder.id}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold border ${
                      isSelected
                        ? 'accent-soft-bg accent-text accent-border'
                        : 'bg-[var(--bg-secondary)] border-[var(--border-default)] text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    {editingFolderId === folder.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          renameFolder(folder.id, editingFolderName);
                          setEditingFolderId(null);
                        }}
                        className="inline-flex items-center gap-1"
                      >
                        <input
                          value={editingFolderName}
                          onChange={(e) => setEditingFolderName(e.target.value)}
                          className="w-24 bg-transparent border-b border-current text-xs focus:outline-none"
                          autoFocus
                        />
                        <button type="submit" className="text-[10px] underline cursor-pointer">
                          Save
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setSelectedFolderId(folder.id)}
                          className="inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Folder className="w-3.5 h-3.5" style={{ color: folder.color }} />
                          <span>{folder.name}</span>
                          <span className="opacity-60">({count})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFolderId(folder.id);
                            setEditingFolderName(folder.name);
                          }}
                          title="Rename folder"
                          className="p-0.5 text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteFolder(folder.id);
                            if (selectedFolderId === folder.id) setSelectedFolderId('all');
                          }}
                          title="Delete folder (playlists remain intact)"
                          className="p-0.5 text-gray-400 hover:text-red-500 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                id="library-new-folder-btn"
                type="button"
                onClick={() => {
                  setShowNewFolder((v) => !v);
                  setShowNewPlaylist(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-default)] text-xs font-semibold text-gray-800 dark:text-gray-200 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>New Folder</span>
              </button>
              <button
                id="library-new-playlist-btn"
                type="button"
                onClick={() => {
                  setShowNewPlaylist((v) => !v);
                  setShowNewFolder(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white accent-bg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Playlist</span>
              </button>
            </div>
          </div>

          {/* Inline Create Folder Form */}
          {showNewFolder && (
            <form
              onSubmit={handleCreateFolder}
              className="p-4 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] flex flex-wrap items-center gap-3"
            >
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name (e.g. Learning, Music, Gaming)..."
                maxLength={80}
                autoFocus
                className="flex-1 min-w-[200px] px-3 py-2 text-xs rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-900 dark:text-white focus:outline-none focus:border-[var(--accent)]"
              />
              <div className="flex items-center gap-1.5">
                {FOLDER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewFolderColor(c)}
                    aria-label={`Select folder color ${c}`}
                    className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                      newFolderColor === c ? 'ring-2 ring-offset-2 ring-gray-500 scale-110' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <button
                type="submit"
                disabled={!newFolderName.trim()}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white accent-bg disabled:opacity-40 cursor-pointer"
              >
                Create Folder
              </button>
            </form>
          )}

          {/* Inline Create Playlist Form */}
          {showNewPlaylist && (
            <form
              onSubmit={handleCreatePlaylist}
              className="p-4 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={newPlaylistTitle}
                  onChange={(e) => setNewPlaylistTitle(e.target.value)}
                  placeholder="Playlist title..."
                  maxLength={120}
                  autoFocus
                  className="px-3 py-2 text-xs rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-900 dark:text-white focus:outline-none focus:border-[var(--accent)]"
                />
                <select
                  value={newPlaylistFolder}
                  onChange={(e) => setNewPlaylistFolder(e.target.value)}
                  className="px-3 py-2 text-xs rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200"
                >
                  <option value="">No folder (Root)</option>
                  {playlistFolders.map((f) => (
                    <option key={f.id} value={f.id}>
                      Folder: {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  value={newPlaylistDesc}
                  onChange={(e) => setNewPlaylistDesc(e.target.value)}
                  placeholder="Optional description..."
                  maxLength={250}
                  className="flex-1 px-3 py-2 text-xs rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-900 dark:text-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newPlaylistTitle.trim()}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white accent-bg disabled:opacity-40 cursor-pointer"
                >
                  Create Playlist
                </button>
              </div>
            </form>
          )}

          {/* Playlists Grid */}
          {visiblePlaylists.length === 0 ? (
            <div className="py-14 px-6 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] text-center max-w-md mx-auto">
              <ListVideo className="w-10 h-10 mx-auto mb-3 text-gray-400" />
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                No playlists in this view yet
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-4">
                Create custom playlists and organize them into folders — stored 100% locally in IndexedDB.
              </p>
              <button
                type="button"
                onClick={() => setShowNewPlaylist(true)}
                className="px-4 py-2 rounded-full text-xs font-semibold text-white accent-bg cursor-pointer"
              >
                Create Your First Playlist
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {visiblePlaylists.map((pl) => {
                const firstVid = pl.videoIds[0] ? resolveVideo(pl.videoIds[0]) : undefined;
                const folder = pl.folderId ? playlistFolders.find((f) => f.id === pl.folderId) : null;
                return (
                  <div
                    key={pl.id}
                    onClick={() => setActivePlaylistId(pl.id)}
                    className="group rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] overflow-hidden hover:border-[var(--accent)] transition-all cursor-pointer flex flex-col"
                  >
                    <div className="relative aspect-video bg-neutral-900 flex items-center justify-center overflow-hidden">
                      {firstVid ? (
                        <SmoothThumbnail
                          src={firstVid.thumbnailUrl}
                          alt={pl.title}
                          youtubeId={firstVid.youtubeId}
                          className="group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <ListVideo className="w-10 h-10 text-gray-600" />
                      )}
                      <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/80 text-white text-[11px] font-semibold">
                        {pl.videoIds.length} videos
                      </div>
                      {folder && (
                        <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/75 backdrop-blur-xs text-white text-[10px] font-medium inline-flex items-center gap-1">
                          <Folder className="w-3 h-3" style={{ color: folder.color }} />
                          <span>{folder.name}</span>
                        </div>
                      )}
                    </div>
                    <div className="p-3.5 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-gray-900 dark:text-white line-clamp-1">
                          {pl.title}
                        </h3>
                        {pl.description && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mt-0.5">
                            {pl.description}
                          </p>
                        )}
                      </div>
                      <p className="text-[10px] text-gray-400 mt-2">
                        Updated {new Date(pl.updatedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SMART COLLECTIONS */}
      {activeTab === 'smart' && (
        <div>
          {smartCollections.length === 0 ? (
            <div className="py-14 px-6 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] text-center max-w-md mx-auto">
              <Sparkles className="w-10 h-10 mx-auto mb-3 text-gray-400" />
              <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                Smart Collections build automatically
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Watch, like, or save videos to Watch Later to automatically group them by duration, progress, creator, and format.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {smartCollections.map((col) => {
                const preview = col.videos[0];
                return (
                  <div
                    key={col.id}
                    onClick={() => setActiveSmartId(col.id)}
                    className="group rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] overflow-hidden hover:border-[var(--accent)] transition-all cursor-pointer"
                  >
                    <div className="relative aspect-video bg-black overflow-hidden">
                      {preview && (
                        <SmoothThumbnail
                          src={preview.thumbnailUrl}
                          alt={col.title}
                          youtubeId={preview.youtubeId}
                          className="group-hover:scale-105 transition-transform duration-300 opacity-85"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                      <div className="absolute bottom-3 left-3 right-3 text-white">
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          {renderSmartIcon(col.icon)}
                          <span>{col.title}</span>
                        </div>
                        <p className="text-[11px] text-gray-300 mt-0.5 line-clamp-1">{col.subtitle}</p>
                      </div>
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/75 text-white text-[11px] font-semibold">
                        {col.videos.length} videos
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ALL LOCAL VIDEOS WITH ADVANCED SORTING & FILTERING */}
      {activeTab === 'all' && (
        <div className="space-y-5">
          <div className="p-3 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter by title, channel, or tag..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-900 dark:text-white focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <select
              aria-label="Filter by duration"
              value={durationFilter}
              onChange={(e) => setDurationFilter(e.target.value as DurationFilter)}
              className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200"
            >
              <option value="all">Any length</option>
              <option value="short">Short (&lt; 5m)</option>
              <option value="medium">Medium (5-20m)</option>
              <option value="long">Long (20m+)</option>
              <option value="live">Live</option>
            </select>

            <select
              aria-label="Filter by watched status"
              value={watchedFilter}
              onChange={(e) => setWatchedFilter(e.target.value as WatchedFilter)}
              className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200"
            >
              <option value="all">All status</option>
              <option value="unwatched">Unwatched</option>
              <option value="watched">Watched</option>
            </select>

            {availableCategories.length > 0 && (
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200"
              >
                <option value="all">All categories</option>
                {availableCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}

            <div className="inline-flex items-center gap-1.5">
              <ArrowUpDown className="w-3.5 h-3.5 text-gray-400" />
              <select
                aria-label="Sort library"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as LibrarySortOption)}
                className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200"
              >
                <option value="recent">Recent</option>
                <option value="title-asc">Title (A-Z)</option>
                <option value="title-desc">Title (Z-A)</option>
                <option value="views-desc">Most Viewed</option>
                <option value="duration-asc">Shortest First</option>
                <option value="duration-desc">Longest First</option>
                <option value="channel-asc">Channel (A-Z)</option>
              </select>
            </div>
          </div>

          {filteredAllVideos.length === 0 ? (
            <div className="py-14 text-center text-xs text-gray-500 dark:text-gray-400">
              No local library videos match these filters.
            </div>
          ) : (
            <div className={gridClass}>
              {filteredAllVideos.map((v) => (
                <VideoCard key={`all-lib-${v.id}`} video={v} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: DUPLICATES, BACKUP & RESTORE, STORAGE MANAGEMENT */}
      {activeTab === 'tools' && (
        <div className="space-y-6 max-w-4xl">
          {toolNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toolNotice}</span>
            </div>
          )}

          {/* 1. Duplicate Detection */}
          <section className="p-5 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <CopyCheck className="w-4 h-4 accent-text" />
                  <span>Duplicate Detection</span>
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Scans Watch Later, Liked, History, and Custom Playlists for duplicate YouTube IDs.
                </p>
              </div>
              <button
                type="button"
                disabled={duplicateReport.totalDuplicates === 0}
                onClick={() => {
                  const removed = deduplicateLibrary();
                  flashNotice(
                    removed > 0
                      ? `Cleaned ${removed} duplicate entries across your library.`
                      : 'No intra-list duplicates needed removal.'
                  );
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white accent-bg disabled:opacity-40 cursor-pointer"
              >
                Clean Duplicates ({duplicateReport.totalDuplicates})
              </button>
            </div>

            {duplicateReport.groups.length === 0 ? (
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                Your library is clean — no duplicate video entries detected.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {duplicateReport.groups.map((grp) => (
                  <div
                    key={grp.youtubeId}
                    className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900 dark:text-white truncate">{grp.title}</p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                        Found in: {grp.occurrences.map((o) => `${o.listName}${o.count > 1 ? ` (×${o.count})` : ''}`).join(', ')}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] text-gray-400 shrink-0">{grp.youtubeId}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Backup & Validated Restore */}
          <section className="p-5 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] space-y-4">
            <div>
              <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Download className="w-4 h-4 accent-text" />
                <span>Backup &amp; Restore (Schema v2)</span>
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Export or restore subscriptions, playlists, folders, watch later, history, search history, and all preferences. Imported files are strictly validated before applying.
              </p>
            </div>

            {/* Optional Client-Side AES-256-GCM Encryption */}
            <div className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] space-y-2.5">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-800 dark:text-gray-200 cursor-pointer">
                <input
                  id="library-encrypt-backup-checkbox"
                  type="checkbox"
                  checked={useEncryptedExport}
                  onChange={(e) => setUseEncryptedExport(e.target.checked)}
                  className="rounded"
                />
                <Lock className="w-3.5 h-3.5 accent-text" />
                <span>Protect exported backup with passphrase (AES-256-GCM, 100% client-side)</span>
              </label>

              {useEncryptedExport && (
                <input
                  id="library-export-passphrase-input"
                  type="password"
                  value={exportPassphrase}
                  onChange={(e) => setExportPassphrase(e.target.value)}
                  placeholder="Enter passphrase (min. 4 characters)..."
                  autoComplete="new-password"
                  className="w-full max-w-sm px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-[var(--accent)]"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                id="library-export-backup-btn"
                type="button"
                disabled={isExportingEncrypted}
                onClick={handleExportJson}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white accent-bg disabled:opacity-60 cursor-pointer"
              >
                {useEncryptedExport ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>
                  {isExportingEncrypted
                    ? 'Encrypting...'
                    : useEncryptedExport
                    ? 'Export Encrypted Backup (.enc.json)'
                    : 'Export Full Backup (.json)'}
                </span>
              </button>

              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200 hover:bg-[var(--bg-hover)] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Import Backup File</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {/* Passphrase Prompt for Encrypted Backup Import */}
            {pendingEncryptedBackup && (
              <form
                onSubmit={handleDecryptPendingBackup}
                className="p-4 rounded-xl border border-amber-500/40 bg-[var(--bg-main)] space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                    <Unlock className="w-4 h-4 text-amber-500" />
                    <span>Encrypted NextTube Backup Detected (AES-256-GCM)</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingEncryptedBackup(null);
                      setImportPassphrase('');
                      setDecryptError(null);
                    }}
                    className="text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="library-import-passphrase-input"
                    type="password"
                    value={importPassphrase}
                    onChange={(e) => setImportPassphrase(e.target.value)}
                    placeholder="Enter backup passphrase to unlock..."
                    className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-900 dark:text-white focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    disabled={isDecrypting || !importPassphrase.trim()}
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white accent-bg disabled:opacity-50 cursor-pointer"
                  >
                    {isDecrypting ? 'Unlocking...' : 'Decrypt & Preview'}
                  </button>
                </div>
                {decryptError && (
                  <p className="text-red-500 font-medium flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{decryptError}</span>
                  </p>
                )}
              </form>
            )}

            {importPreview && (
              <div
                className={`p-4 rounded-xl border text-xs space-y-3 ${
                  importPreview.ok
                    ? 'bg-[var(--bg-main)] border-emerald-500/40'
                    : 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-900/50 text-red-700 dark:text-red-300'
                }`}
              >
                {!importPreview.ok ? (
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Invalid Backup File</p>
                      <p className="mt-0.5">{importPreview.error}</p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-gray-900 dark:text-white">
                        Validated Backup Preview (Schema v{importPreview.summary.schemaVersion})
                      </p>
                      <button
                        type="button"
                        onClick={() => setImportPreview(null)}
                        className="text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-gray-600 dark:text-gray-300">
                      <div>Subscriptions: <b>{importPreview.summary.subscriptionsCount}</b></div>
                      <div>Playlists: <b>{importPreview.summary.playlistsCount}</b></div>
                      <div>Folders: <b>{importPreview.summary.foldersCount}</b></div>
                      <div>Watch Later: <b>{importPreview.summary.watchLaterCount}</b></div>
                      <div>Liked: <b>{importPreview.summary.likedCount}</b></div>
                      <div>History: <b>{importPreview.summary.historyCount}</b></div>
                      <div>Search History: <b>{importPreview.summary.searchHistoryCount}</b></div>
                      <div>Saved Metadata: <b>{importPreview.summary.savedVideosCount}</b></div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-default)]">
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="importMode"
                            checked={importMode === 'merge'}
                            onChange={() => setImportMode('merge')}
                          />
                          <span>Merge with existing data</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="importMode"
                            checked={importMode === 'replace'}
                            onChange={() => setImportMode('replace')}
                          />
                          <span>Replace existing data</span>
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={handleConfirmImport}
                        className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white accent-bg cursor-pointer"
                      >
                        Apply Restore
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          {/* 2b. External Subscription Importer (YouTube Takeout CSV / NewPipe / FreeTube) */}
          <section className="p-5 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] space-y-4">
            <div>
              <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 accent-text" />
                <span>Import Subscriptions (YouTube Takeout / NewPipe / FreeTube)</span>
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Migrate your subscriptions locally from Google Takeout (<code className="font-mono">subscriptions.csv</code>), NewPipe (<code className="font-mono">.json</code>), or FreeTube (<code className="font-mono">.json</code> / <code className="font-mono">.db</code>). Duplicate channels are automatically skipped.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label
                id="library-import-subscriptions-btn"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white accent-bg cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Select Subscriptions File (.csv / .json / .db)</span>
                <input
                  type="file"
                  accept=".csv,.json,.db,text/csv,application/json"
                  onChange={handleSubImportFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {subImportPreview && (
              <div
                className={`p-4 rounded-xl border text-xs space-y-3 ${
                  subImportPreview.ok
                    ? 'bg-[var(--bg-main)] border-emerald-500/40'
                    : 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-900/50 text-red-700 dark:text-red-300'
                }`}
              >
                {!subImportPreview.ok ? (
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Could Not Parse Subscriptions</p>
                        <p className="mt-0.5">{subImportPreview.error}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubImportPreview(null)}
                      className="text-current opacity-70 hover:opacity-100 cursor-pointer"
                      aria-label="Dismiss error"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-gray-900 dark:text-white">
                          Detected: {SUB_IMPORT_FORMAT_LABELS[subImportPreview.format]}
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                          Ready to merge <b>{subImportPreview.channels.length}</b> channel
                          {subImportPreview.channels.length === 1 ? '' : 's'}
                          {subImportPreview.skippedRows > 0
                            ? ` • ${subImportPreview.skippedRows} invalid/duplicate row${
                                subImportPreview.skippedRows === 1 ? '' : 's'
                              } skipped`
                            : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSubImportPreview(null)}
                        className="text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
                        aria-label="Cancel subscription import"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {subImportPreview.channels.slice(0, 6).map((ch) => (
                        <span
                          key={ch.id}
                          className="px-2 py-0.5 rounded-md bg-[var(--bg-secondary)] border border-[var(--border-default)] text-[11px] text-gray-700 dark:text-gray-300 max-w-[180px] truncate"
                        >
                          {ch.title}
                        </span>
                      ))}
                      {subImportPreview.channels.length > 6 && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] text-gray-500 dark:text-gray-400">
                          +{subImportPreview.channels.length - 6} more
                        </span>
                      )}
                    </div>

                    <div className="flex justify-end pt-2 border-t border-[var(--border-default)]">
                      <button
                        id="library-confirm-sub-import-btn"
                        type="button"
                        onClick={handleConfirmSubImport}
                        className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white accent-bg cursor-pointer"
                      >
                        Import {subImportPreview.channels.length} Channel
                        {subImportPreview.channels.length === 1 ? '' : 's'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          {/* 3. Storage Management */}
          <section className="p-5 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <HardDrive className="w-4 h-4 accent-text" />
                  <span>Local Storage Management</span>
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Inspect IndexedDB usage and prune unreferenced local metadata.
                </p>
              </div>
              <button
                type="button"
                onClick={refreshStorageReport}
                className="p-2 rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-gray-600 dark:text-gray-300 cursor-pointer"
                title="Refresh storage usage"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStorage ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {storageReport && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)]">
                    <span className="text-gray-500 dark:text-gray-400">NextTube App Data (IndexedDB)</span>
                    <p className="text-base font-bold text-gray-900 dark:text-white mt-0.5">
                      {formatBytes(storageReport.totalAppBytes)}
                    </p>
                  </div>
                  {storageReport.browserUsageBytes !== null && storageReport.browserQuotaBytes !== null && (
                    <div className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)]">
                      <span className="text-gray-500 dark:text-gray-400">Browser Origin Estimate</span>
                      <p className="text-base font-bold text-gray-900 dark:text-white mt-0.5">
                        {formatBytes(storageReport.browserUsageBytes)} / {formatBytes(storageReport.browserQuotaBytes)}
                      </p>
                    </div>
                  )}
                </div>

                {storageReport.keys.length > 0 && (
                  <div className="max-h-44 overflow-y-auto divide-y divide-[var(--border-default)] rounded-xl border border-[var(--border-default)] bg-[var(--bg-main)]">
                    {storageReport.keys.map((k) => (
                      <div key={k.key} className="px-3 py-2 flex items-center justify-between text-xs">
                        <span className="font-mono text-gray-700 dark:text-gray-300">{k.key}</span>
                        <span className="text-gray-500 dark:text-gray-400">
                          {k.itemCount !== undefined ? `${k.itemCount} items • ` : ''}
                          {formatBytes(k.bytes)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const pruned = pruneUnusedSavedVideos();
                  flashNotice(
                    pruned > 0
                      ? `Pruned ${pruned} unreferenced video metadata records.`
                      : 'No unreferenced metadata records to prune.'
                  );
                  setTimeout(refreshStorageReport, 300);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-main)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-gray-800 dark:text-gray-200 cursor-pointer"
              >
                Prune Unreferenced Metadata
              </button>
              <button
                type="button"
                disabled={searchHistoryEntries.length === 0}
                onClick={() => {
                  clearSearchHistory();
                  flashNotice('Search history cleared.');
                  setTimeout(refreshStorageReport, 300);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-main)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-gray-800 dark:text-gray-200 disabled:opacity-40 cursor-pointer"
              >
                Clear Search History ({searchHistoryEntries.length})
              </button>
              <button
                type="button"
                disabled={historyVideoIds.length === 0}
                onClick={() => {
                  clearHistory();
                  flashNotice('Watch history cleared.');
                  setTimeout(refreshStorageReport, 300);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/40 disabled:opacity-40 cursor-pointer"
              >
                Clear Watch History ({historyVideoIds.length})
              </button>
            </div>
          </section>
        </div>
      )}
      {/* TAB 4: LOCAL WATCH INSIGHTS */}
      {activeTab === 'insights' && <WatchStatsPanel />}

      {isDeviceSyncOpen && (
        <DeviceSyncModal
          isOpen={isDeviceSyncOpen}
          onClose={() => setIsDeviceSyncOpen(false)}
        />
      )}
    </div>
  );
};
