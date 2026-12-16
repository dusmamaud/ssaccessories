// SS Accessories — service worker (hand-written, no dependency).
//
// Strategies:
//   private/account pages     — network-only, never cached (see below)
//   navigations (HTML pages)  — network-first, cache fallback when offline,
//                               then the precached /offline/ page
//   /_astro/* (hashed assets) — cache-first (immutable: URL changes when
//                               the content changes, so stale is impossible)
//   fonts / icons / manifest  — stale-while-revalidate
//   everything else same-origin GET — stale-while-revalidate
//
// Updates: a new worker waits instead of taking over mid-visit. The page
// shows an "Update available — Refresh" bar (BaseLayout) and posts
// SKIP_WAITING when the user accepts; only then does the new worker
// activate and the page reload.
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

const CACHE_VERSION = 'ss-accessories-v2';

// Minimal shell cached at install so the homepage works offline, plus
// the offline fallback page for everything else.
const PRECACHE_URLS = ['/', '/offline/', '/site.webmanifest', '/favicon.ico'];

// Account / checkout / admin pages: network-only, NEVER cached — a
// cached copy could show one retailer's account state to the next user
// of a shared phone, and these pages are useless offline anyway.
const PRIVATE_PATHS = [
  '/admin',
  '/login',
  '/signup',
  '/my-orders',
  '/auth',
  '/account',
  '/cart',
  '/order-success',
  '/keystatic',
];

function isPrivatePath(pathname) {
  return PRIVATE_PATHS.some(
    (p) => pathname === p || pathname.startsWith(p + '/'),
  );
}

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
  // No skipWaiting here: an updated worker waits until the user accepts
  // the update bar (SKIP_WAITING message below). The very first install
  // activates on its own because there is no older worker to wait for.
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE_URLS)),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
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

  // 4. Account / checkout / admin / Keystatic pages: network-only,
  //    never cached. A navigation that fails offline gets the precached
  //    offline page instead of a stale account screen.
  if (isPrivatePath(url.pathname)) {
    if (request.mode === 'navigate') {
      event.respondWith(
        fetch(request).catch(() =>
          caches.match('/offline/').then(
            (offline) =>
              offline ||
              new Response('You are offline. Please check your connection and try again.', {
                status: 503,
                headers: { 'Content-Type': 'text/plain' },
              }),
          ),
        ),
      );
    }
    return;
  }

  // Navigations: network-first so pages are always fresh; fall back to
  // the cached copy, then the precached offline page, when offline.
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
              caches.match('/offline/').then(
                (offline) =>
                  offline ||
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
