'use client';

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Palette,
  Shield,
  EyeOff,
  PlayCircle,
  Film,
  History,
  Bell,
  Cloud,
  RefreshCw,
  Sliders,
  Check,
  Trash2,
  RotateCcw,
  Download,
  Upload,
  Sparkles,
  ExternalLink,
  Users,
  Copy,
  Pin,
  X,
  ArrowUp,
  ArrowDown,
  Keyboard,
  AlertTriangle,
  HardDrive,
  Smartphone,
  Lock,
  Unlock,
  QrCode,
  Languages,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { useContentFilter } from '@/hooks/useContentFilter';
import { DeviceSyncModal } from '@/components/Library/DeviceSyncModal';
import { CATEGORY_LABELS } from '@/lib/sponsorblock';
import {
  ACCENT_PRESETS,
  HOMEPAGE_SECTION_LABELS,
} from '@/lib/preferences';
import { PLAYBACK_RATES } from '@/lib/shortcuts';
import {
  BackupValidationResult,
  validateAndParseBackup,
} from '@/lib/backup';
import {
  decryptBackupPayload,
  EncryptedBackupEnvelope,
  isEncryptedBackupPayload,
} from '@/lib/crypto-backup';
import {
  parseExternalSubscriptions,
  SubscriptionImportFormat,
  SubscriptionImportResult,
} from '@/lib/subscription-import';
import { AccentColorId, ReducedMotionMode, SponsorCategory, UIDensity } from '@/types';

type SettingsSection =
  | 'main'
  | 'general'
  | 'appearance'
  | 'sponsorblock'
  | 'dearrow'
  | 'player'
  | 'media'
  | 'history'
  | 'notifications'
  | 'backup'
  | 'community'
  | 'updates';

// Vector Brand Icons for Community Platforms (Clean Monochrome)
const InstagramIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </svg>
);

const GithubIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
  </svg>
);

const TiktokIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298 0 .59.043.87.128V9.38a6.34 6.34 0 0 0-.87-.06A6.33 6.33 0 0 0 3 15.65a6.34 6.34 0 0 0 10.82 4.48c1.77-1.77 2.18-4.3 2.18-6.49V8.69a8.18 8.18 0 0 0 4.76 1.52V6.76c-.4 0-.79-.02-1.17-.07z" />
  </svg>
);

const WhatsappIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" />
  </svg>
);

const SUB_IMPORT_FORMAT_LABELS: Record<SubscriptionImportFormat, string> = {
  'youtube-takeout-csv': 'YouTube Takeout (CSV)',
  'newpipe-json': 'NewPipe (JSON)',
  'freetube-json': 'FreeTube (JSON / DB)',
};

export const SettingsView: React.FC = () => {
  const {
    isDarkMode,
    toggleDarkMode,
    historyVideoIds,
    clearHistory,
    likedVideoIds,
    watchLaterIds,
    searchHistoryEntries,
    removeSearchHistory,
    togglePinSearchHistory,
    clearSearchHistory,
    clearWatchProgress,
    setCurrentView,
    previousView,
    sponsorBlockSettings,
    updateSponsorBlockSettings,
    toggleSponsorCategory,
    deArrowSettings,
    updateDeArrowSettings,
    resetDeArrowSettings,
    markNotificationsAsRead,
    personalization,
    updatePersonalization,
    updateSidebarConfig,
    updateHomepageSections,
    resetPersonalization,
    playbackPreferences,
    updatePlaybackPreferences,
    resetPlaybackPreferences,
    setIsShortcutsModalOpen,
    exportFullBackup,
    importValidatedBackup,
    importSubscriptions,
  } = useApp();
  const { locale, setLocale, t } = useLanguage();
  const {
    contentFilter,
    updateContentFilter,
    addBlockedKeyword,
    removeBlockedKeyword,
    unblockChannel,
    resetContentFilter,
  } = useContentFilter();

  const [newBlockKeyword, setNewBlockKeyword] = useState('');

  const [activeSection, setActiveSection] = useState<SettingsSection>('main');
  const [isDeviceSyncOpen, setIsDeviceSyncOpen] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<BackupValidationResult | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [pendingEncryptedBackup, setPendingEncryptedBackup] = useState<EncryptedBackupEnvelope | null>(null);
  const [importPassphrase, setImportPassphrase] = useState('');
  const [decryptError, setDecryptError] = useState<string | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [subImportPreview, setSubImportPreview] = useState<SubscriptionImportResult | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState<boolean>(false);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const [cacheCount, setCacheCount] = useState<number | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  const loadCacheStats = async () => {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    try {
      const names = await caches.keys();
      let total = 0;
      for (const name of names) {
        if (name.startsWith('nexttube-')) {
          const cache = await caches.open(name);
          const keys = await cache.keys();
          total += keys.length;
        }
      }
      setCacheCount(total);
    } catch {}
  };

  useEffect(() => {
    if (activeSection !== 'updates') return;
    if (typeof window === 'undefined' || !('caches' in window)) return;
    let cancelled = false;
    caches
      .keys()
      .then(async (names) => {
        let total = 0;
        for (const name of names) {
          if (name.startsWith('nexttube-')) {
            const cache = await caches.open(name);
            const keys = await cache.keys();
            total += keys.length;
          }
        }
        if (!cancelled) setCacheCount(total);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeSection]);

  const handleCopyLink = async (url: string, name: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(name);
      setTimeout(() => setCopiedLink(null), 2500);
    } catch {}
  };

  const categoriesList: { key: SponsorCategory; title: string; defaultOn: boolean }[] = [
    { key: 'sponsor', title: 'Sponsor', defaultOn: true },
    { key: 'intro', title: 'Intro & Jeda (Intermission)', defaultOn: true },
    { key: 'outro', title: 'Outro & Layar Akhir', defaultOn: true },
    { key: 'selfpromo', title: 'Promosi Diri (Self Promo)', defaultOn: false },
    { key: 'interaction', title: 'Pengingat Interaksi (Like/Sub)', defaultOn: false },
    { key: 'preview', title: 'Pratinjau & Rekap (Preview)', defaultOn: false },
    { key: 'filler', title: 'Segmen Pengisi (Filler & Tangen)', defaultOn: false },
    { key: 'music_offtopic', title: 'Non-Musik / Di Luar Topik', defaultOn: false },
  ];

  const handleBack = () => {
    if (activeSection !== 'main') {
      setActiveSection('main');
    } else {
      setCurrentView(previousView === 'settings' ? 'home' : previousView);
    }
  };

  // Export full local-first backup (Schema v2)
  const handleExportBackup = () => {
    try {
      const backupData = exportFullBackup();
      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', url);
      downloadAnchor.setAttribute('download', `nexttube_backup_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      URL.revokeObjectURL(url);
      setBackupNotice('Full backup (Schema v2) exported successfully.');
      setTimeout(() => setBackupNotice(null), 3500);
    } catch {
      setBackupNotice('Failed to export backup.');
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setDecryptError(null);
      try {
        const parsed = JSON.parse(text);
        if (isEncryptedBackupPayload(parsed)) {
          setPendingEncryptedBackup(parsed);
          setImportPassphrase('');
          setImportPreview(null);
          return;
        }
      } catch {
        // Fall through to standard validator for clear error message
      }
      setPendingEncryptedBackup(null);
      setImportPreview(validateAndParseBackup(text));
    };
    reader.onerror = () => {
      setPendingEncryptedBackup(null);
      setImportPreview({ ok: false, error: 'Failed to read file.' });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDecryptBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEncryptedBackup || !importPassphrase) return;
    setIsDecrypting(true);
    setDecryptError(null);
    try {
      const plaintext = await decryptBackupPayload(pendingEncryptedBackup, importPassphrase);
      setImportPreview(validateAndParseBackup(plaintext));
      setPendingEncryptedBackup(null);
      setImportPassphrase('');
    } catch (err) {
      setDecryptError(
        err instanceof Error ? err.message : 'Incorrect passphrase or corrupted encrypted backup.'
      );
    } finally {
      setIsDecrypting(false);
    }
  };

  const handleApplyImport = () => {
    if (!importPreview || !importPreview.ok) return;
    importValidatedBackup(importPreview.data, importMode);
    setImportPreview(null);
    setBackupNotice(`Backup restored (${importMode === 'merge' ? 'Merged' : 'Replaced'}).`);
    setTimeout(() => setBackupNotice(null), 3500);
  };

  const handleSubImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setSubImportPreview(parseExternalSubscriptions(text, file.name));
    };
    reader.onerror = () => {
      setSubImportPreview({ ok: false, error: 'Failed to read subscription file.' });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApplySubImport = () => {
    if (!subImportPreview || !subImportPreview.ok) return;
    const res = importSubscriptions(subImportPreview.channels);
    setSubImportPreview(null);
    setBackupNotice(
      res.addedCount > 0
        ? `Imported ${res.addedCount} channel subscription${res.addedCount === 1 ? '' : 's'}${
            res.alreadySubscribedCount > 0 ? ` (${res.alreadySubscribedCount} already subscribed)` : ''
          }.`
        : `All ${res.alreadySubscribedCount} channels in that file are already subscribed.`
    );
    setTimeout(() => setBackupNotice(null), 4000);
  };

  const handleCheckUpdates = async () => {
    setIsCheckingUpdate(true);
    setUpdateStatus(null);
    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting) {
            setUpdateStatus('A new update is ready! Use the Update prompt at the bottom to apply it.');
          } else {
            setUpdateStatus('Service Worker checked: You are running the latest installed version (v2.6.0).');
          }
        } else {
          setUpdateStatus('Service Worker is not active in this session (v2.6.0).');
        }
      } else {
        setUpdateStatus('Service Workers are not supported by this browser.');
      }
      await loadCacheStats();
    } catch {
      setUpdateStatus('Unable to check for updates while offline.');
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const handleClearPwaCache = async () => {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    try {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith('nexttube-')).map((n) => caches.delete(n)));
      await loadCacheStats();
      setUpdateStatus('Offline PWA caches cleared. Static shell will re-cache on next reload.');
    } catch {
      setUpdateStatus('Failed to clear browser cache.');
    }
  };

  const moveHomepageSection = (index: number, direction: -1 | 1) => {
    const next = [...personalization.homepageSections];
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= next.length) return;
    const temp = next[index];
    next[index] = next[targetIdx];
    next[targetIdx] = temp;
    updateHomepageSections(next);
  };

  const toggleHomepageSection = (index: number) => {
    const next = personalization.homepageSections.map((sec, idx) =>
      idx === index ? { ...sec, enabled: !sec.enabled } : sec
    );
    updateHomepageSections(next);
  };

  // RENDER SUB-VIEWS
  const renderSubSection = () => {
    switch (activeSection) {
      case 'general':
        return (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="space-y-4">
              <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">
                    Auto Mini Player
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    {playbackPreferences.autoMiniPlayer ? 'On' : 'Off'} &bull; Continue playing in floating corner player when navigating away from Watch page
                  </p>
                </div>
                <button
                  onClick={() =>
                    updatePlaybackPreferences({ autoMiniPlayer: !playbackPreferences.autoMiniPlayer })
                  }
                  className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer ${
                    playbackPreferences.autoMiniPlayer ? 'accent-bg' : 'bg-gray-300 dark:bg-[#3a3a3a]'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                      playbackPreferences.autoMiniPlayer ? 'right-1' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">
                    Resume Playback Position
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    {playbackPreferences.resumePlayback ? 'On' : 'Off'} &bull; Automatically resume partially watched videos where you left off
                  </p>
                </div>
                <button
                  onClick={() =>
                    updatePlaybackPreferences({ resumePlayback: !playbackPreferences.resumePlayback })
                  }
                  className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer ${
                    playbackPreferences.resumePlayback ? 'accent-bg' : 'bg-gray-300 dark:bg-[#3a3a3a]'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                      playbackPreferences.resumePlayback ? 'right-1' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">
                    Keyboard Shortcuts
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    View all global navigation and playback shortcuts (Press ?)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsShortcutsModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-xs font-semibold text-gray-800 dark:text-gray-200 cursor-pointer"
                >
                  <Keyboard className="w-4 h-4" />
                  <span>View Shortcuts</span>
                </button>
              </div>
            </div>

            {/* Interface Language (ID / EN) */}
            <div className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl accent-soft-bg accent-text flex items-center justify-center shrink-0">
                  <Languages className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                    {t('settings.languageTitle')}
                  </h4>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    {t('settings.languageDesc')}
                  </p>
                </div>
              </div>
              <div className="inline-flex rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] p-1 shrink-0">
                <button
                  id="settings-lang-id-btn"
                  type="button"
                  onClick={() => setLocale('id')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    locale === 'id'
                      ? 'accent-bg text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300 hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  Indonesia (ID)
                </button>
                <button
                  id="settings-lang-en-btn"
                  type="button"
                  onClick={() => setLocale('en')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    locale === 'en'
                      ? 'accent-bg text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300 hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  English (EN)
                </button>
              </div>
            </div>

            {/* Keyword Blocker & Content Filter */}
            <div
              id="settings-content-filter-card"
              className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] space-y-3.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center shrink-0">
                    <Shield className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                      {t('filter.title')}
                    </h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      {t('filter.desc')}
                    </p>
                  </div>
                </div>
                {(contentFilter.blockedKeywords.length > 0 ||
                  contentFilter.blockedChannelIds.length > 0 ||
                  contentFilter.hideShortsFromHome) && (
                  <button
                    type="button"
                    onClick={resetContentFilter}
                    className="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline shrink-0 cursor-pointer"
                  >
                    {t('filter.reset')}
                  </button>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newBlockKeyword.trim()) return;
                  addBlockedKeyword(newBlockKeyword);
                  setNewBlockKeyword('');
                }}
                className="flex gap-2"
              >
                <input
                  id="content-filter-keyword-input"
                  type="text"
                  value={newBlockKeyword}
                  onChange={(e) => setNewBlockKeyword(e.target.value)}
                  placeholder={t('filter.placeholder')}
                  maxLength={64}
                  className="flex-1 px-3 py-2 text-xs rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  id="content-filter-add-btn"
                  type="submit"
                  disabled={!newBlockKeyword.trim()}
                  className="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {t('filter.addBtn')}
                </button>
              </form>

              {contentFilter.blockedKeywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {contentFilter.blockedKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-800 dark:text-gray-200"
                    >
                      <span>{kw}</span>
                      <button
                        type="button"
                        onClick={() => removeBlockedKeyword(kw)}
                        aria-label={`Remove ${kw}`}
                        className="text-gray-400 hover:text-red-500 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {contentFilter.blockedChannelIds.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                    {t('filter.mutedChannels')} ({contentFilter.blockedChannelIds.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {contentFilter.blockedChannelIds.map((ch) => (
                      <span
                        key={ch}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400"
                      >
                        <span>{ch}</span>
                        <button
                          type="button"
                          onClick={() => unblockChannel(ch)}
                          aria-label={`Unmute ${ch}`}
                          className="hover:text-red-700 dark:hover:text-red-300 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-default)]">
                <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                  {t('filter.hideShorts')}
                </span>
                <button
                  id="content-filter-hide-shorts-switch"
                  type="button"
                  role="switch"
                  aria-checked={contentFilter.hideShortsFromHome}
                  onClick={() =>
                    updateContentFilter({
                      hideShortsFromHome: !contentFilter.hideShortsFromHome,
                    })
                  }
                  className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                    contentFilter.hideShortsFromHome
                      ? 'accent-bg'
                      : 'bg-gray-300 dark:bg-[#3a3a3a]'
                  }`}
                >
                  <div
                    className={`w-4.5 h-4.5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                      contentFilter.hideShortsFromHome ? 'right-1' : 'left-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        );

      case 'appearance':
        return (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Dark Mode */}
            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Dark Mode
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {isDarkMode ? 'Enabled (Deep Dark Surface)' : 'Disabled (Light Surface)'}
                </p>
              </div>
              <button
                id="toggle-dark-mode-switch"
                onClick={toggleDarkMode}
                className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer ${
                  isDarkMode ? 'accent-bg' : 'bg-gray-300 dark:bg-[#3a3a3a]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                    isDarkMode ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Custom Accent Color */}
            <div className="py-3 border-b border-gray-100 dark:border-[#222] space-y-3">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Accent Color
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Personalize highlights, active tabs, progress bars, and primary buttons
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {(Object.keys(ACCENT_PRESETS) as AccentColorId[]).map((id) => {
                  const preset = ACCENT_PRESETS[id];
                  const selected = personalization.accentColor === id;
                  return (
                    <button
                      key={id}
                      id={`accent-swatch-${id}`}
                      type="button"
                      onClick={() => updatePersonalization({ accentColor: id })}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                        selected
                          ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-gray-900 dark:text-white'
                          : 'bg-[var(--bg-secondary)] border-[var(--border-default)] text-gray-700 dark:text-gray-300 hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-white"
                        style={{ backgroundColor: preset.swatch }}
                      >
                        {selected && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span className="truncate">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Density */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Interface Density
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Switch between spacious Comfortable cards or information-dense Compact layout
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-[var(--bg-secondary)] p-1 border border-[var(--border-default)] shrink-0">
                {(['comfortable', 'compact'] as UIDensity[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => updatePersonalization({ density: d })}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                      personalization.density === d
                        ? 'text-white accent-bg shadow-xs'
                        : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {/* Reduced Motion */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Motion &amp; Animations
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Minimize UI transitions and animations for accessibility or battery savings
                </p>
              </div>
              <select
                value={personalization.reducedMotion}
                onChange={(e) =>
                  updatePersonalization({ reducedMotion: e.target.value as ReducedMotionMode })
                }
                aria-label="Reduced motion preference"
                className="bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-900 dark:text-white text-xs font-semibold rounded-xl px-3 py-2"
              >
                <option value="system">Follow System Setting</option>
                <option value="reduce">Reduce Motion (Always)</option>
                <option value="normal">Full Animations</option>
              </select>
            </div>

            {/* Custom Sidebar Configuration */}
            <div className="py-3 border-b border-gray-100 dark:border-[#222] space-y-3">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Sidebar Sections
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Choose which navigation sections appear in the sidebar
                </p>
              </div>
              <div className="space-y-2">
                {[
                  { key: 'showSavedShortcuts' as const, label: 'Saved & History shortcuts' },
                  { key: 'showPlaylists' as const, label: 'Custom Playlists quick list' },
                  { key: 'showSubscribedChannels' as const, label: 'Subscribed Channels quick list' },
                  { key: 'showExploreTopics' as const, label: 'Explore Topics links' },
                  { key: 'showInstallPrompt' as const, label: 'PWA Install card' },
                  { key: 'defaultExpanded' as const, label: 'Expanded sidebar by default on desktop' },
                ].map((item) => {
                  const enabled = personalization.sidebar[item.key];
                  return (
                    <div
                      key={item.key}
                      onClick={() => updateSidebarConfig({ [item.key]: !enabled })}
                      className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] cursor-pointer hover:bg-[var(--bg-hover)]"
                    >
                      <span className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                        {item.label}
                      </span>
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                          enabled
                            ? 'accent-bg accent-border text-white'
                            : 'border-gray-300 dark:border-gray-600'
                        }`}
                      >
                        {enabled && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Personalized Homepage Sections */}
            <div className="py-3 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">
                    Homepage Sections &amp; Order
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Toggle and reorder shelves displayed on the Home feed
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetPersonalization}
                  className="text-xs font-semibold text-gray-500 hover:text-gray-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
              <div className="space-y-2">
                {personalization.homepageSections.map((sec, idx) => {
                  const info = HOMEPAGE_SECTION_LABELS[sec.id];
                  return (
                    <div
                      key={sec.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-900 dark:text-white">
                          {info.title}
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                          {info.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveHomepageSection(idx, -1)}
                          aria-label={`Move ${info.title} up`}
                          className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-gray-500 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === personalization.homepageSections.length - 1}
                          onClick={() => moveHomepageSection(idx, 1)}
                          aria-label={`Move ${info.title} down`}
                          className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-gray-500 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleHomepageSection(idx)}
                          aria-label={`Toggle ${info.title}`}
                          className={`ml-1 w-10 h-5.5 rounded-full transition-colors relative cursor-pointer ${
                            sec.enabled ? 'accent-bg' : 'bg-gray-300 dark:bg-[#3a3a3a]'
                          }`}
                        >
                          <div
                            className={`w-4 h-4 rounded-full bg-white shadow-sm absolute top-0.75 ${
                              sec.enabled ? 'right-1' : 'left-1'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );

      case 'sponsorblock':
        return (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Master Toggle */}
            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  SponsorBlock
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {sponsorBlockSettings.enabled ? 'Nyala' : 'Mati'} &bull; Menggunakan API resmi https://sponsor.ajay.app/
                </p>
              </div>
              <button
                id="sub-sponsorblock-toggle"
                onClick={() =>
                  updateSponsorBlockSettings({ enabled: !sponsorBlockSettings.enabled })
                }
                className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer ${
                  sponsorBlockSettings.enabled ? 'bg-emerald-600' : 'bg-gray-300 dark:bg-[#3a3a3a]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                    sponsorBlockSettings.enabled ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Notification Toast Toggle */}
            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Notifikasi Skip
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {sponsorBlockSettings.showSkipNotice ? 'Nyala' : 'Mati'} &bull; Tampilkan pemberitahuan saat sponsor dilewati
                </p>
              </div>
              <button
                onClick={() =>
                  updateSponsorBlockSettings({
                    showSkipNotice: !sponsorBlockSettings.showSkipNotice,
                  })
                }
                className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer ${
                  sponsorBlockSettings.showSkipNotice
                    ? 'bg-emerald-600'
                    : 'bg-gray-300 dark:bg-[#3a3a3a]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                    sponsorBlockSettings.showSkipNotice ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Segment Categories List */}
            <div className="pt-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-3">
                Kategori Segmen yang Dilewati
              </h4>
              <div className="space-y-2">
                {categoriesList.map((cat) => {
                  const isChecked = sponsorBlockSettings.categories[cat.key];
                  const info = CATEGORY_LABELS[cat.key];
                  return (
                    <div
                      key={cat.key}
                      onClick={() => toggleSponsorCategory(cat.key)}
                      className="flex items-center justify-between p-3.5 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] cursor-pointer select-none transition-all hover:bg-[var(--bg-hover)]"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="w-3.5 h-3.5 rounded-full shadow-xs shrink-0"
                          style={{ backgroundColor: info.color }}
                        />
                        <div>
                          <p className="text-sm font-semibold text-gray-900 dark:text-white">
                            {cat.title}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            {info.desc}
                          </p>
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
                          isChecked
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-gray-300 dark:border-gray-600 bg-white dark:bg-[#222]'
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );

      case 'dearrow':
        return (
          <div className="space-y-6 animate-in fade-in duration-150">
            {/* Master Toggle */}
            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Aktifkan DeArrow
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {deArrowSettings.enabled ? 'Nyala' : 'Mati'} &bull; Tampilkan judul dan thumbnail yang lebih akurat
                </p>
              </div>
              <button
                onClick={() =>
                  updateDeArrowSettings({ enabled: !deArrowSettings.enabled })
                }
                className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer ${
                  deArrowSettings.enabled ? 'bg-blue-600' : 'bg-gray-300 dark:bg-[#3a3a3a]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                    deArrowSettings.enabled ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Alternative Titles */}
            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Judul Alternatif Komunitas
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {deArrowSettings.alternativeTitles ? 'Nyala' : 'Mati'} &bull; Ganti judul clickbait dengan deskripsi asli
                </p>
              </div>
              <button
                onClick={() =>
                  updateDeArrowSettings({
                    alternativeTitles: !deArrowSettings.alternativeTitles,
                  })
                }
                disabled={!deArrowSettings.enabled}
                className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer ${
                  deArrowSettings.alternativeTitles
                    ? 'bg-blue-600'
                    : 'bg-gray-300 dark:bg-[#3a3a3a]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                    deArrowSettings.alternativeTitles ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Alternative Thumbnails */}
            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Thumbnail Alternatif Komunitas
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {deArrowSettings.alternativeThumbnails ? 'Nyala' : 'Mati'} &bull; Gunakan tangkapan layar frame video asli
                </p>
              </div>
              <button
                onClick={() =>
                  updateDeArrowSettings({
                    alternativeThumbnails: !deArrowSettings.alternativeThumbnails,
                  })
                }
                disabled={!deArrowSettings.enabled}
                className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer ${
                  deArrowSettings.alternativeThumbnails
                    ? 'bg-blue-600'
                    : 'bg-gray-300 dark:bg-[#3a3a3a]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                    deArrowSettings.alternativeThumbnails ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>
          </div>
        );

      case 'player':
        return (
          <div className="space-y-5 animate-in fade-in duration-150">
            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Autoplay Next Video
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {playbackPreferences.autoplayNext ? 'On' : 'Off'} &bull; Automatically play the next related video when current ends
                </p>
              </div>
              <button
                onClick={() =>
                  updatePlaybackPreferences({ autoplayNext: !playbackPreferences.autoplayNext })
                }
                className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer ${
                  playbackPreferences.autoplayNext ? 'accent-bg' : 'bg-gray-300 dark:bg-[#3a3a3a]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                    playbackPreferences.autoplayNext ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Default Playback Speed
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Applied automatically when starting a video (shortcuts: &lt; / &gt;)
                </p>
              </div>
              <select
                value={playbackPreferences.defaultPlaybackRate}
                onChange={(e) =>
                  updatePlaybackPreferences({ defaultPlaybackRate: parseFloat(e.target.value) })
                }
                className="bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-900 dark:text-white text-xs font-semibold rounded-xl px-3 py-2"
              >
                {PLAYBACK_RATES.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate === 1 ? '1x (Normal)' : `${rate}x`}
                  </option>
                ))}
              </select>
            </div>

            <div className="py-3 border-b border-gray-100 dark:border-[#222] space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">
                    Default Volume
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Initial volume level applied via YouTube Player API
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-gray-900 dark:text-white">
                  {playbackPreferences.defaultVolume}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={playbackPreferences.defaultVolume}
                onChange={(e) =>
                  updatePlaybackPreferences({ defaultVolume: parseInt(e.target.value, 10) })
                }
                className="w-full accent-[var(--accent)] cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Start Videos Muted
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {playbackPreferences.startMuted ? 'On' : 'Off'} &bull; Helpful in quiet environments (press M to unmute)
                </p>
              </div>
              <button
                onClick={() =>
                  updatePlaybackPreferences({ startMuted: !playbackPreferences.startMuted })
                }
                className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer ${
                  playbackPreferences.startMuted ? 'accent-bg' : 'bg-gray-300 dark:bg-[#3a3a3a]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                    playbackPreferences.startMuted ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Theater Mode (Persisted)
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {playbackPreferences.theaterMode ? 'Wide theater player active' : 'Standard two-column player'} (shortcut: T)
                </p>
              </div>
              <button
                onClick={() =>
                  updatePlaybackPreferences({ theaterMode: !playbackPreferences.theaterMode })
                }
                className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer ${
                  playbackPreferences.theaterMode ? 'accent-bg' : 'bg-gray-300 dark:bg-[#3a3a3a]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                    playbackPreferences.theaterMode ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Loop Current Video
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {playbackPreferences.loopVideo ? 'On' : 'Off'} &bull; Automatically replay the active video when it ends
                </p>
              </div>
              <button
                onClick={() =>
                  updatePlaybackPreferences({ loopVideo: !playbackPreferences.loopVideo })
                }
                className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer ${
                  playbackPreferences.loopVideo ? 'accent-bg' : 'bg-gray-300 dark:bg-[#3a3a3a]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                    playbackPreferences.loopVideo ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>

            <button
              type="button"
              onClick={resetPlaybackPreferences}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-gray-900 dark:hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset playback preferences</span>
            </button>
          </div>
        );

      case 'media':
        return (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Preferred Quality Target
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Saved preference (YouTube IFrame player still uses adaptive bitrate based on bandwidth)
                </p>
              </div>
              <select
                value={playbackPreferences.preferredQuality}
                onChange={(e) =>
                  updatePlaybackPreferences({
                    preferredQuality: e.target.value as 'auto' | '1080' | '720' | '480',
                  })
                }
                className="bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-900 dark:text-white text-xs font-semibold rounded-xl px-3 py-2"
              >
                <option value="auto">Auto (Adaptive)</option>
                <option value="1080">1080p Full HD</option>
                <option value="720">720p HD</option>
                <option value="480">480p Saver</option>
              </select>
            </div>

            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Data Saver Preference
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {playbackPreferences.dataSaver ? 'On' : 'Off'} &bull; Persisted locally for low-bandwidth sessions
                </p>
              </div>
              <button
                onClick={() =>
                  updatePlaybackPreferences({ dataSaver: !playbackPreferences.dataSaver })
                }
                className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer ${
                  playbackPreferences.dataSaver ? 'accent-bg' : 'bg-gray-300 dark:bg-[#3a3a3a]'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform absolute top-0.75 ${
                    playbackPreferences.dataSaver ? 'right-1' : 'left-1'
                  }`}
                />
              </button>
            </div>
          </div>
        );

      case 'history':
        return (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-2xl text-center">
                <span className="text-xs text-gray-500 dark:text-gray-400">Watch History</span>
                <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">
                  {historyVideoIds.length}
                </p>
              </div>
              <div className="p-3.5 bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-2xl text-center">
                <span className="text-xs text-gray-500 dark:text-gray-400">Liked</span>
                <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">
                  {likedVideoIds.length}
                </p>
              </div>
              <div className="p-3.5 bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-2xl text-center">
                <span className="text-xs text-gray-500 dark:text-gray-400">Watch Later</span>
                <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">
                  {watchLaterIds.length}
                </p>
              </div>
              <div className="p-3.5 bg-[var(--bg-secondary)] border border-[var(--border-default)] rounded-2xl text-center">
                <span className="text-xs text-gray-500 dark:text-gray-400">Searches</span>
                <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">
                  {searchHistoryEntries.length}
                </p>
              </div>
            </div>

            {/* Search History Management */}
            <div className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                    Search History Management
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Pin important keywords or remove individual entries
                  </p>
                </div>
                {searchHistoryEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={clearSearchHistory}
                    className="text-xs font-semibold text-red-500 hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {searchHistoryEntries.length === 0 ? (
                <p className="text-xs text-gray-500 dark:text-gray-400 py-3 text-center">
                  No saved search queries yet.
                </p>
              ) : (
                <div className="max-h-52 overflow-y-auto divide-y divide-[var(--border-default)] rounded-xl border border-[var(--border-default)] bg-[var(--bg-main)]">
                  {searchHistoryEntries.map((entry) => (
                    <div
                      key={entry.query}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 dark:text-white truncate">
                          {entry.query}
                        </p>
                        <p className="text-[10px] text-gray-400">
                          Searched {entry.count}× &bull; {new Date(entry.searchedAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePinSearchHistory(entry.query)}
                          title={entry.pinned ? 'Unpin' : 'Pin'}
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            entry.pinned
                              ? 'accent-text accent-soft-bg'
                              : 'text-gray-400 hover:text-gray-700 dark:hover:text-white'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSearchHistory(entry.query)}
                          title="Delete entry"
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3 pt-1">
              <button
                id="clear-all-history-btn"
                onClick={clearHistory}
                disabled={historyVideoIds.length === 0}
                className="w-full flex items-center justify-between p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/40 disabled:opacity-50 transition-colors font-semibold text-sm cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Trash2 className="w-5 h-5" />
                  <span>Clear Watch History</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => clearWatchProgress()}
                className="w-full flex items-center justify-between p-4 rounded-2xl bg-[var(--bg-secondary)] text-gray-700 dark:text-gray-300 border border-[var(--border-default)] hover:bg-[var(--bg-hover)] transition-colors font-semibold text-sm cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <History className="w-5 h-5" />
                  <span>Clear Saved Resume Timestamps</span>
                </div>
              </button>

              <button
                id="reset-all-settings-btn"
                onClick={() => {
                  resetDeArrowSettings();
                  resetPersonalization();
                  resetPlaybackPreferences();
                }}
                className="w-full flex items-center justify-between p-4 rounded-2xl bg-[var(--bg-secondary)] text-gray-700 dark:text-gray-300 border border-[var(--border-default)] hover:bg-[var(--bg-hover)] transition-colors font-semibold text-sm cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <RotateCcw className="w-5 h-5" />
                  <span>Reset All Preferences to Defaults</span>
                </div>
              </button>
            </div>
          </div>
        );

      case 'notifications':
        return (
          <div className="space-y-6 animate-in fade-in duration-150">
            <div className="flex items-center justify-between py-3 border-b border-gray-100 dark:border-[#222]">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Notifikasi Channel Langganan
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Pemberitahuan ketika kreator mengunggah video baru
                </p>
              </div>
              <button
                onClick={markNotificationsAsRead}
                className="px-3.5 py-1.5 rounded-xl accent-bg text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Tandai Dibaca
              </button>
            </div>
          </div>
        );

      case 'backup':
        return (
          <div className="space-y-5 animate-in fade-in duration-150">
            {backupNotice && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900 rounded-xl text-xs font-semibold">
                {backupNotice}
              </div>
            )}

            <div className="space-y-3">
              <button
                id="settings-open-device-sync-btn"
                type="button"
                onClick={() => setIsDeviceSyncOpen(true)}
                className="w-full flex items-center justify-between p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--accent)]/40 hover:bg-[var(--bg-hover)] text-gray-900 dark:text-white transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 text-left">
                  <QrCode className="w-5 h-5 accent-text shrink-0" />
                  <div>
                    <p className="text-sm font-bold">{t('sync.title')}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {t('sync.subtitle')}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold accent-text shrink-0 ml-2">QR / PIN</span>
              </button>

              <button
                onClick={handleExportBackup}
                className="w-full flex items-center justify-between p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-gray-900 dark:text-white transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 text-left">
                  <Download className="w-5 h-5 accent-text" />
                  <div>
                    <p className="text-sm font-bold">Export Full Backup (JSON v2)</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Includes subscriptions, playlists, folders, history, watch later, search history, and all settings
                    </p>
                  </div>
                </div>
              </button>

              <label className="w-full flex items-center justify-between p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-gray-900 dark:text-white transition-colors cursor-pointer">
                <div className="flex items-center gap-3 text-left">
                  <Upload className="w-5 h-5 text-blue-500" />
                  <div>
                    <p className="text-sm font-bold">Import &amp; Restore Backup</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Validates backup schema before merging or replacing local data
                    </p>
                  </div>
                </div>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </label>

              {pendingEncryptedBackup && (
                <form
                  onSubmit={handleDecryptBackup}
                  className="p-4 rounded-2xl border border-amber-500/40 bg-amber-50/50 dark:bg-amber-950/20 text-xs space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-gray-900 dark:text-white">
                      <Lock className="w-4 h-4 text-amber-500" />
                      <span>Encrypted Backup Detected (AES-256-GCM)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingEncryptedBackup(null);
                        setImportPassphrase('');
                        setDecryptError(null);
                      }}
                      className="text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
                      aria-label="Cancel encrypted import"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-600 dark:text-gray-300">
                    Enter the passphrase used when exporting this encrypted backup.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      value={importPassphrase}
                      onChange={(e) => setImportPassphrase(e.target.value)}
                      placeholder="Backup passphrase..."
                      autoComplete="off"
                      className="flex-1 px-3 py-1.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-900 dark:text-white focus:outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="submit"
                      disabled={isDecrypting || !importPassphrase}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white accent-bg disabled:opacity-50 cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      <span>{isDecrypting ? 'Decrypting...' : 'Unlock'}</span>
                    </button>
                  </div>
                  {decryptError && (
                    <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                      {decryptError}
                    </p>
                  )}
                </form>
              )}

              {importPreview && (
                <div
                  className={`p-4 rounded-2xl border text-xs space-y-3 ${
                    importPreview.ok
                      ? 'bg-[var(--bg-secondary)] border-emerald-500/40'
                      : 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-900/50 text-red-700 dark:text-red-300'
                  }`}
                >
                  {!importPreview.ok ? (
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Backup Validation Failed</p>
                        <p className="mt-0.5">{importPreview.error}</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-gray-900 dark:text-white">
                          Ready to Restore (Schema v{importPreview.summary.schemaVersion})
                        </p>
                        <button
                          type="button"
                          onClick={() => setImportPreview(null)}
                          className="text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-[11px] text-gray-600 dark:text-gray-300">
                        {importPreview.summary.subscriptionsCount} subscriptions &bull;{' '}
                        {importPreview.summary.playlistsCount} playlists &bull;{' '}
                        {importPreview.summary.foldersCount} folders &bull;{' '}
                        {importPreview.summary.watchLaterCount} watch later &bull;{' '}
                        {importPreview.summary.historyCount} history items
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-default)]">
                        <div className="flex items-center gap-3">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="settingsImportMode"
                              checked={importMode === 'merge'}
                              onChange={() => setImportMode('merge')}
                            />
                            <span>Merge</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="settingsImportMode"
                              checked={importMode === 'replace'}
                              onChange={() => setImportMode('replace')}
                            />
                            <span>Replace</span>
                          </label>
                        </div>
                        <button
                          type="button"
                          onClick={handleApplyImport}
                          className="px-4 py-1.5 rounded-xl text-xs font-semibold text-white accent-bg cursor-pointer"
                        >
                          Restore Now
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              <label
                id="settings-import-subscriptions-btn"
                className="w-full flex items-center justify-between p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-gray-900 dark:text-white transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 text-left">
                  <Users className="w-5 h-5 text-purple-500" />
                  <div>
                    <p className="text-sm font-bold">Import External Subscriptions</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Supports YouTube Takeout (subscriptions.csv), NewPipe JSON, and FreeTube JSON/DB
                    </p>
                  </div>
                </div>
                <input
                  type="file"
                  accept=".csv,.json,.db,text/csv,application/json"
                  onChange={handleSubImportFile}
                  className="hidden"
                />
              </label>

              {subImportPreview && (
                <div
                  className={`p-4 rounded-2xl border text-xs space-y-3 ${
                    subImportPreview.ok
                      ? 'bg-[var(--bg-secondary)] border-emerald-500/40'
                      : 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-900/50 text-red-700 dark:text-red-300'
                  }`}
                >
                  {!subImportPreview.ok ? (
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold">Subscription Import Failed</p>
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
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-bold text-gray-900 dark:text-white">
                            {SUB_IMPORT_FORMAT_LABELS[subImportPreview.format]}
                          </p>
                          <p className="text-[11px] text-gray-600 dark:text-gray-300 mt-0.5">
                            {subImportPreview.channels.length} valid channel
                            {subImportPreview.channels.length === 1 ? '' : 's'} ready to merge
                            {subImportPreview.skippedRows > 0
                              ? ` • ${subImportPreview.skippedRows} skipped`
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
                            className="px-2 py-0.5 rounded-md bg-[var(--bg-main)] border border-[var(--border-default)] text-[11px] text-gray-700 dark:text-gray-300 max-w-[160px] truncate"
                          >
                            {ch.title}
                          </span>
                        ))}
                        {subImportPreview.channels.length > 6 && (
                          <span className="px-2 py-0.5 text-[11px] text-gray-500">
                            +{subImportPreview.channels.length - 6} more
                          </span>
                        )}
                      </div>
                      <div className="flex justify-end pt-2 border-t border-[var(--border-default)]">
                        <button
                          type="button"
                          onClick={handleApplySubImport}
                          className="px-4 py-1.5 rounded-xl text-xs font-semibold text-white accent-bg cursor-pointer"
                        >
                          Import {subImportPreview.channels.length} Channel
                          {subImportPreview.channels.length === 1 ? '' : 's'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setCurrentView('library')}
                className="w-full flex items-center justify-between p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-gray-900 dark:text-white transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 text-left">
                  <HardDrive className="w-5 h-5 text-emerald-500" />
                  <div>
                    <p className="text-sm font-bold">Storage &amp; Duplicate Maintenance</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Open Library Maintenance to inspect IndexedDB storage and clean duplicates
                    </p>
                  </div>
                </div>
              </button>
            </div>
          </div>
        );

      case 'updates':
        return (
          <div className="space-y-6 animate-in fade-in duration-150 text-center py-4">
            <div className="w-16 h-16 rounded-3xl accent-soft-bg accent-text mx-auto flex items-center justify-center mb-3">
              <Sparkles className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              NextTube v2.6.0
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
              Local-first YouTube client with SponsorBlock, DeArrow, Playlist Folders, Personalization, Keyboard Shortcuts, and Offline-ready PWA.
            </p>

            {cacheCount !== null && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Offline Cache Entries: <b className="text-gray-900 dark:text-white">{cacheCount}</b>
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                onClick={handleCheckUpdates}
                disabled={isCheckingUpdate}
                className="px-5 py-2.5 rounded-full accent-bg text-white font-bold text-xs shadow-xs transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
                <span>{isCheckingUpdate ? 'Checking Service Worker...' : 'Check for Updates'}</span>
              </button>

              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('open-pwa-install'))}
                className="px-4 py-2.5 rounded-full bg-[var(--bg-secondary)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-gray-800 dark:text-gray-200 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Install Guide</span>
              </button>

              <button
                type="button"
                onClick={handleClearPwaCache}
                className="px-4 py-2.5 rounded-full bg-[var(--bg-secondary)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-gray-700 dark:text-gray-300 font-semibold text-xs cursor-pointer"
              >
                Clear Offline Cache
              </button>
            </div>

            {updateStatus && (
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 pt-2 animate-in fade-in">
                {updateStatus}
              </p>
            )}
          </div>
        );

      case 'community':
        return (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Header info - Clean, minimal monochrome style */}
            <div className="flex items-start gap-4 pb-4 border-b border-gray-100 dark:border-[#222]">
              <div className="w-10 h-10 rounded-2xl bg-gray-100 dark:bg-[#1f1f1f] text-gray-900 dark:text-white flex items-center justify-center shrink-0 border border-gray-200 dark:border-[#333]">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">
                    Komunitas Resmi SANN404
                  </h3>
                  <span className="px-2 py-0.5 text-[10px] font-semibold bg-gray-100 dark:bg-[#252525] text-gray-800 dark:text-gray-200 rounded-md border border-gray-200 dark:border-[#3a3a3a]">
                    Official
                  </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                  Pembaruan versi, info fitur terbaru, dan diskusi seputar NextTube bersama tim pengembang.
                </p>
              </div>
            </div>

            {/* List of Community Channels matching Settings item aesthetic */}
            <div className="space-y-1">
              {/* 1. Instagram */}
              <div
                id="community-item-instagram"
                className="w-full flex items-center justify-between gap-4 py-3.5 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-[#202020] text-gray-900 dark:text-white flex items-center justify-center shrink-0 border border-gray-200 dark:border-[#333]">
                    <InstagramIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-semibold text-gray-900 dark:text-white leading-tight">
                      Instagram Resmi
                    </h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                      Kabar terbaru dan pengumuman fitur &bull; @sannnforums.id
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleCopyLink('https://www.instagram.com/sannnforums.id', 'Instagram')}
                    className="p-2 rounded-xl border border-gray-200 dark:border-[#333] hover:bg-gray-100 dark:hover:bg-[#252525] text-gray-700 dark:text-gray-300 transition-colors cursor-pointer"
                    title="Salin Tautan"
                    aria-label="Salin Tautan Instagram"
                  >
                    {copiedLink === 'Instagram' ? (
                      <Check className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <a
                    href="https://www.instagram.com/sannnforums.id"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-1.5 rounded-xl bg-gray-900 hover:bg-black text-white dark:bg-white dark:hover:bg-gray-100 dark:text-black font-semibold text-xs transition-colors inline-flex items-center gap-1.5 shadow-xs"
                  >
                    <span>Buka</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* 2. GitHub */}
              <div
                id="community-item-github"
                className="w-full flex items-center justify-between gap-4 py-3.5 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-[#202020] text-gray-900 dark:text-white flex items-center justify-center shrink-0 border border-gray-200 dark:border-[#333]">
                    <GithubIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-semibold text-gray-900 dark:text-white leading-tight">
                      GitHub Project
                    </h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                      Repository sumber kode &amp; issue tracker &bull; @sannnproject
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleCopyLink('https://github.com/sannnproject', 'GitHub')}
                    className="p-2 rounded-xl border border-gray-200 dark:border-[#333] hover:bg-gray-100 dark:hover:bg-[#252525] text-gray-700 dark:text-gray-300 transition-colors cursor-pointer"
                    title="Salin Tautan"
                    aria-label="Salin Tautan GitHub"
                  >
                    {copiedLink === 'GitHub' ? (
                      <Check className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <a
                    href="https://github.com/sannnproject"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-1.5 rounded-xl bg-gray-900 hover:bg-black text-white dark:bg-white dark:hover:bg-gray-100 dark:text-black font-semibold text-xs transition-colors inline-flex items-center gap-1.5 shadow-xs"
                  >
                    <span>Buka</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* 3. TikTok */}
              <div
                id="community-item-tiktok"
                className="w-full flex items-center justify-between gap-4 py-3.5 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-[#202020] text-gray-900 dark:text-white flex items-center justify-center shrink-0 border border-gray-200 dark:border-[#333]">
                    <TiktokIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-semibold text-gray-900 dark:text-white leading-tight">
                      TikTok Official
                    </h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                      Video singkat panduan fitur &amp; tips &bull; @sannforums
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleCopyLink('https://www.tiktok.com/@sannforums', 'TikTok')}
                    className="p-2 rounded-xl border border-gray-200 dark:border-[#333] hover:bg-gray-100 dark:hover:bg-[#252525] text-gray-700 dark:text-gray-300 transition-colors cursor-pointer"
                    title="Salin Tautan"
                    aria-label="Salin Tautan TikTok"
                  >
                    {copiedLink === 'TikTok' ? (
                      <Check className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <a
                    href="https://www.tiktok.com/@sannforums"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-1.5 rounded-xl bg-gray-900 hover:bg-black text-white dark:bg-white dark:hover:bg-gray-100 dark:text-black font-semibold text-xs transition-colors inline-flex items-center gap-1.5 shadow-xs"
                  >
                    <span>Buka</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* 4. WhatsApp Channel */}
              <div
                id="community-item-whatsapp"
                className="w-full flex items-center justify-between gap-4 py-3.5 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-[#202020] text-gray-900 dark:text-white flex items-center justify-center shrink-0 border border-gray-200 dark:border-[#333]">
                    <WhatsappIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-semibold text-gray-900 dark:text-white leading-tight">
                      Saluran WhatsApp Resmi
                    </h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                      Siaran notifikasi rilis dan pembaruan penting &bull; SANN404 Channel
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleCopyLink('https://whatsapp.com/channel/0029Vb7vOOyLY6cyTRQF1M06', 'WhatsApp')}
                    className="p-2 rounded-xl border border-gray-200 dark:border-[#333] hover:bg-gray-100 dark:hover:bg-[#252525] text-gray-700 dark:text-gray-300 transition-colors cursor-pointer"
                    title="Salin Tautan"
                    aria-label="Salin Tautan WhatsApp"
                  >
                    {copiedLink === 'WhatsApp' ? (
                      <Check className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                  <a
                    href="https://whatsapp.com/channel/0029Vb7vOOyLY6cyTRQF1M06"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-1.5 rounded-xl bg-gray-900 hover:bg-black text-white dark:bg-white dark:hover:bg-gray-100 dark:text-black font-semibold text-xs transition-colors inline-flex items-center gap-1.5 shadow-xs"
                  >
                    <span>Buka</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>

            {/* Bottom Credits Badge - Clean Monochrome */}
            <div className="text-center pt-6 pb-2 text-xs text-gray-400 dark:text-gray-500">
              <p>Dikembangkan oleh <span className="font-semibold text-gray-700 dark:text-gray-300">SANN404 FORUM GROUP</span></p>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  const getSectionTitle = () => {
    switch (activeSection) {
      case 'general':
        return t('settings.general');
      case 'appearance':
        return t('settings.appearance');
      case 'sponsorblock':
        return 'SponsorBlock';
      case 'dearrow':
        return 'DeArrow';
      case 'player':
        return t('settings.player');
      case 'media':
        return 'Audio & Video';
      case 'history':
        return t('settings.history');
      case 'notifications':
        return t('settings.notifications');
      case 'backup':
        return t('settings.backup');
      case 'community':
        return t('settings.community');
      case 'updates':
        return t('settings.updates');
      default:
        return t('settings.title');
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto min-h-[calc(100vh-8rem)]">
      {/* Top Header with Back Button (Matching Screenshots) */}
      <div className="flex items-center gap-4 pb-4 mb-4 border-b border-gray-200 dark:border-[#222]">
        <button
          id="settings-back-btn"
          onClick={handleBack}
          aria-label="Kembali"
          className="p-2 -ml-2 rounded-full hover:bg-gray-100 dark:hover:bg-[#252525] text-gray-800 dark:text-gray-200 transition-colors"
        >
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
          {getSectionTitle()}
        </h1>
      </div>

      {activeSection === 'main' ? (
        /* MASTER SETTINGS LIST (Matching Screenshot 1) */
        <div className="space-y-1 select-none animate-in fade-in duration-150">
          {/* 1. Umum */}
          <button
            id="settings-item-general"
            onClick={() => setActiveSection('general')}
            className="w-full flex items-center gap-4.5 py-4 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
          >
            <div className="w-6 h-6 flex items-center justify-center text-gray-700 dark:text-gray-300 shrink-0">
              <Sliders className="w-5.5 h-5.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors leading-tight">
                {t('settings.general')}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                Bahasa, mini player, dan preferensi aplikasi
              </p>
            </div>
          </button>

          {/* 2. Tampilan */}
          <button
            id="settings-item-appearance"
            onClick={() => setActiveSection('appearance')}
            className="w-full flex items-center gap-4.5 py-4 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
          >
            <div className="w-6 h-6 flex items-center justify-center text-gray-700 dark:text-gray-300 shrink-0">
              <Palette className="w-5.5 h-5.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors leading-tight">
                {t('settings.appearance')}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                Atur tema {isDarkMode ? '(Gelap)' : '(Terang)'} dan kenyamanan visual
              </p>
            </div>
          </button>

          {/* 3. SponsorBlock */}
          <button
            id="settings-item-sponsorblock"
            onClick={() => setActiveSection('sponsorblock')}
            className="w-full flex items-center gap-4.5 py-4 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
          >
            <div className="w-6 h-6 flex items-center justify-center text-gray-700 dark:text-gray-300 shrink-0">
              <Shield className="w-5.5 h-5.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors leading-tight">
                SponsorBlock
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                Menggunakan API dari https://sponsor.ajay.app/
              </p>
            </div>
          </button>

          {/* 4. DeArrow */}
          <button
            id="settings-item-dearrow"
            onClick={() => setActiveSection('dearrow')}
            className="w-full flex items-center gap-4.5 py-4 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
          >
            <div className="w-6 h-6 flex items-center justify-center text-gray-700 dark:text-gray-300 shrink-0">
              <EyeOff className="w-5.5 h-5.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors leading-tight">
                DeArrow
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                Tampilkan judul dan thumbnail yang lebih akurat
              </p>
            </div>
          </button>

          {/* 5. Pemain */}
          <button
            id="settings-item-player"
            onClick={() => setActiveSection('player')}
            className="w-full flex items-center gap-4.5 py-4 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
          >
            <div className="w-6 h-6 flex items-center justify-center text-gray-700 dark:text-gray-300 shrink-0">
              <PlayCircle className="w-5.5 h-5.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors leading-tight">
                {t('settings.player')}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                Bawaan dan perilaku pemutar video
              </p>
            </div>
          </button>

          {/* 6. Audio dan Video */}
          <button
            id="settings-item-media"
            onClick={() => setActiveSection('media')}
            className="w-full flex items-center gap-4.5 py-4 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
          >
            <div className="w-6 h-6 flex items-center justify-center text-gray-700 dark:text-gray-300 shrink-0">
              <Film className="w-5.5 h-5.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors leading-tight">
                Audio dan video
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                Kualitas streaming dan format
              </p>
            </div>
          </button>

          {/* 7. Riwayat */}
          <button
            id="settings-item-history"
            onClick={() => setActiveSection('history')}
            className="w-full flex items-center gap-4.5 py-4 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
          >
            <div className="w-6 h-6 flex items-center justify-center text-gray-700 dark:text-gray-300 shrink-0">
              <History className="w-5.5 h-5.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors leading-tight">
                {t('settings.history')}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                Riwayat tontonan dan penelusuran
              </p>
            </div>
          </button>

          {/* 8. Notifikasi */}
          <button
            id="settings-item-notifications"
            onClick={() => setActiveSection('notifications')}
            className="w-full flex items-center gap-4.5 py-4 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
          >
            <div className="w-6 h-6 flex items-center justify-center text-gray-700 dark:text-gray-300 shrink-0">
              <Bell className="w-5.5 h-5.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors leading-tight">
                {t('settings.notifications')}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                Tampilkan notifikasi untuk saluran baru
              </p>
            </div>
          </button>

          {/* 9. Cadangkan dan Pulihkan */}
          <button
            id="settings-item-backup"
            onClick={() => setActiveSection('backup')}
            className="w-full flex items-center gap-4.5 py-4 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
          >
            <div className="w-6 h-6 flex items-center justify-center text-gray-700 dark:text-gray-300 shrink-0">
              <Cloud className="w-5.5 h-5.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors leading-tight">
                {t('settings.backup')}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                Impor dan ekspor langganan, daftar putar, ...
              </p>
            </div>
          </button>

          {/* 10. Komunitas (Community) */}
          <button
            id="settings-item-community"
            onClick={() => setActiveSection('community')}
            className="w-full flex items-center gap-4.5 py-4 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
          >
            <div className="w-6 h-6 flex items-center justify-center text-gray-700 dark:text-gray-300 shrink-0">
              <Users className="w-5.5 h-5.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors leading-tight">
                {t('settings.community')}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                Instagram, GitHub, TikTok, Saluran WhatsApp
              </p>
            </div>
          </button>

          {/* Divider */}
          <div className="py-2">
            <div className="border-t border-gray-100 dark:border-[#222]" />
          </div>

          {/* 11. Periksa untuk Pembaruan */}
          <button
            id="settings-item-updates"
            onClick={() => setActiveSection('updates')}
            className="w-full flex items-center gap-4.5 py-4 px-2 hover:bg-gray-50 dark:hover:bg-[#181818] rounded-2xl transition-colors text-left group"
          >
            <div className="w-6 h-6 flex items-center justify-center text-gray-700 dark:text-gray-300 shrink-0">
              <RefreshCw className="w-5.5 h-5.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors leading-tight">
                {t('settings.updates')}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                v2.8.0 &bull; PWA, E2EE Device Sync, Transcripts &amp; SANN404 FORUM GROUP
              </p>
            </div>
          </button>
        </div>
      ) : (
        /* SUB-SETTING PAGE (Matching Screenshot 2) */
        renderSubSection()
      )}

      {isDeviceSyncOpen && (
        <DeviceSyncModal
          isOpen={isDeviceSyncOpen}
          onClose={() => setIsDeviceSyncOpen(false)}
        />
      )}
    </div>
  );
};
