// Ajustes del sitio guardados en Supabase (web_site_settings): tasa CUP/USD, tasa CUP/MLC y
// escala editable de rangos de embajadores, gestionados desde /admin.
import { useEffect, useState } from 'react';
import { getSupabase } from '../lib/supabase';
import { USD_REFERENCE_CUP, type Rates } from '../lib/currency';
import { readCache, writeCache } from '../lib/cache';
import {
  AMBASSADOR_TIERS_EVENT,
  cloneDefaultTiers,
  isAmbassadorTierList,
  type Tier,
} from '../lib/ambassadors';
import { NETWORK_TIMEOUT_MS, type LoadResult } from './repo';
import { useCachedData } from './useRepoData';

export const RATE_KEY = 'usd_reference_cup';
export const USD_RATE_EVENT = 'lexair:usd-rate';
export const RATE_MIN = 100;
export const RATE_MAX = 5000;

export function isRate(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= RATE_MIN && v <= RATE_MAX;
}

export async function loadUsdRate(signal?: AbortSignal, fallback = USD_REFERENCE_CUP): Promise<LoadResult<number>> {
  const sb = getSupabase();
  if (!sb) return { data: fallback, source: 'respaldo' };
  try {
    const { data, error } = await sb
      .from('web_site_settings')
      .select('value')
      .eq('key', RATE_KEY)
      .abortSignal(signal ?? new AbortController().signal)
      .maybeSingle();
    if (error || !data || !isRate(data.value)) return { data: fallback, source: 'respaldo' };
    return { data: data.value, source: 'supabase' };
  } catch {
    return { data: fallback, source: 'respaldo' };
  }
}

/** Tasa de referencia para mostrar precios en USD. Pinta al instante lo guardado y luego pide la versión en vivo. */
export function useUsdRate(fallback = USD_REFERENCE_CUP): number {
  const loaded = useCachedData('web_usd_rate', fallback, isRate, (sig) => loadUsdRate(sig, fallback));
  const [liveOverride, setLiveOverride] = useState<number | null>(null);

  useEffect(() => {
    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<unknown>).detail;
      if (isRate(detail)) setLiveOverride(detail);
    };
    window.addEventListener(USD_RATE_EVENT, onUpdated);
    return () => window.removeEventListener(USD_RATE_EVENT, onUpdated);
  }, []);

  return liveOverride ?? loaded;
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

export const AMBASSADOR_TIERS_KEY = 'ambassador_tiers';

export async function loadAmbassadorTiers(signal?: AbortSignal): Promise<LoadResult<Tier[]>> {
  const fallback = cloneDefaultTiers();
  const sb = getSupabase();
  if (!sb) return { data: fallback, source: 'respaldo' };
  try {
    const { data, error } = await sb
      .from('web_site_settings')
      .select('value')
      .eq('key', AMBASSADOR_TIERS_KEY)
      .abortSignal(signal ?? new AbortController().signal)
      .maybeSingle();
    if (error || !data || !isAmbassadorTierList(data.value)) return { data: fallback, source: 'respaldo' };
    return { data: data.value, source: 'supabase' };
  } catch {
    return { data: fallback, source: 'respaldo' };
  }
}

/** Rangos oficiales de embajadores (6.000 - 10.000 CUP por defecto, editables en vivo desde /admin). */
export function useAmbassadorTiers(): Tier[] {
  const [tiers, setTiers] = useState<Tier[]>(() => readCache('web_ambassador_tiers', isAmbassadorTierList) ?? cloneDefaultTiers());

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
    loadAmbassadorTiers(controller.signal)
      .then((res) => {
        if (alive && res.source === 'supabase') {
          setTiers(res.data);
          writeCache('web_ambassador_tiers', res.data);
        }
      })
      .catch(() => undefined)
      .finally(() => clearTimeout(timer));

    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<unknown>).detail;
      if (isAmbassadorTierList(detail)) setTiers(detail);
    };
    window.addEventListener(AMBASSADOR_TIERS_EVENT, onUpdated);
    return () => {
      alive = false;
      clearTimeout(timer);
      controller.abort();
      window.removeEventListener(AMBASSADOR_TIERS_EVENT, onUpdated);
    };
  }, []);

  return tiers;
}

export interface AmbassadorMonthlyGoal {
  active: boolean;
  title: string;
  target_paid: number;
  bonus_cup: number;
  ends_label: string;
}

export const AMBASSADOR_GOAL_KEY = 'ambassador_monthly_goal';
export const AMBASSADOR_GOAL_EVENT = 'lexair:ambassador-goal';

export const DEFAULT_MONTHLY_GOAL: AmbassadorMonthlyGoal = {
  active: false,
  title: 'Reto del mes',
  target_paid: 3,
  bonus_cup: 5000,
  ends_label: 'Fin de mes',
};

export function isMonthlyGoal(v: unknown): v is AmbassadorMonthlyGoal {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.active === 'boolean' &&
    typeof o.title === 'string' &&
    typeof o.target_paid === 'number' &&
    o.target_paid >= 1 &&
    o.target_paid <= 100 &&
    typeof o.bonus_cup === 'number' &&
    o.bonus_cup >= 500 &&
    typeof o.ends_label === 'string'
  );
}

export async function loadMonthlyGoal(signal?: AbortSignal): Promise<LoadResult<AmbassadorMonthlyGoal>> {
  const sb = getSupabase();
  if (!sb) return { data: DEFAULT_MONTHLY_GOAL, source: 'respaldo' };
  try {
    const { data, error } = await sb
      .from('web_site_settings')
      .select('value')
      .eq('key', AMBASSADOR_GOAL_KEY)
      .abortSignal(signal ?? new AbortController().signal)
      .maybeSingle();
    if (error || !data || !isMonthlyGoal(data.value)) return { data: DEFAULT_MONTHLY_GOAL, source: 'respaldo' };
    return { data: data.value, source: 'supabase' };
  } catch {
    return { data: DEFAULT_MONTHLY_GOAL, source: 'respaldo' };
  }
}

export function useAmbassadorMonthlyGoal(): AmbassadorMonthlyGoal {
  const [goal, setGoal] = useState<AmbassadorMonthlyGoal>(
    () => readCache('web_ambassador_goal', isMonthlyGoal) ?? DEFAULT_MONTHLY_GOAL,
  );
  useEffect(() => {
    let alive = true;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), NETWORK_TIMEOUT_MS);
    loadMonthlyGoal(ctrl.signal)
      .then((res) => {
        if (alive && res.source === 'supabase') {
          setGoal(res.data);
          writeCache('web_ambassador_goal', res.data);
        }
      })
      .catch(() => undefined)
      .finally(() => clearTimeout(timer));
    const onUpd = (ev: Event) => {
      const detail = (ev as CustomEvent<unknown>).detail;
      if (isMonthlyGoal(detail)) setGoal(detail);
    };
    window.addEventListener(AMBASSADOR_GOAL_EVENT, onUpd);
    return () => {
      alive = false;
      clearTimeout(timer);
      ctrl.abort();
      window.removeEventListener(AMBASSADOR_GOAL_EVENT, onUpd);
    };
  }, []);
  return goal;
}

