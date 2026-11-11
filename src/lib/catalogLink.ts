// Cliente del enlace temporal de catálogo (24 h). La función catalog-links guarda y sirve el catálogo.
import { getSupabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase';
import type { EditorDoc } from '../editor/editorState';

export const CATALOG_FN_URL = `${SUPABASE_URL}/functions/v1/catalog-links`;

export type CatalogLink = { url: string; expires_at: string; reused: boolean };

export class CatalogLinkError extends Error {
  constructor(message: string, public status: number, public code: 'login' | 'expired' | 'missing' | 'error') {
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

/** Crea el enlace o actualiza el catálogo del enlace activo del usuario. */
export async function createCatalogLink(doc: EditorDoc): Promise<CatalogLink> {
  const token = await accessToken();
  if (!token) throw new CatalogLinkError('Inicia sesión para crear tu enlace.', 401, 'login');
  const r = await fetch(CATALOG_FN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ doc }),
  });
  if (!r.ok) {
    const code = r.status === 401 ? 'login' : 'error';
    throw new CatalogLinkError(await readError(r, 'No pudimos crear tu enlace. Intenta de nuevo.'), r.status, code);
  }
  const j = (await r.json()) as CatalogLink;
  return { url: j.url, expires_at: j.expires_at, reused: Boolean(j.reused) };
}

/** Lee el catálogo público de un enlace. */
export async function fetchCatalog(token: string): Promise<EditorDoc> {
  const r = await fetch(`${CATALOG_FN_URL}?t=${encodeURIComponent(token)}`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
  });
  if (r.status === 410) throw new CatalogLinkError('Este enlace caducó.', 410, 'expired');
  if (r.status === 404) throw new CatalogLinkError('Enlace no encontrado.', 404, 'missing');
  if (!r.ok) throw new CatalogLinkError(await readError(r, 'No pudimos cargar el catálogo.'), r.status, 'error');
  return (await r.json()) as EditorDoc;
}

/** Ruta del enlace dentro de la web (la función devuelve /catalogo/TOKEN). */
export function absoluteCatalogUrl(path: string): string {
  return typeof window === 'undefined' ? path : `${window.location.origin}${path}`;
}
