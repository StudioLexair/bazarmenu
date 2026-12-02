import { describe, expect, it } from 'vitest';
import { onRequest } from '../../bazar-app/functions/_middleware';
function request(host: string, path: string) {
  return onRequest({ request: new Request(`https://${host}${path}`),
    next: async () => new Response('<html><head><title>Bazar</title></head></html>', { headers: { 'content-type': 'text/html' } }) });
}
describe('Bazar Pages security and route isolation', () => {
  it('retains 404 + noindex for routes outside the independent app', async () => {
    for (const path of ['/bazar', '/bazar/panel', '/stockdesk', '/editor', '/lexairdownload/', '/portfolio/old.webp', '/plantillas/ropa.jpg', '/downloads/old.apk', '/avs/', '/brand/logo-wolf-studio-lexair.png', '/brand/portal-colab.webp']) {
      const response = await request('bazarmenu.pages.dev', path);
      expect(response.status).toBe(404);
      expect(response.headers.get('x-robots-tag')).toContain('noindex');
    }
  });
  it('keeps the Bazar branding files available', async () => {
    for(const path of ['/brand/logo-bazar-192.png','/brand/logo-bazar-512.png','/brand/logo-bazar-square-256.webp']) expect((await request('bazarmenu.pages.dev',path)).status).toBe(200);
  });
  it('uses only the official core in CSP and keeps registration private on both domains', async () => {
    for (const host of ['bazarmenu.pages.dev', 'bazarmenu.ddns.net', 'test.bazarmenu.pages.dev']) {
      const response = await request(host, '/registro');
      expect(response.status).toBe(200);
      expect(response.headers.get('content-security-policy')).toContain('fqlmqdahkximswkknddd.supabase.co');
      expect(response.headers.get('content-security-policy')).not.toMatch(/ywrspyrplgwxkwdboaiz|bfuywgwaabzigghhonyq/);
      expect(response.headers.get('x-robots-tag')).toContain('noindex');
      expect(response.headers.get('cache-control')).toBe('no-store');
    }
  });
  it('redirects the generic manifest to the dedicated Bazar manifest', async () => {
    const response = await request('bazarmenu.pages.dev', '/manifest.webmanifest');
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('https://bazarmenu.pages.dev/bazar.webmanifest');
  });
});
