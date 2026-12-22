/*
 * EliLain PWA service worker.
 *
 * Caches the app shell and same-origin static assets only. The downloader
 * API is never cached: /api/ requests and all cross-origin traffic bypass the
 * service worker entirely, so job state and downloads always hit the server.
 *
 * Versioned: bump CACHE_NAME when the deploy changes; the old cache is
 * deleted on activate and clients pick up the new worker on their next load.
 */
const CACHE_NAME = 'elilain-shell-v1';

const SHELL_URLS = [
  './',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
];

const STATIC_EXTENSIONS = /\.(?:js|css|ttf|otf|woff2?|png|jpe?g|svg|ico|webp)$/;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

function isStaticAsset(url) {
  return url.origin === self.location.origin && STATIC_EXTENSIONS.test(url.pathname);
}

function cacheStatic(request) {
  return fetch(request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
    }
    return response;
  });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  // Same-origin pages and assets only; API calls stay network-only.
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(request).then((cached) => cached || caches.match('./')),
      ),
    );
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(caches.match(request).then((cached) => cached || cacheStatic(request)));
  }
});
