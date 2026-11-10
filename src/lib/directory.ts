// Directorio verificado: solo se marca como verificado un negocio con consentimiento escrito
// y verificación registrada por el administrador (la base lo exige con un CHECK).
import { getSupabase } from './supabase';
import { NETWORK_TIMEOUT_MS } from '../data/repo';

export interface DirectoryFields {
  title: string;
  description: string;
  category: string;
  tags: string[];
  listed_in_directory?: boolean;
  directory_consent_at?: string | null;
  verified_at?: string | null;
}

/** true solo si está listado, con consentimiento y verificado. */
export function isVerifiedListing(p: Pick<DirectoryFields, 'listed_in_directory' | 'directory_consent_at' | 'verified_at'>): boolean {
  return p.listed_in_directory === true && !!p.directory_consent_at && !!p.verified_at;
}

/** Quita tildes y pasa a minúsculas para buscar sin distinguir acentos. */
export function normalizeSearch(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Busca en nombre, descripción, tipo y etiquetas. Cadena vacía = todos. */
export function matchesSearch(p: DirectoryFields, query: string): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const haystack = normalizeSearch([p.title, p.description, p.category, ...p.tags].join(' '));
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

/** Total de aperturas por slug (solo proyectos verificados). Nunca lanza: si falla, devuelve {}. */
export async function loadDirectoryOpens(): Promise<Record<string, number>> {
  const sb = getSupabase();
  if (!sb) return {};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
  try {
    const { data, error } = await sb.rpc('directory_open_counts').abortSignal(controller.signal);
    if (error || !Array.isArray(data)) return {};
    const out: Record<string, number> = {};
    for (const row of data as Array<{ slug?: unknown; opens?: unknown }>) {
      if (typeof row.slug === 'string' && typeof row.opens === 'number') out[row.slug] = row.opens;
    }
    return out;
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
  }
}
