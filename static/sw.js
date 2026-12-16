// Vuihoccungcon v11.3 Service Worker — Instant Stale-While-Revalidate Shell + 1-Click Update + Study Reminders
const STATIC_CACHE = 'vuihoccungcon-static-v11.5';
const KEEP_CACHES = new Set([STATIC_CACHE, 'vuihoccungcon-tts-v10']);
const CORE_SHELL = [
  '/',
  '/?source=pwa',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon-180.png',
  '/css/tokens.css',
  '/css/layout.css',
  '/css/games.css',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(CORE_SHELL).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((k) => (k.startsWith('vuihoccungcon-') || k.startsWith('cotrang-')) && !KEEP_CACHES.has(k))
            .map((k) => caches.delete(k))
        )
      ),
      self.registration.navigationPreload ? self.registration.navigationPreload.enable().catch(() => {}) : Promise.resolve(),
    ]).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Never intercept authenticated APIs, private scoped media, health checks, or binary installers
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/media/') ||
    url.pathname.startsWith('/downloads/') ||
    url.pathname === '/healthz'
  ) {
    return;
  }

  // Immutable icons & SVG art -> Cache-first
  if (url.pathname.startsWith('/icons/') || url.pathname.endsWith('.png') || url.pathname.endsWith('.svg')) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const clone = res.clone();
          caches.open(STATIC_CACHE).then((c) => c.put(req, clone)).catch(() => {});
        }
        return res;
      }))
    );
    return;
  }

  // CSS / JS / Catalog JSON -> Stale-While-Revalidate (instant paint + background refresh kept alive via waitUntil)
  if (url.pathname.startsWith('/css/') || url.pathname.startsWith('/js/') || url.pathname.startsWith('/data/')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const net = fetch(req)
          .then(async (res) => {
            if (res && res.ok && res.type === 'basic') {
              const clone = res.clone();
              const cache = await caches.open(STATIC_CACHE);
              await cache.put(req, clone).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        event.waitUntil(net);
        return cached || net;
      })
    );
    return;
  }

  // HTML navigation -> Navigation Preload / Network-first with cached shell fallback
  event.respondWith(
    (async () => {
      try {
        const preloaded = event.preloadResponse ? await event.preloadResponse : null;
        const res = preloaded || (await fetch(req));
        if (res && res.ok && res.type === 'basic') {
          const clone = res.clone();
          caches.open(STATIC_CACHE).then((c) => c.put(req, clone)).catch(() => {});
        }
        return res;
      } catch {
        const hit = await caches.match(req, { ignoreSearch: true });
        if (hit) return hit;
        if (req.mode === 'navigate') return caches.match('/');
        return undefined;
      }
    })()
  );
});

// 1-Click Update: activate waiting worker & purge stale static caches (preserving TTS MP3 cache!)
self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (type === 'PURGE_STATIC_CACHES') {
    event.waitUntil(
      (async () => {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter(
              (k) =>
                (k.startsWith('vuihoccungcon-static') || k.startsWith('cotrang-static')) &&
                k !== STATIC_CACHE
            )
            .map((k) => caches.delete(k))
        );
        if (event.source && typeof event.source.postMessage === 'function') {
          event.source.postMessage({ type: 'PURGED', kept: STATIC_CACHE });
        }
      })()
    );
  }
});

// Tap OS Study Reminder Notification -> focus existing tab or open Vuihoccungcon
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
      return undefined;
    })
  );
});
