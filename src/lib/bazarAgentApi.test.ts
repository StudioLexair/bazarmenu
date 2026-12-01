import { afterEach, describe, expect, it, vi } from 'vitest';
import { enhanceTextWithUserApi, parseCatalogTextList } from './bazarAgent';
const session = vi.hoisted(() => vi.fn(async () => ({ data: { session: { access_token: 'qa-session-not-a-secret' } } })));
vi.mock('./supabase', () => ({ SUPABASE_URL: 'https://qa.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'qa-public',
  getSupabase: () => ({ auth: { getSession: session } }) }));
afterEach(() => vi.unstubAllGlobals());
const config = { api_endpoint: 'https://api.openai.com/v1/chat/completions', api_key: 'qa-not-a-real-key' };
describe('Bazar external API proxy and fallback', () => {
  it('routes optional advice via the authenticated same-platform Edge Function', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: 'Consejo externo' } }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await enhanceTextWithUserApi('Mejora la ficha', config, 'qa-biz')).toBe('Consejo externo');
    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://qa.supabase.co/functions/v1/bazar-merchant?action=agent_enhance');
    expect(options.headers).toMatchObject({ Authorization: 'Bearer qa-session-not-a-secret' });
    expect(JSON.parse(String(options.body))).toMatchObject({ business_id: 'qa-biz', instruction: 'Mejora la ficha' });
    expect(options.signal).toBeDefined();
  });
  it('returns a safe fallback on provider errors or a timeout', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 502 })));
    expect(await enhanceTextWithUserApi('QA', config, 'qa-biz')).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('timeout'); }));
    expect(await enhanceTextWithUserApi('QA', config, 'qa-biz')).toBeNull();
  });
  it('does not call a provider without a business or merchant key', async () => {
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    expect(await enhanceTextWithUserApi('QA', {}, 'qa-biz')).toBeNull();
    expect(await enhanceTextWithUserApi('QA', config)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('does not leave instruction punctuation at the start of generated product titles', () => {
    expect(parseCatalogTextList('Estilo Shein con: Camisa de prueba 2500', 'Ropa')[0].title).toBe('Camisa de prueba');
  });
});
