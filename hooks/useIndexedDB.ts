'use client';

import { useState, useEffect, useCallback } from 'react';
import { getStoredItem, setStoredItem } from '@/lib/indexedDB';

export function useIndexedDB<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(initialValue);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getStoredItem<T>(key, initialValue)
      .then((loaded) => {
        if (!cancelled) {
          setValue(loaded);
          setIsHydrated(true);
        }
      })
      .catch(() => {
        if (!cancelled) setIsHydrated(true);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const updateValue = useCallback(
    (updater: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const next = updater instanceof Function ? updater(prev) : updater;
        setStoredItem(key, next).catch(() => {});
        return next;
      });
    },
    [key]
  );

  return [value, updateValue, isHydrated] as const;
}
