// Zonas de mensajería desde web_delivery_zones (lectura pública de las activas).
// Si no hay red o los datos no son válidos, se usan las tarifas de ejemplo de FALLBACK_ZONES.
import { getSupabase } from '../lib/supabase';
import { FALLBACK_ZONES, type DeliveryZone } from '../lib/delivery';
import type { LoadResult } from './repo';
import { useCachedData } from './useRepoData';

export function isZones(v: unknown): v is DeliveryZone[] {
  return Array.isArray(v) && v.length > 0 && v.every((z) =>
    z && typeof z === 'object'
    && typeof (z as DeliveryZone).id === 'string'
    && typeof (z as DeliveryZone).municipality === 'string'
    && typeof (z as DeliveryZone).zone === 'string'
    && Number.isInteger((z as DeliveryZone).fee_cup) && (z as DeliveryZone).fee_cup >= 0
    && typeof (z as DeliveryZone).is_example === 'boolean');
}

export async function loadDeliveryZones(signal?: AbortSignal): Promise<LoadResult<DeliveryZone[]>> {
  const sb = getSupabase();
  if (!sb) return { data: FALLBACK_ZONES, source: 'respaldo' };
  try {
    const { data, error } = await sb
      .from('web_delivery_zones')
      .select('id, municipality, zone, fee_cup, is_example')
      .eq('active', true)
      .order('sort_order', { ascending: true })
      .abortSignal(signal ?? new AbortController().signal);
    if (error || !isZones(data)) return { data: FALLBACK_ZONES, source: 'respaldo' };
    return { data, source: 'supabase' };
  } catch {
    return { data: FALLBACK_ZONES, source: 'respaldo' };
  }
}

export function useDeliveryZones(): DeliveryZone[] {
  return useCachedData('web_delivery_zones', FALLBACK_ZONES, isZones, loadDeliveryZones);
}
