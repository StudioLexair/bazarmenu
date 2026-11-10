// Ajustes del sitio guardados en Supabase (web_site_settings): tasa CUP/USD y tasa CUP/MLC de referencia,
// editables desde /admin. Si no hay red o el dato no es válido, se usa USD_REFERENCE_CUP; la tasa MLC
// queda en null (no se muestra) hasta que se guarde.
import { getSupabase } from '../lib/supabase';
import { USD_REFERENCE_CUP, type Rates } from '../lib/currency';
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

export const MLC_KEY = 'mlc_reference_cup';
export const MLC_MAX = 10000;

export function isMlcRate(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= RATE_MIN && v <= MLC_MAX;
}

export async function loadMlcRate(signal?: AbortSignal): Promise<LoadResult<number | null>> {
  const sb = getSupabase();
  if (!sb) return { data: null, source: 'respaldo' };
  try {
    const { data, error } = await sb
      .from('web_site_settings')
      .select('value')
      .eq('key', MLC_KEY)
      .abortSignal(signal ?? new AbortController().signal)
      .maybeSingle();
    if (error || !data || !isMlcRate(data.value)) return { data: null, source: 'respaldo' };
    return { data: data.value, source: 'supabase' };
  } catch {
    return { data: null, source: 'respaldo' };
  }
}

/** Tasa MLC de referencia, o null si no está configurada. */
export function useMlcRate(): number | null {
  return useCachedData<number | null>(
    'web_mlc_rate',
    null,
    (v): v is number | null => v === null || isMlcRate(v),
    loadMlcRate,
  );
}

/** Ambas tasas para los selectores de moneda. */
export function useRates(): Rates {
  const usd = useUsdRate();
  const mlc = useMlcRate();
  return { usd, mlc };
}
