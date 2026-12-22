const CACHE = 'nitzanim_v1_station05_shell_v1';
const SHELL = ['./', './index.html', './style.css', './js/app.js', './js/gatekeeper.js', './js/timer.js'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('nitzanim_v1_station05_shell_') && k !== CACHE).map(k=>caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  const exact = SHELL.some(path => url.href === new URL(path, self.registration.scope).href);
  const home = request.mode === 'navigate' && ['./', './index.html'].some(path => url.pathname === new URL(path,self.registration.scope).pathname);
  if (!exact && !home) return;
  event.respondWith(fetch(request).then(response => { if (!response.ok) throw new Error('station shell unavailable'); return response; }).catch(async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(home ? './index.html' : request) ?? new Response('Offline', {status: 503});
  }));
});
