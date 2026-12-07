// lib/indexedDB.ts
// Robust, lightweight IndexedDB wrapper for NextTube offline data storage

const DB_NAME = 'NextTubeDB';
const DB_VERSION = 1;

export interface AppStateData {
  subscribedChannelIds: string[];
  likedVideoIds: string[];
  dislikedVideoIds: string[];
  watchLaterIds: string[];
  historyVideoIds: string[];
  isDarkMode?: boolean;
}

let dbInstance: IDBDatabase | null = null;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      return reject(new Error('IndexedDB is only available in browser'));
    }

    if (dbInstance) {
      return resolve(dbInstance);
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      // Object store for key-value application state
      if (!db.objectStoreNames.contains('userState')) {
        db.createObjectStore('userState', { keyPath: 'key' });
      }
    };

    request.onsuccess = (event) => {
      dbInstance = (event.target as IDBOpenDBRequest).result;
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      console.warn('IndexedDB open error:', (event.target as IDBOpenDBRequest).error);
      reject((event.target as IDBOpenDBRequest).error);
    };
  });
}

export async function getStoredItem<T>(key: string, defaultValue: T): Promise<T> {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction('userState', 'readonly');
      const store = tx.objectStore('userState');
      const req = store.get(key);

      req.onsuccess = () => {
        if (req.result && req.result.value !== undefined) {
          resolve(req.result.value as T);
        } else {
          resolve(defaultValue);
        }
      };

      req.onerror = () => {
        resolve(defaultValue);
      };
    });
  } catch (err) {
    console.warn(`IndexedDB read fallback for "${key}":`, err);
    // Fallback to localStorage if IndexedDB is blocked
    try {
      if (typeof window !== 'undefined') {
        const local = localStorage.getItem(`nexttube_${key}`);
        if (local) return JSON.parse(local) as T;
      }
    } catch {}
    return defaultValue;
  }
}

export async function setStoredItem<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('userState', 'readwrite');
      const store = tx.objectStore('userState');
      const req = store.put({ key, value });

      req.onsuccess = () => {
        // Also mirror to localStorage as backup (skip very large payloads gracefully)
        try {
          if (typeof window !== 'undefined') {
            const serialized = JSON.stringify(value);
            if (serialized.length < 1_500_000) {
              localStorage.setItem(`nexttube_${key}`, serialized);
            }
          }
        } catch {}
        resolve();
      };

      req.onerror = () => {
        reject(req.error);
      };
    });
  } catch (err) {
    console.warn(`IndexedDB write fallback for "${key}":`, err);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(`nexttube_${key}`, JSON.stringify(value));
      }
    } catch {}
  }
}

export async function removeStoredItem(key: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction('userState', 'readwrite');
      const store = tx.objectStore('userState');
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(`nexttube_${key}`);
    }
  } catch {}
}

export interface StorageKeyBreakdown {
  key: string;
  bytes: number;
  itemCount?: number;
}

export interface StorageEstimateReport {
  keys: StorageKeyBreakdown[];
  totalAppBytes: number;
  browserUsageBytes: number | null;
  browserQuotaBytes: number | null;
}

export async function getStorageUsageReport(): Promise<StorageEstimateReport> {
  const keys: StorageKeyBreakdown[] = [];
  let totalAppBytes = 0;

  try {
    const db = await openDB();
    const records = await new Promise<{ key: string; value: unknown }[]>((resolve) => {
      const tx = db.transaction('userState', 'readonly');
      const store = tx.objectStore('userState');
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    });

    for (const rec of records) {
      if (!rec || typeof rec.key !== 'string') continue;
      let bytes = 0;
      try {
        bytes = new Blob([JSON.stringify(rec.value)]).size;
      } catch {
        bytes = String(rec.value || '').length * 2;
      }
      const itemCount = Array.isArray(rec.value)
        ? rec.value.length
        : rec.value && typeof rec.value === 'object'
        ? Object.keys(rec.value as Record<string, unknown>).length
        : undefined;
      keys.push({ key: rec.key, bytes, itemCount });
      totalAppBytes += bytes;
    }
  } catch {
    // Fallback to localStorage inspection
    if (typeof window !== 'undefined') {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || !k.startsWith('nexttube_')) continue;
          const val = localStorage.getItem(k) || '';
          const bytes = new Blob([val]).size;
          keys.push({ key: k.replace(/^nexttube_/, ''), bytes });
          totalAppBytes += bytes;
        }
      } catch {}
    }
  }

  keys.sort((a, b) => b.bytes - a.bytes);

  let browserUsageBytes: number | null = null;
  let browserQuotaBytes: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') browserUsageBytes = est.usage;
      if (typeof est.quota === 'number') browserQuotaBytes = est.quota;
    } catch {}
  }

  return {
    keys,
    totalAppBytes,
    browserUsageBytes,
    browserQuotaBytes,
  };
}
