// Edge Function de StockDesk (alojada exclusivamente en bfuywgwaabzigghhonyq · stockdesk-licencias).
// Opera 100% sobre la base de datos propia de StockDesk (pos_devices, pos_machine_tokens,
// pos_snapshots, pos_sync_logs, pos_accounts_cache, pos_staff_accounts).
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const STUDIO_URL = Deno.env.get('STUDIOLEXAIR_SUPABASE_URL') ?? 'https://ywrspyrplgwxkwdboaiz.supabase.co';
const STUDIO_PUB_KEY =
  Deno.env.get('STUDIOLEXAIR_PUBLISHABLE_KEY') ?? 'sb_publishable_wX4mqmMp8mb0C_mc0YwbJw_vprpzMXr';

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const ALLOWED_ORIGINS = new Set([
  'https://studiolexair.ddns.net',
  'https://studiolexair.pages.dev',
  'https://stockdesk-cuenta-lexair.vercel.app',
  'https://stockdesk-app-lexair.vercel.app',
]);
const PREVIEW_ORIGIN_RE = /^https:\/\/[a-z0-9-]+\.(studiolexair\.pages\.dev|vercel\.app)$/;
const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function isAllowedOrigin(origin: string | null): origin is string {
  return Boolean(
    origin &&
      (ALLOWED_ORIGINS.has(origin) || PREVIEW_ORIGIN_RE.test(origin) || LOCAL_ORIGIN_RE.test(origin)),
  );
}

function corsHeaders(origin: string | null): Record<string, string> {
  const allow = isAllowedOrigin(origin) ? origin : 'https://studiolexair.ddns.net';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info, x-stockdesk-container',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...corsHeaders(origin),
    },
  });
}

function randomHexSegment(bytes = 2): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function deriveBusinessCode(ownerUid: string): string {
  return `SD-${ownerUid.replace(/[^a-fA-F0-9]/g, '').slice(0, 6).toUpperCase() || '000001'}`;
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(Math.floor(hex.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyStaffPassword(password: string, stored: string): Promise<boolean> {
  if (!stored || typeof stored !== 'string') return false;
  if (stored.startsWith('pbkdf2-sha256$')) {
    const parts = stored.split('$');
    if (parts.length !== 4) return false;
    const iterations = parseInt(parts[1], 10);
    if (!Number.isInteger(iterations) || iterations < 1 || iterations > 1_000_000) return false;
    const saltBytes = fromHex(parts[2]);
    const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations },
      baseKey,
      256,
    );
    return constantTimeEqual(toHex(bits), parts[3]);
  }
  if (stored.startsWith('sha256:')) {
    const hex = await sha256Hex(password);
    return constantTimeEqual(stored, `sha256:${hex}`);
  }
  return constantTimeEqual(stored, password);
}

function b64UrlEncode(input: Uint8Array): string {
  let s = '';
  for (let i = 0; i < input.length; i++) s += String.fromCharCode(input[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function b64UrlDecode(b64: string): Uint8Array {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm + '==='.slice((norm.length + 3) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function getStaffHmacKey(): Promise<CryptoKey> {
  const material = new TextEncoder().encode(`stockdesk-staff-session-v1:${SERVICE_KEY}`);
  return crypto.subtle.importKey('raw', material, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

interface StaffTokenPayload {
  v: 1;
  owner_user_id: string;
  username: string;
  full_name: string;
  role_name: string;
  device_fingerprint: string;
  exp: number;
}

async function signStaffSessionToken(payload: StaffTokenPayload): Promise<string> {
  const body = b64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await getStaffHmacKey();
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  return `SDS1.${body}.${b64UrlEncode(new Uint8Array(sig))}`;
}

async function verifyStaffSessionToken(tokenRaw: unknown, fpRaw: unknown): Promise<StaffTokenPayload | null> {
  const token = String(tokenRaw ?? '').trim();
  const fp = String(fpRaw ?? '').trim();
  if (!token.startsWith('SDS1.') || !fp) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const body = parts[1];
  const sigBytes = b64UrlDecode(parts[2]);
  const key = await getStaffHmacKey();
  const valid = await crypto.subtle.verify('HMAC', key, sigBytes, new TextEncoder().encode(body));
  if (!valid) return null;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(b64UrlDecode(body))) as StaffTokenPayload;
    if (parsed.v !== 1 || !parsed.owner_user_id || !parsed.username) return null;
    if (parsed.device_fingerprint !== fp) return null;
    if (!parsed.exp || parsed.exp <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface ResolvedActor {
  allowed: boolean;
  reason: string;
  user_id: string | null;
  owner_user_id: string | null;
  role_scope: 'owner' | 'machine';
  email: string;
  business_name: string;
  business_code?: string;
  plan_slug: string;
  stockdesk_plan: string;
  max_devices: number;
  active_devices: number;
  is_admin: boolean;
  is_trial: boolean;
  expires_at: string | null;
  days_remaining: number | null;
  device_id?: string | null;
  device_name?: string | null;
  token_used?: string | null;
  staff_user?: {
    id: string;
    name: string;
    username: string;
    role: string;
    permissions: string[];
  } | null;
}

async function verifyStudioUserAccess(jwt: string): Promise<Record<string, unknown> | null> {
  if (!jwt || !jwt.includes('.') || jwt.startsWith('sb_publishable_')) return null;
  const res = await fetch(`${STUDIO_URL}/rest/v1/rpc/stockdesk_access_status`, {
    method: 'POST',
    headers: {
      apikey: STUDIO_PUB_KEY,
      Authorization: `Bearer ${jwt}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (res && res.ok) {
    const data = await res.json().catch(() => null);
    if (data && typeof data === 'object') return data as Record<string, unknown>;
  }

  const uRes = await fetch(`${STUDIO_URL}/auth/v1/user`, {
    headers: {
      apikey: STUDIO_PUB_KEY,
      Authorization: `Bearer ${jwt}`,
    },
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (!uRes || !uRes.ok) return null;
  const uData = (await uRes.json().catch(() => null)) as { id?: string; email?: string } | null;
  if (!uData?.id) return null;

  const pRes = await fetch(`${STUDIO_URL}/rest/v1/profiles?select=role,full_name&id=eq.${encodeURIComponent(uData.id)}`, {
    headers: {
      apikey: STUDIO_PUB_KEY,
      Authorization: `Bearer ${jwt}`,
    },
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  const pRows = pRes && pRes.ok ? ((await pRes.json().catch(() => [])) as Array<{ role?: string; full_name?: string }>) : [];
  if (pRows[0]?.role === 'ADMIN') {
    return {
      allowed: true,
      is_admin: true,
      is_trial: false,
      reason: 'admin',
      role_scope: 'admin',
      user_id: uData.id,
      owner_user_id: uData.id,
      email: uData.email ?? '',
      business_name: 'Studio Lexair Admin',
      plan_slug: 'sistema',
      stockdesk_plan: 'negocio',
      max_devices: 999,
      expires_at: null,
      days_remaining: null,
    };
  }
  return null;
}

async function countActiveDevices(ownerUid: string): Promise<number> {
  const { count } = await admin
    .from('pos_devices')
    .select('id', { count: 'exact', head: true })
    .eq('owner_user_id', ownerUid)
    .eq('active', true);
  return Number(count ?? 0);
}

async function ensureBusinessCode(ownerUid: string, existingCode?: string | null): Promise<string> {
  if (existingCode && existingCode.trim()) return existingCode.trim().toUpperCase();
  const code = deriveBusinessCode(ownerUid);
  await admin
    .from('pos_accounts_cache')
    .update({ business_code: code })
    .eq('owner_user_id', ownerUid)
    .is('business_code', null);
  return code;
}

async function syncStaffAccountsFromSnapshot(ownerUid: string, dataJson: Record<string, unknown>): Promise<void> {
  const rawUsers = Array.isArray(dataJson.stockdesk_users) ? (dataJson.stockdesk_users as Array<Record<string, unknown>>) : null;
  if (!rawUsers) return;
  const rawRoles = Array.isArray(dataJson.stockdesk_roles) ? (dataJson.stockdesk_roles as Array<Record<string, unknown>>) : [];
  const rolePermsMap = new Map<string, string[]>();
  for (const r of rawRoles) {
    const rName = String(r.name ?? '').trim();
    if (!rName) continue;
    rolePermsMap.set(rName, Array.isArray(r.permissions) ? r.permissions.map((x) => String(x)) : []);
  }
  const nowIso = new Date().toISOString();
  for (const u of rawUsers) {
    const username = String(u.username ?? '').trim();
    if (!username) continue;
    const roleName = String(u.role ?? 'Cajero').trim() || 'Cajero';
    const perms = rolePermsMap.get(roleName) ?? [];
    const passHash = typeof u.password === 'string' ? u.password : '';
    const status = u.status === 'inactive' ? 'inactive' : 'active';
    const fullName = String(u.name ?? username).trim().slice(0, 120) || username;
    const staffId = String(u.id ?? '');

    const { data: existing } = await admin
      .from('pos_staff_accounts')
      .select('id, password_hash')
      .eq('owner_user_id', ownerUid)
      .ilike('username', username)
      .maybeSingle();

    if (existing) {
      await admin
        .from('pos_staff_accounts')
        .update({
          staff_id: staffId,
          full_name: fullName,
          role_name: roleName,
          password_hash: passHash || existing.password_hash,
          status,
          permissions_json: perms,
          updated_at: nowIso,
        })
        .eq('id', existing.id);
    } else {
      await admin.from('pos_staff_accounts').insert({
        owner_user_id: ownerUid,
        staff_id: staffId,
        username,
        full_name: fullName,
        role_name: roleName,
        password_hash: passHash,
        status,
        permissions_json: perms,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }
  }
}

async function resolveFromStaffSession(staffTokRaw: unknown, fpRaw: unknown): Promise<ResolvedActor | null> {
  const verified = await verifyStaffSessionToken(staffTokRaw, fpRaw);
  if (!verified) return null;

  const { data: dev } = await admin
    .from('pos_devices')
    .select('*')
    .eq('owner_user_id', verified.owner_user_id)
    .eq('device_fingerprint', verified.device_fingerprint)
    .maybeSingle();

  if (!dev || !dev.active) {
    return {
      allowed: false,
      reason: 'device_revoked',
      user_id: null,
      owner_user_id: verified.owner_user_id,
      role_scope: 'machine',
      email: '',
      business_name: '',
      plan_slug: '',
      stockdesk_plan: 'esencial',
      max_devices: 2,
      active_devices: 0,
      is_admin: false,
      is_trial: false,
      expires_at: null,
      days_remaining: null,
    };
  }

  const [{ data: acct }, { data: staff }] = await Promise.all([
    admin.from('pos_accounts_cache').select('*').eq('owner_user_id', verified.owner_user_id).maybeSingle(),
    admin
      .from('pos_staff_accounts')
      .select('*')
      .eq('owner_user_id', verified.owner_user_id)
      .ilike('username', verified.username)
      .maybeSingle(),
  ]);

  if (!staff || staff.status !== 'active') {
    return {
      allowed: false,
      reason: 'staff_inactive',
      user_id: null,
      owner_user_id: verified.owner_user_id,
      role_scope: 'machine',
      email: acct?.email || '',
      business_name: acct?.business_name || '',
      plan_slug: acct?.plan_slug || 'sistema',
      stockdesk_plan: acct?.stockdesk_plan || 'esencial',
      max_devices: Number(acct?.max_devices || 2),
      active_devices: await countActiveDevices(verified.owner_user_id),
      is_admin: false,
      is_trial: Boolean(acct?.is_trial),
      expires_at: acct?.expires_at || null,
      days_remaining: null,
    };
  }

  if (acct && !acct.is_admin && acct.expires_at && new Date(acct.expires_at).getTime() <= Date.now()) {
    return {
      allowed: false,
      reason: 'owner_expired',
      user_id: verified.owner_user_id,
      owner_user_id: verified.owner_user_id,
      role_scope: 'machine',
      email: acct.email || '',
      business_name: acct.business_name || '',
      plan_slug: acct.plan_slug || 'sistema',
      stockdesk_plan: acct.stockdesk_plan || 'esencial',
      max_devices: Number(acct.max_devices || 2),
      active_devices: await countActiveDevices(verified.owner_user_id),
      is_admin: false,
      is_trial: Boolean(acct.is_trial),
      expires_at: acct.expires_at,
      days_remaining: 0,
    };
  }

  await admin.from('pos_devices').update({ last_seen_at: new Date().toISOString() }).eq('id', dev.id);
  const activeCount = await countActiveDevices(verified.owner_user_id);
  const exp = acct?.expires_at ? String(acct.expires_at) : null;
  const daysRemaining = exp ? Math.max(0, Math.ceil((new Date(exp).getTime() - Date.now()) / 86_400_000)) : null;
  const bizCode = await ensureBusinessCode(verified.owner_user_id, acct?.business_code);

  return {
    allowed: true,
    reason: 'staff_login',
    user_id: dev.id,
    owner_user_id: verified.owner_user_id,
    role_scope: 'machine',
    email: acct?.email || '',
    business_name: acct?.business_name || 'Mi Negocio',
    business_code: bizCode,
    plan_slug: acct?.plan_slug || 'sistema',
    stockdesk_plan: acct?.stockdesk_plan || 'esencial',
    max_devices: Number(acct?.max_devices || 2),
    active_devices: activeCount,
    is_admin: false,
    is_trial: Boolean(acct?.is_trial),
    expires_at: exp,
    days_remaining: daysRemaining,
    device_id: dev.id,
    device_name: dev.device_name,
    staff_user: {
      id: staff.staff_id || staff.id,
      name: staff.full_name,
      username: staff.username,
      role: staff.role_name,
      permissions: Array.isArray(staff.permissions_json) ? (staff.permissions_json as string[]) : [],
    },
  };
}

async function resolveFromMachineToken(tokenRaw: unknown, fpRaw: unknown): Promise<ResolvedActor | null> {
  const code = String(tokenRaw ?? '').trim().toUpperCase();
  const fp = String(fpRaw ?? '').trim().slice(0, 128);
  if (!code || !fp) return null;

  const { data: dev } = await admin
    .from('pos_devices')
    .select('*')
    .eq('token_used', code)
    .eq('device_fingerprint', fp)
    .maybeSingle();

  if (!dev) {
    const { data: tok } = await admin
      .from('pos_machine_tokens')
      .select('status')
      .eq('token_code', code)
      .maybeSingle();
    if (tok?.status === 'revoked') {
      return {
        allowed: false,
        reason: 'device_revoked',
        user_id: null,
        owner_user_id: null,
        role_scope: 'machine',
        email: '',
        business_name: '',
        plan_slug: '',
        stockdesk_plan: 'esencial',
        max_devices: 2,
        active_devices: 0,
        is_admin: false,
        is_trial: false,
        expires_at: null,
        days_remaining: null,
      };
    }
    return {
      allowed: false,
      reason: 'machine_not_found',
      user_id: null,
      owner_user_id: null,
      role_scope: 'machine',
      email: '',
      business_name: '',
      plan_slug: '',
      stockdesk_plan: 'esencial',
      max_devices: 2,
      active_devices: 0,
      is_admin: false,
      is_trial: false,
      expires_at: null,
      days_remaining: null,
    };
  }

  if (!dev.active) {
    return {
      allowed: false,
      reason: 'device_revoked',
      user_id: null,
      owner_user_id: dev.owner_user_id,
      role_scope: 'machine',
      email: '',
      business_name: '',
      plan_slug: '',
      stockdesk_plan: 'esencial',
      max_devices: 2,
      active_devices: 0,
      is_admin: false,
      is_trial: false,
      expires_at: null,
      days_remaining: null,
    };
  }

  const { data: acct } = await admin
    .from('pos_accounts_cache')
    .select('*')
    .eq('owner_user_id', dev.owner_user_id)
    .maybeSingle();

  if (acct && !acct.is_admin && acct.expires_at && new Date(acct.expires_at).getTime() <= Date.now()) {
    return {
      allowed: false,
      reason: 'owner_expired',
      user_id: dev.owner_user_id,
      owner_user_id: dev.owner_user_id,
      role_scope: 'machine',
      email: acct.email || '',
      business_name: acct.business_name || '',
      plan_slug: acct.plan_slug || 'sistema',
      stockdesk_plan: acct.stockdesk_plan || 'esencial',
      max_devices: Number(acct.max_devices || 2),
      active_devices: await countActiveDevices(dev.owner_user_id),
      is_admin: false,
      is_trial: Boolean(acct.is_trial),
      expires_at: acct.expires_at,
      days_remaining: 0,
    };
  }

  await admin.from('pos_devices').update({ last_seen_at: new Date().toISOString() }).eq('id', dev.id);

  const activeCount = await countActiveDevices(dev.owner_user_id);
  const exp = acct?.expires_at ? String(acct.expires_at) : null;
  const daysRemaining = exp ? Math.max(0, Math.ceil((new Date(exp).getTime() - Date.now()) / 86_400_000)) : null;
  const bizCode = await ensureBusinessCode(dev.owner_user_id, acct?.business_code);

  return {
    allowed: true,
    reason: 'machine_token',
    user_id: dev.owner_user_id,
    owner_user_id: dev.owner_user_id,
    role_scope: 'machine',
    email: acct?.email || '',
    business_name: acct?.business_name || 'Mi Negocio',
    business_code: bizCode,
    plan_slug: acct?.plan_slug || 'sistema',
    stockdesk_plan: acct?.stockdesk_plan || 'esencial',
    max_devices: Number(acct?.max_devices || 2),
    active_devices: activeCount,
    is_admin: false,
    is_trial: Boolean(acct?.is_trial),
    expires_at: exp,
    days_remaining: daysRemaining,
    device_id: dev.id,
    device_name: dev.device_name,
    token_used: code,
  };
}

async function resolveActor(req: Request, body: Record<string, unknown>): Promise<ResolvedActor> {
  const auth = req.headers.get('authorization') ?? '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';

  if (jwt && jwt.includes('.') && !jwt.startsWith('sb_publishable_')) {
    const st = await verifyStudioUserAccess(jwt);
    if (st && st.allowed === true && typeof st.user_id === 'string') {
      const ownerUid = String(st.owner_user_id || st.user_id);
      const isAdmin = Boolean(st.is_admin);
      const maxDev = isAdmin ? Math.max(Number(st.max_devices ?? 999), 999) : Math.max(Number(st.max_devices ?? 2), 2);
      const plan = isAdmin ? 'negocio' : String(st.stockdesk_plan || 'esencial');
      const bizName = String(st.business_name || (isAdmin ? 'Studio Lexair Admin' : 'Mi Negocio'));
      const bizCode = deriveBusinessCode(ownerUid);

      const { data: existingAcct } = await admin
        .from('pos_accounts_cache')
        .select('business_code')
        .eq('owner_user_id', ownerUid)
        .maybeSingle();
      const finalCode = existingAcct?.business_code || bizCode;

      await admin.from('pos_accounts_cache').upsert({
        owner_user_id: ownerUid,
        email: String(st.email || ''),
        business_name: bizName,
        business_code: finalCode,
        plan_slug: String(st.plan_slug || 'sistema'),
        stockdesk_plan: plan,
        max_devices: maxDev,
        is_admin: isAdmin,
        is_trial: isAdmin ? false : Boolean(st.is_trial),
        expires_at: isAdmin ? null : typeof st.expires_at === 'string' ? st.expires_at : null,
        updated_at: new Date().toISOString(),
      });

      const activeCount = await countActiveDevices(ownerUid);
      return {
        allowed: true,
        reason: isAdmin ? 'admin' : String(st.reason || 'collaborator'),
        user_id: String(st.user_id),
        owner_user_id: ownerUid,
        role_scope: isAdmin ? 'owner' : st.role_scope === 'machine' ? 'machine' : 'owner',
        email: String(st.email || ''),
        business_name: bizName,
        business_code: finalCode,
        plan_slug: String(st.plan_slug || 'sistema'),
        stockdesk_plan: plan,
        max_devices: maxDev,
        active_devices: activeCount,
        is_admin: isAdmin,
        is_trial: isAdmin ? false : Boolean(st.is_trial),
        expires_at: isAdmin ? null : typeof st.expires_at === 'string' ? st.expires_at : null,
        days_remaining: isAdmin ? null : typeof st.days_remaining === 'number' ? st.days_remaining : null,
        device_name: typeof st.device_name === 'string' ? st.device_name : 'Máquina Madre',
      };
    }

    if (body.p_token && body.p_fingerprint) {
      const m = await resolveFromMachineToken(body.p_token, body.p_fingerprint);
      if (m) return m;
    }

    if (body.p_staff_token && body.p_fingerprint) {
      const s = await resolveFromStaffSession(body.p_staff_token, body.p_fingerprint);
      if (s) return s;
    }

    if (st) {
      return {
        allowed: false,
        reason: String(st.reason || 'not_collaborator'),
        user_id: typeof st.user_id === 'string' ? st.user_id : null,
        owner_user_id: null,
        role_scope: 'owner',
        email: String(st.email || ''),
        business_name: String(st.business_name || ''),
        plan_slug: String(st.plan_slug || ''),
        stockdesk_plan: String(st.stockdesk_plan || 'esencial'),
        max_devices: Number(st.max_devices ?? 2),
        active_devices: 0,
        is_admin: false,
        is_trial: Boolean(st.is_trial),
        expires_at: typeof st.expires_at === 'string' ? st.expires_at : null,
        days_remaining: typeof st.days_remaining === 'number' ? st.days_remaining : null,
      };
    }
  }

  if (body.p_token && body.p_fingerprint) {
    const m = await resolveFromMachineToken(body.p_token, body.p_fingerprint);
    if (m) return m;
  }

  if (body.p_staff_token && body.p_fingerprint) {
    const s = await resolveFromStaffSession(body.p_staff_token, body.p_fingerprint);
    if (s) return s;
  }

  return {
    allowed: false,
    reason: 'unauthenticated',
    user_id: null,
    owner_user_id: null,
    role_scope: 'owner',
    email: '',
    business_name: '',
    plan_slug: '',
    stockdesk_plan: 'esencial',
    max_devices: 2,
    active_devices: 0,
    is_admin: false,
    is_trial: false,
    expires_at: null,
    days_remaining: null,
  };
}

async function buildOverview(actor: ResolvedActor) {
  if (!actor.owner_user_id) return { allowed: false, reason: actor.reason };
  const [{ data: devices }, { data: tokens }, { data: staff }] = await Promise.all([
    admin
      .from('pos_devices')
      .select('*')
      .eq('owner_user_id', actor.owner_user_id)
      .order('created_at', { ascending: true }),
    admin
      .from('pos_machine_tokens')
      .select('*')
      .eq('owner_user_id', actor.owner_user_id)
      .order('created_at', { ascending: false }),
    admin
      .from('pos_staff_accounts')
      .select('id, staff_id, username, full_name, role_name, status, updated_at')
      .eq('owner_user_id', actor.owner_user_id)
      .order('username', { ascending: true }),
  ]);

  const activeCount = (devices ?? []).filter((d) => d.active !== false).length;
  return {
    allowed: actor.allowed,
    reason: actor.reason,
    owner_user_id: actor.owner_user_id,
    business_name: actor.business_name,
    business_code: actor.business_code || deriveBusinessCode(actor.owner_user_id),
    stockdesk_plan: actor.stockdesk_plan,
    max_devices: actor.max_devices,
    active_devices: activeCount,
    role_scope: actor.role_scope,
    expires_at: actor.expires_at,
    devices: devices ?? [],
    tokens: tokens ?? [],
    staff_accounts: staff ?? [],
  };
}

async function logPosAction(ownerUid: string, scope: string, deviceName: string, action: string, detail: Record<string, unknown> = {}) {
  await admin.from('pos_sync_logs').insert({
    owner_user_id: ownerUid,
    actor_scope: scope,
    device_name: deviceName || 'Equipo',
    action,
    detail,
  });
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405, origin);

  let body: Record<string, unknown> = {};
  try {
    const txt = await req.text();
    if (txt) body = JSON.parse(txt) as Record<string, unknown>;
  } catch {
    return json({ error: 'JSON inválido' }, 400, origin);
  }

  const action = String(body.action || 'access_status').trim();

  try {
    if (action === 'staff_login') {
      const bizIdent = String(body.p_business_identifier ?? '').trim();
      const username = String(body.p_username ?? '').trim();
      const password = String(body.p_password ?? '');
      const fp = String(body.p_fingerprint ?? '').trim().slice(0, 128);
      const devName = String(body.p_name ?? '').trim().slice(0, 80) || `Caja · @${username || 'equipo'}`;
      const platform = String(body.p_platform ?? 'web').trim().slice(0, 24) || 'web';

      if (!bizIdent || !username || !password || !fp) {
        return json({ error: 'Completa el correo o código del negocio, usuario y contraseña.' }, 400, origin);
      }

      const upperBiz = bizIdent.toUpperCase();
      let { data: acct } = await admin
        .from('pos_accounts_cache')
        .select('*')
        .eq('business_code', upperBiz)
        .maybeSingle();

      if (!acct) {
        const byEmail = await admin
          .from('pos_accounts_cache')
          .select('*')
          .ilike('email', bizIdent.toLowerCase())
          .maybeSingle();
        acct = byEmail.data;
      }

      if (!acct) {
        return json({ error: 'No se encontró ningún negocio activo con ese correo o código.' }, 404, origin);
      }
      if (!acct.is_admin && acct.expires_at && new Date(acct.expires_at).getTime() <= Date.now()) {
        return json({ error: 'El plan del titular venció.' }, 403, origin);
      }

      let { data: staff } = await admin
        .from('pos_staff_accounts')
        .select('*')
        .eq('owner_user_id', acct.owner_user_id)
        .ilike('username', username)
        .maybeSingle();

      if (!staff) {
        const { data: snap } = await admin
          .from('pos_snapshots')
          .select('data_json')
          .eq('user_id', acct.owner_user_id)
          .maybeSingle();
        if (snap?.data_json && typeof snap.data_json === 'object') {
          await syncStaffAccountsFromSnapshot(acct.owner_user_id, snap.data_json as Record<string, unknown>);
          const retry = await admin
            .from('pos_staff_accounts')
            .select('*')
            .eq('owner_user_id', acct.owner_user_id)
            .ilike('username', username)
            .maybeSingle();
          staff = retry.data;
        }
      }

      if (!staff) {
        return json({ error: 'Usuario o contraseña incorrectos para este negocio.' }, 401, origin);
      }
      if (staff.status !== 'active') {
        return json({ error: 'Este usuario está desactivado en la Máquina Madre.' }, 403, origin);
      }

      const validPass = await verifyStaffPassword(password, staff.password_hash);
      if (!validPass) {
        return json({ error: 'Usuario o contraseña incorrectos para este negocio.' }, 401, origin);
      }

      const { data: existingDev } = await admin
        .from('pos_devices')
        .select('*')
        .eq('owner_user_id', acct.owner_user_id)
        .eq('device_fingerprint', fp)
        .maybeSingle();

      const maxDev = Number(acct.max_devices ?? 2);
      const activeCount = await countActiveDevices(acct.owner_user_id);
      if (!existingDev && activeCount >= maxDev) {
        return json({ error: `Límite de equipos alcanzado (${activeCount}/${maxDev}). Libera un equipo en la Madre.` }, 409, origin);
      }

      const nowIso = new Date().toISOString();
      const { data: upsertedDev, error: devErr } = await admin
        .from('pos_devices')
        .upsert(
          {
            owner_user_id: acct.owner_user_id,
            device_fingerprint: fp,
            device_name: existingDev?.device_name || devName,
            platform,
            rope_label: existingDev?.rope_label || `Usuario: @${staff.username}`,
            active: true,
            last_seen_at: nowIso,
          },
          { onConflict: 'owner_user_id,device_fingerprint' },
        )
        .select('*')
        .single();

      if (devErr || !upsertedDev) {
        return json({ error: devErr?.message || 'No se pudo vincular el equipo.' }, 500, origin);
      }

      const expMs = acct.expires_at
        ? Math.min(Date.now() + 7 * 86_400_000, new Date(acct.expires_at).getTime())
        : Date.now() + 7 * 86_400_000;
      const staffToken = await signStaffSessionToken({
        v: 1,
        owner_user_id: acct.owner_user_id,
        username: staff.username,
        full_name: staff.full_name,
        role_name: staff.role_name,
        device_fingerprint: fp,
        exp: expMs,
      });

      await logPosAction(acct.owner_user_id, 'machine', upsertedDev.device_name, 'staff_login', {
        username: staff.username,
        role: staff.role_name,
        platform,
      });

      const resolved = await resolveFromStaffSession(staffToken, fp);
      return json({ ok: true, staff_token: staffToken, ...(resolved ?? {}) }, 200, origin);
    }

    if (action === 'activate_token') {
      const cleanToken = String(body.p_token ?? '').trim().toUpperCase();
      const fp = String(body.p_fingerprint ?? '').trim().slice(0, 128);
      const devName = String(body.p_name ?? '').trim().slice(0, 80) || 'Caja Web';
      const platform = String(body.p_platform ?? 'web').trim().slice(0, 24) || 'web';

      if (!cleanToken.startsWith('SDK-') || !fp) {
        return json({ error: 'Token SDK y huella de dispositivo son obligatorios.' }, 400, origin);
      }

      const { data: tok, error: tokErr } = await admin
        .from('pos_machine_tokens')
        .select('*')
        .eq('token_code', cleanToken)
        .maybeSingle();

      if (tokErr || !tok) {
        return json({ error: 'Token SDK inválido o no existe.' }, 404, origin);
      }
      if (tok.status === 'revoked') {
        return json({ error: 'Este Token SDK fue revocado.' }, 403, origin);
      }
      if (new Date(tok.expires_at).getTime() <= Date.now()) {
        return json({ error: 'Este Token SDK ya expiró.' }, 403, origin);
      }

      const { data: acct } = await admin
        .from('pos_accounts_cache')
        .select('*')
        .eq('owner_user_id', tok.owner_user_id)
        .maybeSingle();

      if (acct && !acct.is_admin && acct.expires_at && new Date(acct.expires_at).getTime() <= Date.now()) {
        return json({ error: 'El plan o periodo del titular venció.' }, 403, origin);
      }

      const nowIso = new Date().toISOString();

      // Token ya activado: solo permite re-sincronizar / re-entrar en su equipo original (o si Madre autorizó re-enlace de recuperación).
      // Nunca puede crear una segunda caja o duplicar entidades.
      if (tok.status === 'activated') {
        const { data: boundDev } = tok.activated_device_id
          ? await admin.from('pos_devices').select('*').eq('id', tok.activated_device_id).maybeSingle()
          : { data: null };

        const isSameDevice =
          (tok.bound_device_fingerprint && tok.bound_device_fingerprint === fp) ||
          (boundDev && boundDev.device_fingerprint === fp);

        if (isSameDevice && boundDev) {
          if (!boundDev.active) {
            return json({ error: 'Esta caja fue revocada por la Máquina Madre.' }, 403, origin);
          }
          await admin
            .from('pos_devices')
            .update({
              last_seen_at: nowIso,
              platform,
              ...(devName && devName !== 'Caja Web' ? { device_name: devName } : {}),
            })
            .eq('id', boundDev.id);

          if (!tok.bound_device_fingerprint) {
            await admin
              .from('pos_machine_tokens')
              .update({ bound_device_fingerprint: fp, relink_allowed: false })
              .eq('id', tok.id);
          }

          await logPosAction(tok.owner_user_id, 'machine', boundDev.device_name || devName, 'token_resync', {
            platform,
            token_id: tok.id,
          });
          const resolved = await resolveFromMachineToken(cleanToken, fp);
          return json({ ok: true, resynced: true, ...(resolved ?? {}) }, 200, origin);
        }

        if (tok.relink_allowed === true && boundDev) {
          await admin
            .from('pos_devices')
            .update({
              device_fingerprint: fp,
              device_name: devName || boundDev.device_name,
              platform,
              token_used: cleanToken,
              active: true,
              last_seen_at: nowIso,
            })
            .eq('id', boundDev.id);

          await admin
            .from('pos_machine_tokens')
            .update({
              bound_device_fingerprint: fp,
              relink_allowed: false,
            })
            .eq('id', tok.id);

          await logPosAction(tok.owner_user_id, 'machine', devName || boundDev.device_name, 'token_relink', {
            platform,
            token_id: tok.id,
          });
          const resolved = await resolveFromMachineToken(cleanToken, fp);
          return json({ ok: true, resynced: true, relinked: true, ...(resolved ?? {}) }, 200, origin);
        }

        const boundName = boundDev?.device_name || tok.machine_label || 'caja vinculada';
        return json(
          {
            error: `Este Token SDK ya está activado en "${boundName}". Un token no puede crear otra caja: solo permite re-sincronizar su dispositivo original o autorizar re-enlace desde la Máquina Madre.`,
          },
          409,
          origin,
        );
      }

      // Primera activación del token (status === 'pending')
      const { data: existingDev } = await admin
        .from('pos_devices')
        .select('*')
        .eq('owner_user_id', tok.owner_user_id)
        .eq('device_fingerprint', fp)
        .maybeSingle();

      const maxDev = Number(acct?.max_devices ?? 2);
      const activeCount = await countActiveDevices(tok.owner_user_id);
      if (!existingDev && activeCount >= maxDev) {
        return json({ error: `Límite de equipos alcanzado (${activeCount}/${maxDev}). Revoca una caja o mejora tu plan.` }, 409, origin);
      }

      const { data: upsertedDev, error: devErr } = await admin
        .from('pos_devices')
        .upsert(
          {
            owner_user_id: tok.owner_user_id,
            device_fingerprint: fp,
            device_name: devName,
            platform,
            token_used: cleanToken,
            active: true,
            last_seen_at: nowIso,
          },
          { onConflict: 'owner_user_id,device_fingerprint' },
        )
        .select('*')
        .single();

      if (devErr || !upsertedDev) {
        return json({ error: devErr?.message || 'No se pudo registrar el equipo.' }, 500, origin);
      }

      await admin
        .from('pos_machine_tokens')
        .update({
          status: 'activated',
          activated_device_id: upsertedDev.id,
          bound_device_fingerprint: fp,
          relink_allowed: false,
          activated_at: tok.activated_at || nowIso,
        })
        .eq('id', tok.id);

      await logPosAction(tok.owner_user_id, 'machine', devName, 'token_activate', { platform, token_id: tok.id });

      const resolved = await resolveFromMachineToken(cleanToken, fp);
      return json({ ok: true, resynced: false, ...(resolved ?? {}) }, 200, origin);
    }

    if (action === 'machine_status') {
      if (body.p_staff_token && body.p_fingerprint) {
        const s = await resolveFromStaffSession(body.p_staff_token, body.p_fingerprint);
        if (s) return json(s, 200, origin);
      }
      const m = await resolveFromMachineToken(body.p_token, body.p_fingerprint);
      if (!m) return json({ allowed: false, reason: 'unauthenticated' }, 200, origin);
      return json(m, 200, origin);
    }

    const actor = await resolveActor(req, body);

    if (action === 'access_status') {
      return json(actor, 200, origin);
    }

    if (!actor.allowed || !actor.owner_user_id) {
      return json({ error: 'Sesión o máquina sin autorización activa en StockDesk.', reason: actor.reason }, 401, origin);
    }

    if (action === 'register_device') {
      const fp = String(body.p_fingerprint ?? '').trim().slice(0, 128);
      if (!fp) return json({ error: 'Falta device_fingerprint' }, 400, origin);
      const devName = String(body.p_name ?? '').trim().slice(0, 80) || 'Máquina Madre';
      const platform = String(body.p_platform ?? 'web').trim().slice(0, 24) || 'web';

      const { data: existing } = await admin
        .from('pos_devices')
        .select('id, active')
        .eq('owner_user_id', actor.owner_user_id)
        .eq('device_fingerprint', fp)
        .maybeSingle();

      if (!existing && actor.active_devices >= actor.max_devices) {
        return json({ error: `Cuota máxima de equipos alcanzada (${actor.active_devices}/${actor.max_devices}).` }, 409, origin);
      }

      const { data: dev, error } = await admin
        .from('pos_devices')
        .upsert(
          {
            owner_user_id: actor.owner_user_id,
            operator_user_id: actor.role_scope === 'owner' ? actor.user_id : null,
            device_fingerprint: fp,
            device_name: devName,
            platform,
            active: true,
            last_seen_at: new Date().toISOString(),
          },
          { onConflict: 'owner_user_id,device_fingerprint' },
        )
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 500, origin);
      return json({ ok: true, device: dev }, 200, origin);
    }

    if (action === 'devices_overview') {
      if (actor.role_scope !== 'owner') return json({ error: 'Solo la Máquina Madre puede administrar equipos.' }, 403, origin);
      return json(await buildOverview(actor), 200, origin);
    }

    if (action === 'allow_token_relink') {
      if (actor.role_scope !== 'owner') return json({ error: 'Solo la Máquina Madre puede autorizar re-enlace.' }, 403, origin);
      const tokId = String(body.p_token_id ?? '').trim();
      const allow = body.p_allow !== false;
      const { error } = await admin
        .from('pos_machine_tokens')
        .update({ relink_allowed: allow })
        .eq('id', tokId)
        .eq('owner_user_id', actor.owner_user_id)
        .eq('status', 'activated');
      if (error) return json({ error: error.message }, 500, origin);
      await logPosAction(actor.owner_user_id, 'owner', 'Token', 'allow_relink', { token_id: tokId, allow });
      return json(await buildOverview(actor), 200, origin);
    }

    if (action === 'issue_token') {
      if (actor.role_scope !== 'owner') return json({ error: 'Solo la Máquina Madre puede emitir Tokens SDK.' }, 403, origin);
      const { data: pendingToks } = await admin
        .from('pos_machine_tokens')
        .select('id')
        .eq('owner_user_id', actor.owner_user_id)
        .eq('status', 'pending')
        .gt('expires_at', new Date().toISOString());

      const totalUsedAndPending = actor.active_devices + (pendingToks?.length ?? 0);
      if (totalUsedAndPending >= actor.max_devices) {
        return json(
          { error: `Límite de ${actor.max_devices} equipos cubierto (${actor.active_devices} activos + ${pendingToks?.length ?? 0} tokens pendientes).` },
          409,
          origin,
        );
      }

      const label = String(body.p_label ?? '').trim().slice(0, 60) || 'Equipo adicional';
      const platformHint = String(body.p_platform ?? 'any').trim().slice(0, 20) || 'any';
      const tokenCode = `SDK-${randomHexSegment(2)}-${randomHexSegment(2)}-${randomHexSegment(2)}`;
      const digest = await sha256Hex(`${actor.owner_user_id}:${tokenCode}:${label}`);
      const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();

      const { data: tok, error } = await admin
        .from('pos_machine_tokens')
        .insert({
          owner_user_id: actor.owner_user_id,
          token_code: tokenCode,
          machine_label: label,
          platform_hint: platformHint,
          signature_digest: digest,
          status: 'pending',
          relink_allowed: false,
          expires_at: expiresAt,
        })
        .select('*')
        .single();

      if (error || !tok) return json({ error: error?.message || 'No se pudo emitir el token.' }, 500, origin);
      await logPosAction(actor.owner_user_id, 'owner', label, 'token_issue', { platform_hint: platformHint });
      return json({ token: tok, overview: await buildOverview(actor) }, 200, origin);
    }

    if (action === 'revoke_device') {
      if (actor.role_scope !== 'owner') return json({ error: 'Solo la Máquina Madre puede revocar equipos.' }, 403, origin);
      const devId = String(body.p_device_id ?? '').trim();
      const { data: dev } = await admin
        .from('pos_devices')
        .update({ active: false })
        .eq('id', devId)
        .eq('owner_user_id', actor.owner_user_id)
        .select('*')
        .maybeSingle();

      if (dev?.token_used) {
        await admin
          .from('pos_machine_tokens')
          .update({ status: 'revoked', relink_allowed: false })
          .eq('owner_user_id', actor.owner_user_id)
          .eq('token_code', dev.token_used);
      }
      await logPosAction(actor.owner_user_id, 'owner', dev?.device_name || devId, 'revoke', { kind: 'device' });
      return json(await buildOverview(actor), 200, origin);
    }

    if (action === 'revoke_token') {
      if (actor.role_scope !== 'owner') return json({ error: 'Solo la Máquina Madre puede revocar tokens.' }, 403, origin);
      const tokId = String(body.p_token_id ?? '').trim();
      await admin
        .from('pos_machine_tokens')
        .update({ status: 'revoked', relink_allowed: false })
        .eq('id', tokId)
        .eq('owner_user_id', actor.owner_user_id);
      await logPosAction(actor.owner_user_id, 'owner', 'Token', 'revoke', { kind: 'token', token_id: tokId });
      return json(await buildOverview(actor), 200, origin);
    }

    if (action === 'set_device_link') {
      if (actor.role_scope !== 'owner') return json({ error: 'Solo la Máquina Madre puede editar el árbol de equipos.' }, 403, origin);
      const devId = String(body.p_device_id ?? '').trim();
      const parentId = body.p_parent_device_id ? String(body.p_parent_device_id).trim() : null;
      const ropeLabel = body.p_rope_label ? String(body.p_rope_label).trim().slice(0, 60) : null;
      if (parentId && parentId === devId) return json({ error: 'Un equipo no puede ser padre de sí mismo.' }, 400, origin);

      const { error } = await admin
        .from('pos_devices')
        .update({ parent_device_id: parentId, rope_label: ropeLabel })
        .eq('id', devId)
        .eq('owner_user_id', actor.owner_user_id);
      if (error) return json({ error: error.message }, 500, origin);
      await logPosAction(actor.owner_user_id, 'owner', devId, 'link', { parent_device_id: parentId, rope_label: ropeLabel });
      return json(await buildOverview(actor), 200, origin);
    }

    if (action === 'sync_head') {
      const { data: snap } = await admin
        .from('pos_snapshots')
        .select('updated_at, last_actor_device')
        .eq('user_id', actor.owner_user_id)
        .maybeSingle();

      return json(
        {
          ok: true,
          empty: !snap,
          updated_at: snap?.updated_at ?? null,
          last_actor_device: snap?.last_actor_device ?? null,
        },
        200,
        origin,
      );
    }

    if (action === 'sync_pull') {
      const { data: snap } = await admin
        .from('pos_snapshots')
        .select('*')
        .eq('user_id', actor.owner_user_id)
        .maybeSingle();

      if (!snap) {
        return json(
          {
            ok: true,
            empty: true,
            db: 'stockdesk-licencias',
            role_scope: actor.role_scope,
            owner_user_id: actor.owner_user_id,
            business_code: actor.business_code,
            device_name: actor.device_name || 'Equipo',
            updated_at: null,
            data_json: null,
          },
          200,
          origin,
        );
      }

      return json(
        {
          ok: true,
          empty: false,
          db: 'stockdesk-licencias',
          role_scope: actor.role_scope,
          owner_user_id: actor.owner_user_id,
          business_code: actor.business_code,
          device_name: actor.device_name || 'Equipo',
          business_name: snap.business_name,
          app_version: snap.app_version,
          updated_at: snap.updated_at,
          data_json: snap.data_json,
        },
        200,
        origin,
      );
    }

    if (action === 'sync_push') {
      if (actor.role_scope !== 'owner') {
        return json({ error: 'Solo la Máquina Madre o titular puede publicar el catálogo maestro completo.' }, 403, origin);
      }
      const bizName = String(body.p_business_name ?? actor.business_name ?? 'Mi Negocio').trim().slice(0, 120) || 'Mi Negocio';
      const incoming = (body.p_data_json && typeof body.p_data_json === 'object' ? body.p_data_json : {}) as Record<string, unknown>;
      const merged: Record<string, unknown> = { ...incoming };

      const { data: existing } = await admin
        .from('pos_snapshots')
        .select('*')
        .eq('user_id', actor.owner_user_id)
        .maybeSingle();

      const saleKey = (s: Record<string, unknown>) =>
        typeof s.sync_uid === 'string' && s.sync_uid.trim()
          ? s.sync_uid.trim()
          : `${s.id ?? ''}|${s.date ?? ''}|${s.total ?? ''}`;

      const txKey = (t: Record<string, unknown>) =>
        typeof t.sync_uid === 'string' && t.sync_uid.trim()
          ? t.sync_uid.trim()
          : `${t.id ?? ''}|${t.date ?? ''}|${t.amount ?? ''}|${t.description ?? ''}`;

      const kxKey = (k: Record<string, unknown>) =>
        typeof k.sync_uid === 'string' && k.sync_uid.trim()
          ? k.sync_uid.trim()
          : `${k.id ?? ''}|${k.productId ?? ''}|${k.date ?? ''}|${k.reason ?? ''}`;

      const maxArrId = (arr: unknown): number => {
        if (!Array.isArray(arr)) return 0;
        return arr.reduce((m, item) => {
          const idNum = Number((item as Record<string, unknown>)?.id);
          return Number.isFinite(idNum) && idNum > m ? idNum : m;
        }, 0);
      };

      const exData = (existing?.data_json && typeof existing.data_json === 'object'
        ? existing.data_json
        : {}) as Record<string, unknown>;

      // Deduplicar ventas entrantes conservando el orden cronológico
      const rawIncSales = Array.isArray(merged.stockdesk_sales) ? (merged.stockdesk_sales as Array<Record<string, unknown>>) : [];
      const seenIncSaleKeys = new Set<string>();
      const incSales: Array<Record<string, unknown>> = [];
      for (const s of rawIncSales) {
        const k = saleKey(s);
        if (seenIncSaleKeys.has(k)) continue;
        seenIncSaleKeys.add(k);
        incSales.push(s);
      }

      const exSales = Array.isArray(exData.stockdesk_sales) ? (exData.stockdesk_sales as Array<Record<string, unknown>>) : [];
      const exSaleKeys = new Set(exSales.map(saleKey));
      const missingSales = exSales.filter((s) => !seenIncSaleKeys.has(saleKey(s)));

      if (missingSales.length > 0) {
        const exSeqTmp = (exData.stockdesk_seq && typeof exData.stockdesk_seq === 'object'
          ? exData.stockdesk_seq
          : {}) as Record<string, unknown>;
        const usedServerIds = new Set(
          exSales.map((s) => Number(s.id)).filter((n) => Number.isFinite(n) && n > 0),
        );
        let maxUsedSaleId = Math.max(
          maxArrId(exSales),
          maxArrId(incSales),
          Number(exSeqTmp.sales || 0),
        );
        const renamedSales = new Map<string, { oldId: number; newId: number }>();
        const normalizedIncSales = incSales.map((raw) => {
          const s = { ...raw };
          const curId = Number(s.id);
          if (!exSaleKeys.has(saleKey(s)) && Number.isFinite(curId) && usedServerIds.has(curId)) {
            maxUsedSaleId += 1;
            if (typeof s.sync_uid === 'string' && s.sync_uid.trim()) {
              renamedSales.set(s.sync_uid.trim(), { oldId: curId, newId: maxUsedSaleId });
            }
            s.id = maxUsedSaleId;
          }
          if (Number.isFinite(Number(s.id)) && Number(s.id) > 0) usedServerIds.add(Number(s.id));
          return s;
        });

        const combinedSales = [...normalizedIncSales, ...missingSales];
        combinedSales.sort((a, b) => {
          const ta = Date.parse(String(a.date ?? '')) || 0;
          const tb = Date.parse(String(b.date ?? '')) || 0;
          if (ta !== tb) return ta - tb;
          return (Number(a.id) || 0) - (Number(b.id) || 0);
        });
        merged.stockdesk_sales = combinedSales;

        // Fusionar transacciones de caja hija que la Madre aún no había descargado
        const incTx = Array.isArray(merged.stockdesk_transactions)
          ? (merged.stockdesk_transactions as Array<Record<string, unknown>>).map((raw) => {
              const t = { ...raw };
              const su = typeof t.sync_uid === 'string' ? t.sync_uid.trim() : '';
              const saleUid = su.startsWith('tx-') ? su.slice(3) : '';
              const ren = saleUid ? renamedSales.get(saleUid) : undefined;
              if (ren) t.description = `Venta #${ren.newId}`;
              return t;
            })
          : [];
        const exTx = Array.isArray(exData.stockdesk_transactions)
          ? (exData.stockdesk_transactions as Array<Record<string, unknown>>)
          : [];
        const incTxKeys = new Set(incTx.map(txKey));
        const missingTx = exTx.filter((t) => !incTxKeys.has(txKey(t)));
        merged.stockdesk_transactions = missingTx.length > 0 ? [...incTx, ...missingTx] : incTx;

        // Fusionar kardex de caja hija que la Madre aún no había descargado
        const oldToNewReason = new Map<string, string>();
        renamedSales.forEach(({ oldId, newId }) => {
          oldToNewReason.set(`Venta #${oldId}`, `Venta #${newId}`);
        });
        const exKx = Array.isArray(exData.stockdesk_kardex)
          ? (exData.stockdesk_kardex as Array<Record<string, unknown>>)
          : [];
        const exKxKeys = new Set(exKx.map(kxKey));
        const incKx = Array.isArray(merged.stockdesk_kardex)
          ? (merged.stockdesk_kardex as Array<Record<string, unknown>>).map((raw) => {
              const k = { ...raw };
              const replacement = typeof k.reason === 'string' ? oldToNewReason.get(k.reason) : undefined;
              if (replacement && !exKxKeys.has(kxKey(k))) {
                k.reason = replacement;
              }
              return k;
            })
          : [];
        const incKxKeys = new Set(incKx.map(kxKey));
        const missingKx = exKx.filter((k) => !incKxKeys.has(kxKey(k)));
        merged.stockdesk_kardex = missingKx.length > 0 ? [...incKx, ...missingKx] : incKx;
      } else {
        incSales.sort((a, b) => {
          const ta = Date.parse(String(a.date ?? '')) || 0;
          const tb = Date.parse(String(b.date ?? '')) || 0;
          if (ta !== tb) return ta - tb;
          return (Number(a.id) || 0) - (Number(b.id) || 0);
        });
        merged.stockdesk_sales = incSales;
      }

      // Fusión bidireccional de productos (respeta productos nuevos o reabastecimientos hechos en otra máquina administrativa mientras la Madre estaba offline)
      const exProducts = Array.isArray(exData.stockdesk_products)
        ? (exData.stockdesk_products as Array<Record<string, unknown>>)
        : [];
      const incProducts = Array.isArray(merged.stockdesk_products)
        ? (merged.stockdesk_products as Array<Record<string, unknown>>)
        : [];

      const newIncSales = incSales.filter((s) => !exSaleKeys.has(saleKey(s)));
      const newIncQtyByProd = new Map<string, number>();
      for (const ns of newIncSales) {
        const items = Array.isArray(ns.items) ? (ns.items as Array<Record<string, unknown>>) : [];
        for (const it of items) {
          const pid = String(it.id ?? it.productId ?? '');
          const q = Number(it.qty ?? it.quantity ?? 0) || 0;
          if (pid && q > 0) newIncQtyByProd.set(pid, (newIncQtyByProd.get(pid) ?? 0) + q);
        }
      }

      const missingQtyByProd = new Map<string, Array<{ qty: number; saleTimeMs: number }>>();
      for (const ms of missingSales) {
        const saleTimeMs = Date.parse(String(ms.syncedAt || ms.date || '')) || 0;
        const items = Array.isArray(ms.items) ? (ms.items as Array<Record<string, unknown>>) : [];
        for (const it of items) {
          const pid = String(it.id ?? it.productId ?? '');
          const qty = Number(it.qty ?? it.quantity ?? 0) || 0;
          if (!pid || qty <= 0) continue;
          const arr = missingQtyByProd.get(pid) ?? [];
          arr.push({ qty, saleTimeMs });
          missingQtyByProd.set(pid, arr);
        }
      }

      const prodUid = (p: Record<string, unknown>): string =>
        typeof p.sync_uid === 'string' && p.sync_uid.trim() ? p.sync_uid.trim() : '';

      const exByUid = new Map<string, Record<string, unknown>>();
      const exById = new Map<string, Record<string, unknown>>();
      const usedProdIds = new Set<number>();
      let maxProdId = Math.max(
        maxArrId(exProducts),
        maxArrId(incProducts),
        Number(((exData.stockdesk_seq as Record<string, unknown>) || {}).products || 0),
      );
      for (const ep of exProducts) {
        const u = prodUid(ep);
        if (u) exByUid.set(u, ep);
        const idNum = Number(ep.id);
        if (Number.isFinite(idNum) && idNum > 0) {
          usedProdIds.add(idNum);
          exById.set(String(idNum), ep);
        }
      }

      const mergedProducts: Array<Record<string, unknown>> = [];
      const seenExProdKeys = new Set<string>();
      const renamedProdIds = new Map<string, number>();

      for (const rawIncP of incProducts) {
        const incP = { ...rawIncP };
        const incU = prodUid(incP);
        let exP = incU ? exByUid.get(incU) : undefined;
        if (!exP && incP.id !== undefined && incP.id !== null) {
          const byId = exById.get(String(incP.id));
          if (byId) {
            const byIdU = prodUid(byId);
            // Solo empatar por ID si no son dos productos nuevos creados en máquinas distintas con diferente sync_uid
            if (!incU || !byIdU || incU === byIdU) {
              exP = byId;
            }
          }
        }

        if (!exP) {
          // Producto nuevo creado offline en Madre: renumerar si su ID local colisionó con uno creado online en otro equipo
          const rawIdNum = Number(incP.id);
          if (Number.isFinite(rawIdNum) && usedProdIds.has(rawIdNum)) {
            const oldId = rawIdNum;
            maxProdId += 1;
            incP.id = maxProdId;
            if (incP.sku === `SKU-${oldId}`) incP.sku = `SKU-${maxProdId}`;
            renamedProdIds.set(String(oldId), maxProdId);
          }
          if (Number.isFinite(Number(incP.id)) && Number(incP.id) > 0) usedProdIds.add(Number(incP.id));
          if (!incU) incP.sync_uid = `prod-id-${incP.id}`;
          mergedProducts.push(incP);
          continue;
        }

        seenExProdKeys.add(prodUid(exP) || `id:${exP.id}`);
        const incMetaMs = Date.parse(String(incP.updatedAt || incP.createdAt || '')) || 0;
        const exMetaMs = Date.parse(String(exP.updatedAt || exP.createdAt || '')) || 0;
        const incStockMs = Date.parse(String(incP.stockEditedAt || '')) || 0;
        const exStockMs = Date.parse(String(exP.stockEditedAt || '')) || 0;

        const baseProd = exMetaMs > incMetaMs
          ? { ...incP, ...exP, id: exP.id, sync_uid: prodUid(exP) || incU || `prod-id-${exP.id}` }
          : { ...exP, ...incP, id: exP.id, sync_uid: prodUid(exP) || incU || `prod-id-${exP.id}` };

        let finalStock: number;
        if (exStockMs > incStockMs) {
          // Otro dispositivo administrativo reabasteció o ajustó el stock después del último ajuste de esta Madre:
          // conservamos ese stock y descontamos únicamente las ventas nuevas que Madre hizo estando offline.
          const offlineMotherSold = newIncQtyByProd.get(String(exP.id ?? '')) ?? 0;
          finalStock = Math.max(0, (Number(exP.stock ?? 0) || 0) - offlineMotherSold);
          baseProd.stockEditedAt = exP.stockEditedAt;
        } else {
          finalStock = Number(incP.stock ?? 0) || 0;
          const missingEntries = missingQtyByProd.get(String(exP.id ?? '')) ?? [];
          for (const entry of missingEntries) {
            if (incStockMs > 0 && entry.saleTimeMs > 0 && incStockMs > entry.saleTimeMs) continue;
            finalStock = Math.max(0, finalStock - entry.qty);
          }
          if (incP.stockEditedAt) baseProd.stockEditedAt = incP.stockEditedAt;
        }
        baseProd.stock = finalStock;
        mergedProducts.push(baseProd);
      }

      // Conservar productos creados en el servidor (p. ej. desde otro equipo o por un Gerente) que la Madre aún no conocía
      for (const ep of exProducts) {
        const key = prodUid(ep) || `id:${ep.id}`;
        if (seenExProdKeys.has(key)) continue;
        mergedProducts.push(ep);
      }
      merged.stockdesk_products = mergedProducts;

      if (renamedProdIds.size > 0) {
        if (Array.isArray(merged.stockdesk_sales)) {
          merged.stockdesk_sales = (merged.stockdesk_sales as Array<Record<string, unknown>>).map((s) => {
            if (!exSaleKeys.has(saleKey(s)) && Array.isArray(s.items)) {
              return {
                ...s,
                items: (s.items as Array<Record<string, unknown>>).map((it) => {
                  const mapped = renamedProdIds.get(String(it.id ?? it.productId ?? ''));
                  return mapped !== undefined ? { ...it, id: mapped } : it;
                }),
              };
            }
            return s;
          });
        }
        if (Array.isArray(merged.stockdesk_kardex)) {
          const exKxIds = new Set(
            (Array.isArray(exData.stockdesk_kardex) ? exData.stockdesk_kardex : []).map((k: Record<string, unknown>) => kxKey(k)),
          );
          merged.stockdesk_kardex = (merged.stockdesk_kardex as Array<Record<string, unknown>>).map((k) => {
            if (!exKxIds.has(kxKey(k))) {
              const mapped = renamedProdIds.get(String(k.productId ?? ''));
              if (mapped !== undefined) return { ...k, productId: mapped };
            }
            return k;
          });
        }
      }

      // Preservar uniones de catálogos secundarios creados en otro equipo administrativo mientras Madre estaba offline
      const mergeUnionByIdOrName = (keyName: string, nameField = 'name') => {
        const incArr = Array.isArray(merged[keyName]) ? (merged[keyName] as Array<Record<string, unknown>>) : [];
        const exArr = Array.isArray(exData[keyName]) ? (exData[keyName] as Array<Record<string, unknown>>) : [];
        if (exArr.length === 0) return;
        const incIds = new Set(incArr.map((x) => (x && x.id !== undefined ? String(x.id) : '')).filter(Boolean));
        const incNames = new Set(incArr.map((x) => (x && x[nameField] ? String(x[nameField]).toLowerCase() : '')).filter(Boolean));
        const extras = exArr.filter((x) => {
          const idStr = x && x.id !== undefined ? String(x.id) : '';
          const nm = x && x[nameField] ? String(x[nameField]).toLowerCase() : '';
          if (idStr && incIds.has(idStr)) return false;
          if (nm && incNames.has(nm)) return false;
          return true;
        });
        if (extras.length > 0) merged[keyName] = [...incArr, ...extras];
      };
      mergeUnionByIdOrName('stockdesk_categories', 'name');
      mergeUnionByIdOrName('stockdesk_warehouses', 'name');
      mergeUnionByIdOrName('stockdesk_suppliers', 'name');
      mergeUnionByIdOrName('stockdesk_roles', 'name');
      mergeUnionByIdOrName('stockdesk_users', 'username');
      if (Array.isArray(exData.stockdesk_applied_ops)) {
        merged.stockdesk_applied_ops = exData.stockdesk_applied_ops;
      }

      // Garantizar contadores monotónicos (nunca retroceden ni duplican #ID)
      const incSeq = (merged.stockdesk_seq && typeof merged.stockdesk_seq === 'object'
        ? merged.stockdesk_seq
        : {}) as Record<string, unknown>;
      const exSeq = (exData.stockdesk_seq && typeof exData.stockdesk_seq === 'object'
        ? exData.stockdesk_seq
        : {}) as Record<string, unknown>;
      merged.stockdesk_seq = {
        ...exSeq,
        ...incSeq,
        products: Math.max(Number(incSeq.products || 0), Number(exSeq.products || 0), maxArrId(merged.stockdesk_products)),
        sales: Math.max(Number(incSeq.sales || 0), Number(exSeq.sales || 0), maxArrId(merged.stockdesk_sales)),
        kardex: Math.max(Number(incSeq.kardex || 0), Number(exSeq.kardex || 0), maxArrId(merged.stockdesk_kardex)),
        transactions: Math.max(Number(incSeq.transactions || 0), Number(exSeq.transactions || 0), maxArrId(merged.stockdesk_transactions)),
      };

      const nowIso = new Date().toISOString();
      const { error } = await admin.from('pos_snapshots').upsert({
        user_id: actor.owner_user_id,
        business_name: bizName,
        app_version: '2026.5.0',
        data_json: merged,
        last_actor_device: actor.device_name || 'Máquina Madre',
        updated_at: nowIso,
      });

      if (error) return json({ error: error.message }, 500, origin);

      await syncStaffAccountsFromSnapshot(actor.owner_user_id, merged);

      const prodCount = Array.isArray(merged.stockdesk_products) ? merged.stockdesk_products.length : 0;
      const saleCount = Array.isArray(merged.stockdesk_sales) ? merged.stockdesk_sales.length : 0;
      await logPosAction(actor.owner_user_id, 'owner', actor.device_name || 'Máquina Madre', 'push', {
        products: prodCount,
        sales: saleCount,
      });

      return json({
        ok: true,
        db: 'stockdesk-licencias',
        business_name: bizName,
        business_code: actor.business_code,
        updated_at: nowIso,
        data_json: merged,
      }, 200, origin);
    }

    if (action === 'sync_child_sale') {
      const pSale = (body.p_sale && typeof body.p_sale === 'object' ? body.p_sale : {}) as Record<string, unknown>;
      const pItems = Array.isArray(body.p_items) ? (body.p_items as Array<Record<string, unknown>>) : [];
      const pTx = body.p_tx && typeof body.p_tx === 'object' ? (body.p_tx as Record<string, unknown>) : null;
      const pKardex = Array.isArray(body.p_kardex) ? (body.p_kardex as Array<Record<string, unknown>>) : [];
      const syncUid = typeof pSale.sync_uid === 'string' && pSale.sync_uid.trim() ? pSale.sync_uid.trim() : null;
      const nowIso = new Date().toISOString();

      let { data: snap } = await admin
        .from('pos_snapshots')
        .select('*')
        .eq('user_id', actor.owner_user_id)
        .maybeSingle();

      if (!snap) {
        const created = await admin
          .from('pos_snapshots')
          .insert({
            user_id: actor.owner_user_id,
            business_name: actor.business_name || 'Mi Negocio',
            app_version: '2026.5.0',
            data_json: {},
            last_actor_device: actor.device_name || 'Caja',
            updated_at: nowIso,
          })
          .select('*')
          .single();
        snap = created.data;
      }

      const dataJson = ((snap?.data_json && typeof snap.data_json === 'object' ? snap.data_json : {}) as Record<string, unknown>);
      const sales = Array.isArray(dataJson.stockdesk_sales) ? ([...dataJson.stockdesk_sales] as Array<Record<string, unknown>>) : [];

      if (syncUid && sales.some((s) => s.sync_uid === syncUid)) {
        return json({ ok: true, duplicate: true, updated_at: snap?.updated_at ?? nowIso, data_json: dataJson }, 200, origin);
      }

      const currentSeq = (dataJson.stockdesk_seq && typeof dataJson.stockdesk_seq === 'object'
        ? { ...(dataJson.stockdesk_seq as Record<string, unknown>) }
        : {}) as Record<string, unknown>;

      const maxSaleId = sales.reduce((acc, s) => {
        const n = Number(s.id);
        return Number.isFinite(n) && n > acc ? n : acc;
      }, 0);
      const nextSaleId = Math.max(maxSaleId, Number(currentSeq.sales || 0)) + 1;

      const cleanSale = {
        ...pSale,
        id: nextSaleId,
        syncedFromDevice: actor.device_name || 'Caja SDK',
        syncedAt: nowIso,
      };
      sales.push(cleanSale);
      sales.sort((a, b) => {
        const ta = Date.parse(String(a.date ?? '')) || 0;
        const tb = Date.parse(String(b.date ?? '')) || 0;
        if (ta !== tb) return ta - tb;
        return (Number(a.id) || 0) - (Number(b.id) || 0);
      });
      dataJson.stockdesk_sales = sales;

      const txs = Array.isArray(dataJson.stockdesk_transactions)
        ? ([...dataJson.stockdesk_transactions] as Array<Record<string, unknown>>)
        : [];
      let maxTxId = Math.max(
        Number(currentSeq.transactions || 0),
        txs.reduce((acc, t) => Math.max(acc, Number(t.id) || 0), 0),
      );
      if (pTx) {
        const txUid = typeof pTx.sync_uid === 'string' && pTx.sync_uid.trim() ? pTx.sync_uid.trim() : (syncUid ? `tx-${syncUid}` : null);
        if (!txUid || !txs.some((t) => t.sync_uid === txUid)) {
          maxTxId += 1;
          txs.push({
            ...pTx,
            id: Number(pTx.id) > 1_000_000_000 ? pTx.id : maxTxId,
            sync_uid: txUid,
            description: `Venta #${nextSaleId}`,
          });
        }
        dataJson.stockdesk_transactions = txs;
      }

      const kx = Array.isArray(dataJson.stockdesk_kardex)
        ? ([...dataJson.stockdesk_kardex] as Array<Record<string, unknown>>)
        : [];
      let maxKxId = Math.max(
        Number(currentSeq.kardex || 0),
        kx.reduce((acc, k) => Math.max(acc, Number(k.id) || 0), 0),
      );
      if (pKardex.length > 0) {
        for (let idx = 0; idx < pKardex.length; idx++) {
          const entry = pKardex[idx];
          const kUid = typeof entry.sync_uid === 'string' && entry.sync_uid.trim()
            ? entry.sync_uid.trim()
            : (syncUid ? `kx-${syncUid}-${idx}` : null);
          if (kUid && kx.some((existingK) => existingK.sync_uid === kUid)) continue;
          maxKxId += 1;
          kx.push({
            ...entry,
            id: maxKxId,
            sync_uid: kUid,
            reason: `Venta #${nextSaleId}`,
          });
        }
        dataJson.stockdesk_kardex = kx;
      }

      if (pItems.length > 0 && Array.isArray(dataJson.stockdesk_products)) {
        const qtyMap = new Map<string, number>();
        for (const it of pItems) {
          const pid = String(it.productId ?? it.id ?? '');
          const q = Number(it.quantity ?? it.qty ?? 0) || 0;
          if (pid && q > 0) qtyMap.set(pid, (qtyMap.get(pid) ?? 0) + q);
        }
        dataJson.stockdesk_products = (dataJson.stockdesk_products as Array<Record<string, unknown>>).map((p) => {
          const delta = qtyMap.get(String(p.id ?? ''));
          if (!delta) return p;
          return { ...p, stock: Math.max(0, (Number(p.stock ?? 0) || 0) - delta) };
        });
      }

      dataJson.stockdesk_seq = {
        ...currentSeq,
        sales: nextSaleId,
        kardex: maxKxId,
        transactions: maxTxId,
      };

      const { error } = await admin
        .from('pos_snapshots')
        .update({ data_json: dataJson, last_actor_device: actor.device_name || 'Caja', updated_at: nowIso })
        .eq('user_id', actor.owner_user_id);

      if (error) return json({ error: error.message }, 500, origin);
      await logPosAction(actor.owner_user_id, actor.role_scope, actor.device_name || 'Caja', 'child_sale', {
        sync_uid: syncUid,
        sale_id: nextSaleId,
        items: pItems.length,
      });

      return json({ ok: true, duplicate: false, db: 'stockdesk-licencias', updated_at: nowIso, data_json: dataJson }, 200, origin);
    }

    if (action === 'sync_child_catalog_op') {
      const opUid = typeof body.p_op_uid === 'string' && body.p_op_uid.trim() ? body.p_op_uid.trim() : null;
      const opType = String(body.p_op || 'upsert_product').trim();
      const pProduct = (body.p_product && typeof body.p_product === 'object' ? body.p_product : null) as Record<string, unknown> | null;
      const pKardex = Array.isArray(body.p_kardex) ? (body.p_kardex as Array<Record<string, unknown>>) : [];
      const pOperator = (body.p_operator && typeof body.p_operator === 'object' ? body.p_operator : null) as Record<string, unknown> | null;

      if (!pProduct) {
        return json({ error: 'Falta p_product para sincronizar catálogo.' }, 400, origin);
      }

      const nowIso = new Date().toISOString();
      let { data: snap } = await admin
        .from('pos_snapshots')
        .select('*')
        .eq('user_id', actor.owner_user_id)
        .maybeSingle();

      if (!snap) {
        const created = await admin
          .from('pos_snapshots')
          .insert({
            user_id: actor.owner_user_id,
            business_name: actor.business_name || 'Mi Negocio',
            app_version: '2026.5.0',
            data_json: {},
            last_actor_device: actor.device_name || 'Caja',
            updated_at: nowIso,
          })
          .select('*')
          .single();
        snap = created.data;
      }

      const dataJson = ((snap?.data_json && typeof snap.data_json === 'object' ? snap.data_json : {}) as Record<string, unknown>);
      const roles = Array.isArray(dataJson.stockdesk_roles) ? (dataJson.stockdesk_roles as Array<Record<string, unknown>>) : [];
      const users = Array.isArray(dataJson.stockdesk_users) ? (dataJson.stockdesk_users as Array<Record<string, unknown>>) : [];

      const roleHasCatalogPerm = (roleName: string): boolean => {
        const cleanRole = roleName.trim().toLowerCase();
        if (!cleanRole) return false;
        if (cleanRole === 'administrador' || cleanRole === 'gerente' || cleanRole === 'inventario') return true;
        const matched = roles.find((r) => String(r.name || '').trim().toLowerCase() === cleanRole);
        const perms = Array.isArray(matched?.permissions) ? (matched!.permissions as unknown[]).map((x) => String(x)) : [];
        return perms.some((p) => ['all', 'products', 'products.create', 'products.edit', 'products.delete', 'inventory'].includes(p));
      };

      let allowedCatalogActor = actor.role_scope === 'owner';
      let operatorLabel = actor.device_name || 'Caja';

      if (!allowedCatalogActor && actor.staff_user) {
        if (roleHasCatalogPerm(actor.staff_user.role_name)) {
          allowedCatalogActor = true;
          operatorLabel = `@${actor.staff_user.username} (${actor.staff_user.role_name})`;
        }
      }

      if (!allowedCatalogActor && pOperator) {
        const opUsername = String(pOperator.username || '').trim().toLowerCase();
        const opRole = String(pOperator.role || '').trim();
        if (opUsername) {
          const matchedUser = users.find((u) => String(u.username || '').trim().toLowerCase() === opUsername);
          if (matchedUser && matchedUser.status !== 'inactive' && roleHasCatalogPerm(String(matchedUser.role || opRole))) {
            allowedCatalogActor = true;
            operatorLabel = `@${String(matchedUser.username || opUsername)} (${String(matchedUser.role || opRole)})`;
          }
        } else if (roleHasCatalogPerm(opRole)) {
          allowedCatalogActor = true;
          operatorLabel = opRole;
        }
      }

      if (!allowedCatalogActor) {
        return json({ error: 'Solo Administrador, Gerente o Inventario pueden modificar productos desde una caja hija.' }, 403, origin);
      }

      const appliedOps = Array.isArray(dataJson.stockdesk_applied_ops)
        ? (dataJson.stockdesk_applied_ops as Array<string>)
        : [];
      if (opUid && appliedOps.includes(opUid)) {
        return json({ ok: true, duplicate: true, updated_at: snap?.updated_at ?? nowIso, data_json: dataJson }, 200, origin);
      }

      const products = Array.isArray(dataJson.stockdesk_products)
        ? ([...dataJson.stockdesk_products] as Array<Record<string, unknown>>)
        : [];
      const currentSeq = (dataJson.stockdesk_seq && typeof dataJson.stockdesk_seq === 'object'
        ? { ...(dataJson.stockdesk_seq as Record<string, unknown>) }
        : {}) as Record<string, unknown>;
      let maxProdId = Math.max(
        Number(currentSeq.products || 0),
        products.reduce((acc, p) => Math.max(acc, Number(p.id) || 0), 0),
      );

      const pUid = typeof pProduct.sync_uid === 'string' && pProduct.sync_uid.trim() ? pProduct.sync_uid.trim() : '';
      let matchIdx = pUid ? products.findIndex((p) => String(p.sync_uid || '') === pUid) : -1;
      if (matchIdx === -1 && pProduct.id !== undefined && pProduct.id !== null) {
        const byIdIdx = products.findIndex((p) => String(p.id) === String(pProduct.id));
        if (byIdIdx !== -1) {
          const existingUid = String(products[byIdIdx].sync_uid || '');
          if (!pUid || !existingUid || existingUid === pUid) {
            matchIdx = byIdIdx;
          }
        }
      }

      let idRemap: { oldId: unknown; newId: number } | null = null;
      let targetProductId: number;

      if (matchIdx === -1) {
        maxProdId += 1;
        targetProductId = maxProdId;
        if (pProduct.id !== undefined && String(pProduct.id) !== String(targetProductId)) {
          idRemap = { oldId: pProduct.id, newId: targetProductId };
        }
        products.push({
          ...pProduct,
          id: targetProductId,
          sync_uid: pUid || `prod-id-${targetProductId}`,
          sku: pProduct.sku === `SKU-${pProduct.id}` ? `SKU-${targetProductId}` : pProduct.sku,
          updatedAt: String(pProduct.updatedAt || nowIso),
          stockEditedAt: pProduct.stockEditedAt ? String(pProduct.stockEditedAt) : nowIso,
          lastEditedBy: operatorLabel,
        });
      } else {
        const existingProd = products[matchIdx];
        targetProductId = Number(existingProd.id) || Number(pProduct.id) || (maxProdId + 1);
        maxProdId = Math.max(maxProdId, targetProductId);
        products[matchIdx] = {
          ...existingProd,
          ...pProduct,
          id: targetProductId,
          sync_uid: String(existingProd.sync_uid || pUid || `prod-id-${targetProductId}`),
          updatedAt: String(pProduct.updatedAt || nowIso),
          lastEditedBy: operatorLabel,
        };
      }
      dataJson.stockdesk_products = products;

      const kx = Array.isArray(dataJson.stockdesk_kardex)
        ? ([...dataJson.stockdesk_kardex] as Array<Record<string, unknown>>)
        : [];
      let maxKxId = Math.max(
        Number(currentSeq.kardex || 0),
        kx.reduce((acc, k) => Math.max(acc, Number(k.id) || 0), 0),
      );
      if (pKardex.length > 0) {
        for (let idx = 0; idx < pKardex.length; idx++) {
          const entry = pKardex[idx];
          const kUid = typeof entry.sync_uid === 'string' && entry.sync_uid.trim()
            ? entry.sync_uid.trim()
            : (opUid ? `kx-${opUid}-${idx}` : null);
          if (kUid && kx.some((existingK) => existingK.sync_uid === kUid)) continue;
          maxKxId += 1;
          kx.push({
            ...entry,
            id: maxKxId,
            productId: targetProductId,
            sync_uid: kUid,
          });
        }
        dataJson.stockdesk_kardex = kx;
      }

      if (opUid) {
        dataJson.stockdesk_applied_ops = [...appliedOps.slice(-240), opUid];
      }
      dataJson.stockdesk_seq = {
        ...currentSeq,
        products: maxProdId,
        kardex: maxKxId,
      };

      const { error } = await admin
        .from('pos_snapshots')
        .update({ data_json: dataJson, last_actor_device: operatorLabel, updated_at: nowIso })
        .eq('user_id', actor.owner_user_id);

      if (error) return json({ error: error.message }, 500, origin);
      await logPosAction(actor.owner_user_id, actor.role_scope, operatorLabel, 'child_catalog_op', {
        op: opType,
        op_uid: opUid,
        product_id: targetProductId,
        product_name: pProduct.name,
        stock: pProduct.stock,
      });

      return json({
        ok: true,
        duplicate: false,
        id_remap: idRemap,
        db: 'stockdesk-licencias',
        updated_at: nowIso,
        data_json: dataJson,
      }, 200, origin);
    }

    return json({ error: `Acción desconocida: ${action}` }, 400, origin);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Error interno de sincronización' }, 500, origin);
  }
});
