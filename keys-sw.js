/* Pikazoo Key Manager - Dedicated Service Worker
   Jab bhi keys.html update karo, VERSION badal do to app ko auto update notification mil jayegi. */
const VERSION = 'v1.0.2';

const SHELL_CACHE = 'pz-keys-shell-' + VERSION;
const LIB_CACHE = 'pz-keys-lib-v1';
const SHELL = ['./keys.html', './keys-manifest.json', './icons/key-icon1.png', './icons/key-icon2.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keep = [SHELL_CACHE, LIB_CACHE];
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.indexOf('pz-keys-') === 0 && keep.indexOf(k) === -1)
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function cacheable(res) {
  return res && (res.ok || res.type === 'opaque');
}

async function cacheFirst(req, cacheName) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (cacheable(res)) {
    c.put(req, res.clone()).catch(() => {});
  }
  return res;
}

async function staleWhileRevalidate(req, cacheName) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req);
  const net = fetch(req).then((res) => {
    if (cacheable(res)) c.put(req, res.clone()).catch(() => {});
    return res;
  }).catch(() => hit);
  return hit || net;
}

async function navigate(req) {
  const c = await caches.open(SHELL_CACHE);
  try {
    const res = await Promise.race([
      fetch(req.url, { cache: 'no-cache' }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))
    ]);
    if (res && res.ok) c.put('./keys.html', res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const hit = await c.match('./keys.html');
    if (hit) return hit;
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    e.respondWith(navigate(req));
    return;
  }

  if (url.hostname === 'www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0) {
    e.respondWith(cacheFirst(req, LIB_CACHE));
    return;
  }

  if (url.origin === self.location.origin && (
    url.pathname.endsWith('/keys-manifest.json') ||
    url.pathname.endsWith('/key-icon1.png') ||
    url.pathname.endsWith('/key-icon2.png')
  )) {
    e.respondWith(staleWhileRevalidate(req, SHELL_CACHE));
  }
});