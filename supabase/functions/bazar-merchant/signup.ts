// Pure registration logic of the bazar-merchant Edge Function (no Deno or npm imports, unit-tested with vitest).
// Contract:
// * signup never creates a confirmed account and never opens a session: GoTrue e-mails the verification link.
// * The answer is identical for new e-mails, existing e-mails and silently dropped bots (no account enumeration).
// * Abuse controls: honeypot field, minimum fill time, per-IP and per-e-mail throttle stored server-side.
// * provisioning runs only through the atomic SQL function bazar_provision_business under the caller's JWT.

export const SIGNUP_SENT_MESSAGE =
  'Si el correo es válido, te enviamos un enlace de verificación. Ábrelo en este dispositivo para terminar de crear tu negocio. Si ya tenías cuenta, inicia sesión.';
export const GENERIC_ERROR = 'No pudimos completar la solicitud. Inténtalo de nuevo en unos minutos.';
export const MIN_FILL_MS = 2500;
export const CANONICAL_ORIGIN = 'https://bazarmenu.pages.dev';

export interface HandlerResult {
  status: number;
  body: Record<string, unknown>;
}

export interface SignupDeps {
  legalVersions(): Promise<{ terms: string; privacy: string }>;
  /** Records the attempt; false when the IP or e-mail exceeded the limit. */
  throttle(ipHash: string, emailHash: string): Promise<boolean>;
  signUp(input: {
    email: string;
    password: string;
    redirectTo: string;
    metadata: Record<string, string>;
  }): Promise<{ error: { status?: number; message: string } | null; sessionIssued: boolean }>;
  hash(value: string): Promise<string>;
  log(event: string, detail?: Record<string, unknown>): void;
}

const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

export function signupRedirect(origin: string | null, allowed: (o: string | null) => boolean): string {
  const base = origin && allowed(origin) && !/^http:\/\/localhost/.test(origin) ? origin : CANONICAL_ORIGIN;
  return `${base}/registro?verificado=1`;
}

/** Headers that a platform proxy sets and overwrites; anything else is caller-controlled and never trusted. */
export const TRUSTED_IP_HEADERS = ['cf-connecting-ip', 'x-real-ip', 'x-forwarded-for'] as const;
export type TrustedIpHeader = (typeof TRUSTED_IP_HEADERS)[number];
export const UNKNOWN_IP = 'desconocida';

/** BAZAR_CLIENT_IP_HEADER: Supabase Cloud = cf-connecting-ip (default, set by Cloudflare); local stack = x-real-ip (set by Kong). */
export function trustedIpHeader(configured: string | undefined | null): TrustedIpHeader {
  const v = String(configured ?? '').trim().toLowerCase();
  return (TRUSTED_IP_HEADERS as readonly string[]).includes(v) ? (v as TrustedIpHeader) : 'cf-connecting-ip';
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const IPV6 = /^[0-9a-f:]+(%[0-9a-z]+)?$/i;

/**
 * Client address for the per-IP sign-up limit (M-02/C5). Only the ONE configured platform header is read; other headers
 * are ignored even when present (they can be forged). For x-forwarded-for the right-most hop (appended by the proxy) is
 * used, never the left-most one the caller writes. A missing or malformed value falls into the shared, still limited,
 * 'desconocida' bucket; the per-e-mail limit never depends on the address.
 */
export function clientIp(headers: { get(name: string): string | null }, header: TrustedIpHeader = 'cf-connecting-ip'): string {
  const raw = headers.get(header);
  if (!raw) return UNKNOWN_IP;
  const candidate = (header === 'x-forwarded-for' ? raw.split(',').at(-1) ?? '' : raw).trim();
  if (IPV4.test(candidate)) return candidate;
  if (candidate.includes(':') && IPV6.test(candidate) && candidate.length <= 45) return candidate.toLowerCase();
  return UNKNOWN_IP;
}

export function isBotSubmission(body: Record<string, unknown>): boolean {
  const elapsed = Number(body.elapsed_ms);
  return str(body.website, 200) !== '' || !Number.isFinite(elapsed) || elapsed < MIN_FILL_MS;
}

export async function handleSignup(body: Record<string, unknown>, ip: string, redirectTo: string, deps: SignupDeps): Promise<HandlerResult> {
  const email = str(body.email, 254).toLowerCase();
  const password = String(body.password ?? '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: 400, body: { error: 'Escribe un correo electrónico válido.' } };
  if (password.length < 8 || password.length > 72) {
    return { status: 400, body: { error: 'La contraseña debe tener entre 8 y 72 caracteres.' } };
  }
  const legal = await deps.legalVersions();
  if (body.terms_version !== legal.terms || body.privacy_version !== legal.privacy) {
    return { status: 409, body: { error: 'Las condiciones cambiaron. Recarga la página, revísalas y acéptalas de nuevo.', code: 'legal_version' } };
  }
  const allowed = await deps.throttle(await deps.hash(`ip:${ip}`), await deps.hash(`email:${email}`));
  if (!allowed) return { status: 429, body: { error: 'Demasiados intentos. Espera un rato antes de volver a intentarlo.' } };
  if (isBotSubmission(body)) {
    deps.log('signup_dropped_bot');
    return { status: 200, body: { ok: true, message: SIGNUP_SENT_MESSAGE } };
  }
  const result = await deps.signUp({
    email,
    password,
    redirectTo,
    metadata: {
      full_name: str(body.name, 80),
      phone: str(body.phone, 32),
      terms_version: legal.terms,
      privacy_version: legal.privacy,
    },
  });
  if (result.sessionIssued) {
    // The project auto-confirms e-mails: no session is handed out, provisioning still requires a verified e-mail.
    deps.log('signup_autoconfirm_enabled');
  }
  if (result.error) {
    if (result.error.status === 429) return { status: 429, body: { error: 'Demasiados intentos. Espera un rato antes de volver a intentarlo.' } };
    if (/already|registered|exists/i.test(result.error.message)) return { status: 200, body: { ok: true, message: SIGNUP_SENT_MESSAGE } };
    deps.log('signup_failed', { status: result.error.status ?? 0 });
    return { status: 502, body: { error: 'No pudimos enviar el correo de verificación. Inténtalo más tarde.' } };
  }
  return { status: 200, body: { ok: true, message: SIGNUP_SENT_MESSAGE } };
}

export interface ProvisionDeps {
  rpc(args: { p_request_id: string; p_payload: Record<string, unknown>; p_terms_version: string; p_privacy_version: string }):
    Promise<{ data: Record<string, unknown> | null; error: { code?: string; message: string } | null }>;
  onboarded(business: Record<string, unknown>): Promise<void>;
  log(event: string, detail?: Record<string, unknown>): void;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DRAFT_KEYS = ['name', 'slug', 'category', 'catalog_mode', 'external_url', 'country', 'province', 'municipality', 'phone', 'description'];

export async function handleProvision(body: Record<string, unknown>, deps: ProvisionDeps): Promise<HandlerResult> {
  const requestId = String(body.request_id ?? '');
  if (!UUID_RE.test(requestId)) return { status: 400, body: { error: 'Referencia de solicitud requerida.' } };
  const raw = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<string, unknown>;
  const payload: Record<string, unknown> = {};
  for (const k of DRAFT_KEYS) if (raw[k] !== undefined && raw[k] !== null) payload[k] = str(raw[k], k === 'description' ? 1200 : 500);
  const { data, error } = await deps.rpc({
    p_request_id: requestId,
    p_payload: payload,
    p_terms_version: String(body.terms_version ?? ''),
    p_privacy_version: String(body.privacy_version ?? ''),
  });
  if (error) {
    if (error.code === '22023') return { status: 400, body: { error: error.message } };
    if (error.code === '42501') return { status: 403, body: { error: error.message } };
    deps.log('provision_failed', { code: error.code ?? '' });
    return { status: 500, body: { error: 'No pudimos crear el negocio. No se creó nada; inténtalo de nuevo.' } };
  }
  if (!data) return { status: 500, body: { error: GENERIC_ERROR } };
  if (!data.replayed) {
    await deps.onboarded(data).catch(() => deps.log('onboarding_event_failed'));
  }
  return { status: data.replayed ? 200 : 201, body: { ok: true, business: data } };
}
