// Service worker de Studio Lexair (v4): offline-first aislado para Studio Lexair y Stock Desk Online.
// - Instalación: precarga Studio Lexair en CACHE y Stock Desk Online (/stockdesk/app/) en POS_CACHE,
//   validando siempre el tipo MIME y el título de Stock Desk para que nunca se mezclen shells HTML.
// - Navegación: red sin caché HTTP con límite de 8 s; si falla, Studio Lexair usa /index.html de CACHE
//   y Stock Desk Online usa /stockdesk/app/index.html de POS_CACHE.
// - Assets con hash (/assets/*) y módulos POS (/stockdesk/app/*): cache-first / SWR validando MIME.
// - Nunca cachea peticiones de otros orígenes (Supabase, WhatsApp, CDNs externos).

const BUILD = '__BUILD_ID__';
const CACHE = `studio-lexair-${BUILD}`;
const POS_CACHE = `stockdesk-pos-${BUILD}`;
const PRECACHE = /*__PRECACHE__*/ [];
const POS_PRECACHE = /*__POS_PRECACHE__*/ [];
const NAV_TIMEOUT_MS = 8000;
const SWR_PATHS = ['/portfolio/', '/brand/', '/docs/', '/icons/'];
const SWR_FILE = /\.(webp|png|jpe?g|svg|pdf|ico)$/i;
const EXTERNAL_PASSTHROUGH_PREFIXES = ['/lexairdownload', '/avs', '/downloads', '/stockdesk/downloads'];
const NETWORK_ONLY_JSON = new Set([
  '/ads.js',
  '/release-notes.json',
  '/stockdesk/release-notes.json',
  '/stockdesk/panel-release-notes.json',
  '/stockdesk/app/release-notes.json',
]);

function isExternalPassthrough(pathname) {
  return EXTERNAL_PASSTHROUGH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function isStockDeskAppPath(pathname) {
  return (
    pathname === '/stockdesk/app' ||
    pathname.startsWith('/stockdesk/app/') ||
    pathname.startsWith('/stockdesk/assets/')
  );
}

async function isValidPosHtmlResponse(res) {
  if (!res || !res.ok) return false;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('text/html')) return false;
  try {
    const html = await res.clone().text();
    return html.includes('<title>Stock Desk</title>');
  } catch {
    return false;
  }
}

function isValidSubresource(pathname, res) {
  if (!res || !res.ok) return false;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (/\.(?:js|mjs|css)(?:$|\?)/i.test(pathname) && ct.includes('text/html')) return false;
  if (pathname.endsWith('.webmanifest') && ct.includes('text/html')) return false;
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const [cache, posCache] = await Promise.all([caches.open(CACHE), caches.open(POS_CACHE)]);
      await Promise.all([
        Promise.all(
          PRECACHE.map(async (url) => {
            try {
              const res = await fetch(url, { cache: 'reload' });
              if (isValidSubresource(url, res)) await cache.put(url, res);
            } catch {
              /* un recurso que falla no debe impedir la instalación */
            }
          })
        ),
        Promise.all(
          POS_PRECACHE.map(async (url) => {
            try {
              const res = await fetch(url, { cache: 'reload' });
              if (url === '/stockdesk/app/' || url === '/stockdesk/app/index.html') {
                if (await isValidPosHtmlResponse(res)) await posCache.put(url, res);
              } else if (isValidSubresource(url, res)) {
                await posCache.put(url, res);
              }
            } catch {
              /* un recurso que falla no debe impedir la instalación */
            }
          })
        ),
      ]);
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                (k.startsWith('studio-lexair-') && k !== CACHE) ||
                (k.startsWith('stockdesk-pos-') && k !== POS_CACHE)
            )
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

async function navigateStudio(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await withTimeout(fetch(req, { cache: 'no-cache' }), NAV_TIMEOUT_MS);
    if (res.ok && (res.headers.get('content-type') || '').includes('text/html')) {
      cache.put('/index.html', res.clone()).catch(() => undefined);
    }
    return res;
  } catch {
    const shell = (await cache.match('/index.html')) || (await cache.match('/'));
    if (shell) return shell;
    return new Response('Sin conexión', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

async function navigatePos(req) {
  const posCache = await caches.open(POS_CACHE);
  try {
    const res = await withTimeout(fetch(req, { cache: 'no-cache' }), NAV_TIMEOUT_MS);
    if (await isValidPosHtmlResponse(res)) {
      posCache.put('/stockdesk/app/', res.clone()).catch(() => undefined);
      posCache.put('/stockdesk/app/index.html', res.clone()).catch(() => undefined);
      return res;
    }
    const cachedPos = (await posCache.match('/stockdesk/app/')) || (await posCache.match('/stockdesk/app/index.html'));
    if (cachedPos) return cachedPos;
    return res;
  } catch {
    const cachedPos = (await posCache.match('/stockdesk/app/')) || (await posCache.match('/stockdesk/app/index.html'));
    if (cachedPos) return cachedPos;
    return new Response('Stock Desk sin conexión', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

async function cacheFirst(req, pathname, cacheName = CACHE, allowPathnameFallback = false) {
  const cache = await caches.open(cacheName);
  const isScriptOrStyle = /\.(?:js|mjs|css)(?:$|\?)/i.test(pathname);
  const cached = (await cache.match(req)) || (allowPathnameFallback ? await cache.match(pathname) : null);
  if (cached) {
    const cachedCt = (cached.headers.get('content-type') || '').toLowerCase();
    if (!isScriptOrStyle || !cachedCt.includes('text/html')) {
      return cached;
    }
    await cache.delete(req).catch(() => undefined);
  }
  try {
    const res = await fetch(req, { cache: 'no-store' });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (isScriptOrStyle && (!res.ok || ct.includes('text/html'))) {
      return new Response('/* módulo obsoleto tras actualización */', {
        status: 404,
        headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    if (isValidSubresource(pathname, res)) cache.put(req, res.clone()).catch(() => undefined);
    return res;
  } catch {
    if (allowPathnameFallback) {
      const fallback = await cache.match(pathname);
      if (fallback && isValidSubresource(pathname, fallback)) return fallback;
    }
    return new Response('/* recurso no disponible sin conexión */', {
      status: 503,
      headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}

async function staleWhileRevalidate(req, cacheName = CACHE) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  try {
    const network = await fetch(req);
    if (network && network.status === 200) {
      cache.put(req, network.clone()).catch(() => undefined);
      return network;
    }
    return cached || network;
  } catch {
    return cached || new Response('', { status: 504 });
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (NETWORK_ONLY_JSON.has(url.pathname)) return;
  if (isExternalPassthrough(url.pathname)) return;

  // Stock Desk Online (/stockdesk/app/* y /stockdesk/assets/*): caché offline-first aislada en POS_CACHE.
  if (isStockDeskAppPath(url.pathname)) {
    if (req.mode === 'navigate' || url.pathname === '/stockdesk/app' || url.pathname === '/stockdesk/app/' || url.pathname === '/stockdesk/app/index.html') {
      event.respondWith(navigatePos(req));
      return;
    }
    if (/\.(?:js|mjs|css|webmanifest)(?:$|\?)/i.test(url.pathname)) {
      event.respondWith(cacheFirst(req, url.pathname, POS_CACHE, true));
      return;
    }
    event.respondWith(staleWhileRevalidate(req, POS_CACHE));
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(navigateStudio(req));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(req, url.pathname, CACHE, false));
    return;
  }
  if ((SWR_PATHS.some((p) => url.pathname.startsWith(p)) && SWR_FILE.test(url.pathname)) || url.pathname === '/og-image.jpg') {
    event.respondWith(staleWhileRevalidate(req, CACHE));
  }
});
