// Enlaces temporales de catálogo (24 h), uno por usuario.
// POST (con sesión): crea el enlace o actualiza el catálogo del enlace activo. Reparto round robin entre 10 bases D1.
// GET ?t=TOKEN (público): devuelve el catálogo mientras no haya caducado.
// Supabase guarda dueño, shard y caducidad. D1 guarda el contenido.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const CF_TOKEN = Deno.env.get('CLOUDFLARE_API_TOKEN') ?? '';
const PURGE_KEY = Deno.env.get('CATALOG_PURGE_KEY') ?? '';
const CF_ACCOUNT = Deno.env.get('CLOUDFLARE_ACCOUNT_ID') ?? '';
// IDs de D1 en orden lexair-shard-01 .. lexair-shard-10 (separados por coma).
const SHARDS = (Deno.env.get('D1_SHARD_IDS') ?? '').split(',').map((x) => x.trim()).filter(Boolean);

const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_BODY = 200_000;
const MAX_PRODUCTS = 12;
const ALLOWED_ORIGINS = ['https://studiolexair.ddns.net', 'https://studiolexair.pages.dev'];
const TOKEN_RE = /^s(\d{2})-[A-Za-z0-9_-]{20,40}$/;

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

function corsHeaders(origin: string | null): Record<string, string> {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin',
  };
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
  });
  const j = await r.json();
  if (!j.success) throw new Error(`d1 ${r.status} ${j.errors?.[0]?.message ?? ''}`.trim());
  return j.result?.[0]?.results ?? [];
}

// Validación de forma: el editor manda brand, hero, nav, sections, products, colors y cart.
function validDoc(doc: any): boolean {
  if (!doc || typeof doc !== 'object') return false;
  if (!doc.brand || typeof doc.brand.name !== 'string') return false;
  if (!doc.hero || typeof doc.hero.title !== 'string') return false;
  if (!Array.isArray(doc.products) || doc.products.length > MAX_PRODUCTS) return false;
  if (!Array.isArray(doc.nav) || !Array.isArray(doc.sections)) return false;
  return true;
}

async function handlePost(req: Request, origin: string | null): Promise<Response> {
  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!jwt) return json({ error: 'Inicia sesión para crear tu enlace.' }, 401, origin);
  const { data: me, error: meErr } = await admin.auth.getUser(jwt);
  if (meErr || !me.user) return json({ error: 'Tu sesión venció. Vuelve a entrar.' }, 401, origin);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: 'El catálogo es demasiado grande.' }, 413, origin);
  let body: any;
  try { body = JSON.parse(raw); } catch { return json({ error: 'Datos inválidos.' }, 400, origin); }
  if (!validDoc(body?.doc)) return json({ error: 'El catálogo no tiene el formato esperado.' }, 400, origin);
  const payload = JSON.stringify(body.doc);
  const now = Date.now();

  // Alta atómica: un candado por usuario en Postgres. Si ya hay enlace activo, se devuelve ese (sin duplicar).
  // El shard (round robin) y el token los asigna la función SQL dentro del candado.
  const { data: claimRows, error: claimErr } = await admin.rpc('catalog_claim_link', {
    p_owner: me.user.id,
    p_expires: new Date(now + TTL_MS).toISOString(),
  });
  const claim = Array.isArray(claimRows) ? claimRows[0] : null;
  if (claimErr || !claim) return json({ error: 'No pudimos crear el enlace. Intenta de nuevo.' }, 500, origin);

  const expires = Date.parse(claim.expires_at);
  try {
    // Escribe o actualiza el contenido en la base D1 del enlace (upsert por token).
    await d1(Number(claim.shard), 'INSERT INTO catalogs (token, doc, expires_at) VALUES (?, ?, ?) ON CONFLICT(token) DO UPDATE SET doc = excluded.doc, expires_at = excluded.expires_at', [claim.token, payload, expires]);
  } catch (e) {
    if (claim.created) await admin.rpc('catalog_release_link', { p_token: claim.token });
    throw e;
  }
  return json({ url: `/catalogo/${claim.token}`, expires_at: new Date(expires).toISOString(), reused: !claim.created }, claim.created ? 201 : 200, origin);
}

// Purga de catálogos vencidos en las 10 bases D1. La llama pg_cron cada hora con la clave de Vault.
async function handlePurge(req: Request, origin: string | null): Promise<Response> {
  const key = req.headers.get('x-purge-key') ?? '';
  if (!PURGE_KEY || key.length !== PURGE_KEY.length || key !== PURGE_KEY) return json({ error: 'No autorizado.' }, 401, origin);
  const now = Date.now();
  const results: Record<string, string> = {};
  for (let i = 1; i <= SHARDS.length; i++) {
    try {
      await d1(i, 'DELETE FROM catalogs WHERE expires_at < ?', [now]);
      results[`shard-${String(i).padStart(2, '0')}`] = 'ok';
    } catch (e) {
      results[`shard-${String(i).padStart(2, '0')}`] = (e as Error).message.slice(0, 120);
    }
  }
  return json({ purged: results }, 200, origin);
}

async function handleGet(url: URL, origin: string | null): Promise<Response> {
  const t = url.searchParams.get('t') ?? '';
  const m = TOKEN_RE.exec(t);
  if (!m) return json({ error: 'Enlace no válido.' }, 404, origin);
  const shard = parseInt(m[1], 10);
  const rows = await d1(shard, 'SELECT doc, expires_at FROM catalogs WHERE token = ?', [t]);
  if (!rows.length) return json({ error: 'Enlace no encontrado.' }, 404, origin);
  if (Number(rows[0].expires_at) < Date.now()) return json({ error: 'Este enlace caducó.' }, 410, origin);
  return new Response(String(rows[0].doc), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...corsHeaders(origin) },
  });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
  try {
    const url = new URL(req.url);
    if (req.method === 'GET') return await handleGet(url, origin);
    if (req.method === 'POST' && url.searchParams.get('action') === 'purge') return await handlePurge(req, origin);
    if (req.method === 'POST') return await handlePost(req, origin);
    return json({ error: 'Método no permitido.' }, 405, origin);
  } catch (e) {
    console.error('catalog-links', (e as Error).message);
    return json({ error: 'Error del servidor. Intenta de nuevo.' }, 500, origin);
  }
});
