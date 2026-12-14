/* First 12 Weeks: offline support.
 * The whole game is static, so every file is cached on first visit and the app opens without a connection.
 * Pages are served from the cache first and refreshed in the background, so an update shows on the next open.
 * Bump VERSION when you change any file listed in ASSETS, so old caches are cleared. */
const VERSION = 'f12-v6';
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'src/style.css',
  'src/content.js',
  'src/growth.js',
  'src/audio.js',
  'src/game.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'assets/scene/day.webp',
  'assets/scene/dusk.webp',
  'assets/scene/night.webp',
  'assets/baby/light-some.webp', // the default look; other looks are saved the first time they are used
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Cache first, refresh in the background. Fonts from Google are cached too, so the look survives offline.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!sameOrigin && !fonts) return;
  e.respondWith(
    caches.open(VERSION).then(cache =>
      cache.match(req, { ignoreSearch: true }).then(hit => {
        const fresh = fetch(req).then(res => {
          if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
          return res;
        }).catch(() => hit);
        return hit || fresh;
      })
    )
  );
});
