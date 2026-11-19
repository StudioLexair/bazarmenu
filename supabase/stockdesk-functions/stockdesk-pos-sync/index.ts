// Edge Function de StockDesk (alojada exclusivamente en bfuywgwaabzigghhonyq · stockdesk-licencias).
// Opera 100% sobre la base de datos propia de StockDesk (pos_devices, pos_machine_tokens,
// pos_snapshots, pos_sync_logs, pos_accounts_cache), separada de la base de Studio Lexair.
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
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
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

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface ResolvedActor {
  allowed: boolean;
  reason: string;
  user_id: string | null;
  owner_user_id: string | null;
  role_scope: 'owner' | 'machine';
  email: string;
  business_name: string;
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

  // Fallback robusto: verificar usuario autenticado y perfil ADMIN en Studio Lexair Auth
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

  return {
    allowed: true,
    reason: 'machine_token',
    user_id: dev.owner_user_id,
    owner_user_id: dev.owner_user_id,
    role_scope: 'machine',
    email: acct?.email || '',
    business_name: acct?.business_name || 'Mi Negocio',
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

      await admin.from('pos_accounts_cache').upsert({
        owner_user_id: ownerUid,
        email: String(st.email || ''),
        business_name: bizName,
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
  const [{ data: devices }, { data: tokens }] = await Promise.all([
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
  ]);

  const activeCount = (devices ?? []).filter((d) => d.active !== false).length;
  return {
    allowed: actor.allowed,
    reason: actor.reason,
    owner_user_id: actor.owner_user_id,
    business_name: actor.business_name,
    stockdesk_plan: actor.stockdesk_plan,
    max_devices: actor.max_devices,
    active_devices: activeCount,
    role_scope: actor.role_scope,
    expires_at: actor.expires_at,
    devices: devices ?? [],
    tokens: tokens ?? [],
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

      const { data: existingDev } = await admin
        .from('pos_devices')
        .select('*')
        .eq('owner_user_id', tok.owner_user_id)
        .eq('device_fingerprint', fp)
        .maybeSingle();

      if (tok.status === 'activated' && tok.activated_device_id && (!existingDev || existingDev.id !== tok.activated_device_id)) {
        return json({ error: 'Este Token SDK ya fue activado en otro equipo.' }, 409, origin);
      }

      const maxDev = Number(acct?.max_devices ?? 2);
      const activeCount = await countActiveDevices(tok.owner_user_id);
      if (!existingDev && activeCount >= maxDev) {
        return json({ error: `Límite de equipos alcanzado (${activeCount}/${maxDev}). Revoca una caja o mejora tu plan.` }, 409, origin);
      }

      const nowIso = new Date().toISOString();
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
          activated_at: tok.activated_at || nowIso,
        })
        .eq('id', tok.id);

      await logPosAction(tok.owner_user_id, 'machine', devName, 'token_activate', { platform, token_id: tok.id });

      const resolved = await resolveFromMachineToken(cleanToken, fp);
      return json({ ok: true, ...(resolved ?? {}) }, 200, origin);
    }

    if (action === 'machine_status') {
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
          .update({ status: 'revoked' })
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
        .update({ status: 'revoked' })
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

      if (existing?.data_json && typeof existing.data_json === 'object') {
        const exData = existing.data_json as Record<string, unknown>;
        const incSales = Array.isArray(merged.stockdesk_sales) ? (merged.stockdesk_sales as Array<Record<string, unknown>>) : [];
        const exSales = Array.isArray(exData.stockdesk_sales) ? (exData.stockdesk_sales as Array<Record<string, unknown>>) : [];
        const incUids = new Set(incSales.map((s) => s.sync_uid).filter(Boolean));
        const missingSales = exSales.filter((s) => s.sync_uid && !incUids.has(s.sync_uid));

        if (missingSales.length > 0) {
          merged.stockdesk_sales = [...incSales, ...missingSales];

          const incTx = Array.isArray(merged.stockdesk_transactions)
            ? (merged.stockdesk_transactions as Array<Record<string, unknown>>)
            : [];
          const exTx = Array.isArray(exData.stockdesk_transactions)
            ? (exData.stockdesk_transactions as Array<Record<string, unknown>>)
            : [];
          const incTxUids = new Set(incTx.map((t) => t.sync_uid).filter(Boolean));
          const missingTx = exTx.filter((t) => t.sync_uid && !incTxUids.has(t.sync_uid));
          if (missingTx.length > 0) merged.stockdesk_transactions = [...incTx, ...missingTx];
        }
      }

      const nowIso = new Date().toISOString();
      const { error } = await admin.from('pos_snapshots').upsert({
        user_id: actor.owner_user_id,
        business_name: bizName,
        app_version: '2026.4.1',
        data_json: merged,
        last_actor_device: actor.device_name || 'Máquina Madre',
        updated_at: nowIso,
      });

      if (error) return json({ error: error.message }, 500, origin);

      const prodCount = Array.isArray(merged.stockdesk_products) ? merged.stockdesk_products.length : 0;
      const saleCount = Array.isArray(merged.stockdesk_sales) ? merged.stockdesk_sales.length : 0;
      await logPosAction(actor.owner_user_id, 'owner', actor.device_name || 'Máquina Madre', 'push', {
        products: prodCount,
        sales: saleCount,
      });

      return json({ ok: true, db: 'stockdesk-licencias', business_name: bizName, updated_at: nowIso, data_json: merged }, 200, origin);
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
            app_version: '2026.4.1',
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

      const maxId = sales.reduce((acc, s) => {
        const n = Number(s.id);
        return Number.isFinite(n) && n > acc ? n : acc;
      }, 0);

      const cleanSale = {
        ...pSale,
        id: maxId + 1,
        syncedFromDevice: actor.device_name || 'Caja SDK',
        syncedAt: nowIso,
      };
      sales.push(cleanSale);
      dataJson.stockdesk_sales = sales;

      if (pTx) {
        const txs = Array.isArray(dataJson.stockdesk_transactions) ? [...dataJson.stockdesk_transactions] : [];
        txs.push(pTx);
        dataJson.stockdesk_transactions = txs;
      }
      if (pKardex.length > 0) {
        const kx = Array.isArray(dataJson.stockdesk_kardex) ? [...dataJson.stockdesk_kardex] : [];
        dataJson.stockdesk_kardex = [...kx, ...pKardex];
      }
      if (pItems.length > 0 && Array.isArray(dataJson.stockdesk_products)) {
        const qtyMap = new Map<string, number>();
        for (const it of pItems) {
          const pid = String(it.productId ?? '');
          const q = Number(it.quantity ?? 0) || 0;
          qtyMap.set(pid, (qtyMap.get(pid) ?? 0) + q);
        }
        dataJson.stockdesk_products = (dataJson.stockdesk_products as Array<Record<string, unknown>>).map((p) => {
          const delta = qtyMap.get(String(p.id ?? ''));
          if (!delta) return p;
          return { ...p, stock: Math.max(0, Number(p.stock ?? 0) - delta) };
        });
      }

      const { error } = await admin
        .from('pos_snapshots')
        .update({ data_json: dataJson, last_actor_device: actor.device_name || 'Caja', updated_at: nowIso })
        .eq('user_id', actor.owner_user_id);

      if (error) return json({ error: error.message }, 500, origin);
      await logPosAction(actor.owner_user_id, actor.role_scope, actor.device_name || 'Caja', 'child_sale', {
        sync_uid: syncUid,
        items: pItems.length,
      });

      return json({ ok: true, duplicate: false, db: 'stockdesk-licencias', updated_at: nowIso, data_json: dataJson }, 200, origin);
    }

    return json({ error: `Acción desconocida: ${action}` }, 400, origin);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Error interno de sincronización' }, 500, origin);
  }
});
