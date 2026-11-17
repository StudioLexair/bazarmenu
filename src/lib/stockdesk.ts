// Verificación servidor-side y metadatos de respaldo en nube para Stock Desk Online.
import { getSupabase } from './supabase';

export interface StockDeskAccessStatus {
  allowed: boolean;
  is_admin: boolean;
  is_trial?: boolean;
  reason: 'admin' | 'collaborator' | 'not_collaborator' | 'disabled_by_admin' | 'trial_expired' | 'unauthenticated' | string;
  user_id: string | null;
  email: string;
  business_name: string;
  plan_slug: string;
  payment_status?: string;
  expires_at?: string | null;
  days_remaining?: number | null;
}

export interface StockDeskSnapshotMeta {
  business_name: string;
  app_version: string;
  updated_at: string;
}

export async function fetchStockDeskAccess(): Promise<StockDeskAccessStatus | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc('stockdesk_access_status');
  if (error || !data || typeof data !== 'object') return null;
  return data as StockDeskAccessStatus;
}

export async function fetchStockDeskSnapshotMeta(userId: string): Promise<StockDeskSnapshotMeta | null> {
  const sb = getSupabase();
  if (!sb || !userId) return null;
  const { data, error } = await sb
    .from('web_stockdesk_snapshots')
    .select('business_name, app_version, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as StockDeskSnapshotMeta;
}
