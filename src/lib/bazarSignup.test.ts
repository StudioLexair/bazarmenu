import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import edgeSource from '../../supabase/functions/bazar-merchant/index.ts?raw';
import migration003 from '../../infra/bazar/migrations/20261203_003_registration_provisioning.sql?raw';
import {
  handleProvision,
  handleSignup,
  isBotSubmission,
  signupRedirect,
  SIGNUP_SENT_MESSAGE,
  type ProvisionDeps,
  type SignupDeps,
} from '../../supabase/functions/bazar-merchant/signup';

const session = vi.fn();
vi.mock('./supabase', () => ({
  SUPABASE_URL: 'https://qa.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'pk',
  getSupabase: () => ({ auth: { getSession: session } }),
}));

import {
  BAZAR_PRIVACY_VERSION,
  BAZAR_TERMS_VERSION,
  clearBazarBusinessDraft,
  loadBazarBusinessDraft,
  provisionBazarBusiness,
  registerBazarMerchant,
  saveBazarBusinessDraft,
  type BazarBusinessDraft,
} from './bazar';

const human = { email: 'Ana@Correo.com ', password: 'secreta123', name: 'Ana', phone: '+53 5555 1234', website: '', elapsed_ms: 9000,
  terms_version: '2026-12-01', privacy_version: '2026-12-01' };

function signupDeps(over: Partial<SignupDeps> = {}) {
  return {
    legalVersions: vi.fn<SignupDeps['legalVersions']>(over.legalVersions ?? (async () => ({ terms: '2026-12-01', privacy: '2026-12-01' }))),
    throttle: vi.fn<SignupDeps['throttle']>(over.throttle ?? (async () => true)),
    signUp: vi.fn<SignupDeps['signUp']>(over.signUp ?? (async () => ({ error: null, sessionIssued: false }))),
    hash: vi.fn<SignupDeps['hash']>(async (v) => `h(${v})`),
    log: vi.fn<SignupDeps['log']>(),
  };
}

describe('Edge signup handler: verified e-mail, anti-bot, no enumeration', () => {
  it('creates an unconfirmed account through GoTrue signUp with the verification redirect, never a session', async () => {
    const deps = signupDeps();
    const r = await handleSignup(human, '1.2.3.4', 'https://bazarmenu.pages.dev/registro?verificado=1', deps);
    expect(r).toEqual({ status: 200, body: { ok: true, message: SIGNUP_SENT_MESSAGE } });
    expect(deps.signUp).toHaveBeenCalledTimes(1);
    const call = deps.signUp.mock.calls[0];
    expect(call[0]).toMatchObject({ email: 'ana@correo.com', password: 'secreta123', redirectTo: 'https://bazarmenu.pages.dev/registro?verificado=1' });
    expect(call[0].metadata).toEqual({ full_name: 'Ana', phone: '+53 5555 1234', terms_version: '2026-12-01', privacy_version: '2026-12-01' });
    expect(call[0].metadata).not.toHaveProperty('role');
    expect(deps.throttle).toHaveBeenCalledWith('h(ip:1.2.3.4)', 'h(email:ana@correo.com)');
    expect(JSON.stringify(r.body)).not.toMatch(/session|token/i);
  });

  it('answers existing e-mails exactly like new ones (no account enumeration)', async () => {
    const deps = signupDeps({ signUp: vi.fn(async () => ({ error: { status: 422, message: 'User already registered' }, sessionIssued: false })) });
    const r = await handleSignup(human, 'ip', 'r', deps);
    expect(r).toEqual({ status: 200, body: { ok: true, message: SIGNUP_SENT_MESSAGE } });
  });

  it('drops honeypot and too-fast submissions silently after counting them against the throttle', async () => {
    expect(isBotSubmission({ website: 'http://spam', elapsed_ms: 9000 })).toBe(true);
    expect(isBotSubmission({ website: '', elapsed_ms: 400 })).toBe(true);
    expect(isBotSubmission({ website: '', elapsed_ms: 'x' })).toBe(true);
    expect(isBotSubmission({ website: '', elapsed_ms: 9000 })).toBe(false);
    const deps = signupDeps();
    const r = await handleSignup({ ...human, website: 'spam' }, 'ip', 'r', deps);
    expect(r.status).toBe(200);
    expect(r.body.message).toBe(SIGNUP_SENT_MESSAGE);
    expect(deps.throttle).toHaveBeenCalledTimes(1);
    expect(deps.signUp).not.toHaveBeenCalled();
  });

  it('rate-limits per IP/e-mail with 429 and never calls GoTrue', async () => {
    const deps = signupDeps({ throttle: vi.fn(async () => false) });
    const r = await handleSignup(human, 'ip', 'r', deps);
    expect(r.status).toBe(429);
    expect(deps.signUp).not.toHaveBeenCalled();
  });

  it('requires the current legal versions and validates the credentials before anything else', async () => {
    const deps = signupDeps();
    expect((await handleSignup({ ...human, terms_version: '2025-01-01' }, 'ip', 'r', deps)).status).toBe(409);
    expect((await handleSignup({ ...human, email: 'no-es-correo' }, 'ip', 'r', deps)).status).toBe(400);
    expect((await handleSignup({ ...human, password: 'corta' }, 'ip', 'r', deps)).status).toBe(400);
    expect(deps.throttle).not.toHaveBeenCalled();
    expect(deps.signUp).not.toHaveBeenCalled();
  });

  it('never forwards raw GoTrue errors; flags auto-confirm projects without opening a session', async () => {
    const failing = signupDeps({ signUp: vi.fn(async () => ({ error: { status: 500, message: 'SMTP host smtp.internal:25 refused' }, sessionIssued: false })) });
    const r = await handleSignup(human, 'ip', 'r', failing);
    expect(r.status).toBe(502);
    expect(JSON.stringify(r.body)).not.toMatch(/SMTP|internal/);
    const auto = signupDeps({ signUp: vi.fn(async () => ({ error: null, sessionIssued: true })) });
    const ok = await handleSignup(human, 'ip', 'r', auto);
    expect(ok.body).toEqual({ ok: true, message: SIGNUP_SENT_MESSAGE });
    expect(auto.log).toHaveBeenCalledWith('signup_autoconfirm_enabled');
  });

  it('redirects verification links only to allowed public origins', () => {
    const allowed = (o: string | null) => o === 'https://bazarmenu.ddns.net' || o === 'http://localhost:5173';
    expect(signupRedirect('https://bazarmenu.ddns.net', allowed)).toBe('https://bazarmenu.ddns.net/registro?verificado=1');
    expect(signupRedirect('https://evil.example', allowed)).toBe('https://bazarmenu.pages.dev/registro?verificado=1');
    expect(signupRedirect('http://localhost:5173', allowed)).toBe('https://bazarmenu.pages.dev/registro?verificado=1');
    expect(signupRedirect(null, allowed)).toBe('https://bazarmenu.pages.dev/registro?verificado=1');
  });
});

describe('Edge provisioning handler: only the atomic SQL function creates businesses', () => {
  const rid = '7f000000-0000-4000-8000-000000000001';
  function deps(result: Awaited<ReturnType<ProvisionDeps['rpc']>>) {
    return { rpc: vi.fn(async () => result), onboarded: vi.fn(async () => undefined), log: vi.fn() };
  }

  it('forwards only draft fields (never balances or agent config) with the request id and legal versions', async () => {
    const d = deps({ data: { id: 'b1', slug: 's', replayed: false }, error: null });
    const r = await handleProvision({ request_id: rid, terms_version: '2026-12-01', privacy_version: '2026-12-01',
      payload: { name: 'Tienda', phone: '+53 5555', baz_credits: 1e9, agent_config_json: { k: 1 }, owner_id: 'otro' } }, d);
    expect(r.status).toBe(201);
    expect(d.rpc).toHaveBeenCalledWith({ p_request_id: rid, p_payload: { name: 'Tienda', phone: '+53 5555' },
      p_terms_version: '2026-12-01', p_privacy_version: '2026-12-01' });
    expect(d.onboarded).toHaveBeenCalledTimes(1);
  });

  it('a replay returns the same business without a second onboarding event', async () => {
    const d = deps({ data: { id: 'b1', replayed: true }, error: null });
    const r = await handleProvision({ request_id: rid, payload: {} }, d);
    expect(r).toEqual({ status: 200, body: { ok: true, business: { id: 'b1', replayed: true } } });
    expect(d.onboarded).not.toHaveBeenCalled();
  });

  it('passes curated SQL messages through and hides unexpected errors', async () => {
    const limit = await handleProvision({ request_id: rid, payload: {} }, deps({ data: null, error: { code: '22023', message: 'Has alcanzado el máximo de 3 negocios por cuenta.' } }));
    expect(limit).toEqual({ status: 400, body: { error: 'Has alcanzado el máximo de 3 negocios por cuenta.' } });
    const unverified = await handleProvision({ request_id: rid, payload: {} }, deps({ data: null, error: { code: '42501', message: 'Confirma tu correo electrónico antes de crear el negocio.' } }));
    expect(unverified.status).toBe(403);
    const raw = await handleProvision({ request_id: rid, payload: {} }, deps({ data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "x"' } }));
    expect(raw.status).toBe(500);
    expect(JSON.stringify(raw.body)).not.toMatch(/duplicate|constraint/);
    const bad = deps({ data: null, error: null });
    expect((await handleProvision({ request_id: 'nope', payload: {} }, bad)).status).toBe(400);
    expect(bad.rpc).not.toHaveBeenCalled();
  });
});

describe('Edge function source regression guards', () => {
  it('no auto-confirmation, no e-mail-based admin, no password oracle, no service key used as anon fallback, no raw errors', () => {
    expect(edgeSource).not.toMatch(/email_confirm\s*:/);
    expect(edgeSource).not.toMatch(/studio\.lexair@gmail\.com/i);
    expect(edgeSource).not.toMatch(/signInWithPassword/);
    expect(edgeSource).not.toMatch(/ANON_KEY\s*\|\|\s*SERVICE_KEY/);
    expect(edgeSource).not.toMatch(/json\(\{\s*error:\s*msg\s*\}/);
    expect(edgeSource).toMatch(/bazar_provision_business/);
    expect(edgeSource).not.toMatch(/from\('bazar_businesses'\)\s*\.insert/);
  });

  it('frontend legal versions match the versions seeded by migration 003', () => {
    expect(migration003).toContain(`('terms', '${BAZAR_TERMS_VERSION}', '/condiciones')`);
    expect(migration003).toContain(`('privacy', '${BAZAR_PRIVACY_VERSION}', '/privacidad')`);
  });
});

describe('Frontend registration client', () => {
  const fetchMock = vi.fn();
  beforeEach(() => { fetchMock.mockReset(); session.mockReset(); vi.stubGlobal('fetch', fetchMock); window.localStorage.clear(); });
  afterEach(() => vi.unstubAllGlobals());
  const reply = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }));

  it('signup sends the anti-bot fields and legal versions and does not sign in', async () => {
    fetchMock.mockReturnValue(reply(200, { ok: true, message: 'Revisa tu correo' }));
    const r = await registerBazarMerchant({ email: ' Ana@Correo.com', password: 'secreta123', name: 'Ana', phone: '+53 1', website: '', elapsed_ms: 5000 });
    expect(r.message).toBe('Revisa tu correo');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://qa.supabase.co/functions/v1/bazar-merchant?action=signup');
    expect(JSON.parse(String(init.body))).toMatchObject({ email: 'ana@correo.com', website: '', elapsed_ms: 5000,
      terms_version: BAZAR_TERMS_VERSION, privacy_version: BAZAR_PRIVACY_VERSION });
    expect(session).not.toHaveBeenCalled();
  });

  it('signup validates locally and surfaces throttling', async () => {
    await expect(registerBazarMerchant({ email: 'x', password: 'secreta123', name: '', phone: '', elapsed_ms: 1 })).rejects.toThrow(/correo/);
    await expect(registerBazarMerchant({ email: 'a@b.co', password: '123', name: '', phone: '', elapsed_ms: 1 })).rejects.toThrow(/8/);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockReturnValue(reply(429, { error: 'Demasiados intentos.' }));
    await expect(registerBazarMerchant({ email: 'a@b.co', password: 'secreta123', name: '', phone: '', elapsed_ms: 5000 })).rejects.toThrow('Demasiados intentos.');
  });

  it('provisioning uses the session token, the request id and the legal versions', async () => {
    session.mockResolvedValue({ data: { session: { access_token: 'jwt-1' } } });
    fetchMock.mockReturnValue(reply(201, { ok: true, business: { id: 'b1', slug: 'mi-tienda', name: 'Mi tienda' } }));
    const draft: BazarBusinessDraft = { name: 'Mi tienda', category: 'Tienda general', catalog_mode: 'bazar', country: 'Cuba',
      province: 'Villa Clara', municipality: '', phone: '+53 5555' };
    const biz = await provisionBazarBusiness(draft, 'req-1');
    expect(biz.slug).toBe('mi-tienda');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('?action=create_business');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-1');
    expect(JSON.parse(String(init.body))).toEqual({ request_id: 'req-1', payload: draft, terms_version: BAZAR_TERMS_VERSION,
      privacy_version: BAZAR_PRIVACY_VERSION });
  });

  it('provisioning requires a session and reports server messages', async () => {
    session.mockResolvedValue({ data: { session: null } });
    const draft = { name: 'T', category: 'Tienda general', catalog_mode: 'bazar', country: 'Cuba', province: '', municipality: '', phone: '' } as BazarBusinessDraft;
    await expect(provisionBazarBusiness(draft, 'r')).rejects.toThrow(/Inicia sesión/);
    session.mockResolvedValue({ data: { session: { access_token: 't' } } });
    fetchMock.mockReturnValue(reply(403, { error: 'Confirma tu correo electrónico antes de crear el negocio.' }));
    await expect(provisionBazarBusiness(draft, 'r')).rejects.toThrow(/Confirma tu correo/);
  });

  it('keeps the business draft (never the password) until verification, and expires it', () => {
    const draft = { name: 'T', category: 'Tienda general', catalog_mode: 'bazar', country: 'Cuba', province: 'Matanzas', municipality: '', phone: '+53 1' } as BazarBusinessDraft;
    saveBazarBusinessDraft(draft, 'req-9');
    expect(window.localStorage.getItem('bazar:registro:pendiente')).not.toMatch(/password|secreta/);
    expect(loadBazarBusinessDraft()).toEqual({ draft, requestId: 'req-9' });
    clearBazarBusinessDraft();
    expect(loadBazarBusinessDraft()).toBeNull();
    window.localStorage.setItem('bazar:registro:pendiente', JSON.stringify({ draft, requestId: 'old', savedAt: Date.now() - 8 * 86400000 }));
    expect(loadBazarBusinessDraft()).toBeNull();
  });
});
