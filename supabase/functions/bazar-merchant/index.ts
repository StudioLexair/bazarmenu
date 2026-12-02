// Edge Function de Bazar:
// - GET  ?check=slug               -> Comprueba disponibilidad del enlace /<slug>
// - POST ?action=signup            -> Crea una cuenta SIN confirmar; GoTrue envía el enlace de verificación.
//                                     No abre sesión ni crea negocios. Respuesta idéntica para correos nuevos o existentes.
// - POST ?action=create_business   -> Sesión verificada: provisión atómica e idempotente vía bazar_provision_business
//                                     (negocio + saldo de bienvenida una sola vez + categoría + aceptación legal versionada).
// - POST ?action=agent_enhance     -> Proxy con lista blanca de proveedores para el Modo Agente.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { clientIp, GENERIC_ERROR, handleProvision, handleSignup, signupRedirect } from './signup.ts';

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

async function hmacHex(value: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SERVICE_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

function bearer(req: Request): string {
  return (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
}

function userClient(jwt: string) {
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
}

async function logOnboarding(business: Record<string, unknown>) {
  // Official services project: registration events never go to Studio's web_leads.
  const servicesUrl = Deno.env.get('BAZAR_SERVICES_URL');
  const servicesKey = Deno.env.get('BAZAR_SERVICES_SERVICE_KEY');
  if (!servicesUrl || !servicesKey) return;
  const services = createClient(servicesUrl, servicesKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await services.from('bazar_onboarding_events').insert({
    business_id: business.id, owner_id: business.owner_id, event_type: 'merchant_registered',
    payload: { name: business.name, slug: business.slug, email: business.contact_email, category: (business.categories as string[] | null)?.[0] ?? '',
      country: business.country, province: business.province },
  });
  if (error) console.warn('bazar-merchant onboarding event', error.code);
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
        return json({ error: 'No se pudo contactar con el proveedor. La propuesta del motor incluido sigue disponible.' }, 502, origin);
      }
    }

    if (action === 'create_business') {
      const jwt = bearer(req);
      if (!jwt) return json({ error: 'Inicia sesión para crear tu negocio.' }, 401, origin);
      if (!ANON_KEY) return json({ error: GENERIC_ERROR }, 503, origin);
      const { data, error } = await admin.auth.getUser(jwt);
      if (error || !data.user) return json({ error: 'Sesión expirada. Vuelve a acceder.' }, 401, origin);
      const sb = userClient(jwt);
      const result = await handleProvision(body, {
        rpc: async (args) => {
          const r = await sb.rpc('bazar_provision_business', args);
          return { data: r.data as Record<string, unknown> | null, error: r.error ? { code: r.error.code, message: r.error.message } : null };
        },
        onboarded: logOnboarding,
        log: (event, detail) => console.warn('bazar-merchant', event, JSON.stringify(detail ?? {})),
      });
      return json(result.body, result.status, origin);
    }

    if (action === 'signup') {
      if (!ANON_KEY) return json({ error: GENERIC_ERROR }, 503, origin);
      const anon = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      const result = await handleSignup(body, clientIp(req.headers), signupRedirect(origin, isAllowedOrigin), {
        legalVersions: async () => {
          const { data, error } = await admin.from('bazar_legal_versions').select('kind, version');
          if (error) throw new Error('legal_versions');
          const rows = (data ?? []) as { kind: string; version: string }[];
          return { terms: rows.find((r) => r.kind === 'terms')?.version ?? '', privacy: rows.find((r) => r.kind === 'privacy')?.version ?? '' };
        },
        throttle: async (ipHash, emailHash) => {
          const { data, error } = await admin.rpc('bazar_signup_throttle', { p_ip_hash: ipHash, p_email_hash: emailHash });
          if (error) throw new Error('signup_throttle');
          return data === true;
        },
        signUp: async ({ email, password, redirectTo, metadata }) => {
          const { data, error } = await anon.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo, data: metadata } });
          return { error: error ? { status: error.status, message: error.message } : null, sessionIssued: Boolean(data?.session) };
        },
        hash: hmacHex,
        log: (event, detail) => console.warn('bazar-merchant', event, JSON.stringify(detail ?? {})),
      });
      return json(result.body, result.status, origin);
    }

    return json({ error: 'Acción no reconocida.' }, 400, origin);
  } catch (e) {
    // Internal details stay in the function log; the client only receives a generic message.
    console.error('bazar-merchant', e instanceof Error ? e.message : 'unknown');
    return json({ error: GENERIC_ERROR }, 500, origin);
  }
});
