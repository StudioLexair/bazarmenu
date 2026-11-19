// Verificación servidor-side, cuotas multi-equipo, tokens SDK y sincronización nube para StockDesk.
// Toda la operación de sincronización POS (dispositivos, tokens SDK, árbol Madre<->Cajas y snapshots)
// corre exclusivamente sobre la base propia de StockDesk (bfuywgwaabzigghhonyq · stockdesk-licencias).
import { STOCKDESK_POS_SYNC_URL, STOCKDESK_PUBLISHABLE_KEY } from './stockdeskCatalog';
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
  reason: 'admin' | 'collaborator' | 'machine_token' | 'not_collaborator' | 'disabled_by_admin' | 'trial_expired' | 'unauthenticated' | string;
  user_id: string | null;
  owner_user_id?: string | null;
  email: string;
  business_name: string;
  business_code?: string;
  plan_slug: string;
  stockdesk_plan?: StockDeskTier | string;
  max_devices?: number;
  active_devices?: number;
  role_scope?: 'owner' | 'machine' | 'admin' | string;
  payment_status?: string;
  expires_at?: string | null;
  days_remaining?: number | null;
  token_used?: string | null;
  device_name?: string | null;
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
  parent_device_id?: string | null;
  rope_label?: string | null;
  is_owner_account?: boolean;
  active?: boolean;
  activated_at?: string;
  last_seen_at: string;
  revoked_at: string | null;
}

export interface StockDeskTokenRow {
  id: string;
  token_code: string;
  signature_digest: string;
  label: string;
  machine_label?: string;
  platform_hint: string;
  status?: 'pending' | 'activated' | 'revoked' | string;
  activated_device_id?: string | null;
  bound_device_fingerprint?: string | null;
  relink_allowed?: boolean;
  expires_at: string;
  used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface StockDeskCloudSnapshot {
  empty: boolean;
  business_name: string;
  updated_at: string | null;
  products: Array<{ id?: number | string; name?: string; category?: string; stock?: number; price?: number; sku?: string }>;
  sales: Array<{ id?: number | string; date?: string; total?: number; customer?: string; paymentMethod?: string; deviceLabel?: string; syncedFromDevice?: string }>;
  kardex: Array<{ id?: number | string; productName?: string; type?: string; quantity?: number; balance?: number; reason?: string; date?: string }>;
}

export function maskStockDeskToken(code: string): string {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return 'SDK-••••-••••-••••';
  const parts = clean.split('-');
  if (parts.length >= 4) {
    return `${parts[0]}-••••-••••-${parts[parts.length - 1]}`;
  }
  return clean.length > 4 ? `${'•'.repeat(clean.length - 4)}${clean.slice(-4)}` : '••••';
}

export interface StockDeskDevicesOverview {
  allowed: boolean;
  reason?: string;
  owner_user_id?: string;
  business_name?: string;
  business_code?: string;
  stockdesk_plan?: StockDeskTier | string;
  max_devices?: number;
  active_devices?: number;
  role_scope?: 'owner' | 'machine' | 'admin' | string;
  expires_at?: string | null;
  devices?: StockDeskDeviceRow[];
  tokens?: StockDeskTokenRow[];
}

export const MACHINE_AUTH_KEY = 'stockdesk_machine_auth';
const SD_LICENSE_KEY = 'stockdesk_licencia';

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

export function getStoredMachineAuth(): { token_used: string; device_fingerprint: string; device_name?: string } | null {
  try {
    const raw = localStorage.getItem(MACHINE_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token_used?: string; device_fingerprint?: string; device_name?: string };
    if (parsed?.token_used && parsed?.device_fingerprint) {
      return { token_used: parsed.token_used, device_fingerprint: parsed.device_fingerprint, device_name: parsed.device_name };
    }
    return null;
  } catch {
    return null;
  }
}

async function getSessionAccessToken(): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function callStockDeskPosSync<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const jwt = await getSessionAccessToken();
  const res = await fetch(STOCKDESK_POS_SYNC_URL, {
    method: 'POST',
    headers: {
      apikey: STOCKDESK_PUBLISHABLE_KEY,
      Authorization: `Bearer ${jwt || STOCKDESK_PUBLISHABLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action, ...payload }),
  });
  const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok) {
    throw new Error(body?.error || `Error de sincronización StockDesk (${res.status})`);
  }
  return body as T;
}

export async function fetchStockDeskAccess(): Promise<StockDeskAccessStatus | null> {
  const jwt = await getSessionAccessToken();
  const stored = getStoredMachineAuth();
  if (!jwt && !stored) return null;

  try {
    const data = await callStockDeskPosSync<StockDeskAccessStatus>('access_status', {
      p_token: stored?.token_used || null,
      p_fingerprint: stored?.device_fingerprint || getWebDeviceFingerprint(),
    });
    if (data && data.allowed) return data;
    if (stored && data && (data.reason === 'device_revoked' || data.reason === 'owner_expired' || data.reason === 'machine_not_found')) {
      try {
        localStorage.removeItem(MACHINE_AUTH_KEY);
      } catch {
        /* sin almacenamiento */
      }
    }
    if (data && !jwt) return data;
    if (data && !data.is_admin && jwt) {
      const sb = getSupabase();
      if (sb) {
        try {
          const rpcRes = await sb.rpc('stockdesk_access_status');
          const rpcData = rpcRes?.data as StockDeskAccessStatus | null | undefined;
          if (rpcData?.allowed) return rpcData;
        } catch {
          /* sin acceso de respaldo */
        }
      }
    }
    return data ?? null;
  } catch {
    const sb = getSupabase();
    if (sb && jwt) {
      try {
        const { data } = await sb.rpc('stockdesk_access_status');
        if (data) return data as StockDeskAccessStatus;
      } catch {
        /* sin acceso de respaldo */
      }
    }
    return null;
  }
}

export async function fetchStockDeskSnapshotMeta(_userId: string): Promise<StockDeskSnapshotMeta | null> {
  const stored = getStoredMachineAuth();
  try {
    const res = await callStockDeskPosSync<{
      ok?: boolean;
      empty?: boolean;
      business_name?: string;
      app_version?: string;
      updated_at?: string | null;
    }>('sync_pull', {
      p_token: stored?.token_used || null,
      p_fingerprint: stored?.device_fingerprint || getWebDeviceFingerprint(),
    });
    if (!res || res.empty || !res.updated_at) return null;
    return {
      business_name: res.business_name || 'Mi Negocio',
      app_version: res.app_version || '2026.4.1',
      updated_at: res.updated_at,
    };
  } catch {
    return null;
  }
}

export function normalizeDevicesOverview(raw: unknown): StockDeskDevicesOverview | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const st = (r.status && typeof r.status === 'object' ? r.status : r) as Record<string, unknown>;
  const rawDevices = Array.isArray(r.devices) ? (r.devices as Array<Record<string, unknown>>) : [];
  const rawTokens = Array.isArray(r.tokens) ? (r.tokens as Array<Record<string, unknown>>) : [];

  const devices: StockDeskDeviceRow[] = rawDevices.map((d) => ({
    id: String(d.id || ''),
    device_fingerprint: String(d.device_fingerprint || ''),
    device_name: String(d.device_name || 'Equipo'),
    platform: String(d.platform || 'web'),
    token_used: (d.token_used as string | null) ?? null,
    parent_device_id: typeof d.parent_device_id === 'string' ? d.parent_device_id : null,
    rope_label: typeof d.rope_label === 'string' ? d.rope_label : null,
    is_owner_account: Boolean(d.is_owner_account ?? d.operator_user_id),
    active: d.active !== false,
    activated_at: typeof d.activated_at === 'string' ? d.activated_at : String(d.created_at || ''),
    last_seen_at: String(d.last_seen_at || d.created_at || ''),
    revoked_at: typeof d.revoked_at === 'string' ? d.revoked_at : d.active === false ? String(d.last_seen_at || '') : null,
  }));

  const tokens: StockDeskTokenRow[] = rawTokens.map((t) => ({
    id: String(t.id || ''),
    token_code: String(t.token_code || ''),
    signature_digest: String(t.signature_digest || ''),
    label: String(t.label || t.machine_label || 'Equipo adicional'),
    machine_label: typeof t.machine_label === 'string' ? t.machine_label : undefined,
    platform_hint: String(t.platform_hint || 'any'),
    status: typeof t.status === 'string' ? t.status : undefined,
    activated_device_id: typeof t.activated_device_id === 'string' ? t.activated_device_id : null,
    bound_device_fingerprint: typeof t.bound_device_fingerprint === 'string' ? t.bound_device_fingerprint : null,
    relink_allowed: Boolean(t.relink_allowed),
    expires_at: String(t.expires_at || ''),
    used_at: typeof t.used_at === 'string' ? t.used_at : typeof t.activated_at === 'string' ? t.activated_at : t.status === 'activated' ? String(t.created_at || '') : null,
    revoked_at: typeof t.revoked_at === 'string' ? t.revoked_at : t.status === 'revoked' ? String(t.created_at || '') : null,
    created_at: String(t.created_at || ''),
  }));

  return {
    allowed: Boolean(st.allowed ?? true),
    reason: typeof st.reason === 'string' ? st.reason : undefined,
    owner_user_id: typeof st.owner_user_id === 'string' ? st.owner_user_id : undefined,
    business_name: typeof st.business_name === 'string' ? st.business_name : undefined,
    business_code: typeof st.business_code === 'string' ? st.business_code : undefined,
    stockdesk_plan: typeof st.stockdesk_plan === 'string' ? st.stockdesk_plan : 'esencial',
    max_devices: Number(st.max_devices ?? 2),
    active_devices: Number(st.active_devices ?? devices.filter((d) => !d.revoked_at).length),
    role_scope: typeof st.role_scope === 'string' ? st.role_scope : 'owner',
    expires_at: typeof st.expires_at === 'string' ? st.expires_at : null,
    devices,
    tokens,
  };
}

export async function fetchStockDeskDevicesOverview(): Promise<StockDeskDevicesOverview | null> {
  try {
    const data = await callStockDeskPosSync<Record<string, unknown>>('devices_overview');
    return normalizeDevicesOverview(data);
  } catch {
    return null;
  }
}

export async function issueStockDeskToken(
  label: string,
  platformHint: 'any' | 'android' | 'windows' | 'web' = 'any',
): Promise<{ token_code: string; signature_digest: string; expires_at: string }> {
  const data = await callStockDeskPosSync<{ token?: Record<string, unknown>; token_code?: string; signature_digest?: string; expires_at?: string }>(
    'issue_token',
    {
      p_label: label.trim() || 'Equipo adicional',
      p_platform: platformHint,
    },
  );
  const raw = (data && typeof data === 'object' && data.token ? data.token : data) as {
    token_code?: string;
    signature_digest?: string;
    expires_at?: string;
  };
  return {
    token_code: String(raw?.token_code || ''),
    signature_digest: String(raw?.signature_digest || ''),
    expires_at: String(raw?.expires_at || ''),
  };
}

export async function activateStockDeskToken(
  tokenCode: string,
  deviceName = '',
): Promise<StockDeskAccessStatus & { ok?: boolean }> {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  const plat = ua.includes('android') ? 'android' : ua.includes('windows') ? 'windows' : 'web';
  const fp = getWebDeviceFingerprint();
  const cleanCode = tokenCode.trim().toUpperCase();
  const cleanName = deviceName.trim() || (plat === 'android' ? 'Android · Web' : plat === 'windows' ? 'Windows · Web' : 'Caja Web');

  const res = await callStockDeskPosSync<StockDeskAccessStatus & { ok?: boolean }>('activate_token', {
    p_token: cleanCode,
    p_fingerprint: fp,
    p_name: cleanName,
    p_platform: plat,
  });

  try {
    localStorage.setItem(MACHINE_AUTH_KEY, JSON.stringify({
      token_used: cleanCode,
      device_fingerprint: fp,
      device_name: res.device_name || cleanName,
    }));
    if (res.allowed) {
      const sevenDaysMs = Date.now() + 7 * 24 * 60 * 60 * 1000;
      const serverExpMs = res.expires_at ? new Date(res.expires_at).getTime() : NaN;
      const expMs = Number.isFinite(serverExpMs) ? Math.min(sevenDaysMs, serverExpMs) : sevenDaysMs;
      localStorage.setItem(SD_LICENSE_KEY, JSON.stringify({
        verifiedBy: 'stockdesk-db',
        codigo: cleanCode,
        tokenUsed: cleanCode,
        userId: res.user_id || res.owner_user_id || fp,
        ownerUserId: res.owner_user_id || res.user_id,
        email: res.email || '',
        plan: res.plan_slug || 'sistema',
        stockdeskPlan: res.stockdesk_plan || 'esencial',
        maxDevices: Number(res.max_devices || 2),
        activeDevices: Number(res.active_devices || 1),
        roleScope: 'machine',
        deviceFingerprint: fp,
        deviceName: res.device_name || cleanName,
        planNombre: res.business_name || 'StockDesk Negocio',
        isAdmin: false,
        isTrial: Boolean(res.is_trial),
        daysRemaining: typeof res.days_remaining === 'number' ? res.days_remaining : null,
        serverExpiresAt: res.expires_at || null,
        activadaEn: new Date().toISOString(),
        lease: { expira: new Date(expMs).toISOString() },
      }));
    }
  } catch {
    /* sin almacenamiento */
  }
  return res;
}

export async function revokeStockDeskDevice(deviceId: string): Promise<void> {
  await callStockDeskPosSync('revoke_device', { p_device_id: deviceId });
}

export async function revokeStockDeskToken(tokenId: string): Promise<void> {
  await callStockDeskPosSync('revoke_token', { p_token_id: tokenId });
}

export async function allowStockDeskTokenRelink(
  tokenId: string,
  allow = true,
): Promise<StockDeskDevicesOverview | null> {
  const data = await callStockDeskPosSync<Record<string, unknown>>('allow_token_relink', {
    p_token_id: tokenId,
    p_allow: allow,
  });
  return normalizeDevicesOverview(data);
}

export async function setStockDeskDeviceLink(
  deviceId: string,
  parentDeviceId: string | null,
  ropeLabel = '',
): Promise<StockDeskDevicesOverview | null> {
  const data = await callStockDeskPosSync<Record<string, unknown>>('set_device_link', {
    p_device_id: deviceId,
    p_parent_device_id: parentDeviceId || null,
    p_rope_label: ropeLabel.trim() || null,
  });
  return normalizeDevicesOverview(data);
}

export async function fetchStockDeskCloudSnapshot(): Promise<StockDeskCloudSnapshot | null> {
  const stored = getStoredMachineAuth();
  try {
    const r = await callStockDeskPosSync<Record<string, unknown>>('sync_pull', {
      p_token: stored?.token_used || null,
      p_fingerprint: stored?.device_fingerprint || getWebDeviceFingerprint(),
    });
    if (!r || typeof r !== 'object') return null;
    const dj = (r.data_json && typeof r.data_json === 'object' ? r.data_json : {}) as Record<string, unknown>;
    const products = Array.isArray(dj.stockdesk_products) ? (dj.stockdesk_products as StockDeskCloudSnapshot['products']) : [];
    const sales = Array.isArray(dj.stockdesk_sales) ? (dj.stockdesk_sales as StockDeskCloudSnapshot['sales']) : [];
    const kardex = Array.isArray(dj.stockdesk_kardex) ? (dj.stockdesk_kardex as StockDeskCloudSnapshot['kardex']) : [];
    return {
      empty: Boolean(r.empty),
      business_name: typeof r.business_name === 'string' ? r.business_name : '',
      updated_at: typeof r.updated_at === 'string' ? r.updated_at : null,
      products,
      sales,
      kardex,
    };
  } catch {
    return null;
  }
}
