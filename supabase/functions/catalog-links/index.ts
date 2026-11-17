// Catálogos temporales (24 h), uno por usuario, con nombre propio: /catalogo/nombre-del-negocio.
// POST (con sesión): crea o actualiza el catálogo del enlace activo (body: { doc, slug }).
// GET ?s=nombre (público): devuelve el catálogo por nombre. GET ?t=token: por token (enlaces antiguos).
// GET ?check=nombre: indica si el nombre está libre (si envías sesión, tu propio nombre cuenta como libre).
// POST ?action=purge (con clave): borra en las 10 bases D1 los catálogos vencidos. Lo llama pg_cron cada hora.
// Supabase guarda dueño, nombre, shard y caducidad. D1 guarda el contenido.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const CF_TOKEN = Deno.env.get('CLOUDFLARE_API_TOKEN') ?? '';
const PURGE_KEY = Deno.env.get('CATALOG_PURGE_KEY') ?? '';
const CF_ACCOUNT = Deno.env.get('CLOUDFLARE_ACCOUNT_ID') ?? '';
// IDs de D1 en orden lexair-shard-01 .. lexair-shard-10 (separados por coma).
const SHARDS = (Deno.env.get('D1_SHARD_IDS') ?? '').split(',').map((x) => x.trim()).filter(Boolean);

const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_BODY = 1_000_000; // caracteres (incluye imágenes en base64)
const MAX_PAGES = 12;
const MAX_OBJECTS = 150;
const ALLOWED_ORIGINS = new Set(['https://studiolexair.ddns.net', 'https://studiolexair.pages.dev']);
const PREVIEW_ORIGIN_RE = /^https:\/\/[a-z0-9-]+\.studiolexair\.pages\.dev$/;
const TOKEN_RE = /^s(\d{2})-[A-Za-z0-9_-]{20,40}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9_-]{2,39}$/;
const RESERVED = new Set([
  'admin', 'api', 'editor', 'catalogo', 'colaboradores', 'embajadores', 'login', 'registro', 'planes',
  'servicios', 'proceso', 'contacto', 'preguntas', 'condiciones', 'resumen', 'portafolio', 'inicio',
  'studiolexair', 'lexair', 'soporte', 'ayuda', 'admin-panel', 'www', 'mail', 'static', 'assets',
]);

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

function slugOk(s: string): boolean {
  return SLUG_RE.test(s) && !s.endsWith('-') && !RESERVED.has(s) && !/^s\d{2}-/.test(s);
}

function isAllowedOrigin(origin: string | null): origin is string {
  return Boolean(origin && (ALLOWED_ORIGINS.has(origin) || PREVIEW_ORIGIN_RE.test(origin)));
}

function corsHeaders(origin: string | null): Record<string, string> {
  const allow = isAllowedOrigin(origin) ? origin : 'https://studiolexair.ddns.net';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info, x-purge-key',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin',
  };
}

function safeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const max = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < max; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...corsHeaders(origin) },
  });
}

async function d1(shard: number, sql: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
  const id = SHARDS[shard - 1];
  if (!id) throw new Error('shard sin configurar');
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT}/d1/database/${id}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${CF_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql, params }),
    signal: AbortSignal.timeout(12_000),
  });
  const j = await r.json();
  if (!j.success) throw new Error(`d1 ${r.status} ${j.errors?.[0]?.message ?? ''}`.trim());
  return j.result?.[0]?.results ?? [];
}

// Forma del catálogo v2 (páginas con objetos en un lienzo). Las cadenas las valida el cliente y se muestran como texto.
function validDoc(doc: any): boolean {
  if (!doc || typeof doc !== 'object' || doc.v !== 2 || typeof doc.name !== 'string') return false;
  if (!Array.isArray(doc.pages) || doc.pages.length < 1 || doc.pages.length > MAX_PAGES) return false;
  for (const p of doc.pages) {
    if (!p || typeof p.id !== 'string' || !Array.isArray(p.objects) || p.objects.length > MAX_OBJECTS) return false;
    for (const o of p.objects) {
      if (!o || typeof o.type !== 'string' || ![o.x, o.y, o.w, o.h].every((n) => Number.isFinite(n))) return false;
    }
  }
  return true;
}

async function userFromJwt(req: Request): Promise<string | null> {
  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!jwt) return null;
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user) return null;
  return data.user.id;
}

async function handlePost(req: Request, origin: string | null): Promise<Response> {
  const uid = await userFromJwt(req);
  if (!uid) return json({ error: 'Inicia sesión para crear tu enlace.' }, 401, origin);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: 'El catálogo es demasiado grande. Quita o reduce alguna imagen.' }, 413, origin);
  let body: any;
  try { body = JSON.parse(raw); } catch { return json({ error: 'Datos inválidos.' }, 400, origin); }
  if (!validDoc(body?.doc)) return json({ error: 'El catálogo no tiene el formato esperado.' }, 400, origin);
  const slug = typeof body?.slug === 'string' ? body.slug : '';
  if (!slugOk(slug)) return json({ error: 'Ese nombre no sirve para el enlace. Usa letras, números, _ o -.' }, 400, origin);

  const payload = JSON.stringify(body.doc);
  const now = Date.now();
  // Alta atómica: candado por usuario y por nombre en Postgres. El shard (round robin) y el token los asigna la función SQL.
  const { data: claimRows, error: claimErr } = await admin.rpc('catalog_claim_link', {
    p_owner: uid,
    p_expires: new Date(now + TTL_MS).toISOString(),
    p_slug: slug,
  });
  if (claimErr) {
    if (/slug_taken/.test(claimErr.message) || claimErr.code === '23505') {
      return json({ error: 'Ese nombre ya lo usa otro negocio.', code: 'taken' }, 409, origin);
    }
    console.error('claim', claimErr.message);
    return json({ error: 'No pudimos crear el enlace. Intenta de nuevo.' }, 500, origin);
  }
  const claim = Array.isArray(claimRows) ? claimRows[0] : null;
  if (!claim) return json({ error: 'No pudimos crear el enlace. Intenta de nuevo.' }, 500, origin);

  const expires = Date.parse(claim.expires_at);
  try {
    await d1(Number(claim.shard), 'INSERT INTO catalogs (token, doc, expires_at) VALUES (?, ?, ?) ON CONFLICT(token) DO UPDATE SET doc = excluded.doc, expires_at = excluded.expires_at', [claim.token, payload, expires]);
  } catch (e) {
    if (claim.created) await admin.rpc('catalog_release_link', { p_token: claim.token });
    throw e;
  }
  return json({ url: `/catalogo/${slug}`, slug, expires_at: new Date(expires).toISOString(), reused: !claim.created }, claim.created ? 201 : 200, origin);
}

// Purga de catálogos vencidos en las 10 bases D1 en paralelo (omite enlaces permanentes).
async function handlePurge(req: Request, origin: string | null): Promise<Response> {
  const key = req.headers.get('x-purge-key') ?? '';
  if (!safeEqual(key, PURGE_KEY)) return json({ error: 'No autorizado.' }, 401, origin);
  const now = Date.now();
  const entries = await Promise.all(
    SHARDS.map(async (_id, idx): Promise<[string, string]> => {
      const i = idx + 1;
      const name = `shard-${String(i).padStart(2, '0')}`;
      try {
        await d1(i, 'DELETE FROM catalogs WHERE expires_at < ? AND expires_at < 3000000000000', [now]);
        return [name, 'ok'];
      } catch (e) {
        return [name, (e as Error).message.slice(0, 120)];
      }
    }),
  );
  return json({ purged: Object.fromEntries(entries) }, 200, origin);
}

async function readToken(token: string, shard: number, origin: string | null, expiresAt?: string | null, isPermanent = false): Promise<Response> {
  if (!isPermanent && expiresAt && Date.parse(expiresAt) < Date.now()) return json({ error: 'Este enlace caducó.' }, 410, origin);
  const rows = await d1(shard, 'SELECT doc, expires_at FROM catalogs WHERE token = ?', [token]);
  if (!rows.length) return json({ error: 'Enlace no encontrado.' }, 404, origin);
  if (!isPermanent && Number(rows[0].expires_at) < Date.now()) return json({ error: 'Este enlace caducó.' }, 410, origin);
  return new Response(String(rows[0].doc), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...corsHeaders(origin) },
  });
}

async function handleGet(req: Request, url: URL, origin: string | null): Promise<Response> {
  const check = url.searchParams.get('check');
  if (check !== null) {
    const s = check.toLowerCase();
    if (!slugOk(s)) return json({ available: false, reason: 'invalid' }, 200, origin);
    const { data: proj } = await admin.from('web_projects').select('slug').eq('slug', s).limit(1);
    if (proj && proj.length > 0) return json({ available: false, reason: 'taken' }, 200, origin);
    const { data } = await admin.from('web_catalog_links').select('owner_id, expires_at, is_permanent').eq('slug', s).limit(1);
    const row = data?.[0];
    if (!row || (!row.is_permanent && Date.parse(row.expires_at) < Date.now())) return json({ available: true }, 200, origin);
    const uid = await userFromJwt(req);
    if (uid && uid === row.owner_id) return json({ available: true, mine: true }, 200, origin);
    return json({ available: false, reason: 'taken' }, 200, origin);
  }

  const s = url.searchParams.get('s');
  if (s !== null) {
    if (!slugOk(s)) return json({ error: 'Enlace no encontrado.' }, 404, origin);
    const { data } = await admin.from('web_catalog_links').select('token, shard, expires_at, is_permanent').eq('slug', s).order('created_at', { ascending: false }).limit(1);
    const row = data?.[0];
    if (!row) return json({ error: 'Enlace no encontrado.' }, 404, origin);
    return readToken(row.token, Number(row.shard), origin, row.expires_at, Boolean(row.is_permanent));
  }

  const t = url.searchParams.get('t') ?? '';
  const m = TOKEN_RE.exec(t);
  if (!m) return json({ error: 'Enlace no válido.' }, 404, origin);
  return readToken(t, parseInt(m[1], 10), origin);
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
  try {
    const url = new URL(req.url);
    if (req.method === 'GET') return await handleGet(req, url, origin);
    if (req.method === 'POST' && url.searchParams.get('action') === 'purge') return await handlePurge(req, origin);
    if (req.method === 'POST') return await handlePost(req, origin);
    return json({ error: 'Método no permitido.' }, 405, origin);
  } catch (e) {
    console.error('catalog-links', (e as Error).message);
    return json({ error: 'Error del servidor. Intenta de nuevo.' }, 500, origin);
  }
});
