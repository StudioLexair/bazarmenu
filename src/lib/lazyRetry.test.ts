import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isChunkLoadError, tryRecoverChunkError } from './lazyRetry';

describe('lazyRetry', () => {
  beforeEach(() => {
    sessionStorage.clear();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  });

  it('detecta errores de módulos dinámicos obsoletos en Firefox, Chromium y Safari', () => {
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module: https://studiolexair.ddns.net/assets/Access-CV6V0Q-8.js'))).toBe(true);
    expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('ChunkLoadError: Loading chunk 12 failed'))).toBe(true);
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'id')"))).toBe(false);
  });

  it('recupera caché solo una vez por ventana de tiempo y omite si está sin conexión', () => {
    const reloadSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, reload: reloadSpy },
    });

    expect(tryRecoverChunkError()).toBe(true);
    expect(tryRecoverChunkError()).toBe(false);

    sessionStorage.clear();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    expect(tryRecoverChunkError()).toBe(false);
  });
});
