
const CACHE = 'primomemes-shell-v1';
// Scope-relative so the cache works at / and under a path prefix like /primomemes/.
const base = new URL(self.registration.scope).pathname;
const paths = ['', 'app.css', 'app.js', 'studio.js', 'social.js', 'media.js',
  'app.webmanifest', 'icon-192.png', 'icon-512.png'].map(p => base + p);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(paths)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('primomemes-shell-') && key !== CACHE)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin ||
      url.search || !paths.includes(url.pathname)) return;
  // Nothing from /api, blobs, or media files ever goes into this cache.
  event.respondWith((async () => {
    try {
      const response = await fetch(event.request);
      if (response.ok) {
        const cache = await caches.open(CACHE);
        await cache.put(event.request, response.clone()).catch(() => {});
      }
      return response;
    } catch {
      return (await caches.match(event.request)) || Response.error();
    }
  })());
});
