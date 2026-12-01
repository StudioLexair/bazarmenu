import { describe, expect, it } from 'vitest';
import { onRequest } from '../../functions/_middleware';
import {
  evaluateRuntimeIntegrity,
  hasClonerSignatures,
  isAuthorizedHost,
  isUnauthorizedFrame,
} from './antiClone';

describe('protección anticlonación (antiClone + _middleware)', () => {
  it('autoriza únicamente los dominios oficiales de Studio Lexair y Bazar', () => {
    expect(isAuthorizedHost('studiolexair.ddns.net')).toBe(true);
    expect(isAuthorizedHost('studiolexair.pages.dev')).toBe(true);
    expect(isAuthorizedHost('25bb2f1c.studiolexair.pages.dev')).toBe(true);
    expect(isAuthorizedHost('bazar.ddns.net')).toBe(true);
    expect(isAuthorizedHost('bazar-lexair.pages.dev')).toBe(true);
    expect(isAuthorizedHost('a1b2c3.bazar-lexair.pages.dev')).toBe(true);

    expect(isAuthorizedHost('clon-studiolexair.vercel.app')).toBe(false);
    expect(isAuthorizedHost('studiolexair.ddns.net.evil.com')).toBe(false);
    expect(isAuthorizedHost('localhost')).toBe(false);
    expect(isAuthorizedHost('')).toBe(false);
  });

  it('detecta firmas de archivadores/clonadores web y etiquetas base externas', () => {
    expect(hasClonerSignatures('<!-- Mirrored from studiolexair.ddns.net/ by HTTrack Website Copier/3.x -->')).toBe(true);
    expect(hasClonerSignatures('<!-- downloaded with saveweb2zip.com -->')).toBe(true);
    expect(hasClonerSignatures('<!doctype html><html lang="es"></html>', 'https://clon.evil/')).toBe(true);
    expect(hasClonerSignatures('<!doctype html><html lang="es"></html>', 'https://studiolexair.ddns.net/')).toBe(false);
  });

  it('bloquea incrustación en iframes de dominios externos y permite internos', () => {
    expect(isUnauthorizedFrame(true, 'https://evil-mirror.site/')).toBe(true);
    expect(isUnauthorizedFrame(true, 'https://studiolexair.ddns.net/portafolio')).toBe(false);
    expect(isUnauthorizedFrame(false, 'https://google.com/')).toBe(false);
  });

  it('valida integridad completa en producción y rechaza file:// o copias locales', () => {
    expect(
      evaluateRuntimeIntegrity({
        protocol: 'https:',
        hostname: 'studiolexair.ddns.net',
        isFramed: false,
        referrer: '',
        htmlHead: '<!doctype html><html lang="es"></html>',
      }),
    ).toEqual({ ok: true });

    expect(
      evaluateRuntimeIntegrity({
        protocol: 'file:',
        hostname: '',
        isFramed: false,
        referrer: '',
        htmlHead: '<html></html>',
      }),
    ).toEqual({ ok: false, reason: 'protocol' });

    expect(
      evaluateRuntimeIntegrity({
        protocol: 'https:',
        hostname: 'saveweb2zip-preview.vercel.app',
        isFramed: false,
        referrer: '',
        htmlHead: '<html></html>',
      }),
    ).toEqual({ ok: false, reason: 'host' });
  });

  it('en Cloudflare Edge bloquea clonadores, mapas fuente y hotlinks sin afectar navegadores, bots o medios Flutter', async () => {
    const okNext = async () => new Response('ok', { status: 200 });

    for (const badUa of ['HTTrack/3.0', 'SaveWeb2Zip/1.0', 'Cyotek WebCopy/1.9', 'SiteSucker/5.2', 'Wget/1.21.4', 'python-requests/2.31']) {
      const res = await onRequest({
        request: new Request('https://studiolexair.ddns.net/', { headers: { 'User-Agent': badUa } }),
        next: okNext,
      });
      expect(res.status).toBe(403);
    }

    for (const goodUa of ['Mozilla/5.0 Chrome/131.0', 'WhatsApp/2.24', 'Googlebot/2.1', 'StudioLexair-Verify/1.0', 'StockDeskNative/1.0 (Windows)', 'StockDeskNative/1.0 (Android)', 'Dart/3.5']) {
      const res = await onRequest({
        request: new Request('https://studiolexair.ddns.net/', { headers: { 'User-Agent': goodUa } }),
        next: okNext,
      });
      expect(res.status).toBe(200);
      expect(res.headers.get('x-robots-tag')).toContain('noarchive');
    }

    // Bloquea mapas de fuente y rutas sensibles
    expect((await onRequest({ request: new Request('https://studiolexair.ddns.net/assets/index.js.map'), next: okNext })).status).toBe(403);
    expect((await onRequest({ request: new Request('https://studiolexair.ddns.net/.git/config'), next: okNext })).status).toBe(403);

    // Bloquea hotlink externo de /assets/* pero deja /portfolio/* libre para Flutter Web
    expect(
      (
        await onRequest({
          request: new Request('https://studiolexair.ddns.net/assets/index-123.js', {
            headers: { 'User-Agent': 'Mozilla/5.0', 'Sec-Fetch-Site': 'cross-site', Referer: 'https://clon.evil/' },
          }),
          next: okNext,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await onRequest({
          request: new Request('https://studiolexair.ddns.net/portfolio/stockdesk-desktop.webp', {
            headers: { 'User-Agent': 'Mozilla/5.0', 'Sec-Fetch-Site': 'cross-site', Referer: 'https://stockdesk-app-lexair.vercel.app/' },
          }),
          next: okNext,
        })
      ).status,
    ).toBe(200);
  });
});
