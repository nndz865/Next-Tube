'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Smartphone,
  Laptop,
  X,
  Lock,
  Unlock,
  Copy,
  Check,
  Download,
  Upload,
  RefreshCw,
  ShieldCheck,
  QrCode,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';
import { BackupValidationResult, validateAndParseBackup } from '@/lib/backup';
import {
  buildCompactSyncBackup,
  generatePairingPin,
  packEncryptedSyncToken,
  unpackEncryptedSyncToken,
} from '@/lib/device-sync';
import { buildQrSvgPath, generateQrMatrix } from '@/lib/qr-svg';
import { QrCameraScanner } from './QrCameraScanner';

interface DeviceSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DeviceSyncModal: React.FC<DeviceSyncModalProps> = ({ isOpen, onClose }) => {
  const { exportFullBackup, importValidatedBackup } = useApp();
  const { t } = useLanguage();

  const [tab, setTab] = useState<'send' | 'receive'>('send');
  const [pin, setPin] = useState<string>(() => generatePairingPin());
  const [compactMode, setCompactMode] = useState<boolean>(true);
  const [generatedToken, setGeneratedToken] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Receive tab state
  const [incomingToken, setIncomingToken] = useState<string>('');
  const [receivePin, setReceivePin] = useState<string>('');
  const [isUnlocking, setIsUnlocking] = useState<boolean>(false);
  const [receiveError, setReceiveError] = useState<string | null>(null);
  const [preview, setPreview] = useState<BackupValidationResult | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [syncApplied, setSyncApplied] = useState<boolean>(false);
  const [qrScannedNotice, setQrScannedNotice] = useState<boolean>(false);
  const receivePinInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const qrData = useMemo(() => {
    if (!generatedToken) return null;
    const matrix = generateQrMatrix(generatedToken);
    if (!matrix) return null;
    return buildQrSvgPath(matrix, 4);
  }, [generatedToken]);

  if (!isOpen) return null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendError(null);
    setIsGenerating(true);
    try {
      const full = exportFullBackup();
      const payload = compactMode ? buildCompactSyncBackup(full) : full;
      const result = await packEncryptedSyncToken(JSON.stringify(payload), pin);
      setGeneratedToken(result.token);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to generate encrypted sync code.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyToken = async () => {
    if (!generatedToken) return;
    try {
      await navigator.clipboard.writeText(generatedToken);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadFile = () => {
    if (!generatedToken) return;
    const blob = new Blob([generatedToken], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexttube_sync_${new Date().toISOString().slice(0, 10)}.ntsync`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result.trim() : '';
      setIncomingToken(text);
      setReceiveError(null);
      setPreview(null);
    };
    reader.onerror = () => setReceiveError('Failed to read sync file.');
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setReceiveError(null);
    setPreview(null);
    setIsUnlocking(true);
    try {
      const plaintext = await unpackEncryptedSyncToken(incomingToken, receivePin);
      const validated = validateAndParseBackup(plaintext);
      if (!validated.ok) {
        setReceiveError(validated.error);
      } else {
        setPreview(validated);
      }
    } catch (err) {
      setReceiveError(err instanceof Error ? err.message : 'Failed to decrypt sync code.');
    } finally {
      setIsUnlocking(false);
    }
  };

  const handleApplySync = () => {
    if (!preview || !preview.ok) return;
    importValidatedBackup(preview.data, importMode);
    setSyncApplied(true);
    setPreview(null);
    setIncomingToken('');
    setReceivePin('');
  };

  return (
    <div
      id="device-sync-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="device-sync-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[var(--radius-card)] bg-[var(--bg-main)] border border-[var(--border-default)] shadow-2xl p-5 space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-default)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl accent-soft-bg accent-text flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="device-sync-modal-title"
                className="text-base font-bold text-gray-900 dark:text-white"
              >
                {t('sync.title')}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-snug">
                {t('sync.subtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sync dialog"
            className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)]">
          <button
            type="button"
            onClick={() => {
              setTab('send');
              setSyncApplied(false);
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'send'
                ? 'accent-bg text-white shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Laptop className="w-3.5 h-3.5" />
            <span>{t('sync.sendTab')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('receive');
              setSyncApplied(false);
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'receive'
                ? 'accent-bg text-white shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>{t('sync.receiveTab')}</span>
          </button>
        </div>

        {tab === 'send' ? (
          <form onSubmit={handleGenerate} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                {t('sync.pinLabel')}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder={t('sync.pinPlaceholder')}
                  autoComplete="off"
                  className="flex-1 px-3 py-2 text-xs font-mono tracking-wider rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-900 dark:text-white focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPin(generatePairingPin());
                    setGeneratedToken('');
                  }}
                  title="Generate new random 6-digit PIN"
                  className="p-2 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-600 dark:text-gray-300 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={compactMode}
                onChange={(e) => {
                  setCompactMode(e.target.checked);
                  setGeneratedToken('');
                }}
              />
              <span>Compact QR Mode (subscriptions, playlists, folders, likes, Watch Later &amp; settings)</span>
            </label>

            {sendError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{sendError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isGenerating || pin.trim().length < 4}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white accent-bg disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>{isGenerating ? t('sync.generating') : t('sync.generateBtn')}</span>
            </button>

            {generatedToken && (
              <div className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-default)] space-y-3">
                {qrData ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="p-3 rounded-2xl bg-white shadow-sm">
                      <svg
                        viewBox={`0 0 ${qrData.viewBoxSize} ${qrData.viewBoxSize}`}
                        className="w-48 h-48 sm:w-56 sm:h-56"
                        role="img"
                        aria-label="Encrypted NextTube Sync QR Code"
                      >
                        <rect width={qrData.viewBoxSize} height={qrData.viewBoxSize} fill="#ffffff" />
                        <path d={qrData.pathData} fill="#0f0f0f" />
                      </svg>
                    </div>
                    <p className="text-[11px] text-center text-gray-500 dark:text-gray-400">
                      {t('sync.qrHint')}
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    {t('sync.qrTooLarge')}
                  </p>
                )}

                <textarea
                  readOnly
                  value={generatedToken}
                  rows={3}
                  aria-label="Encrypted sync token"
                  className="w-full p-2.5 text-[11px] font-mono rounded-xl bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-700 dark:text-gray-300 resize-none focus:outline-none"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyToken}
                    className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-[var(--bg-main)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-gray-800 dark:text-gray-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>{t('sync.copiedCode')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{t('sync.copyCode')}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadFile}
                    className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-[var(--bg-main)] border border-[var(--border-default)] hover:bg-[var(--bg-hover)] text-gray-800 dark:text-gray-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t('sync.downloadFile')}</span>
                  </button>
                </div>
              </div>
            )}
          </form>
        ) : (
          <div className="space-y-3.5">
            {syncApplied && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{t('sync.successNotice')}</span>
              </div>
            )}

            <QrCameraScanner
              onTokenDetected={(token) => {
                setIncomingToken(token);
                setReceiveError(null);
                setPreview(null);
                setQrScannedNotice(true);
                setTimeout(() => receivePinInputRef.current?.focus(), 50);
              }}
            />

            {qrScannedNotice && (
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{t('sync.qrScanned')}</span>
              </div>
            )}

            <form onSubmit={handleUnlock} className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                    {t('sync.pasteLabel')}
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] font-semibold accent-text hover:underline cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>{t('sync.uploadFile')}</span>
                    <input
                      type="file"
                      accept=".ntsync,.txt,text/plain"
                      onChange={handleUploadFile}
                      className="hidden"
                    />
                  </label>
                </div>
                <textarea
                  value={incomingToken}
                  onChange={(e) => {
                    setIncomingToken(e.target.value);
                    setPreview(null);
                  }}
                  rows={3}
                  placeholder={t('sync.pastePlaceholder')}
                  className="w-full p-2.5 text-[11px] font-mono rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-900 dark:text-white focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                  {t('sync.pinLabel')}
                </label>
                <input
                  ref={receivePinInputRef}
                  type="password"
                  value={receivePin}
                  onChange={(e) => setReceivePin(e.target.value)}
                  placeholder={t('sync.pinPlaceholder')}
                  autoComplete="off"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-default)] text-gray-900 dark:text-white focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              {receiveError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{receiveError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isUnlocking || !incomingToken.trim() || receivePin.trim().length < 4}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white accent-bg disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
                <span>{isUnlocking ? t('sync.decrypting') : t('sync.decryptBtn')}</span>
              </button>
            </form>

            {preview && preview.ok && (
              <div className="p-4 rounded-2xl bg-[var(--bg-secondary)] border border-emerald-500/40 text-xs space-y-3">
                <p className="font-bold text-gray-900 dark:text-white">
                  Schema v{preview.summary.schemaVersion} Ready
                </p>
                <p className="text-[11px] text-gray-600 dark:text-gray-300">
                  {preview.summary.subscriptionsCount} subscriptions &bull;{' '}
                  {preview.summary.playlistsCount} playlists &bull;{' '}
                  {preview.summary.foldersCount} folders &bull;{' '}
                  {preview.summary.watchLaterCount} watch later &bull;{' '}
                  {preview.summary.historyCount} history
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-default)]">
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="deviceSyncImportMode"
                        checked={importMode === 'merge'}
                        onChange={() => setImportMode('merge')}
                      />
                      <span>{t('sync.modeMerge')}</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="deviceSyncImportMode"
                        checked={importMode === 'replace'}
                        onChange={() => setImportMode('replace')}
                      />
                      <span>{t('sync.modeReplace')}</span>
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplySync}
                    className="px-4 py-1.5 rounded-xl text-xs font-bold text-white accent-bg cursor-pointer"
                  >
                    {t('sync.applyBtn')}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Privacy Footer */}
        <div className="pt-2 border-t border-[var(--border-default)] flex items-center gap-2 text-[11px] text-gray-500 dark:text-gray-400">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{t('sync.privacyNote')}</span>
        </div>
      </div>
    </div>
  );
};
