// Verificación servidor-side, cuotas multi-equipo, tokens SDK y metadatos en nube para StockDesk.
import { getSupabase } from './supabase';

export type StockDeskTier = 'esencial' | 'profesional' | 'negocio';

export const STOCKDESK_TIERS: Record<StockDeskTier, { label: string; maxDevices: number; usersLabel: string }> = {
  esencial: { label: 'Esencial · 1 principal + 1 extra', maxDevices: 2, usersLabel: '2 usuarios' },
  profesional: { label: 'Profesional · 1 principal + 5 extras', maxDevices: 6, usersLabel: '10 usuarios' },
  negocio: { label: 'Negocio · 1 principal + 10 extras', maxDevices: 11, usersLabel: '50 usuarios' },
};

export interface StockDeskAccessStatus {
  allowed: boolean;
  is_admin: boolean;
  is_trial?: boolean;
  reason: 'admin' | 'collaborator' | 'not_collaborator' | 'disabled_by_admin' | 'trial_expired' | 'unauthenticated' | string;
  user_id: string | null;
  owner_user_id?: string | null;
  email: string;
  business_name: string;
  plan_slug: string;
  stockdesk_plan?: StockDeskTier | string;
  max_devices?: number;
  active_devices?: number;
  role_scope?: 'owner' | 'machine' | 'admin' | string;
  payment_status?: string;
  expires_at?: string | null;
  days_remaining?: number | null;
}

export interface StockDeskSnapshotMeta {
  business_name: string;
  app_version: string;
  updated_at: string;
}

export interface StockDeskDeviceRow {
  id: string;
  device_fingerprint: string;
  device_name: string;
  platform: string;
  token_used: string | null;
  activated_at: string;
  last_seen_at: string;
  revoked_at: string | null;
}

export interface StockDeskTokenRow {
  id: string;
  token_code: string;
  signature_digest: string;
  label: string;
  platform_hint: string;
  expires_at: string;
  used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface StockDeskDevicesOverview {
  allowed: boolean;
  reason?: string;
  owner_user_id?: string;
  business_name?: string;
  stockdesk_plan?: StockDeskTier | string;
  max_devices?: number;
  active_devices?: number;
  role_scope?: 'owner' | 'machine' | 'admin' | string;
  expires_at?: string | null;
  devices?: StockDeskDeviceRow[];
  tokens?: StockDeskTokenRow[];
}

export function getWebDeviceFingerprint(): string {
  try {
    const key = 'stockdesk_wid';
    let wid = localStorage.getItem(key);
    if (!wid) {
      wid = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `wid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(key, wid);
    }
    return wid;
  } catch {
    return 'wid-session';
  }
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

export async function fetchStockDeskDevicesOverview(): Promise<StockDeskDevicesOverview | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc('stockdesk_devices_overview');
  if (error || !data || typeof data !== 'object') return null;
  return data as StockDeskDevicesOverview;
}

export async function issueStockDeskToken(
  label: string,
  platformHint: 'any' | 'android' | 'windows' | 'web' = 'any',
): Promise<{ token_code: string; signature_digest: string; expires_at: string }> {
  const sb = getSupabase();
  if (!sb) throw new Error('Conexión Supabase no disponible.');
  const { data, error } = await sb.rpc('stockdesk_issue_machine_token', {
    p_label: label.trim() || 'Equipo adicional',
    p_platform: platformHint,
  });
  if (error) throw new Error(error.message);
  return data as { token_code: string; signature_digest: string; expires_at: string };
}

export async function activateStockDeskToken(
  tokenCode: string,
  deviceName = '',
): Promise<{ ok: boolean; business_name?: string; stockdesk_plan?: string }> {
  const sb = getSupabase();
  if (!sb) throw new Error('Conexión Supabase no disponible.');
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  const plat = ua.includes('android') ? 'android' : ua.includes('windows') ? 'windows' : 'web';
  const { data, error } = await sb.rpc('stockdesk_activate_machine_token', {
    p_token: tokenCode.trim().toUpperCase(),
    p_fingerprint: getWebDeviceFingerprint(),
    p_name: deviceName.trim() || (plat === 'android' ? 'Android · Web' : plat === 'windows' ? 'Windows · Web' : 'Navegador Web'),
    p_platform: plat,
  });
  if (error) throw new Error(error.message);
  return data as { ok: boolean; business_name?: string; stockdesk_plan?: string };
}

export async function revokeStockDeskDevice(deviceId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Conexión Supabase no disponible.');
  const { error } = await sb.rpc('stockdesk_revoke_machine', { p_device_id: deviceId });
  if (error) throw new Error(error.message);
}

export async function revokeStockDeskToken(tokenId: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Conexión Supabase no disponible.');
  const { error } = await sb.rpc('stockdesk_revoke_token', { p_token_id: tokenId });
  if (error) throw new Error(error.message);
}
