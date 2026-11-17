// Edge Function pública v3 para StudioLexair Ads:
// - GET: filtra por proyecto, dispositivo, idioma, ventana horaria y deduplicación por visitante / IP SHA-256.
// - A/B testing automático (50/50 determinista cuando comparten `ab_group`).
// - Modo QA (`?preview=<ad_id>`): ignora frecuencia/cooldown para previsualizar el anuncio al instante.
// - POST: registra impresiones/clics en `web_ads`, `web_ad_reach` y `web_ad_project_stats`.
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

function detectDevice(req: Request, explicit: string | null): { isMobile: boolean; isAndroid: boolean; isWindows: boolean } {
  const d = (explicit ?? '').trim().toLowerCase();
  const ua = (req.headers.get('user-agent') ?? '').toLowerCase();
  const isAndroid = d === 'android' || /android/.test(ua);
  const isWindows = d === 'windows' || /windows/.test(ua);
  const isMobile = d === 'mobile' || isAndroid || /iphone|ipad|ipod|mobile/.test(ua);
  return { isMobile, isAndroid, isWindows };
}

function detectLang(req: Request, explicit: string | null): string {
  const raw = (explicit || req.headers.get('accept-language') || 'es').trim().toLowerCase();
  return raw.slice(0, 2) || 'es';
}

function fnv1aHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function matchesDevice(targets: unknown, dev: { isMobile: boolean; isAndroid: boolean; isWindows: boolean }): boolean {
  if (!Array.isArray(targets) || targets.length === 0) return true;
  return targets.some((t) => {
    const v = String(t).trim().toLowerCase();
    if (v === 'all' || !v) return true;
    if (v === 'mobile') return dev.isMobile;
    if (v === 'desktop') return !dev.isMobile;
    if (v === 'android') return dev.isAndroid;
    if (v === 'windows') return dev.isWindows;
    return false;
  });
}

function matchesLang(targets: unknown, lang: string): boolean {
  if (!Array.isArray(targets) || targets.length === 0) return true;
  return targets.some((t) => {
    const v = String(t).trim().toLowerCase();
    return !v || v === 'all' || v === lang;
  });
}

function projectMatchesTargets(targets: unknown, project: string): boolean {
  if (!Array.isArray(targets)) return false;
  const aliases = project === 'stock-desk' || project === 'stockdesk' ? ['stock-desk', 'stockdesk'] : [project];
  return targets.some((t) => aliases.includes(String(t).trim().toLowerCase()));
}

function isSafeUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  const t = url.trim();
  return t.startsWith('https://') || (t.startsWith('/') && !t.startsWith('//'));
}

function pathExcluded(pathname: string, excludes: string[] | null): boolean {
  const norm = (pathname || '/').toLowerCase();
  const list = Array.isArray(excludes) && excludes.length ? excludes : ['/admin', '/embajadores/panel', '/colaboradores/panel', '/editor', '/contrato', '/checkout', '/pago'];
  return list.some((p) => {
    const clean = String(p || '').trim().toLowerCase();
    return clean.length > 0 && norm.startsWith(clean);
  });
}

function pathAllowed(pathname: string, targets: unknown): boolean {
  if (!Array.isArray(targets) || targets.length === 0) return true;
  const cleanList = targets.map((p) => String(p || '').trim().toLowerCase()).filter(Boolean);
  if (cleanList.length === 0) return true;
  const norm = (pathname || '/').toLowerCase();
  return cleanList.some((p) => (p === '/' ? norm === '/' : norm === p || norm.startsWith(`${p}/`) || norm.startsWith(p)));
}

function normalizeProjectSlug(project: string | null | undefined): string {
  const clean = String(project ?? '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (clean === 'stock-desk') return 'stockdesk';
  return clean;
}

function recordProjectPing(project: string | null | undefined, source: string) {
  const clean = normalizeProjectSlug(project);
  if (clean.length < 2 || clean === 'all') return;
  const src = source === 'adsjs' || source === 'ads.js' ? 'ads.js' : source === 'app' ? 'app' : 'api';
  void admin.rpc('record_ad_ping', { p_project: clean, p_source: src }).then(() => {}, () => {});
}

interface VerifiedTargetResult {
  slug: string;
  title: string;
  url: string;
  http_status: number | null;
  code_detected: boolean;
  code_method: 'html' | 'bundle' | 'none';
  last_seen_at: string | null;
  last_source: string | null;
  hits_count: number;
  impressions: number;
  unique_users: number;
  clicks: number;
  status: 'connected' | 'code_ready' | 'unreachable' | 'missing';
  detail: string;
}

async function probeProjectUrl(url: string): Promise<{ httpStatus: number | null; codeDetected: boolean; codeMethod: 'html' | 'bundle' | 'none' }> {
  if (!url || !url.startsWith('https://')) {
    return { httpStatus: null, codeDetected: false, codeMethod: 'none' };
  }
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'User-Agent': 'StudioLexair-Verify/1.0' },
      signal: AbortSignal.timeout(4000),
    });
    const httpStatus = res.status;
    if (!res.ok) return { httpStatus, codeDetected: false, codeMethod: 'none' };
    const html = (await res.text()).slice(0, 450_000);
    if (
      /\/ads\.js\b/i.test(html) ||
      /studiolexair\.ddns\.net\/ads\.js/i.test(html) ||
      /functions\/v1\/ads-feed/i.test(html)
    ) {
      return { httpStatus, codeDetected: true, codeMethod: 'html' };
    }

    const candidates = new Set<string>();
    const scriptMatches = html.matchAll(/(?:src|href)=["']([^"']+\.js(?:\?[^"']*)?)["']/gi);
    for (const m of scriptMatches) candidates.add(m[1]);
    const nextChunkMatches = html.matchAll(/((?:\/_next\/static\/|\/assets\/)[^"'\\\s<>]+\.js)/gi);
    for (const m of nextChunkMatches) candidates.add(m[1]);

    const resolved = Array.from(candidates)
      .filter((s) => !/studiolexair\.ddns\.net\/ads\.js/i.test(s))
      .slice(0, 8)
      .map((src) => {
        try {
          return new URL(src, url).toString();
        } catch {
          return null;
        }
      })
      .filter((u): u is string => Boolean(u && u.startsWith('https://')));

    let foundInBundle = false;
    await Promise.all(
      resolved.map(async (jsUrl) => {
        if (foundInBundle) return;
        try {
          const jr = await fetch(jsUrl, {
            method: 'GET',
            headers: { 'User-Agent': 'StudioLexair-Verify/1.0' },
            signal: AbortSignal.timeout(3000),
          });
          if (!jr.ok) return;
          const body = (await jr.text()).slice(0, 650_000);
          if (
            body.includes('ads-feed') ||
            body.includes('studiolexair.ddns.net/ads.js')
          ) {
            foundInBundle = true;
          }
        } catch {
          /* ignorar chunk inaccesible */
        }
      }),
    );

    if (foundInBundle) return { httpStatus, codeDetected: true, codeMethod: 'bundle' };
    return { httpStatus, codeDetected: false, codeMethod: 'none' };
  } catch {
    return { httpStatus: null, codeDetected: false, codeMethod: 'none' };
  }
}

function toAbsoluteMediaUrl(url: string): string {
  const t = url.trim();
  if (t.startsWith('/') && !t.startsWith('//')) return `https://studiolexair.ddns.net${t}`;
  return t;
}

async function handleVerifyProjects(): Promise<Response> {
  const [projRes, statsRes, pingRes] = await Promise.all([
    admin.from('web_projects').select('slug, title, project_url, active').eq('active', true).order('sort_order', { ascending: true }),
    admin.from('web_ad_project_stats').select('project, impressions, unique_users, clicks'),
    admin.from('web_ad_project_pings').select('project, last_seen_at, last_source, hits_count'),
  ]);

  const targetsMap = new Map<string, { slug: string; title: string; url: string }>();
  targetsMap.set('studiolexair', {
    slug: 'studiolexair',
    title: 'Studio Lexair',
    url: 'https://studiolexair.ddns.net/',
  });
  for (const row of (projRes.data ?? []) as Array<{ slug: string; title: string; project_url: string }>) {
    const s = normalizeProjectSlug(row.slug);
    if (!s || targetsMap.has(s)) continue;
    targetsMap.set(s, { slug: s, title: row.title || s, url: row.project_url || '' });
  }

  const statsMap = new Map<string, { impressions: number; unique_users: number; clicks: number }>();
  for (const s of (statsRes.data ?? []) as Array<{ project: string; impressions: number; unique_users: number; clicks: number }>) {
    const key = normalizeProjectSlug(s.project);
    const prev = statsMap.get(key) ?? { impressions: 0, unique_users: 0, clicks: 0 };
    statsMap.set(key, {
      impressions: prev.impressions + Number(s.impressions || 0),
      unique_users: prev.unique_users + Number(s.unique_users || 0),
      clicks: prev.clicks + Number(s.clicks || 0),
    });
  }

  const pingMap = new Map<string, { last_seen_at: string; last_source: string; hits_count: number }>();
  for (const p of (pingRes.data ?? []) as Array<{ project: string; last_seen_at: string; last_source: string; hits_count: number }>) {
    pingMap.set(normalizeProjectSlug(p.project), p);
  }

  const targets = Array.from(targetsMap.values());
  const results: VerifiedTargetResult[] = await Promise.all(
    targets.map(async (t) => {
      const probe = await probeProjectUrl(t.url);
      const st = statsMap.get(t.slug) ?? { impressions: 0, unique_users: 0, clicks: 0 };
      const pg = pingMap.get(t.slug);
      const hitsCount = Number(pg?.hits_count ?? 0);
      const hasSignal = hitsCount > 0 || st.impressions > 0;

      let status: VerifiedTargetResult['status'] = 'missing';
      let detail = 'Sin script/API detectado en portada ni pings aún';
      if (hasSignal) {
        status = 'connected';
        if (probe.codeDetected && st.impressions > 0) {
          detail = `Código en ${probe.codeMethod === 'html' ? 'HTML' : 'app JS'} + ${st.unique_users || st.impressions} pers.`;
        } else if (probe.codeDetected) {
          detail = `Código detectado + ${hitsCount} pings (${pg?.last_source ?? 'api'})`;
        } else {
          detail = st.impressions > 0
            ? `Tráfico activo: ${st.unique_users || st.impressions} pers. (${st.impressions} vistas)`
            : `Señal recibida (${hitsCount} pings vía ${pg?.last_source ?? 'api'})`;
        }
      } else if (probe.codeDetected) {
        status = 'code_ready';
        detail = `Código detectado (${probe.codeMethod === 'html' ? 'script en HTML' : 'bundle JS'}), sin visitas aún`;
      } else if (probe.httpStatus === null || probe.httpStatus >= 400) {
        status = 'unreachable';
        detail = probe.httpStatus ? `HTTP ${probe.httpStatus}` : 'Sin respuesta al verificar URL';
      }

      return {
        slug: t.slug,
        title: t.title,
        url: t.url,
        http_status: probe.httpStatus,
        code_detected: probe.codeDetected,
        code_method: probe.codeMethod,
        last_seen_at: pg?.last_seen_at ?? null,
        last_source: pg?.last_source ?? null,
        hits_count: hitsCount,
        impressions: st.impressions,
        unique_users: st.unique_users,
        clicks: st.clicks,
        status,
        detail,
      };
    }),
  );

  return json({ ok: true, checked_at: new Date().toISOString(), projects: results });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  const ipHash = await computeIpHash(req);

  if (req.method === 'POST') {
    let body: { ad_id?: string; event?: string; visitor_id?: string; project?: string; source?: string } = {};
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
    const rawProject = typeof body.project === 'string' ? body.project.trim().slice(0, 60) : null;
    const project = rawProject ? (normalizeProjectSlug(rawProject) || rawProject) : null;
    const src = typeof body.source === 'string' ? body.source.trim().toLowerCase() : 'api';

    const { error } = await admin.rpc('record_ad_event', {
      p_ad_id: adId,
      p_event: ev,
      p_visitor_key: visitor,
      p_project: project,
      p_ip_hash: ipHash,
    });
    if (error) return json({ error: error.message }, 400);
    recordProjectPing(project, src);
    return json({ ok: true, visitorHash: ipHash });
  }

  if (req.method !== 'GET') return json({ error: 'Método no permitido' }, 405);

  const url = new URL(req.url);
  if (url.searchParams.get('op') === 'verify') {
    return await handleVerifyProjects();
  }

  const project = normalizeProjectSlug(url.searchParams.get('project') ?? 'studiolexair') || 'studiolexair';
  const visitorParam = (url.searchParams.get('visitor') ?? '').trim().slice(0, 120);
  const path = url.searchParams.get('path') ?? '/';
  const previewId = (url.searchParams.get('preview') ?? '').trim();
  const srcParam = (url.searchParams.get('source') ?? '').trim().toLowerCase();
  const noPing = url.searchParams.get('noping') === '1';
  const device = detectDevice(req, url.searchParams.get('device'));
  const lang = detectLang(req, url.searchParams.get('lang'));
  const nowMs = Date.now();

  if (!previewId && !noPing) {
    recordProjectPing(project, srcParam || 'api');
  }

  if (previewId && /^[0-9a-f-]{36}$/i.test(previewId)) {
    const { data: prevRows } = await admin.from('web_ads').select('*').eq('id', previewId).limit(1);
    const prevAd = prevRows?.[0] ?? null;
    if (prevAd && isSafeUrl(prevAd.media_url) && isSafeUrl(prevAd.target_url)) {
      const qaAd = {
        ...prevAd,
        media_url: toAbsoluteMediaUrl(prevAd.media_url),
        poster_url: prevAd.poster_url && isSafeUrl(prevAd.poster_url) ? toAbsoluteMediaUrl(prevAd.poster_url) : prevAd.poster_url,
        delay_seconds: 0,
        active: true,
      };
      return json({
        ok: true,
        project,
        preview: true,
        visitorHash: ipHash,
        ads: [qaAd],
        floating: qaAd.placement !== 'inline' ? qaAd : null,
        inline: qaAd.placement === 'inline' ? qaAd : null,
      });
    }
  }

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
      if (!projectMatchesTargets(ad.target_projects, project)) return false;
    }
    if (!matchesDevice(ad.target_devices, device)) return false;
    if (!matchesLang(ad.target_langs, lang)) return false;
    if (!pathAllowed(path, ad.target_paths)) return false;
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

  let eligible = candidates.filter((ad) => {
    const mode = ad.frequency_mode ?? 'cooldown';
    const dedupeCross = ad.dedupe_across_projects !== false;
    const cooldownMs = Math.max(1, Number(ad.cooldown_hours) || 24) * 3_600_000;

    const matchingReach = reachRows.filter((r) => {
      if (r.ad_id !== ad.id) return false;
      if (!dedupeCross && r.last_project && normalizeProjectSlug(r.last_project) !== project) return false;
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

  // Reparto A/B determinista (50/50) para grupos con ab_group no vacío
  const seenGroups = new Set<string>();
  const seed = visitorParam || ipHash;
  const abPicked: typeof eligible = [];
  for (const ad of eligible) {
    const grp = typeof ad.ab_group === 'string' ? ad.ab_group.trim().toLowerCase() : '';
    if (!grp) {
      abPicked.push(ad);
      continue;
    }
    if (seenGroups.has(grp)) continue;
    seenGroups.add(grp);
    const variants = eligible.filter((x) => String(x.ab_group ?? '').trim().toLowerCase() === grp);
    const idx = fnv1aHash(`${seed}|${grp}`) % variants.length;
    abPicked.push(variants[idx]);
  }
  eligible = abPicked.map((ad) => ({
    ...ad,
    media_url: toAbsoluteMediaUrl(ad.media_url),
    poster_url: ad.poster_url && isSafeUrl(ad.poster_url) ? toAbsoluteMediaUrl(ad.poster_url) : ad.poster_url,
  }));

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
