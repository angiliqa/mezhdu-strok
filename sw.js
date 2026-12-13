const prefix = 'mezhdu-strok-' + new URL(self.registration.scope).pathname + '-';
const cacheName = prefix + 'edition-4';
const files = [
  './', './index.html', './fonts.css', './styles.css', './books.css', './diary.css',
  './app.js', './model.js', './books.js', './diary.js', './icons.js', './manifest.webmanifest',
  './assets/reading.webp', './assets/icon.svg', './assets/icon-192.png',
  './assets/icon-512.png', './assets/apple-touch-icon.png',
  './assets/pt-serif-cyrillic.woff2', './assets/pt-serif-latin.woff2',
  './assets/inter-cyrillic.woff2', './assets/inter-latin.woff2'
];
const localURL = path => new URL(path, self.registration.scope).href;
const shell = new Set(files.map(localURL));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map(path => new Request(localURL(path), {cache:'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // Safari can include the active section when refreshing an offline page.
  url.hash = '';
  if (!shell.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(url.href) || fetch(event.request);
  })());
});
