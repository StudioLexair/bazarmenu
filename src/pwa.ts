// Registro del service worker y detección rápida de actualizaciones.
// Detecta cambios tanto por Service Worker como por /release-notes.json en tiempo real,
// evitando mostrar avisos repetidos para una misma versión ya pospuesta en esta sesión.

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISSED_KEY = 'lexair_update_dismissed';
const CHECK_MIN_INTERVAL_MS = 10_000;
const POLL_INTERVAL_MS = 30_000;

type Listener = () => void;
const listeners = new Set<Listener>();
let waitingWorker: ServiceWorker | null = null;
let activeReg: ServiceWorkerRegistration | null = null;
let updateNotifiedForKey: string | null = null;
let lastCheckAt = 0;

function currentEmbeddedVersion(): string {
  try {
    return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__.trim() : '';
  } catch {
    return '';
  }
}

function getDismissedVersion(): string {
  try {
    return sessionStorage.getItem(DISMISSED_KEY) || '';
  } catch {
    return '';
  }
}

export function subscribeUpdate(fn: Listener): () => void {
  listeners.add(fn);
  if (waitingWorker || updateNotifiedForKey) fn();
  return () => listeners.delete(fn);
}

function notify(worker: ServiceWorker | null, versionKey?: string) {
  if (worker) waitingWorker = worker;
  const key = versionKey || (worker ? 'sw-waiting' : '');
  if (!key) return;
  if (getDismissedVersion() === key) return;
  if (updateNotifiedForKey === key) return;
  updateNotifiedForKey = key;
  listeners.forEach((fn) => fn());
}

async function checkReleaseVersion() {
  const embedded = currentEmbeddedVersion();
  if (!embedded || embedded === 'dev') return;
  try {
    const res = await fetch(`/release-notes.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as { version?: unknown };
    const liveVer = typeof data?.version === 'string' ? data.version.trim() : '';
    if (liveVer && liveVer !== embedded) {
      activeReg?.update().catch(() => undefined);
      notify(activeReg?.waiting ?? null, liveVer);
    }
  } catch {
    /* sin red: continúa normalmente */
  }
}

export function checkForUpdatesNow(force = false) {
  if (!import.meta.env.PROD) return;
  const now = Date.now();
  if (!force && now - lastCheckAt < CHECK_MIN_INTERVAL_MS) return;
  lastCheckAt = now;
  activeReg?.update().catch(() => undefined);
  void checkReleaseVersion();
}

export function applyUpdate() {
  try {
    sessionStorage.removeItem(DISMISSED_KEY);
  } catch {
    /* modo privado */
  }
  const clearAndReload = () => {
    if (typeof window === 'undefined') return;
    const cacheApi = 'caches' in window ? window.caches : null;
    if (cacheApi) {
      void cacheApi
        .keys()
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith('studio-lexair-')).map((k) => cacheApi.delete(k))))
        .finally(() => window.location.reload());
      return;
    }
    window.location.reload();
  };

  const targetWaiting = waitingWorker || activeReg?.waiting || null;
  if (targetWaiting) {
    targetWaiting.postMessage({ type: 'SKIP_WAITING' });
    // Respaldo por si controllerchange no se dispara a tiempo
    window.setTimeout(clearAndReload, 1500);
    return;
  }
  activeReg?.update().catch(() => undefined);
  clearAndReload();
}

let registered = false;

export function registerServiceWorker() {
  if (registered) return;
  registered = true;
  if (!import.meta.env.PROD) return;

  const start = () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          activeReg = reg;
          if (reg.waiting && navigator.serviceWorker.controller) {
            notify(reg.waiting, currentEmbeddedVersion() || 'sw-waiting');
          }
          reg.addEventListener('updatefound', () => {
            const next = reg.installing;
            if (!next) return;
            next.addEventListener('statechange', () => {
              if (next.state === 'installed' && navigator.serviceWorker.controller) {
                notify(next, currentEmbeddedVersion() || 'sw-waiting');
              }
            });
          });
          checkForUpdatesNow(true);
        })
        .catch(() => {
          checkForUpdatesNow(true);
        });

      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloaded) return;
        reloaded = true;
        window.location.reload();
      });
    } else {
      checkForUpdatesNow(true);
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') checkForUpdatesNow();
    };
    window.addEventListener('focus', () => checkForUpdatesNow());
    window.addEventListener('online', () => checkForUpdatesNow(true));
    document.addEventListener('visibilitychange', onVisible);
    window.setInterval(() => {
      if (document.visibilityState === 'visible') checkForUpdatesNow();
    }, POLL_INTERVAL_MS);
  };

  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
