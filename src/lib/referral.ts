// Sello viral: ?from=slug-del-cliente registra qué web cliente trajo la visita.
// - El slug se valida con el formato y contra web_projects (activo) antes de guardarlo.
// - Se guarda en localStorage durante 30 días. Gana el primer origen válido (primer contacto).
// - submitLead adjunta el origen a web_leads.referred_by_slug. No hay datos personales aquí.
import { getSupabase } from './supabase';

export const REFERRAL_KEY = 'lx_ref';
export const REFERRAL_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const REFERRAL_CHECK_MS = 4000;
export const SLUG_RE = /^[a-z0-9-]{2,60}$/;

interface StoredReferral {
  slug: string;
  at: number;
}

/** Extrae y normaliza el parámetro from. Devuelve null si no es un slug válido. */
export function parseFrom(search: string): string | null {
  const raw = new URLSearchParams(search).get('from') ?? '';
  const slug = raw.trim().toLowerCase();
  return SLUG_RE.test(slug) ? slug : null;
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** Origen vigente guardado en el navegador, o null si no hay o ya caducó. */
export function readReferral(now: number = Date.now(), storage: Storage | undefined = safeStorage()): string | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(REFERRAL_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<StoredReferral>;
    if (typeof v.slug !== 'string' || typeof v.at !== 'number') return null;
    if (!SLUG_RE.test(v.slug)) return null;
    if (now - v.at > REFERRAL_TTL_MS) {
      storage.removeItem(REFERRAL_KEY);
      return null;
    }
    return v.slug;
  } catch {
    return null;
  }
}

/** Guarda el origen si no hay uno vigente. Devuelve true si lo guardó. */
export function storeReferral(slug: string, now: number = Date.now(), storage: Storage | undefined = safeStorage()): boolean {
  if (!storage || !SLUG_RE.test(slug)) return false;
  if (readReferral(now, storage)) return false;
  try {
    storage.setItem(REFERRAL_KEY, JSON.stringify({ slug, at: now } satisfies StoredReferral));
    return true;
  } catch {
    return false;
  }
}

/** Confirma que el slug corresponde a un proyecto activo. Nunca lanza. */
export async function slugExists(slug: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REFERRAL_CHECK_MS);
  try {
    const { data, error } = await sb
      .from('web_projects')
      .select('slug')
      .eq('slug', slug)
      .eq('active', true)
      .abortSignal(controller.signal)
      .maybeSingle();
    return !error && !!data;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Al entrar a la web: valida y guarda el origen de la visita. Devuelve el origen vigente. */
export async function captureReferral(search: string, now: number = Date.now()): Promise<string | null> {
  const current = readReferral(now);
  const slug = parseFrom(search);
  if (!slug || current) return current;
  if (await slugExists(slug)) {
    storeReferral(slug, Date.now());
    return slug;
  }
  return null;
}
