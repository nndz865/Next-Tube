'use client';

import React, { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Sparkles, X, Shield, FolderHeart, Keyboard } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useLanguage } from '@/context/LanguageContext';

const STORAGE_KEY = 'nexttube_onboarding_v26_dismissed';

const emptySubscribe = () => () => {};
const getClientDismissedSnapshot = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};
const getServerDismissedSnapshot = () => true;

export const OnboardingBanner: React.FC = () => {
  const { setCurrentView, setIsShortcutsModalOpen, searchQuery } = useApp();
  const { t } = useLanguage();
  const storedDismissed = useSyncExternalStore(
    emptySubscribe,
    getClientDismissedSnapshot,
    getServerDismissedSnapshot
  );
  const [localDismissed, setLocalDismissed] = useState(false);

  if (storedDismissed || localDismissed || searchQuery.trim()) return null;

  const handleDismiss = () => {
    setLocalDismissed(true);
    try {
      localStorage.setItem(STORAGE_KEY, 'true');
    } catch {}
  };

  return (
    <div
      id="nexttube-onboarding-banner"
      role="region"
      aria-label="Welcome to NextTube"
      className="mx-3 sm:mx-6 mt-4 p-4 rounded-[var(--radius-card)] bg-[var(--bg-secondary)] border border-[var(--border-default)] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl accent-soft-bg accent-text flex items-center justify-center shrink-0 mt-0.5">
          <Sparkles className="w-4.5 h-4.5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            {t('onboarding.title')}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
            {t('onboarding.subtitle')}{' '}
            <Link href="/privacy" className="accent-text font-semibold hover:underline">
              {t('onboarding.privacyLink')}
            </Link>
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setCurrentView('library')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] border border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <FolderHeart className="w-3.5 h-3.5 accent-text" />
          <span>{t('onboarding.libraryBtn')}</span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentView('settings')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] border border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Shield className="w-3.5 h-3.5 text-emerald-500" />
          <span>{t('onboarding.sponsorblockBtn')}</span>
        </button>

        <button
          type="button"
          onClick={() => setIsShortcutsModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] border border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Keyboard className="w-3.5 h-3.5 text-blue-500" />
          <span>{t('onboarding.shortcutsBtn')}</span>
        </button>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label={t('onboarding.dismissAria')}
          className="p-1.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
