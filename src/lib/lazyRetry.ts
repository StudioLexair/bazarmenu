import { lazy, type ComponentType } from 'react';

const RELOAD_KEY = 'lexair_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;

export function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /error loading dynamically imported module|Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk \d+ failed|Unable to preload CSS/i.test(
    msg,
  );
}

export async function clearServiceWorkerCachesAndReload(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('studio-lexair-')).map((k) => window.caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs.map(async (reg) => {
          reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
          await reg.update().catch(() => undefined);
        }),
      );
    }
  } catch {
    /* continúa con recarga limpia */
  }
  window.location.reload();
}

export function tryRecoverChunkError(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || '0');
    if (Number.isFinite(last) && Date.now() - last < RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return false;
  }
  void clearServiceWorkerCachesAndReload();
  return true;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      return await importer();
    } catch (err) {
      if (isChunkLoadError(err) && tryRecoverChunkError()) {
        // Mantiene la promesa pendiente un instante mientras recarga la página hacia el build actual.
        return await new Promise<{ default: T }>(() => undefined);
      }
      throw err;
    }
  });
}
