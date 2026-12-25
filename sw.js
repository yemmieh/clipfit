// Lets Clip4Social open without a connection. It always asks the network first, so an update shows
// up on the next visit, and falls back to the last copy it saved.
const CACHE = 'clip4social';
const FILES = ['./', 'index.html', 'help.html', 'suggest.html', 'about.html', 'style.css', 'core.js', 'text.js', 'app.js', 'help.js', 'suggest.js', 'install.js', 'gif-worker.js',
  'vendor/mediabunny.js', 'vendor/aac-encoder.js', 'vendor/gifenc.js', 'manifest.webmanifest', 'icons/192.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(e.request);
      // The site moved from /clipfit/. Anyone who had it open there is taken to the new address.
      if (fresh.status === 404 && e.request.mode === 'navigate' && url.pathname.startsWith('/clipfit/')) return Response.redirect(url.href.replace('/clipfit/', '/clip4social/'));
      if (fresh.ok) e.waitUntil(cache.put(e.request, fresh.clone()));
      return fresh;
    } catch (error) {
      const saved = await cache.match(e.request, { ignoreSearch: true });
      if (saved) return saved;
      throw error;
    }
  })());
});
