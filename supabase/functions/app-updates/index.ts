// Edge Function pública para consultar versiones de apps nativas (AVS, Lexair Download, etc.),
// SHA-256 verificable, changelog y contador anónimo de descargas / interés.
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  if (req.method === 'POST') {
    let body: { app_slug?: string; event?: string } = {};
    try {
      const text = await req.text();
      if (text) body = JSON.parse(text);
    } catch {
      return json({ error: 'JSON inválido' }, 400);
    }
    const slug = typeof body.app_slug === 'string' ? body.app_slug.trim().toLowerCase() : '';
    const ev = body.event === 'interest' ? 'interest' : 'download';
    if (!slug || !/^[a-z0-9-]{2,40}$/.test(slug)) return json({ error: 'app_slug inválido' }, 400);

    const { error } = await admin.rpc('record_release_metric', {
      p_app_slug: slug,
      p_event: ev,
    });
    if (error) return json({ error: error.message }, 400);

    const { data: row } = await admin
      .from('web_app_releases')
      .select('downloads_count, interest_count')
      .eq('app_slug', slug)
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const total = ev === 'interest' ? Number(row?.interest_count ?? 0) : Number(row?.downloads_count ?? 0);
    return json({ ok: true, app_slug: slug, event: ev, total });
  }

  if (req.method !== 'GET') return json({ error: 'Método no permitido' }, 405);

  const url = new URL(req.url);
  const app = (url.searchParams.get('app') ?? 'all').trim().toLowerCase();

  let q = admin
    .from('web_app_releases')
    .select('id, app_slug, app_name, version, platform, status_label, download_url, sha256, file_size_label, changelog, downloads_count, interest_count, created_at')
    .eq('active', true)
    .order('created_at', { ascending: false });

  if (app !== 'all') q = q.eq('app_slug', app);

  const { data, error } = await q;
  if (error) return json({ error: error.message }, 500);

  const releases = data ?? [];
  const latest = releases[0] ?? null;

  return json({
    ok: true,
    app,
    latest_version: latest?.version ?? null,
    status_label: latest?.status_label ?? null,
    download_url: latest?.download_url ?? null,
    sha256: latest?.sha256 ?? null,
    file_size_label: latest?.file_size_label ?? null,
    changelog: latest?.changelog ?? [],
    downloads_count: latest?.downloads_count ?? 0,
    interest_count: latest?.interest_count ?? 0,
    latest,
    releases,
  });
});
