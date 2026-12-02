import { getSupabase } from './supabase';

/**
 * API contract implemented by this build (C2 expand-contract). The database publishes the minimum client contract
 * it still serves (public.bazar_api_contract()); when it is higher, this tab must reload before calling the API again.
 */
export const BAZAR_CLIENT_CONTRACT = 2;

export type ContractStatus = 'ok' | 'reload' | 'unknown';

export async function checkBazarApiContract(): Promise<ContractStatus> {
  const sb = getSupabase();
  if (!sb) return 'unknown';
  try {
    const { data, error } = await sb.rpc('bazar_api_contract');
    if (error || !data || typeof data !== 'object') return 'unknown';
    const minClient = Number((data as { min_client?: unknown }).min_client);
    if (!Number.isFinite(minClient)) return 'unknown';
    return minClient > BAZAR_CLIENT_CONTRACT ? 'reload' : 'ok';
  } catch {
    // Offline or transient failure: never block the user on an unknown answer.
    return 'unknown';
  }
}
