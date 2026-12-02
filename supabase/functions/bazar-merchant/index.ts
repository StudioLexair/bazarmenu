// Edge Function de Bazar:
// - GET  ?check=slug               -> Comprueba disponibilidad del enlace /<slug>
// - POST ?action=signup            -> Crea cuenta confirmada (o valida contraseña si el correo ya existe),
//                                     abre el negocio con 700 BAZR (7 días) + 7,000 BAZ acumulativos
//                                     y registra el bono inicial en bazar_credit_ledger.
// - POST ?action=create_business   -> Crea un negocio adicional para un usuario autenticado.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

const ALLOWED_ORIGINS = new Set([
  'https://bazarmenu.pages.dev',
  'https://bazarmenu.ddns.net',
  'https://bazar-menu-oficial.pages.dev',
  'https://bazar.ddns.net',
]);
const PREVIEW_ORIGIN_RE = /^https:\/\/[a-z0-9-]+\.(bazarmenu|bazar-menu-oficial)\.pages\.dev$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,48}$/;
const RESERVED_SLUGS = new Set([
  'registro', 'acceder', 'login', 'panel', 'admin', 'tienda', 'bienvenida', 'ayuda', 'planes',
  'condiciones', 'privacidad', 'api', 'soporte', 'todos', 'bazar', 'studiolexair', 'lexair', 'www', 'static', 'assets',
]);

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function isAllowedOrigin(origin: string | null): origin is string {
  return Boolean(origin && (ALLOWED_ORIGINS.has(origin) || PREVIEW_ORIGIN_RE.test(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin)));
}

function corsHeaders(origin: string | null): Record<string, string> {
  const allow = isAllowedOrigin(origin) ? origin : 'https://bazarmenu.pages.dev';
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
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...corsHeaders(origin),
    },
  });
}

function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function isSlugValid(s: string): boolean {
  return SLUG_RE.test(s) && !s.endsWith('-') && !RESERVED_SLUGS.has(s);
}

async function isSlugAvailable(s: string): Promise<{ available: boolean; reason?: string }> {
  if (!isSlugValid(s)) return { available: false, reason: 'invalid' };
  const { data: b } = await admin.from('bazar_businesses').select('id').eq('slug', s).limit(1);
  if (b && b.length > 0) {
    return { available: false, reason: 'taken' };
  }
  return { available: true };
}

function randomCode(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

async function provisionBusiness(ownerId: string, payload: Record<string, unknown>, email: string) {
  const name = String(payload.name ?? '').trim().slice(0, 80);
  if (name.length < 2) throw new Error('Escribe el nombre de tu negocio (mínimo 2 caracteres).');

  let slug = slugify(String(payload.slug ?? name));
  if (!isSlugValid(slug)) slug = `tienda-${crypto.randomUUID().slice(0, 6)}`;
  const check = await isSlugAvailable(slug);
  if (!check.available) {
    if (payload.slug && String(payload.slug).trim()) {
      throw new Error(`El enlace /${slug} ya está en uso. Elige otro nombre o agrega tu ciudad.`);
    }
    slug = `${slug.slice(0, 40)}-${crypto.randomUUID().slice(0, 4)}`;
  }

  const category = String(payload.category ?? 'Tienda general').trim() || 'Tienda general';
  const catalogMode = payload.catalog_mode === 'external' ? 'external' : 'bazar';
  const externalUrl = catalogMode === 'external' ? String(payload.external_url ?? '').trim() : '';
  if (catalogMode === 'external' && !/^https?:\/\//i.test(externalUrl)) {
    throw new Error('Escribe una dirección web válida que empiece con https://.');
  }

  const country = String(payload.country ?? 'Cuba').trim().slice(0, 60) || 'Cuba';
  const province = String(payload.province ?? 'Villa Clara').trim().slice(0, 60) || 'Villa Clara';
  const municipality = String(payload.municipality ?? '').trim().slice(0, 80);
  const phone = String(payload.phone ?? '').trim().slice(0, 32);
  if (phone.replace(/\D/g, '').length < 6) {
    throw new Error('Escribe un número de teléfono o WhatsApp válido.');
  }

  const now = Date.now();
  const isAdminAccount = email.toLowerCase() === 'studio.lexair@gmail.com';
  const dailyRate = 100;
  const initialBazr = isAdminAccount ? 75000 : 700;
  const initialBaz = isAdminAccount ? 750000 : 7000;
  const activeUntil = new Date(now + (initialBazr / dailyRate) * 24 * 60 * 60 * 1000).toISOString();

  const { data: biz, error: bizErr } = await admin
    .from('bazar_businesses')
    .insert({
      owner_id: ownerId,
      slug,
      name,
      description: String(payload.description ?? '').trim().slice(0, 1200),
      categories: [category],
      catalog_mode: catalogMode,
      external_url: externalUrl,
      country,
      province,
      municipality,
      orders_phone: phone,
      whatsapp_phone: phone,
      contact_email: email,
      plan_tier: 'bazar',
      credits_cup: initialBazr,
      daily_rate_cup: dailyRate,
      bazr_credits: initialBazr,
      bazr_daily_rate: dailyRate,
      baz_credits: initialBaz,
      store_style: 'clasico',
      trial_ends_at: activeUntil,
      active_until: activeUntil,
      last_deduction_at: new Date(now).toISOString(),
      status: 'activo',
      verified: false,
      is_listed: true,
      referral_code: randomCode('BZ'),
    })
    .select('*')
    .single();

  if (bizErr || !biz) {
    console.error('provisionBusiness insert', bizErr?.message);
    throw new Error('No pudimos crear la ficha del negocio. Intenta de nuevo.');
  }

  await admin.from('bazar_credit_ledger').insert([
    {
      business_id: biz.id,
      wallet: 'bazr',
      kind: 'bono_prueba',
      amount_cup: initialBazr,
      days_delta: Math.round(initialBazr / dailyRate),
      balance_after_cup: initialBazr,
      cycle_id: 'prueba_7d',
      reference: isAdminAccount ? 'ADMIN-BAZR' : 'BIENVENIDA-700-BAZR',
      note: isAdminAccount
        ? 'Saldo administrador · 75,000 BAZR de permanencia'
        : 'Bono de bienvenida · 700 BAZR (7 días a 100 BAZR/día)',
      status: 'aplicado',
    },
    {
      business_id: biz.id,
      wallet: 'baz',
      kind: 'bono_baz',
      amount_cup: initialBaz,
      days_delta: 0,
      balance_after_cup: initialBaz,
      cycle_id: 'alta_baz',
      reference: isAdminAccount ? 'ADMIN-BAZ' : 'BAZ-INICIAL',
      note: isAdminAccount
        ? 'Saldo administrador · 750,000 BAZ de uso y Modo Agente'
        : 'Bono inicial · 7,000 BAZ (1 BAZR = 10 BAZ · 1,000 BAZ/día)',
      status: 'aplicado',
    },
  ]);

  if (catalogMode === 'bazar') {
    await admin.from('bazar_store_categories').insert({
      business_id: biz.id,
      name: 'Destacados',
      sort_order: 0,
      active: true,
    });
  }

  // Official services project: registration events never go to Studio's web_leads.
  const servicesUrl = Deno.env.get('BAZAR_SERVICES_URL');
  const servicesKey = Deno.env.get('BAZAR_SERVICES_SERVICE_KEY');
  if (servicesUrl && servicesKey) {
    const services = createClient(servicesUrl, servicesKey, { auth: { persistSession: false, autoRefreshToken: false } });
    await services.from('bazar_onboarding_events').insert({ business_id: biz.id, owner_id: ownerId,
      event_type: 'merchant_registered', payload: { name, slug, email, category, country, province } })
      .then(() => undefined, () => undefined);
  }

  return biz;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin');
  if (origin && !isAllowedOrigin(origin)) return json({ error: 'Origen no autorizado.' }, 403, origin);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });

  try {
    const url = new URL(req.url);

    if (req.method === 'GET') {
      const check = url.searchParams.get('check');
      if (check !== null) {
        const clean = slugify(check);
        return json({ slug: clean, ...(await isSlugAvailable(clean)) }, 200, origin);
      }
      return json({ ok: true, service: 'bazar-merchant' }, 200, origin);
    }

    if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405, origin);

    const action = url.searchParams.get('action') ?? 'signup';
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return json({ error: 'Datos inválidos.' }, 400, origin);

    if (action === 'agent_enhance') {
      const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
      const { data: auth, error: authError } = await admin.auth.getUser(jwt);
      if (authError || !auth.user) return json({ error: 'Inicia sesión.' }, 401, origin);
      const { data: business } = await admin.from('bazar_businesses').select('owner_id')
        .eq('id', String(body.business_id ?? '')).maybeSingle();
      if (!business || business.owner_id !== auth.user.id) return json({ error: 'Sin permisos.' }, 403, origin);
      const config = (body.config ?? {}) as Record<string, unknown>;
      let endpoint: URL;
      try { endpoint = new URL(String(config.api_endpoint ?? '')); }
      catch { return json({ error: 'Endpoint inválido.' }, 400, origin); }
      // Explicit provider allowlist prevents SSRF, redirects and calls to internal services.
      const providers = new Set(['api.openai.com', 'api.groq.com', 'api.deepseek.com',
        'api.mistral.ai', 'openrouter.ai', 'api.together.xyz', 'api.fireworks.ai',
        'generativelanguage.googleapis.com']);
      if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password ||
          (endpoint.port && endpoint.port !== '443') || !providers.has(endpoint.hostname)) {
        return json({ error: 'Usa HTTPS con un proveedor compatible: OpenAI, Groq, DeepSeek, Mistral, OpenRouter, Together, Fireworks o Gemini.' }, 400, origin);
      }
      const apiKey = String(config.api_key ?? '').trim();
      if (!apiKey || apiKey.length > 4096) return json({ error: 'Clave inválida.' }, 400, origin);
      try {
        const upstream = await fetch(endpoint.href, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
          headers: { 'content-type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ model: String(config.api_model || 'gpt-4o-mini').slice(0, 120),
            messages: [{ role: 'system', content: 'Eres un asistente comercial breve en español. Responde en máximo dos párrafos.' },
              { role: 'user', content: String(body.instruction ?? '').slice(0, 4000) }],
            temperature: 0.6, max_tokens: 260 }),
        });
        if (!upstream.ok) return json({ error: 'El proveedor externo no está disponible. El motor incluido sigue funcionando.' }, 502, origin);
        const result = await upstream.json();
        const content = String(result?.choices?.[0]?.message?.content ?? '').slice(0, 8000);
        return json({ choices: [{ message: { content } }] }, 200, origin);
      } catch {
        return json({ error: 'No se pudo contactar con el proveedor. Los cambios locales ya se ejecutaron.' }, 502, origin);
      }
    }

    if (action === 'create_business') {
      const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
      if (!jwt) return json({ error: 'Inicia sesión para crear tu negocio.' }, 401, origin);
      const { data, error } = await admin.auth.getUser(jwt);
      if (error || !data.user) return json({ error: 'Sesión expirada. Vuelve a acceder.' }, 401, origin);
      const biz = await provisionBusiness(data.user.id, body, data.user.email ?? '');
      return json({ ok: true, business: biz }, 201, origin);
    }

    if (action === 'signup') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: 'Escribe un correo electrónico válido.' }, 400, origin);
      if (password.length < 8) return json({ error: 'La contraseña debe tener al menos 8 caracteres.' }, 400, origin);

      let userId = '';
      const created = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: String(body.name ?? '').trim().slice(0, 80),
          phone: String(body.phone ?? '').trim().slice(0, 32),
          role: 'bazar_merchant',
        },
      });

      if (created.data?.user) {
        userId = created.data.user.id;
      } else {
        // Si el correo ya existe en Studio Lexair, validamos su contraseña antes de vincular un negocio
        const verifyClient = createClient(SUPABASE_URL, ANON_KEY || SERVICE_KEY, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const signed = await verifyClient.auth.signInWithPassword({ email, password });
        if (signed.error || !signed.data.user) {
          return json(
            {
              error: 'Ya existe una cuenta con ese correo. Usa tu contraseña correcta o inicia sesión en Acceder.',
              code: 'email_exists',
            },
            409,
            origin,
          );
        }
        userId = signed.data.user.id;
      }

      const biz = await provisionBusiness(userId, body, email);
      return json({ ok: true, business: biz }, 201, origin);
    }

    return json({ error: 'Acción no reconocida.' }, 400, origin);
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Error interno del servidor.';
    console.error('bazar-merchant', msg);
    return json({ error: msg }, 400, origin);
  }
});
