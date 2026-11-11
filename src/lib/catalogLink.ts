// Cliente del enlace de catálogo (24 h, con nombre propio: /catalogo/nombre). La función catalog-links guarda y sirve el catálogo.
import { getSupabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase';
import type { CatalogDoc } from '../editor/catalogModel';

export const CATALOG_FN_URL = `${SUPABASE_URL}/functions/v1/catalog-links`;

export type CatalogLink = { url: string; slug: string; expires_at: string; reused: boolean };

export type CatalogErrorCode = 'login' | 'expired' | 'missing' | 'taken' | 'invalid' | 'error';

export class CatalogLinkError extends Error {
  constructor(message: string, public status: number, public code: CatalogErrorCode) {
    super(message);
  }
}

/** Mensaje de error de la función, o uno genérico si no llega JSON. */
async function readError(r: Response, fallback: string): Promise<string> {
  try {
    const j = await r.json();
    if (typeof j?.error === 'string') return j.error;
  } catch {
    // Sin cuerpo JSON: se usa el mensaje genérico.
  }
  return fallback;
}

/** Token de sesión del cliente (null si no ha iniciado sesión). */
export async function accessToken(): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? null;
}

/** ¿Está libre el nombre? Si hay sesión y el nombre es el tuyo, cuenta como libre. */
export async function checkSlug(slug: string): Promise<{ available: boolean; reason?: string }> {
  const token = await accessToken();
  const headers: Record<string, string> = { apikey: SUPABASE_PUBLISHABLE_KEY };
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`${CATALOG_FN_URL}?check=${encodeURIComponent(slug)}`, { headers });
  if (!r.ok) throw new CatalogLinkError(await readError(r, 'No pudimos comprobar el nombre.'), r.status, 'error');
  const j = (await r.json()) as { available: boolean; reason?: string };
  return { available: Boolean(j.available), reason: j.reason };
}

/** Crea el enlace o actualiza el catálogo del enlace activo del usuario (y su nombre). */
export async function createCatalogLink(doc: CatalogDoc, slug: string): Promise<CatalogLink> {
  const token = await accessToken();
  if (!token) throw new CatalogLinkError('Inicia sesión para crear tu enlace.', 401, 'login');
  const r = await fetch(CATALOG_FN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ doc, slug }),
  });
  if (!r.ok) {
    const code: CatalogErrorCode = r.status === 401 ? 'login' : r.status === 409 ? 'taken' : r.status === 400 ? 'invalid' : 'error';
    throw new CatalogLinkError(await readError(r, 'No pudimos crear tu enlace. Intenta de nuevo.'), r.status, code);
  }
  const j = (await r.json()) as CatalogLink;
  return { url: j.url, slug: j.slug, expires_at: j.expires_at, reused: Boolean(j.reused) };
}

/** Lee el catálogo público por nombre (?s=) o, para enlaces antiguos, por token (?t=). */
export async function fetchCatalogBy(param: string): Promise<CatalogDoc> {
  const isToken = /^s\d{2}-/.test(param);
  const qs = isToken ? `t=${encodeURIComponent(param)}` : `s=${encodeURIComponent(param)}`;
  const r = await fetch(`${CATALOG_FN_URL}?${qs}`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
  if (r.status === 410) throw new CatalogLinkError('Este enlace caducó.', 410, 'expired');
  if (r.status === 404) throw new CatalogLinkError('Enlace no encontrado.', 404, 'missing');
  if (!r.ok) throw new CatalogLinkError(await readError(r, 'No pudimos cargar el catálogo.'), r.status, 'error');
  return (await r.json()) as CatalogDoc;
}

/** Ruta absoluta del enlace para copiarlo. */
export function absoluteCatalogUrl(path: string): string {
  return typeof window === 'undefined' ? path : `${window.location.origin}${path}`;
}
