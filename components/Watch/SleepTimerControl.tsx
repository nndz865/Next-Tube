'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Moon, Clock, Plus, X, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import {
  computeSleepTimerEnd,
  extendSleepTimerEnd,
  formatRemainingTime,
  isSleepTimerExpired,
  SLEEP_TIMER_PRESETS,
  SleepTimerPreset,
  SleepTimerState,
} from '@/lib/sleep-timer';

interface SleepTimerControlProps {
  timerState: SleepTimerState;
  onChange: (next: SleepTimerState) => void;
  onTimerExpired: () => void;
}

export const SleepTimerControl: React.FC<SleepTimerControlProps> = ({
  timerState,
  onChange,
  onTimerExpired,
}) => {
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const onChangeRef = useRef(onChange);
  const onTimerExpiredRef = useRef(onTimerExpired);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onTimerExpiredRef.current = onTimerExpired;
  }, [onTimerExpired]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Live 1-second tick while countdown is active
  useEffect(() => {
    if (timerState.mode !== 'countdown' || !timerState.endsAt) return;
    const endsAt = timerState.endsAt;

    const interval = window.setInterval(() => {
      const current = Date.now();
      setRemainingMs(Math.max(0, endsAt - current));
      if (isSleepTimerExpired(endsAt, current)) {
        window.clearInterval(interval);
        onChangeRef.current({ mode: 'off', endsAt: null });
        onTimerExpiredRef.current();
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [timerState.mode, timerState.endsAt]);

  const handleSelectPreset = (preset: SleepTimerPreset) => {
    if (preset === 'end-of-video') {
      setRemainingMs(0);
      onChange({ mode: 'end-of-video', endsAt: null });
    } else {
      const nextEndsAt = computeSleepTimerEnd(preset);
      setRemainingMs(preset * 60 * 1000);
      onChange({ mode: 'countdown', endsAt: nextEndsAt });
    }
    setIsOpen(false);
  };

  const handleExtend5m = () => {
    const nextEndsAt = extendSleepTimerEnd(timerState.endsAt, 5);
    setRemainingMs((prev) => prev + 5 * 60 * 1000);
    onChange({
      mode: 'countdown',
      endsAt: nextEndsAt,
    });
  };

  const handleCancel = () => {
    setRemainingMs(0);
    onChange({ mode: 'off', endsAt: null });
    setIsOpen(false);
  };

  const isActive = timerState.mode !== 'off';

  return (
    <div ref={containerRef} className="relative">
      <button
        id="watch-sleep-timer-btn"
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        title={t('sleep.title')}
        className={`flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
          isActive
            ? 'accent-soft-bg accent-text accent-border'
            : 'bg-gray-100 dark:bg-[#272727] hover:bg-gray-200 dark:hover:bg-[#333] border-gray-200 dark:border-[#383838] text-gray-800 dark:text-gray-200'
        }`}
      >
        <Moon className="w-3.5 h-3.5" />
        <span className="tabular-nums">
          {timerState.mode === 'countdown'
            ? formatRemainingTime(remainingMs)
            : timerState.mode === 'end-of-video'
            ? t('sleep.endOfVideo')
            : t('sleep.label')}
        </span>
      </button>

      {isOpen && (
        <div
          id="watch-sleep-timer-menu"
          role="menu"
          className="absolute right-0 top-full mt-2 w-56 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-default)] shadow-xl p-2 z-40 animate-in fade-in duration-150"
        >
          <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[var(--border-default)] mb-1">
            <span className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 accent-text" />
              <span>{t('sleep.title')}</span>
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-0.5 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 cursor-pointer"
              aria-label="Close sleep timer menu"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-0.5">
            {SLEEP_TIMER_PRESETS.map((preset) => {
              const isSelected =
                preset === 'end-of-video' && timerState.mode === 'end-of-video';
              return (
                <button
                  key={String(preset)}
                  id={`sleep-preset-${preset}`}
                  type="button"
                  role="menuitem"
                  onClick={() => handleSelectPreset(preset)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'accent-soft-bg accent-text font-semibold'
                      : 'text-gray-700 dark:text-gray-200 hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span>
                    {preset === 'end-of-video'
                      ? t('sleep.endOfVideo')
                      : t('sleep.minutes', { min: preset })}
                  </span>
                  {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                </button>
              );
            })}
          </div>

          {isActive && (
            <div className="mt-2 pt-2 border-t border-[var(--border-default)] flex items-center gap-1.5">
              {timerState.mode === 'countdown' && (
                <button
                  id="sleep-extend-5m-btn"
                  type="button"
                  onClick={handleExtend5m}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-secondary)] hover:bg-[var(--bg-hover)] border border-[var(--border-default)] text-xs font-semibold text-gray-800 dark:text-gray-200 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>{t('sleep.extend5m')}</span>
                </button>
              )}
              <button
                id="sleep-cancel-btn"
                type="button"
                onClick={handleCancel}
                className="flex-1 px-2.5 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-xs font-semibold text-red-600 dark:text-red-400 cursor-pointer"
              >
                {t('sleep.cancel')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
