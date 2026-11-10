// Blindaje de formularios en el navegador.
// Importante: esto frena envíos automáticos simples y errores de escritura. No sustituye las reglas de la base
// (CHECK, RLS y triggers en Supabase), que son la defensa real.

export const TIME_TRAP_MS = 2200;
export const HONEYPOT_NAME = 'hp_company';
export const RATE_WINDOW_MS = 5 * 60 * 1000;
export const RATE_MAX_SENDS = 3;
export const CODE_WINDOW_MS = 15 * 60 * 1000;
export const CODE_MAX_FAILS = 5;

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const HTML_TAG = /<\/?[a-zA-Z!][^>]*>/g;

/**
 * Limpia texto libre: quita etiquetas HTML completas, caracteres de control y recorta la longitud.
 * React ya escapa el texto al mostrarlo; esta función evita que etiquetas lleguen a la base o a WhatsApp.
 */
export function sanitizeText(value: unknown, max = 1500): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(HTML_TAG, '')
    .replace(CONTROL_CHARS, '')
    .trim()
    .slice(0, max);
}

const SAFE_PROTOCOLS = new Set(['https:', 'http:', 'mailto:', 'tel:']);

/** Solo acepta enlaces https, http, mailto, tel o rutas internas. Cualquier otra cosa devuelve cadena vacía. */
export function safeUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const v = value.trim();
  if (!v) return '';
  if (v.startsWith('/') && !v.startsWith('//')) return v;
  try {
    const u = new URL(v);
    return SAFE_PROTOCOLS.has(u.protocol) ? u.href : '';
  } catch {
    return '';
  }
}

export interface BotSignals {
  /** Valor del campo oculto. Un humano no lo ve, así que cualquier texto indica un bot. */
  honeypot?: string;
  /** Momento (ms) en que se mostró el formulario. */
  startedAt?: number;
  now?: number;
}

/** True si el envío parece automático: campo trampa lleno o formulario enviado en menos de 2,2 s. */
export function looksAutomated({ honeypot, startedAt, now = Date.now() }: BotSignals): boolean {
  if ((honeypot ?? '').trim().length > 0) return true;
  if (typeof startedAt === 'number' && now - startedAt < TIME_TRAP_MS) return true;
  return false;
}

// ---------- Límites locales (solo experiencia de usuario; el límite real está en el servidor) ----------

interface RateCheck {
  allowed: boolean;
  retryInMs: number;
}

function storageKey(key: string): string {
  return `rl:${key}`;
}

function readStamps(key: string, windowMs: number, now: number): number[] {
  try {
    const raw = localStorage.getItem(storageKey(key));
    const list: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    return list.filter((n): n is number => typeof n === 'number' && now - n < windowMs && now - n >= 0);
  } catch {
    return [];
  }
}

function writeStamps(key: string, stamps: number[]): void {
  try {
    localStorage.setItem(storageKey(key), JSON.stringify(stamps.slice(-50)));
  } catch {
    /* almacenamiento no disponible: el límite local no aplica */
  }
}

/** Comprueba si todavía hay intentos disponibles en la ventana de tiempo. */
export function checkRate(key: string, max: number, windowMs: number, now = Date.now()): RateCheck {
  const stamps = readStamps(key, windowMs, now);
  if (stamps.length < max) return { allowed: true, retryInMs: 0 };
  // Para volver a tener hueco, deben caducar los intentos más antiguos hasta quedar por debajo del máximo.
  const release = stamps[stamps.length - max];
  return { allowed: false, retryInMs: Math.max(0, windowMs - (now - release)) };
}

/** Registra un intento (envío o código fallido). */
export function registerAttempt(key: string, windowMs: number, now = Date.now()): void {
  writeStamps(key, [...readStamps(key, windowMs, now), now]);
}

export function formatWait(ms: number): string {
  const min = Math.max(1, Math.ceil(ms / 60000));
  return min === 1 ? '1 minuto' : `${min} minutos`;
}
