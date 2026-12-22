const CACHE = 'nitzanim_v1_station05_shell_v4';
const SHELL = ['./', './index.html', './style.css?v=4', './js/app.js?v=4', './js/gatekeeper.js', './js/timer.js'];
const CONTENT = './data/social-circle.json';
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try { await cache.addAll(SHELL.map(path => new Request(path, {cache:'reload'}))); }
    catch (error) { await caches.delete(CACHE); throw error; }
    // A missing deck must not keep the station shell from working offline.
    try {
      const cardDeck = await fetch(CONTENT, {cache:'reload', signal: AbortSignal.timeout(2000)});
      if (cardDeck.ok) await cache.put(CONTENT, cardDeck);
    } catch {}
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('nitzanim_v1_station05_shell_') && k !== CACHE).map(k=>caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  const deck = url.href === new URL(CONTENT, self.registration.scope).href;
  const exact = SHELL.some(path => url.href === new URL(path, self.registration.scope).href);
  const home = request.mode === 'navigate' && ['./', './index.html'].some(path => url.pathname === new URL(path,self.registration.scope).pathname);
  if (!exact && !home && !deck) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(home ? './index.html' : request);
    // The versioned deck can be served immediately after an online visit.
    if (deck && saved) return saved;
    try {
      const response = await fetch(request);
      if (response.ok) {
        if (deck) await cache.put(request, response.clone()).catch(() => {});
        return response;
      }
      if (saved) return saved;
    } catch { if (saved) return saved; }
    return deck ? new Response('{}', {headers:{'Content-Type':'application/json'}}) : new Response('Offline', {status:503});
  })());
});
