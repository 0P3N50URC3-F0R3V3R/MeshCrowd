'use strict';

// Speeds up repeat launches (notably the Android app on mobile networks): static files are answered
// from the cache. They are not re-checked one by one: hundreds of background requests would fill the
// few connections to the server and hold back every API call. Instead one question per page load asks
// whether the server's files changed. API calls, the websocket, federation and private attachments are
// never touched.
const CACHE = 'mc-static-v36';
const MAX_ENTRIES = 700;
// Apart from the app files, so a server with many emoji does not push avatars and icons out.
const ASSETS = 'mc-emoji-v1';
const MAX_ASSETS = 1000;
const ASSET_PATH = /^\/uploads\/(emoji|stickers)\//;
const CACHEABLE = [
  /^\/m\/(?!.*\/api\/)/, /^\/css\//, /^\/js\//, /^\/vendor\//, /^\/lang\//, /^\/assets\//,
  /^\/uploads\/(avatars|servericons|channelicons|roleicons|foldericons|emoji|stickers|sounds)\//,
];
const BUILD_KEY = '/__build';
const NEXT = 'mc-next-';
// Editable in the admin panel without a new build.
const RECHECKED = /^\/lang\//;
const PRECACHE = ['/m/', '/css/base.css', '/css/auth.css', '/css/chat.css', '/css/modals.css', '/css/sites.css', '/m/css/m.css', '/m/main.js', '/m/boot.js'];

function cacheable(url) {
  return url.origin === self.location.origin && CACHEABLE.some((re) => re.test(url.pathname));
}

async function trim(cache, max) {
  const keys = await cache.keys();
  const uploads = keys.filter((k) => new URL(k.url).pathname.startsWith('/uploads/'));
  for (let i = 0; i < Math.min(keys.length - max, uploads.length); i++) await cache.delete(uploads[i]);
}

const cacheFor = (url) => (ASSET_PATH.test(url.pathname) ? [ASSETS, MAX_ASSETS] : [CACHE, MAX_ENTRIES]);

async function refresh(request, cache, max = MAX_ENTRIES) {
  const res = await fetch(request);
  if (res.ok && res.type === 'basic') {
    await cache.put(request, res.clone());
    trim(cache, max);
  }
  return res;
}

// Fetches the new files two at a time, so the page keeps most connections, into a cache of their own.
// Closing the app halfway loses nothing, the next start goes on with the missing files.
async function update() {
  const res = await fetch(new Request('/api/build'), { cache: 'no-store' });
  if (!res.ok) return;
  const { build } = await res.json();
  const cache = await caches.open(CACHE);
  const stored = await cache.match(BUILD_KEY);
  if (stored && await stored.text() === build) return;
  const staging = NEXT + build;
  for (const name of await caches.keys()) if (name.startsWith(NEXT) && name !== staging) await caches.delete(name);
  const next = await caches.open(staging);
  if (await next.match(BUILD_KEY)) return;
  const urls = (await cache.keys()).map((k) => k.url).filter((u) => {
    const { pathname } = new URL(u);
    return pathname !== BUILD_KEY && !pathname.startsWith('/uploads/') && !RECHECKED.test(pathname);
  });
  const queue = [...urls];
  const fetchNext = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      if (await next.match(url)) continue;
      const file = await fetch(new Request(url), { cache: 'no-cache' });
      if (!file.ok && file.status !== 404) throw new Error(`${file.status} ${url}`);
      // Only what changed is put aside: swapping in a few hundred same files keeps a starting page waiting.
      const tag = file.headers.get('etag');
      if (tag && (await cache.match(url))?.headers.get('etag') === tag) continue;
      await next.put(url, file);
    }
  };
  await Promise.all([fetchNext(), fetchNext()]);
  await next.put(BUILD_KEY, new Response(build));
}

// A complete set of new files replaces the old one only as a page starts to load: a running page that
// imports a module later must not get one that does not match what it already has.
async function promote() {
  for (const name of await caches.keys()) {
    if (!name.startsWith(NEXT)) continue;
    const next = await caches.open(name);
    const build = await next.match(BUILD_KEY);
    if (!build) continue;
    const cache = await caches.open(CACHE);
    for (const { url } of await next.keys()) {
      if (new URL(url).pathname === BUILD_KEY) continue;
      const file = await next.match(url);
      if (file.ok) await cache.put(url, file);
      else await cache.delete(url);
    }
    await cache.put(BUILD_KEY, build);
    await caches.delete(name);
  }
}

let updating = null;
function checkForUpdate() {
  updating ||= update().catch(() => {}).finally(() => { updating = null; });
  return updating;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => Promise.all(PRECACHE.map((u) => refresh(new Request(u), cache).catch(() => {})))).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(names.filter((n) => n !== CACHE && n !== ASSETS && !n.startsWith(NEXT)).map((n) => caches.delete(n)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  const page = request.mode === 'navigate' && url.origin === self.location.origin;
  // The desktop page is not cached itself, but its scripts are.
  const desktop = page && (url.pathname === '/' || url.pathname === '/index.html');
  if (!desktop && !cacheable(url)) return;
  const answer = (async () => {
    if (page) await promote().catch(() => {});
    if (desktop) return fetch(request);
    const [name, max] = cacheFor(url);
    const cache = await caches.open(name);
    const hit = await cache.match(request, { ignoreSearch: false });
    if (!hit) return refresh(request, cache, max);
    if (RECHECKED.test(url.pathname)) event.waitUntil(refresh(request, cache).catch(() => {}));
    return hit;
  })();
  event.respondWith(answer);
  // After the answer, so a page load never sees half old, half new files.
  if (page) event.waitUntil(answer.then(checkForUpdate, () => {}));
});

// The page lists what it already loaded (before this worker took control) so the next launch has it all.
self.addEventListener('message', (event) => {
  const urls = event.data && event.data.precache;
  if (!Array.isArray(urls)) return;
  event.waitUntil((async () => {
    for (const u of urls) {
      const url = new URL(u, self.location.origin);
      if (!cacheable(url)) continue;
      const [name, max] = cacheFor(url);
      const cache = await caches.open(name);
      if (await cache.match(url.href)) continue;
      await refresh(new Request(url.href), cache, max).catch(() => {});
    }
  })());
});
