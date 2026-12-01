// Bazar only: cache immutable assets, never merchant sessions, API calls or panel HTML.
const BUILD = '__BUILD_ID__';
const CACHE = `bazar-${BUILD}`;
const PUBLIC_SHELL = ['/index.html', '/bazar.webmanifest', '/brand/logo-bazar-192.png', '/brand/logo-bazar-512.png'];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(async (cache) => {
    await Promise.all(PUBLIC_SHELL.map(async (path) => {
      try {
        const response = await fetch(path, { cache: 'reload' });
        if (response.ok) await cache.put(path, response);
      } catch { /* A transient failure must not prevent installation. */ }
    }));
  }));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then(async (keys) => {
    await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  }));
});
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Authenticated/registration pages remain network-only, including offline.
  if (/^\/(?:panel|admin|acceder|login|registro|bienvenida)(?:\/|$)/.test(url.pathname)) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      return (await caches.match('/index.html')) || new Response('Sin conexión. Vuelve a intentarlo cuando tengas internet.', {
        status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }));
    return;
  }
  if (!url.pathname.startsWith('/assets/') && !PUBLIC_SHELL.includes(url.pathname)) return;
  event.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  }));
});
