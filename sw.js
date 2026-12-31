// Keeps the game working offline. Serves from the cache right away,
// then quietly fetches a fresh copy so updates show up on the next launch.
const CACHE = 'sparkle-stickers-v10';
const FILES = [
  './', 'index.html', 'style.css', 'stickers.js', 'dolls.js', 'game.js', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'fonts/fredoka.woff2',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then(res => {
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    }).catch(() => cached);
    return cached || fresh;
  }));
});
