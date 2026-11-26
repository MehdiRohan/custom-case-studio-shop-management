const CACHE_VERSION = 'case-studio-v2';
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const CATALOG_CACHE = `${CACHE_VERSION}-catalog`;
const MEDIA_CACHE = `${CACHE_VERSION}-media`;

const OFFLINE_URL = '/offline.html';
const CATALOG_TTL_MS = 60 * 1000;
const MAX_MEDIA_ENTRIES = 120;

const PRECACHE_ASSETS = [
  '/',
  OFFLINE_URL,
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon.svg',
];

const CACHEABLE_API_PREFIXES = [
  '/api/brands',
  '/api/models',
  '/api/case-types',
  '/api/designs',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.startsWith(CACHE_VERSION))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data?.type === 'CLEAR_CATALOG_CACHE') {
    event.waitUntil(caches.delete(CATALOG_CACHE));
  }
});

async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    await cache.delete(keys[0]);
    await trimCache(cacheName, maxItems);
  }
}

async function networkFirstNavigation(request) {
  const url = new URL(request.url);
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok && !url.pathname.startsWith('/admin')) {
      const cache = await caches.open(SHELL_CACHE);
      cache.put(request, networkResponse.clone()).catch(() => {});
    }
    return networkResponse;
  } catch {
    if (url.pathname.startsWith('/admin')) {
      return caches.match(OFFLINE_URL);
    }
    const cachedPage = await caches.match(request);
    if (cachedPage) return cachedPage;
    const cachedShell = await caches.match('/');
    if (cachedShell) return cachedShell;
    return caches.match(OFFLINE_URL);
  }
}

async function networkFirstCatalog(request) {
  const cache = await caches.open(CATALOG_CACHE);
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) {
      const headers = new Headers(networkResponse.headers);
      headers.set('X-SW-Cached-At', String(Date.now()));
      const body = await networkResponse.clone().arrayBuffer();
      const stamped = new Response(body, {
        status: networkResponse.status,
        statusText: networkResponse.statusText,
        headers,
      });
      await cache.put(request, stamped);
    }
    return networkResponse;
  } catch {
    const cached = await cache.match(request);
    if (cached) {
      const cachedAt = Number(cached.headers.get('X-SW-Cached-At') || 0);
      if (Date.now() - cachedAt <= CATALOG_TTL_MS) {
        return cached;
      }
      await cache.delete(request);
    }
    return new Response(
      JSON.stringify({
        success: false,
        message: 'Offline: live catalog unavailable',
        data: null,
        error: { code: 'OFFLINE' },
      }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

async function cacheFirstMedia(request) {
  const cache = await caches.open(MEDIA_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response && response.ok) {
      await cache.put(request, response.clone());
      trimCache(MEDIA_CACHE, MAX_MEDIA_ENTRIES).catch(() => {});
    }
    return response;
  } catch {
    return new Response('', { status: 404, statusText: 'Image unavailable offline' });
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/socket.io')) return;

  // Never cache authenticated requests or admin inactive-record queries
  if (request.headers.has('Authorization') || url.searchParams.has('includeInactive')) {
    return;
  }

  // Live stock availability checks must always hit network
  if (url.pathname.startsWith('/api/availability')) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  const isCacheableApi = CACHEABLE_API_PREFIXES.some((prefix) =>
    url.pathname.startsWith(prefix)
  );
  if (isCacheableApi) {
    event.respondWith(networkFirstCatalog(request));
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    return;
  }

  if (url.pathname.startsWith('/uploads/')) {
    event.respondWith(cacheFirstMedia(request));
    return;
  }

  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    /\.(?:js|css|svg|png|jpg|jpeg|webp|woff2?)$/i.test(url.pathname)
  ) {
    event.respondWith(cacheFirstMedia(request));
  }
});
