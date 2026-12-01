import { beforeEach, describe, expect, it } from 'vitest';
import { getInstallSnapshot, resolveAppChannel, syncRoutePwaContext } from './pwa';

describe('pwa app isolation', () => {
  beforeEach(() => {
    document.head.innerHTML =
      '<meta name="theme-color" content="#ffffff" />' +
      '<link rel="icon" type="image/png" href="/icons/icon-192.png" />' +
      '<link rel="apple-touch-icon" href="/icons/icon-192.png" />' +
      '<link rel="manifest" href="/manifest.webmanifest" />';
  });

  it('clasifica cada app y portal privado en su canal correspondiente', () => {
    expect(resolveAppChannel('/')).toBe('studio');
    expect(resolveAppChannel('/planes')).toBe('studio');
    expect(resolveAppChannel('/stockdesk')).toBe('stockdesk-web');
    expect(resolveAppChannel('/stockdesk/')).toBe('stockdesk-web');
    expect(resolveAppChannel('/stockdesk/panel')).toBe('stockdesk-panel');
    expect(resolveAppChannel('/admin')).toBe('private');
    expect(resolveAppChannel('/embajadores/panel')).toBe('private');
    expect(resolveAppChannel('/colaboradores/panel')).toBe('private');

    const originalLoc = window.location;
    Object.defineProperty(window, 'location', {
      value: { ...originalLoc, hostname: 'bazarmenu.pages.dev' },
      configurable: true,
    });
    try {
      expect(resolveAppChannel('/')).toBe('private');
      expect(resolveAppChannel('/panel')).toBe('private');
    } finally {
      Object.defineProperty(window, 'location', { value: originalLoc, configurable: true });
    }
  });

  it('asigna el manifiesto e icono propio de StockDesk en /stockdesk y /stockdesk/panel, y lo retira en /admin', () => {
    syncRoutePwaContext('/stockdesk');
    expect(document.head.querySelector('link[rel="manifest"]')?.getAttribute('href')).toBe('/stockdesk/platform.webmanifest');
    expect(document.head.querySelector('link[rel="icon"]')?.getAttribute('href')).toBe('/stockdesk/assets/icon-192.png');
    expect(document.head.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#ea580c');

    syncRoutePwaContext('/stockdesk/panel');
    expect(document.head.querySelector('link[rel="manifest"]')?.getAttribute('href')).toBe('/stockdesk/platform.webmanifest');

    syncRoutePwaContext('/admin');
    expect(document.head.querySelector('link[rel="manifest"]')).toBeNull();
    expect(getInstallSnapshot('/admin').modalOpen).toBe(false);

    syncRoutePwaContext('/');
    expect(document.head.querySelector('link[rel="manifest"]')?.getAttribute('href')).toBe('/manifest.webmanifest');
    expect(document.head.querySelector('link[rel="icon"]')?.getAttribute('href')).toBe('/icons/icon-192.png');
  });
});
