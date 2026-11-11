// Enlaces temporales de catálogo (24 h), uno por usuario.
// POST (con sesión): crea el enlace o actualiza el catálogo del enlace activo. Reparto round robin entre 10 bases D1.
// GET ?t=TOKEN (público): devuelve el catálogo mientras no haya caducado.
// Supabase guarda dueño, shard y caducidad. D1 guarda el contenido.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const CF_TOKEN = Deno.env.get('CLOUDFLARE_API_TOKEN') ?? '';
const CF_ACCOUNT = Deno.env.get('CLOUDFLARE_ACCOUNT_ID') ?? '';
// IDs de D1 en orden lexair-shard-01 .. lexair-shard-10 (separados por coma).
const SHARDS = (Deno.env.get('D1_SHARD_IDS') ?? '').split(',').map((x) => x.trim()).filter(Boolean);

const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_BODY = 200_000;
const MAX_PRODUCTS = 12;
// Orígenes de desarrollo (vite preview/dev) incluidos para pruebas locales.
const ALLOWED_ORIGINS = ['https://studiolexair.ddns.net', 'https://studiolexair.pages.dev', 'http://localhost:4173', 'http://localhost:5173'];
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

function randomToken(shard: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `s${String(shard).padStart(2, '0')}-${b64}`;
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

  // Enlace activo del usuario: se actualiza su contenido y mantiene su caducidad.
  const { data: active, error: actErr } = await admin
    .from('web_catalog_links')
    .select('token, shard, expires_at')
    .eq('owner_id', me.user.id)
    .gt('expires_at', new Date(now).toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (actErr) return json({ error: 'No pudimos revisar tu enlace. Intenta de nuevo.' }, 500, origin);

  if (active) {
    const expires = Date.parse(active.expires_at);
    await d1(active.shard, 'INSERT INTO catalogs (token, doc, expires_at) VALUES (?, ?, ?) ON CONFLICT(token) DO UPDATE SET doc = excluded.doc', [active.token, payload, expires]);
    return json({ url: `/catalogo/${active.token}`, expires_at: new Date(expires).toISOString(), reused: true }, 200, origin);
  }

  // Enlace nuevo: round robin entre bases D1 (secuencia de Postgres módulo 10).
  const { data: shard, error: shardErr } = await admin.rpc('catalog_next_shard');
  if (shardErr || typeof shard !== 'number') return json({ error: 'No pudimos crear el enlace. Intenta de nuevo.' }, 500, origin);

  const token = randomToken(shard);
  const expires = now + TTL_MS;
  // Limpieza de vencidos en esa base antes de insertar.
  await d1(shard, 'DELETE FROM catalogs WHERE expires_at < ?', [now]);
  await d1(shard, 'INSERT INTO catalogs (token, doc, expires_at) VALUES (?, ?, ?)', [token, payload, expires]);

  const { error: insErr } = await admin.from('web_catalog_links').insert({
    owner_id: me.user.id,
    token,
    shard,
    expires_at: new Date(expires).toISOString(),
  });
  if (insErr) {
    await d1(shard, 'DELETE FROM catalogs WHERE token = ?', [token]).catch(() => {});
    return json({ error: 'No pudimos guardar tu enlace. Intenta de nuevo.' }, 500, origin);
  }
  return json({ url: `/catalogo/${token}`, expires_at: new Date(expires).toISOString(), reused: false }, 201, origin);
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
    if (req.method === 'POST') return await handlePost(req, origin);
    return json({ error: 'Método no permitido.' }, 405, origin);
  } catch (e) {
    console.error('catalog-links', (e as Error).message);
    return json({ error: 'Error del servidor. Intenta de nuevo.' }, 500, origin);
  }
});
