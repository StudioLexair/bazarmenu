// Service worker de Studio Lexair (v3): resistente a cambios de despliegue.
// - Instalación: precarga la app (HTML, JS y CSS con hash, iconos y logotipo). La lista la escribe el build.
// - Navegación: red sin caché HTTP con límite de 3 s; si falla o tarda, usa el shell offline guardado.
// - Assets con hash (/assets/*): cache-first validando tipo MIME para no cachear ni devolver HTML del fallback SPA
//   cuando un módulo antiguo ya no existe tras un nuevo despliegue.
// - Imágenes, capturas y documentos: «stale-while-revalidate».
// - Nunca cachea peticiones de otros orígenes (Supabase, WhatsApp) ni sub-apps independientes (/avs/, /lexairdownload/, /stockdesk/app/).

const BUILD = '__BUILD_ID__';
const CACHE = `studio-lexair-${BUILD}`;
const PRECACHE = /*__PRECACHE__*/ [];
const NAV_TIMEOUT_MS = 8000;
const SWR_PATHS = ['/portfolio/', '/brand/', '/docs/', '/icons/'];
const SWR_FILE = /\.(webp|png|jpe?g|svg|pdf|ico)$/i;
const INDEPENDENT_APP_PREFIXES = ['/lexairdownload', '/stockdesk/app', '/avs', '/downloads'];

function isIndependentAppPath(pathname) {
  return INDEPENDENT_APP_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        PRECACHE.map(async (url) => {
          try {
            const res = await fetch(url, { cache: 'reload' });
            if (res.ok) await cache.put(url, res);
          } catch {
            /* un recurso que falla no debe impedir la instalación */
          }
        })
      );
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
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('studio-lexair-') && k !== CACHE).map((k) => caches.delete(k))))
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

async function navigate(req) {
  const url = new URL(req.url);
  if (isIndependentAppPath(url.pathname)) {
    return fetch(req, { cache: 'no-cache' });
  }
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

async function cacheFirst(req, pathname) {
  const cache = await caches.open(CACHE);
  const isScriptOrStyle = /\.(?:js|mjs|css)(?:$|\?)/i.test(pathname);
  const cached = await cache.match(req);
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
    if (res.ok) cache.put(req, res.clone()).catch(() => undefined);
    return res;
  } catch {
    return new Response('/* recurso no disponible sin conexión */', {
      status: 503,
      headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(CACHE);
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
  if (url.pathname === '/ads.js' || url.pathname === '/release-notes.json') return;
  // Lexair Download, Stock Desk Online, AVS y descargas tienen su propio HTML y recursos: no interceptarlos ni usar el shell de Studio.
  if (isIndependentAppPath(url.pathname)) return;
  if (req.mode === 'navigate') {
    event.respondWith(navigate(req));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(req, url.pathname));
    return;
  }
  if ((SWR_PATHS.some((p) => url.pathname.startsWith(p)) && SWR_FILE.test(url.pathname)) || url.pathname === '/og-image.jpg') {
    event.respondWith(staleWhileRevalidate(req));
  }
});
