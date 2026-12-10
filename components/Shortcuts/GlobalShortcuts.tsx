'use client';

import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import {
  KEYBOARD_SHORTCUTS,
  isEditableElement,
  matchShortcutAction,
  stepPlaybackRate,
} from '@/lib/shortcuts';

export const GlobalShortcuts: React.FC = () => {
  const {
    activeVideo,
    currentView,
    isMiniPlayerDismissed,
    minimizeWatchToPopUp,
    restoreWatchPage,
    toggleTheaterMode,
    playbackPreferences,
    updatePlaybackPreferences,
    dispatchPlayerCommand,
    isShortcutsModalOpen,
    setIsShortcutsModalOpen,
    setPlaylistModalVideo,
    setShareModalVideo,
    setIsVoiceModalOpen,
    setIsUploadModalOpen,
    setIsLoginModalOpen,
  } = useApp();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isShortcutsModalOpen) {
          setIsShortcutsModalOpen(false);
          return;
        }
        setPlaylistModalVideo(null);
        setShareModalVideo(null);
        setIsVoiceModalOpen(false);
        setIsUploadModalOpen(false);
        setIsLoginModalOpen(false);
        return;
      }

      if (isEditableElement(e.target)) return;

      const action = matchShortcutAction(e);
      if (!action) return;

      if (action === 'focus-search') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('nexttube-focus-search'));
        return;
      }

      if (action === 'open-shortcuts') {
        e.preventDefault();
        setIsShortcutsModalOpen(!isShortcutsModalOpen);
        return;
      }

      // Player-scoped actions require an active video and must not conflict with ShortsView controls
      if (currentView === 'shorts') return;
      const hasActivePlayer =
        Boolean(activeVideo) && (currentView === 'watch' || !isMiniPlayerDismissed);

      if (!hasActivePlayer) return;

      switch (action) {
        case 'toggle-play':
          e.preventDefault();
          dispatchPlayerCommand('toggle-play');
          break;
        case 'seek-back-10':
          e.preventDefault();
          dispatchPlayerCommand('seek-delta', -10);
          break;
        case 'seek-forward-10':
          e.preventDefault();
          dispatchPlayerCommand('seek-delta', 10);
          break;
        case 'seek-back-5':
          e.preventDefault();
          dispatchPlayerCommand('seek-delta', -5);
          break;
        case 'seek-forward-5':
          e.preventDefault();
          dispatchPlayerCommand('seek-delta', 5);
          break;
        case 'toggle-mute':
          e.preventDefault();
          dispatchPlayerCommand('toggle-mute');
          break;
        case 'toggle-theater':
          if (currentView === 'watch') {
            e.preventDefault();
            toggleTheaterMode();
          }
          break;
        case 'toggle-miniplayer':
          e.preventDefault();
          if (currentView === 'watch') {
            minimizeWatchToPopUp();
          } else {
            restoreWatchPage();
          }
          break;
        case 'toggle-fullscreen':
          if (currentView === 'watch') {
            e.preventDefault();
            dispatchPlayerCommand('toggle-fullscreen');
          }
          break;
        case 'speed-down': {
          e.preventDefault();
          const next = stepPlaybackRate(playbackPreferences.defaultPlaybackRate, 'down');
          updatePlaybackPreferences({ defaultPlaybackRate: next });
          dispatchPlayerCommand('set-rate', next);
          break;
        }
        case 'speed-up': {
          e.preventDefault();
          const next = stepPlaybackRate(playbackPreferences.defaultPlaybackRate, 'up');
          updatePlaybackPreferences({ defaultPlaybackRate: next });
          dispatchPlayerCommand('set-rate', next);
          break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeVideo,
    currentView,
    isMiniPlayerDismissed,
    isShortcutsModalOpen,
    minimizeWatchToPopUp,
    restoreWatchPage,
    toggleTheaterMode,
    playbackPreferences.defaultPlaybackRate,
    updatePlaybackPreferences,
    dispatchPlayerCommand,
    setIsShortcutsModalOpen,
    setPlaylistModalVideo,
    setShareModalVideo,
    setIsVoiceModalOpen,
    setIsUploadModalOpen,
    setIsLoginModalOpen,
  ]);

  if (!isShortcutsModalOpen) return null;

  const globalShortcuts = KEYBOARD_SHORTCUTS.filter((s) => s.scope === 'Global');
  const playerShortcuts = KEYBOARD_SHORTCUTS.filter((s) => s.scope === 'Player');

  return (
    <div
      id="keyboard-shortcuts-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={() => setIsShortcutsModalOpen(false)}
    >
      <div
        className="bg-[var(--bg-main)] border border-[var(--border-default)] rounded-[var(--radius-card)] max-w-lg w-full p-5 shadow-2xl animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--border-default)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl accent-soft-bg accent-text flex items-center justify-center">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h2 id="shortcuts-modal-title" className="text-base font-bold text-gray-900 dark:text-white">
                Keyboard Shortcuts
              </h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Disabled automatically while typing in inputs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsShortcutsModalOpen(false)}
            aria-label="Close shortcuts dialog"
            className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">
              Navigation
            </h3>
            <div className="space-y-1.5">
              {globalShortcuts.map((s) => (
                <div
                  key={s.action}
                  className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-[var(--bg-secondary)]"
                >
                  <span className="text-xs text-gray-800 dark:text-gray-200">{s.description}</span>
                  <kbd className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-700 dark:text-gray-200">
                    {s.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">
              Video Playback
            </h3>
            <div className="space-y-1.5">
              {playerShortcuts.map((s) => (
                <div
                  key={s.action}
                  className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-[var(--bg-secondary)]"
                >
                  <span className="text-xs text-gray-800 dark:text-gray-200">{s.description}</span>
                  <kbd className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-[var(--bg-main)] border border-[var(--border-default)] text-gray-700 dark:text-gray-200">
                    {s.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
