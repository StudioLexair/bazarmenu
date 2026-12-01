import { describe, expect, it } from 'vitest';
import { onRequest } from '../../functions/_middleware';

function request(host: string, path: string) {
  return onRequest({ request: new Request(`https://${host}${path}`, { headers: { 'User-Agent': 'StudioLexair-Verify' } }),
    next: async () => new Response('<html><head><title>Studio</title><link rel="manifest" href="/manifest.webmanifest"><link rel="canonical" href="https://studiolexair.ddns.net/"></head></html>', { headers: { 'content-type': 'text/html' } }) });
}
describe('Bazar edge host separation', () => {
  it('retains 404 + noindex for every old Studio /bazar route', async () => {
    for (const path of ['/bazar', '/bazar/panel', '/bazar/tienda']) {
      const response = await request('studiolexair.ddns.net', path);
      expect(response.status).toBe(404);
      expect(response.headers.get('x-robots-tag')).toContain('noindex');
    }
  });
  it('injects independent brand, canonical and manifest on production and previews', async () => {
    for (const host of ['bazarmenu.pages.dev', 'bazar.ddns.net', 'test.bazarmenu.pages.dev']) {
      const response = await request(host, '/registro');
      expect(response.status).toBe(200);
      const html = await response.text();
      expect(html).toContain('https://bazar.ddns.net/registro');
      expect(html).toContain('/bazar.webmanifest');
      expect(html).not.toContain('Bazar Studio Lexair');
    }
  });
  it('never serves the Studio manifest on a Bazar host', async () => {
    const response = await request('bazarmenu.pages.dev', '/manifest.webmanifest');
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('https://bazarmenu.pages.dev/bazar.webmanifest');
  });
});
