'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { LocalProfile, User } from '@/types';
import { getStoredItem, setStoredItem } from '@/lib/indexedDB';
import { validateProfile } from '@/lib/validation/importExport';

export const LOCAL_AVATARS = [
  '/friends/saddam.jpg',
  '/friends/Sundar_pichai.png.webp',
  '/friends/elon-musk.jpg',
  '/friends/emma-watson.jpg',
  '/friends/mark.jpg',
  '/friends/susan-2.jpg',
];

export const DEFAULT_LOCAL_PROFILE: LocalProfile = {
  id: 'profile-local-default',
  name: 'Local Viewer',
  email: '',
  avatar: '/friends/saddam.jpg',
  handle: '@local_viewer',
  createdAt: '2026-01-01T00:00:00.000Z',
};

interface ProfileContextType {
  user: User | null;
  setUser: (user: User | null) => void;
  profiles: LocalProfile[];
  isLoginModalOpen: boolean;
  setIsLoginModalOpen: (open: boolean) => void;
  createLocalProfile: (input: { name: string; avatar?: string; handle?: string }) => LocalProfile | null;
  updateLocalProfile: (partial: Partial<LocalProfile>) => void;
  switchLocalProfile: (profileId: string) => void;
  deleteLocalProfile: (profileId: string) => void;
  resetLocalProfile: () => void;
  replaceProfiles: (active: LocalProfile | null, all?: LocalProfile[]) => void;
  signInDemoUser: () => void;
  signOut: () => void;
}

const ProfileContext = createContext<ProfileContextType | undefined>(undefined);

export const ProfileProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUserState] = useState<LocalProfile | null>(DEFAULT_LOCAL_PROFILE);
  const [profiles, setProfiles] = useState<LocalProfile[]>([DEFAULT_LOCAL_PROFILE]);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [savedProfile, savedProfiles] = await Promise.all([
          getStoredItem<LocalProfile | null>('activeProfile', DEFAULT_LOCAL_PROFILE),
          getStoredItem<LocalProfile[]>('localProfiles', [DEFAULT_LOCAL_PROFILE]),
        ]);
        if (cancelled) return;

        const validList = Array.isArray(savedProfiles)
          ? savedProfiles.map(validateProfile).filter((p): p is LocalProfile => Boolean(p))
          : [];
        const list = validList.length > 0 ? validList : [DEFAULT_LOCAL_PROFILE];
        setProfiles(list);

        if (savedProfile === null) {
          setUserState(null);
        } else {
          const validActive = validateProfile(savedProfile);
          setUserState(validActive || list[0]);
        }
      } finally {
        if (!cancelled) setIsHydrated(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('activeProfile', user);
  }, [user, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    setStoredItem('localProfiles', profiles);
  }, [profiles, isHydrated]);

  const setUser = useCallback((nextUser: User | null) => {
    if (!nextUser) {
      setUserState(null);
      return;
    }
    const validated = validateProfile(nextUser);
    if (!validated) return;
    setUserState(validated);
    setProfiles((prev) => {
      const idx = prev.findIndex((p) => p.id === validated.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = validated;
        return copy;
      }
      return [validated, ...prev].slice(0, 10);
    });
  }, []);

  const createLocalProfile = useCallback(
    (input: { name: string; avatar?: string; handle?: string }): LocalProfile | null => {
      const validated = validateProfile({
        id: `profile-${Date.now()}`,
        name: input.name,
        avatar: input.avatar || LOCAL_AVATARS[0],
        handle: input.handle,
        createdAt: new Date().toISOString(),
      });
      if (!validated) return null;
      setProfiles((prev) => [validated, ...prev.filter((p) => p.id !== validated.id)].slice(0, 10));
      setUserState(validated);
      return validated;
    },
    []
  );

  const updateLocalProfile = useCallback((partial: Partial<LocalProfile>) => {
    setUserState((curr) => {
      if (!curr) return curr;
      const merged = validateProfile({ ...curr, ...partial, id: curr.id });
      if (!merged) return curr;
      setProfiles((prev) => prev.map((p) => (p.id === merged.id ? merged : p)));
      return merged;
    });
  }, []);

  const switchLocalProfile = useCallback(
    (profileId: string) => {
      const found = profiles.find((p) => p.id === profileId);
      if (found) {
        setUserState(found);
      }
    },
    [profiles]
  );

  const deleteLocalProfile = useCallback((profileId: string) => {
    setProfiles((prev) => {
      const remaining = prev.filter((p) => p.id !== profileId);
      const nextList = remaining.length > 0 ? remaining : [DEFAULT_LOCAL_PROFILE];
      setUserState((curr) => (curr?.id === profileId ? nextList[0] : curr));
      return nextList;
    });
  }, []);

  const resetLocalProfile = useCallback(() => {
    setProfiles([DEFAULT_LOCAL_PROFILE]);
    setUserState(DEFAULT_LOCAL_PROFILE);
  }, []);

  const replaceProfiles = useCallback((active: LocalProfile | null, all?: LocalProfile[]) => {
    if (Array.isArray(all) && all.length > 0) {
      setProfiles(all);
      setUserState(active || all[0]);
    } else if (active) {
      setProfiles((prev) => [active, ...prev.filter((p) => p.id !== active.id)].slice(0, 10));
      setUserState(active);
    }
  }, []);

  const signInDemoUser = useCallback(() => {
    setUserState(profiles[0] || DEFAULT_LOCAL_PROFILE);
    setIsLoginModalOpen(false);
  }, [profiles]);

  const signOut = useCallback(() => {
    setUserState(null);
  }, []);

  return (
    <ProfileContext.Provider
      value={{
        user,
        setUser,
        profiles,
        isLoginModalOpen,
        setIsLoginModalOpen,
        createLocalProfile,
        updateLocalProfile,
        switchLocalProfile,
        deleteLocalProfile,
        resetLocalProfile,
        replaceProfiles,
        signInDemoUser,
        signOut,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
};

export const useProfile = () => {
  const ctx = useContext(ProfileContext);
  if (!ctx) {
    throw new Error('useProfile must be used within a ProfileProvider');
  }
  return ctx;
};
