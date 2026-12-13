// NextTube Service Worker v4 — Controlled Updates, Offline Shell, and Bounded Runtime Cache
const STATIC_CACHE = 'nexttube-static-v4';
const RUNTIME_CACHE = 'nexttube-runtime-v4';
const MAX_RUNTIME_ENTRIES = 80;

const STATIC_ASSETS = [
  '/',
  '/offline.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/maskable-icon-192.png',
  '/maskable-icon-512.png',
  '/apple-touch-icon.png',
  '/nexttube-logo.png',
  '/icon.svg',
];

async function pruneCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxEntries) {
      const toDelete = keys.slice(0, keys.length - maxEntries);
      await Promise.all(toDelete.map((req) => cache.delete(req)));
    }
  } catch {
    // ignore pruning error
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) =>
      Promise.allSettled(STATIC_ASSETS.map((asset) => cache.add(asset)))
    )
  );
  // First-time install activates immediately; upgrades wait for user confirmation via SKIP_WAITING
  if (!self.registration.active) {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== STATIC_CACHE && key !== RUNTIME_CACHE) {
            return caches.delete(key);
          }
          return Promise.resolve();
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'CLEAR_RUNTIME_CACHE') {
    event.waitUntil(
      caches.delete(RUNTIME_CACHE).then(() => {
        if (event.ports && event.ports[0]) {
          event.ports[0].postMessage({ cleared: true });
        }
      })
    );
    return;
  }

  if (data.type === 'CLEAR_ALL_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('nexttube-')).map((k) => caches.delete(k)))
      ).then(() => {
        if (event.ports && event.ports[0]) {
          event.ports[0].postMessage({ cleared: true });
        }
      })
    );
    return;
  }

  if (data.type === 'GET_CACHE_STATS' && event.ports && event.ports[0]) {
    event.waitUntil(
      (async () => {
        const staticCache = await caches.open(STATIC_CACHE);
        const runtimeCache = await caches.open(RUNTIME_CACHE);
        const [staticKeys, runtimeKeys] = await Promise.all([
          staticCache.keys(),
          runtimeCache.keys(),
        ]);
        event.ports[0].postMessage({
          staticCount: staticKeys.length,
          runtimeCount: runtimeKeys.length,
          version: 'v4',
        });
      })()
    );
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept API routes, hashed Next.js dynamic chunks, or third-party video/media hosts
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/_next/static/chunks/') ||
    url.hostname.includes('youtube.com') ||
    url.hostname.includes('googlevideo.com') ||
    url.hostname.includes('ytimg.com') ||
    url.hostname.includes('googleusercontent.com')
  ) {
    return;
  }

  // Navigation requests: Network-first with cached app shell and offline.html fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put('/', copy));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cachedShell = await caches.match('/');
          if (cachedShell) return cachedShell;
          const offlineFallback = await caches.match('/offline.html');
          if (offlineFallback) return offlineFallback;
          return new Response('Offline', { status: 503, statusText: 'Offline' });
        })
    );
    return;
  }

  // Static Next.js assets & public icons: Stale-while-revalidate with bounded runtime cache
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const networkFetch = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const clone = networkResponse.clone();
            caches.open(RUNTIME_CACHE).then((cache) => {
              cache.put(request, clone).then(() => pruneCache(RUNTIME_CACHE, MAX_RUNTIME_ENTRIES));
            });
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || networkFetch;
    })
  );
});
