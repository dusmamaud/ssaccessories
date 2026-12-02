// SS Accessories — service worker (hand-written, no dependency).
//
// Strategies:
//   navigations (HTML pages)  — network-first, cache fallback when offline
//   /_astro/* (hashed assets) — cache-first (immutable: URL changes when
//                               the content changes, so stale is impossible)
//   fonts / icons / manifest  — stale-while-revalidate
//   everything else same-origin GET — stale-while-revalidate
//
// HARD RULE — Firebase is NEVER cached:
//   Auth, Firestore, Storage and every other Firebase/Google API request
//   is cross-origin, and this worker only ever caches same-origin GETs.
//   On top of that, Firebase hosts are explicitly denylisted below, and
//   non-GET requests never reach any caching code at all — they pass
//   straight through to the network untouched. So an auth token, an order
//   write or a Firestore read can never be served from (or written to)
//   the cache, even if the same-origin rule is ever loosened.
//
// Versioned cache: bump CACHE_VERSION on any strategy change; activate
// deletes every older cache, so users never get stuck on stale assets.

const CACHE_VERSION = 'ss-accessories-v1';

// Minimal shell cached at install so the homepage works offline.
const PRECACHE_URLS = ['/', '/site.webmanifest', '/favicon.ico'];

// Firebase / Google API hosts — network-only, always. (Belt and braces:
// the same-origin rule below already excludes them, since every Firebase
// request is cross-origin.)
const FIREBASE_HOSTS = new Set([
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'fcm.googleapis.com',
]);

function isFirebaseRequest(url) {
  if (FIREBASE_HOSTS.has(url.hostname)) return true;
  if (url.hostname.endsWith('.firebaseapp.com')) return true;
  if (url.hostname.endsWith('.googleapis.com')) return true;
  if (url.hostname === 'accounts.google.com') return true;
  return false;
}

function cacheableResponse(response) {
  return response && response.ok;
}

function storeInCache(request, response) {
  const copy = response.clone();
  caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // 1. Mutations never touch the cache — straight to the network.
  //    (No respondWith call = the browser fetches normally.)
  if (request.method !== 'GET') return;

  // 2. Firebase / Auth / Google APIs: network-only, never cached,
  //    never served from cache. HARD RULE — see the header comment.
  if (isFirebaseRequest(url)) return;

  // 3. Only same-origin GETs enter the cache. Everything else
  //    (wa.me, Google sign-in popup, any CDN) goes to the network.
  if (url.origin !== self.location.origin) return;

  // 4. Keystatic admin is server-rendered — never cache it.
  if (url.pathname.startsWith('/keystatic')) return;

  // Navigations: network-first so pages are always fresh; fall back to
  // the cached copy (or the cached homepage) when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (cacheableResponse(response)) storeInCache(request, response);
          return response;
        })
        .catch(() =>
          caches.match(request).then(
            (cached) =>
              cached ||
              caches.match('/').then(
                (home) =>
                  home ||
                  new Response('You are offline. Please check your connection and try again.', {
                    status: 503,
                    headers: { 'Content-Type': 'text/plain' },
                  }),
              ),
          ),
        ),
    );
    return;
  }

  // Hashed build assets: cache-first — immutable by construction.
  if (url.pathname.startsWith('/_astro/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (cacheableResponse(response)) storeInCache(request, response);
            return response;
          }),
      ),
    );
    return;
  }

  // Fonts, icons, manifest, public images: stale-while-revalidate —
  // instant from cache, refreshed in the background for next time.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (cacheableResponse(response)) storeInCache(request, response);
          return response;
        })
        .catch(() => cached ?? Response.error());
      return cached || network;
    }),
  );
});
