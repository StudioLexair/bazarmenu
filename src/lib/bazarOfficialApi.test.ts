import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from '../../bazar-app/functions/api/[[path]]';

type ApiEnv = Parameters<typeof onRequest>[0]['env'];
const env: ApiEnv = {
  CORE_URL: 'https://core.example.test', CORE_PUBLIC_KEY: 'public-test-key',
  SERVICES_URL: 'https://services.example.test', SERVICES_SECRET_KEY: 'test-only',
  D1_API_ORIGIN: 'https://bazar-menu-oficial.pages.dev',
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
function authenticatedFetch(admin = true, upstream = json({ d1: [{ binding: 'AUDIT', ready: true }] })) {
  const mock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/auth/v1/user')) return json({ id: 'owner-test' });
    if (url.endsWith('/rpc/is_admin')) return json(admin);
    return upstream;
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}
function req(path: string, body?: string) {
  return new Request('https://bazarmenu.pages.dev' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: 'Bearer user-test-session', 'content-type': 'application/json' }, body,
  });
}
afterEach(() => vi.unstubAllGlobals());

describe('Official Bazar API across the retained Pages hostname', () => {
  it('requires a session before touching infrastructure', async () => {
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
    const result = await onRequest({ request: new Request('https://bazarmenu.pages.dev/api/infra'), env });
    expect(result.status).toBe(401); expect(fetcher).not.toHaveBeenCalled();
  });
  it('relays admin infrastructure checks to the account owning D1, never forwarding service secrets', async () => {
    const fetcher = authenticatedFetch();
    const result = await onRequest({ request: req('/api/infra'), env });
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ d1: [{ binding: 'AUDIT', ready: true }] });
    expect(fetcher).toHaveBeenLastCalledWith('https://bazar-menu-oficial.pages.dev/api/infra', expect.objectContaining({
      headers: { Authorization: 'Bearer user-test-session', 'content-type': 'application/json' }, redirect: 'manual',
    }));
    expect(result.headers.get('cache-control')).toBe('no-store');
  });
  it('rejects merchant access without contacting the D1 deployment', async () => {
    const fetcher = authenticatedFetch(false);
    const result = await onRequest({ request: req('/api/infra'), env });
    expect(result.status).toBe(403); expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('bounds audit bodies before relaying', async () => {
    const fetcher = authenticatedFetch();
    const result = await onRequest({ request: req('/api/audit', JSON.stringify({ detail: 'x'.repeat(4097) })), env });
    expect(result.status).toBe(413); expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('does not forward sessions to arbitrary origins', async () => {
    const fetcher = authenticatedFetch();
    const result = await onRequest({ request: req('/api/infra'), env: { ...env, D1_API_ORIGIN: 'https://attacker.example' } });
    expect(result.status).toBe(503); expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('never follows upstream redirects with the user session', async () => {
    authenticatedFetch(true, new Response(null, { status: 302, headers: { location: 'https://attacker.example' } }));
    const result = await onRequest({ request: req('/api/infra'), env });
    expect(result.status).toBe(503);
    expect(result.headers.get('location')).toBeNull();
  });
  it('relays audit mutations with the original user authorization', async () => {
    const fetcher = authenticatedFetch(true, json({ ok: true }));
    const body = JSON.stringify({ action: 'qa-audit', section: 'test' });
    const result = await onRequest({ request: req('/api/audit', body), env });
    expect(result.status).toBe(200);
    expect(fetcher).toHaveBeenLastCalledWith('https://bazar-menu-oficial.pages.dev/api/audit', expect.objectContaining({ method: 'POST', body }));
  });
});
