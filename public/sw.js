// Service worker de Studio Lexair (v2): pensado para conexiones lentas o inestables.
// - Instalación: precarga la app (HTML, JS y CSS con hash, iconos y logotipo). La lista la escribe el build.
// - Navegación: red con límite de 3 s; si falla o tarda, se sirve la app guardada y cada ruta
//   (/servicios, /portafolio, /planes…) abre al instante sin conexión.
// - Imágenes, capturas y documentos: «stale-while-revalidate» (se muestran de inmediato y se actualizan).
// - Nunca cachea peticiones de otros orígenes (Supabase, WhatsApp) ni las que no sean GET.
// - La actualización no se aplica sola: espera a que el usuario la acepte.

const BUILD = '__BUILD_ID__';
const CACHE = `studio-lexair-${BUILD}`;
const PRECACHE = /*__PRECACHE__*/ [];
const NAV_TIMEOUT_MS = 3000;
const SWR_PATHS = ['/portfolio/', '/brand/', '/docs/', '/icons/'];
const SWR_FILE = /\.(webp|png|jpe?g|svg|pdf|ico)$/i;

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
  const cache = await caches.open(CACHE);
  try {
    const res = await withTimeout(fetch(req), NAV_TIMEOUT_MS);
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

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone()).catch(() => undefined);
  return res;
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req);
  const network = fetch(req)
    .then((res) => {
      if (res.status === 200) cache.put(req, res.clone()).catch(() => undefined);
      return res;
    })
    .catch(() => cached);
  return cached || network;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/ads.js' || url.pathname === '/release-notes.json') return;
  // Lexair Download y Stock Desk Online tienen su propio HTML y recursos: no los guardar como shell de Studio.
  if (url.pathname === '/lexairdownload' || url.pathname.startsWith('/lexairdownload/')) return;
  if (url.pathname === '/stockdesk/app' || url.pathname.startsWith('/stockdesk/app/')) return;

  if (url.pathname === '/avs' || url.pathname.startsWith('/avs/') || url.pathname.startsWith('/downloads/')) {
    return;
  }
  if (req.mode === 'navigate') {
    event.respondWith(navigate(req));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(req));
    return;
  }
  if ((SWR_PATHS.some((p) => url.pathname.startsWith(p)) && SWR_FILE.test(url.pathname)) || url.pathname === '/og-image.jpg') {
    event.respondWith(staleWhileRevalidate(req));
  }
});
