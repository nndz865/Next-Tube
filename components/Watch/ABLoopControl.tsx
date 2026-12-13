'use client';

import React from 'react';
import { Repeat, X } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import {
  ABLoopState,
  EMPTY_AB_LOOP,
  formatLoopRange,
  normalizeABLoop,
} from '@/lib/ab-loop';

interface ABLoopControlProps {
  loopState: ABLoopState;
  getCurrentTime: () => number;
  onChange: (next: ABLoopState) => void;
}

export const ABLoopControl: React.FC<ABLoopControlProps> = ({
  loopState,
  getCurrentTime,
  onChange,
}) => {
  const { t } = useLanguage();

  const handleCycleClick = () => {
    const nowSec = Math.max(0, Math.floor(getCurrentTime() || 0));
    if (loopState.startSec === null) {
      // Step 1: Mark Point A
      onChange(normalizeABLoop(nowSec, null));
    } else if (loopState.endSec === null) {
      // Step 2: Mark Point B and activate A-B loop
      const endSec = nowSec > loopState.startSec + 1 ? nowSec : loopState.startSec + 10;
      onChange(normalizeABLoop(loopState.startSec, endSec));
    } else {
      // Step 3: Clear A-B loop
      onChange(EMPTY_AB_LOOP);
    }
  };

  const hasA = loopState.startSec !== null;
  const hasB = loopState.endSec !== null && loopState.active;

  const buttonLabel = hasB
    ? formatLoopRange(loopState)
    : hasA
    ? `${formatLoopRange(loopState)} • ${t('abloop.setB')}`
    : t('abloop.label');

  return (
    <div className="inline-flex items-center gap-1">
      <button
        id="watch-ab-loop-btn"
        type="button"
        onClick={handleCycleClick}
        title={t('abloop.title')}
        aria-pressed={hasB}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
          hasB
            ? 'accent-soft-bg accent-text accent-border'
            : hasA
            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40'
            : 'bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-gray-700 dark:text-gray-200 border-[var(--border-default)]'
        }`}
      >
        <Repeat className="w-3.5 h-3.5" />
        <span>{buttonLabel}</span>
      </button>

      {hasA && (
        <button
          id="watch-ab-loop-clear-btn"
          type="button"
          onClick={() => onChange(EMPTY_AB_LOOP)}
          title={t('abloop.clear')}
          aria-label={t('abloop.clear')}
          className="p-1.5 rounded-full bg-[var(--bg-main)] hover:bg-red-500/15 text-gray-500 hover:text-red-500 border border-[var(--border-default)] transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
