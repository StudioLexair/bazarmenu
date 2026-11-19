import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compareSemver, parseSemver, summarizeAllChannels } from './versionManager';

describe('global version controller & POS boot/cache hardening', () => {
  it('compara versiones semánticas nativas correctamente (1.0.2 > 1.0.1)', () => {
    expect(parseSemver('v1.0.2')).toEqual([1, 0, 2]);
    expect(compareSemver('1.0.2', '1.0.1')).toBeGreaterThan(0);
    expect(compareSemver('v1.0.2', '1.0.2')).toBe(0);
    expect(compareSemver('1.0.1', '1.0.2')).toBeLessThan(0);
  });

  it('detecta actualizaciones pendientes por buildId, versión web o versión nativa en los 6 canales', () => {
    const rows = summarizeAllChannels({
      schemaVersion: 1,
      generatedAt: '2026-11-20T21:00:00Z',
      releaseTag: 'v1.0.2',
      channels: {
        studio: { version: '2099.01.01-studio', buildId: 'new-hash' },
        'stockdesk-web': { version: '2026.11.20-sd-web-v4', buildId: 'local' },
        'stockdesk-panel': { version: '2026.11.20-sd-panel-v4', buildId: 'local' },
        'stockdesk-pos': { version: '2099.01.01-pos', buildId: 'pos-new' },
        'stockdesk-windows': { version: '9.9.9', downloadUrl: '/stockdesk/downloads/StockDesk-Setup-x64.exe' },
        'stockdesk-android': { version: '9.9.9', downloadUrl: '/stockdesk/downloads/StockDesk-arm64.apk' },
      },
    });

    expect(rows).toHaveLength(6);
    expect(rows.find((r) => r.id === 'stockdesk-windows')?.status).toBe('update_available');
    expect(rows.find((r) => r.id === 'stockdesk-android')?.status).toBe('update_available');
  });

  it('el splash de arranque de Stock Desk POS usa SVG en línea sin depender de icon-192.png externo', () => {
    const indexHtml = readFileSync(resolve(process.cwd(), 'public/stockdesk/app/index.html'), 'utf-8');
    const splashSection = indexHtml.slice(indexHtml.indexOf('id="sd-boot-splash"'), indexHtml.indexOf('id="toast-container"'));
    expect(splashSection).toContain('<svg');
    expect(splashSection).not.toContain('icon-192.png');

    const splashJs = readFileSync(resolve(process.cwd(), 'public/stockdesk/app/js/pages/splash.js'), 'utf-8');
    expect(splashJs).toContain('<svg');
    expect(splashJs).not.toContain('icon-192.png');
  });

  it('sw.js precarga por lotes, excluye /versions.json de caché y responde SWR inmediato desde caché', () => {
    const swCode = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf-8');
    expect(swCode).toContain("'/versions.json'");
    expect(swCode).toContain('PRECACHE_BATCH_SIZE = 4');
    expect(swCode).toContain('precacheInBatches');
    expect(swCode).toContain('event.waitUntil(revalidatePromise)');

    const headersCode = readFileSync(resolve(process.cwd(), 'public/_headers'), 'utf-8');
    expect(headersCode).toContain('/versions.json');
    expect(headersCode).toContain('/stockdesk/app/release-notes.json');

    const viteCfg = readFileSync(resolve(process.cwd(), 'vite.config.ts'), 'utf-8');
    expect(viteCfg).toContain("replaceAll(\"'__SD_POS_BUILD_ID__'\"");
  });
});
