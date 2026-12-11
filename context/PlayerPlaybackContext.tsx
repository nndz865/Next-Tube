'use client';

import React, { createContext, useContext, useState, useRef, useCallback, useMemo } from 'react';

export interface PlayerPlaybackState {
  isPlayerPlaying: boolean;
  playerCurrentTime: number;
  playerDuration: number;
}

export interface PlayerPlaybackActions {
  setIsPlayerPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  togglePlayerPlay: () => void;
  setPlayerCurrentTime: React.Dispatch<React.SetStateAction<number>>;
  setPlayerDuration: React.Dispatch<React.SetStateAction<number>>;
  livePlayerTimeRef: React.MutableRefObject<number>;
}

const PlayerPlaybackStateContext = createContext<PlayerPlaybackState | undefined>(undefined);
const PlayerPlaybackActionsContext = createContext<PlayerPlaybackActions | undefined>(undefined);

/**
 * Isolates high-frequency playback tick state (`playerCurrentTime`, `playerDuration`, `isPlayerPlaying`)
 * from `AppContext` so non-player UI (`Navbar`, `Sidebar`, `VideoGrid`, `CommentSection`, etc.)
 * incurs zero re-renders while a video plays.
 */
export const PlayerPlaybackProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isPlayerPlaying, setIsPlayerPlaying] = useState<boolean>(true);
  const [playerCurrentTime, setPlayerCurrentTime] = useState<number>(0);
  const [playerDuration, setPlayerDuration] = useState<number>(0);
  const livePlayerTimeRef = useRef<number>(0);

  const togglePlayerPlay = useCallback(() => {
    setIsPlayerPlaying((prev) => !prev);
  }, []);

  const stateValue = useMemo<PlayerPlaybackState>(
    () => ({
      isPlayerPlaying,
      playerCurrentTime,
      playerDuration,
    }),
    [isPlayerPlaying, playerCurrentTime, playerDuration]
  );

  // Referentially stable forever — consumers of actions-only (like AppProviderInner) never re-render on ticks
  const actionsValue = useMemo<PlayerPlaybackActions>(
    () => ({
      setIsPlayerPlaying,
      togglePlayerPlay,
      setPlayerCurrentTime,
      setPlayerDuration,
      livePlayerTimeRef,
    }),
    [togglePlayerPlay]
  );

  return (
    <PlayerPlaybackActionsContext.Provider value={actionsValue}>
      <PlayerPlaybackStateContext.Provider value={stateValue}>
        {children}
      </PlayerPlaybackStateContext.Provider>
    </PlayerPlaybackActionsContext.Provider>
  );
};

export function usePlayerPlaybackState(): PlayerPlaybackState {
  const ctx = useContext(PlayerPlaybackStateContext);
  if (!ctx) {
    throw new Error('usePlayerPlaybackState must be used within a PlayerPlaybackProvider');
  }
  return ctx;
}

export function usePlayerPlaybackActions(): PlayerPlaybackActions {
  const ctx = useContext(PlayerPlaybackActionsContext);
  if (!ctx) {
    throw new Error('usePlayerPlaybackActions must be used within a PlayerPlaybackProvider');
  }
  return ctx;
}

export function usePlayerPlayback(): PlayerPlaybackState & PlayerPlaybackActions {
  const state = usePlayerPlaybackState();
  const actions = usePlayerPlaybackActions();
  return { ...state, ...actions };
}
