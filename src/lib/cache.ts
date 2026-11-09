// Caché local para datos de Supabase (patrón stale-while-revalidate).
// La interfaz pinta al instante lo último guardado (o el respaldo en la primera visita)
// y, en segundo plano, pide datos nuevos. Si la red falla, se conserva lo que ya se ve.

const PREFIX = 'lexair:cache:v2:';

interface CacheEntry<T> {
  ts: number;
  data: T;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Lee una entrada. Devuelve null si no existe, está corrupta o no pasa la validación. */
export function readCache<T>(key: string, isValid: (value: unknown) => value is T): T | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(PREFIX + key);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CacheEntry<unknown>;
    return isValid(entry.data) ? entry.data : null;
  } catch {
    return null;
  }
}

/** Guarda una entrada con su marca de tiempo. Nunca lanza: si el almacenamiento está lleno, sigue sin caché. */
export function writeCache<T>(key: string, data: T): void {
  const store = storage();
  if (!store) return;
  try {
    const entry: CacheEntry<T> = { ts: Date.now(), data };
    store.setItem(PREFIX + key, JSON.stringify(entry));
  } catch {
    /* cuota llena o modo privado: se ignora */
  }
}

/** Antigüedad de una entrada en milisegundos (o null si no hay). */
export function cacheAge(key: string): number | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(PREFIX + key);
    if (!raw) return null;
    return Date.now() - (JSON.parse(raw) as CacheEntry<unknown>).ts;
  } catch {
    return null;
  }
}
