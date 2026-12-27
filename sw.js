const PREFIX = 'nitzanim_v1_station05_shell_';
const CACHE = `${PREFIX}v79`;
const DATA = './data/social-circle.json';
const SHELL = ['./', './index.html', './style.css?v=34', './css/tokens.css?v=6', './css/v5.css', './js/station-main.js', './js/v5-base.js', './js/v5-extras.js', './js/v5-progress.js', './data/progress-v5.json', './js/gatekeeper.js', './js/timer.js', './assets/nitzi.svg', './css/race-free-entry.css', './css/race-assist.css', './js/race-assist.js', './css/race-practice.css', './js/race-practice.js', './js/race-free-entry.js', './css/nitzanim-official.png', './assets/secular-one-hebrew.woff2', './assets/secular-one-latin.woff2', './assets/assistant-hebrew.woff2', './assets/assistant-latin.woff2', './assets/fira-code-latin.woff2'];
const absolute = path => new URL(path, self.registration.scope).href;
const versioned = new Set(SHELL.map(absolute));
const homePaths = new Set(['./', './index.html'].map(path => new URL(path, self.registration.scope).pathname));
const emptyDeck = () => new Response('{}', {headers:{'Content-Type':'application/json'}});

async function fetchDeck(cache) {
  try {
    const response = await fetch(absolute(DATA), {cache:'no-cache', signal:AbortSignal.timeout(3000)});
    if (response.ok) {
      const candidate = await response.clone().json();
      if (candidate.version !== 2 || candidate.dilemmas?.length !== 8) return;
      await cache.put(absolute(DATA), response.clone());
      return response;
    }
  } catch { /* Continue using the stored deck or the built-in fallback. */ }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try { await cache.addAll(SHELL.map(path => new Request(absolute(path), {cache:'reload'}))); }
    catch (error) { await caches.delete(CACHE); throw error; }
    await fetchDeck(cache);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const {request} = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  const home = request.mode === 'navigate' && homePaths.has(url.pathname);
  const deck = url.href === absolute(DATA);
  if (!home && !deck && !versioned.has(url.href)) return;
  const cacheReady = caches.open(CACHE);
  if (deck) {
    const fresh = cacheReady.then(fetchDeck);
    const prior = cacheReady.then(cache => cache.match(absolute(DATA)));
    event.waitUntil(fresh.then(() => {}));
    event.respondWith((async () => await prior || await fresh || emptyDeck())());
  } else if (home) {
    // The active shell is atomic: its HTML always matches its precached modules.
    // The browser checks for a new service worker on navigation.
    event.respondWith(cacheReady.then(async cache => await cache.match(absolute('./index.html')) || fetch(request)));
  } else {
    event.respondWith(cacheReady.then(async cache => await cache.match(request) || fetch(request)));
  }
});
