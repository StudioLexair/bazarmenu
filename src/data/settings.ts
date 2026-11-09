// Ajustes del sitio guardados en Supabase (web_site_settings). Hoy: tasa CUP/USD de referencia,
// editable desde /admin. Si no hay red o el dato no es válido, se usa USD_REFERENCE_CUP.
import { getSupabase } from '../lib/supabase';
import { USD_REFERENCE_CUP } from '../lib/currency';
import type { LoadResult } from './repo';
import { useCachedData } from './useRepoData';

export const RATE_KEY = 'usd_reference_cup';
export const RATE_MIN = 100;
export const RATE_MAX = 5000;

export function isRate(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= RATE_MIN && v <= RATE_MAX;
}

export async function loadUsdRate(signal?: AbortSignal): Promise<LoadResult<number>> {
  const sb = getSupabase();
  if (!sb) return { data: USD_REFERENCE_CUP, source: 'respaldo' };
  try {
    const { data, error } = await sb
      .from('web_site_settings')
      .select('value')
      .eq('key', RATE_KEY)
      .abortSignal(signal ?? new AbortController().signal)
      .maybeSingle();
    if (error || !data || !isRate(data.value)) return { data: USD_REFERENCE_CUP, source: 'respaldo' };
    return { data: data.value, source: 'supabase' };
  } catch {
    return { data: USD_REFERENCE_CUP, source: 'respaldo' };
  }
}

/** Tasa de referencia para mostrar precios en USD. Pinta al instante lo guardado y luego pide la versión en vivo. */
export function useUsdRate(): number {
  return useCachedData('web_usd_rate', USD_REFERENCE_CUP, isRate, loadUsdRate);
}
