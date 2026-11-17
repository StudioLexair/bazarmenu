// Edge Function pública para servir y registrar anuncios de StudioLexair Ads en cualquier
// web o app externa (incluso proyectos sin ads.js: Android, Windows, React, PHP, etc.).
// Incluye deduplicación en servidor por visitante + huella anónima (SHA-256 de IP + UA)
// para evitar que a la misma persona le salga repetido aunque cambie de proyecto.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...CORS,
    },
  });
}

async function computeIpHash(req: Request): Promise<string> {
  const ip = (
    req.headers.get('cf-connecting-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0] ??
    req.headers.get('x-real-ip') ??
    '0.0.0.0'
  ).trim();
  const ua = (req.headers.get('user-agent') ?? '').slice(0, 120);
  const raw = new TextEncoder().encode(`${ip}|${ua}|${SUPABASE_URL}`);
  const digest = await crypto.subtle.digest('SHA-256', raw);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `h-${hex.slice(0, 28)}`;
}

function isSafeUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  const t = url.trim();
  return t.startsWith('https://') || (t.startsWith('/') && !t.startsWith('//'));
}

function pathExcluded(pathname: string, excludes: string[] | null): boolean {
  const norm = (pathname || '/').toLowerCase();
  const list = Array.isArray(excludes) && excludes.length ? excludes : ['/admin', '/editor', '/contrato', '/checkout', '/pago'];
  return list.some((p) => {
    const clean = String(p || '').trim().toLowerCase();
    return clean.length > 0 && norm.startsWith(clean);
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  const ipHash = await computeIpHash(req);

  if (req.method === 'POST') {
    let body: { ad_id?: string; event?: string; visitor_id?: string; project?: string } = {};
    try {
      const text = await req.text();
      if (text) body = JSON.parse(text);
    } catch {
      return json({ error: 'JSON inválido' }, 400);
    }
    const adId = typeof body.ad_id === 'string' ? body.ad_id.trim() : '';
    const ev = body.event === 'click' ? 'click' : body.event === 'impression' ? 'impression' : '';
    if (!adId || !ev) return json({ error: 'Faltan ad_id o event' }, 400);

    const visitor = typeof body.visitor_id === 'string' && body.visitor_id.trim().length >= 4
      ? body.visitor_id.trim().slice(0, 120)
      : ipHash;
    const project = typeof body.project === 'string' ? body.project.trim().slice(0, 60) : null;

    const { error } = await admin.rpc('record_ad_event', {
      p_ad_id: adId,
      p_event: ev,
      p_visitor_key: visitor,
      p_project: project,
      p_ip_hash: ipHash,
    });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true, visitorHash: ipHash });
  }

  if (req.method !== 'GET') return json({ error: 'Método no permitido' }, 405);

  const url = new URL(req.url);
  const project = (url.searchParams.get('project') ?? 'studiolexair').trim().toLowerCase() || 'studiolexair';
  const visitorParam = (url.searchParams.get('visitor') ?? '').trim().slice(0, 120);
  const path = url.searchParams.get('path') ?? '/';
  const nowMs = Date.now();

  const { data: rows, error } = await admin
    .from('web_ads')
    .select('*')
    .eq('active', true)
    .order('priority', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) return json({ error: error.message }, 500);

  const candidates = (rows ?? []).filter((ad) => {
    if (!isSafeUrl(ad.media_url) || !isSafeUrl(ad.target_url)) return false;
    if (ad.starts_at && Date.parse(ad.starts_at) > nowMs) return false;
    if (ad.ends_at && Date.parse(ad.ends_at) <= nowMs) return false;
    if (ad.target_mode !== 'all') {
      const targets = Array.isArray(ad.target_projects) ? ad.target_projects : [];
      if (!targets.some((t: string) => String(t).trim().toLowerCase() === project)) return false;
    }
    if (pathExcluded(path, ad.exclude_paths)) return false;
    return true;
  });

  if (candidates.length === 0) {
    return json({ ok: true, project, visitorHash: ipHash, ads: [], floating: null, inline: null });
  }

  const adIds = candidates.map((a) => a.id);
  const { data: reachByVisitor } = visitorParam.length >= 4
    ? await admin.from('web_ad_reach').select('ad_id, seen_count, last_seen_at, clicked_at, last_project').in('ad_id', adIds).eq('visitor_key', visitorParam)
    : { data: [] };
  const { data: reachByIp } = await admin
    .from('web_ad_reach')
    .select('ad_id, seen_count, last_seen_at, clicked_at, last_project')
    .in('ad_id', adIds)
    .eq('ip_hash', ipHash);

  const reachRows = [...(reachByVisitor ?? []), ...(reachByIp ?? [])];

  const eligible = candidates.filter((ad) => {
    const mode = ad.frequency_mode ?? 'cooldown';
    const dedupeCross = ad.dedupe_across_projects !== false;
    const cooldownMs = Math.max(1, Number(ad.cooldown_hours) || 24) * 3_600_000;

    const matchingReach = reachRows.filter((r) => {
      if (r.ad_id !== ad.id) return false;
      if (!dedupeCross && r.last_project && r.last_project.toLowerCase() !== project) return false;
      return true;
    });

    for (const r of matchingReach) {
      if (r.clicked_at) return false;
      if (mode === 'once' && (r.seen_count ?? 0) > 0) return false;
      if (mode === 'cooldown') {
        const lastSeenMs = Date.parse(r.last_seen_at);
        if (Number.isFinite(lastSeenMs) && lastSeenMs + cooldownMs > nowMs) return false;
      }
    }
    return true;
  });

  const floating = eligible.find((a) => a.placement !== 'inline') ?? null;
  const inline = eligible.find((a) => a.placement === 'inline') ?? null;

  return json({
    ok: true,
    project,
    visitorHash: ipHash,
    ads: eligible,
    floating,
    inline,
  });
});
