const CACHE = 'icant-shell-v3';
const SHELL = ['/', '/offline.html', '/data/store.json', '/assets/css/site.css', '/assets/js/site.js', '/assets/js/github-browser.js', '/assets/img/icant-logo.png', '/assets/img/icant-banner-right-hd.png'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.hostname === 'api.github.com' || url.pathname.startsWith('/adm')) return;
  if (url.pathname === '/data/store.json' || url.hostname === 'raw.githubusercontent.com') {
    event.respondWith(fetch(event.request, { cache:'no-store' }).catch(() => caches.match('/data/store.json')));
    return;
  }
  event.respondWith(fetch(event.request).then(response => {
    const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(event.request, copy)); return response;
  }).catch(async () => (await caches.match(event.request)) || (event.request.mode === 'navigate' ? caches.match('/offline.html') : Response.error())));
});
