import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BazarFooter } from './BazarChrome';
import { BazarLegalPage } from './BazarLegalPage';
import { isStandaloneBazarHost } from '../lib/bazarHost';
import { syncRoutePwaContext } from '../lib/bazarPwa';

describe('Bazar standalone branding and PWA isolation', () => {
  it('recognizes only the production hosts and genuine Pages previews', () => {
    for (const host of ['bazarmenu.pages.dev', 'bazarmenu.ddns.net', 'bazar.ddns.net', 'branch-12.bazarmenu.pages.dev']) {
      expect(isStandaloneBazarHost(host)).toBe(true);
    }
    for (const host of ['bazar.attacker.example', 'bazarmenu.pages.dev.evil.test', 'bazarmenu.ddns.net.evil.test', 'studiolexair.ddns.net']) {
      expect(isStandaloneBazarHost(host)).toBe(false);
    }
  });
  it('keeps the Bazar manifest and icons even on private merchant routes', () => {
    const original = window.location;
    Object.defineProperty(window, 'location', { value: { ...original, hostname: 'bazarmenu.pages.dev' }, configurable: true });
    try {
      for (const path of ['/', '/registro', '/panel', '/tienda-prueba']) {
        document.head.innerHTML = '<meta name="theme-color" content="white"><link rel="manifest" href="/manifest.webmanifest">';
        syncRoutePwaContext(path);
        expect(document.querySelector('link[rel="manifest"]')).toHaveAttribute('href', '/bazar.webmanifest');
        expect(document.querySelector('link[rel="icon"]')).toHaveAttribute('href', '/brand/logo-bazar-192.png');
      }
    } finally {
      Object.defineProperty(window, 'location', { value: original, configurable: true });
    }
  });
  it('has standalone legal views without obsolete billing language', () => {
    for (const privacy of [false, true]) {
      const view = render(<MemoryRouter><BazarLegalPage privacy={privacy} /></MemoryRouter>);
      expect(view.container.textContent).not.toMatch(/Bazar Studio Lexair|\bCUP\b|\bplanes\b|mensualidades/i);
      view.unmount();
    }
  });
  it('keeps Bazar as the product name while retaining developer attribution', () => {
    const view = render(<MemoryRouter><BazarFooter showAds={false} /></MemoryRouter>);
    expect(view.container.textContent).not.toContain('Bazar Studio Lexair');
    expect(view.container.textContent).toContain('Desarrollado por Studio Lexair');
  });
});
