// Registro del service worker y actualización controlada.
// El nuevo service worker no toma el control hasta que el usuario pulsa "Actualizar".

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type Listener = () => void;
const listeners = new Set<Listener>();
let waitingWorker: ServiceWorker | null = null;

export function subscribeUpdate(fn: Listener): () => void {
  listeners.add(fn);
  if (waitingWorker) fn();
  return () => listeners.delete(fn);
}

function notify(worker: ServiceWorker) {
  waitingWorker = worker;
  listeners.forEach((fn) => fn());
}

export function applyUpdate() {
  if (waitingWorker) {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  }
}

let registered = false;

export function registerServiceWorker() {
  if (registered) return;
  registered = true;
  // Solo en producción y en contextos seguros (HTTPS o localhost).
  if (!import.meta.env.PROD) return;
  if (!('serviceWorker' in navigator)) return;

  // React monta esta función después del evento load en algunos casos: si la página ya cargó, registra enseguida.
  const start = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) notify(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const next = reg.installing;
          if (!next) return;
          next.addEventListener('statechange', () => {
            if (next.state === 'installed' && navigator.serviceWorker.controller) {
              notify(next);
            }
          });
        });
      })
      .catch(() => {
        // Sin service worker la web sigue funcionando normalmente.
      });

    // Recarga una sola vez cuando el nuevo worker toma el control.
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    });
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
