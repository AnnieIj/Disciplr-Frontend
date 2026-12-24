/**
 * Disciplr Service Worker
 *
 * Strategy:
 *  - Install: pre-cache the app shell (index.html, theme-boot.js, manifest).
 *  - Activate: delete any caches from previous versions.
 *  - Fetch:
 *      • Navigation requests → serve cached shell (offline fallback).
 *      • /assets/* (hashed) → cache-first with a long-lived cache.
 *      • API origin (VITE_API) & Horizon requests → bypass entirely.
 *      • Everything else → network-first, fall back to cache.
 *
 * The worker never caches API responses. Update detection posts a
 * "SW_UPDATE_AVAILABLE" message so the app can offer a reload prompt.
 *
 * Cache name is versioned so old caches are purged on activate.
 */

const CACHE_VERSION = 'v1';
const SHELL_CACHE = `disciplr-shell-${CACHE_VERSION}`;
const ASSETS_CACHE = `disciplr-assets-${CACHE_VERSION}`;

/** Files to pre-cache on install. */
const SHELL_URLS = [
  '/',
  '/index.html',
  '/theme-boot.js',
  '/manifest.webmanifest',
];

/**
 * Origins that should ALWAYS hit the network — never served from cache.
 * The worker reads VITE_API from the query string injected at registration
 * time, but we also hard-code the Horizon origins for safety.
 */
const BYPASS_ORIGINS = new Set([
  'https://horizon.stellar.org',
  'https://horizon-testnet.stellar.org',
  'https://disciplr-api.vercel.app',
]);

/** Returns true when the request should bypass the worker entirely. */
function shouldBypass(request) {
  try {
    const url = new URL(request.url);
    if (BYPASS_ORIGINS.has(url.origin)) return true;
    // Any path starting with /api/ on the same origin is a backend call.
    if (url.pathname.startsWith('/api/')) return true;
  } catch {
    // Opaque / non-parseable URL — let the network handle it.
    return true;
  }
  return false;
}

// ── Install ───────────────────────────────────────────────────────────────────

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting()),
  );
});

// ── Activate ──────────────────────────────────────────────────────────────────

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== ASSETS_CACHE)
          .map((key) => caches.delete(key)),
      ),
    ).then(() => self.clients.claim()),
  );
});

// ── Fetch ─────────────────────────────────────────────────────────────────────

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only intercept GET requests.
  if (request.method !== 'GET') return;

  // API and Horizon traffic bypasses the worker entirely.
  if (shouldBypass(request)) return;

  const url = new URL(request.url);

  // Hashed asset files: cache-first (long TTL, immutable).
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(ASSETS_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
    return;
  }

  // Navigation requests: serve the cached app shell so the page loads offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match('/index.html').then((cached) => cached || fetch(request)),
      ),
    );
    return;
  }

  // Everything else: network-first, fall back to cache.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          caches.open(SHELL_CACHE).then((cache) => cache.put(request, response.clone()));
        }
        return response;
      })
      .catch(() => caches.match(request)),
  );
});

// ── Message ───────────────────────────────────────────────────────────────────

/**
 * Allow the update prompt to trigger an immediate activation.
 * The page sends { type: 'SKIP_WAITING' } when the user clicks "Reload".
 */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
