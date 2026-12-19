// sw.js — lets the dashboard open with no internet.
//
// Strategy: network first, cache as fallback, for this folder's own files only. When online
// you always get the latest code (no stale-cache surprises after a push); when offline the
// last copy is served. Household data is not handled here: store.js keeps it in localStorage,
// and requests to api.github.com (which carry the token) are never cached or touched.

const CACHE = 'home-dashboard-v7';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'icon.svg',
  'css/base.css', 'css/themes.css',
  'js/app.js', 'js/store.js', 'js/github.js', 'js/merge.js', 'js/schema.js', 'js/ui.js',
  'js/people.js', 'js/grocery.js', 'js/themes.js', 'js/menu.js', 'js/views/menu.js', 'js/calendar.js', 'js/views/calendar.js', 'js/countdowns.js', 'js/weather.js', 'js/screen.js',
  'js/views/home.js', 'js/views/settings.js', 'js/views/todos.js', 'js/views/chores.js',
  'js/views/groceries.js', 'js/views/notes.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Only GETs for our own folder. Everything else (GitHub API, weather) goes straight out.
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  if (!url.pathname.startsWith(new URL('./', location).pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(event.request);
      if (fresh.ok) cache.put(event.request, fresh.clone());
      return fresh;
    } catch {
      const cached = await cache.match(event.request, { ignoreSearch: true });
      if (cached) return cached;
      if (event.request.mode === 'navigate') return cache.match('index.html');
      throw new Error('offline and not cached');
    }
  })());
});
