import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppChannel } from '../pwa';

const pwaMocks = vi.hoisted(() => {
  let updateListener: (() => void) | undefined;
  let installListener: (() => void) | undefined;
  let pendingUpdate = false;
  let activePath = '/';
  const resolveChannel = (pathname?: string): AppChannel => {
    const raw = (pathname ?? activePath).toLowerCase();
    if (raw === '/stockdesk/panel' || raw.startsWith('/stockdesk/panel/')) return 'stockdesk-panel';
    if (raw === '/stockdesk' || raw === '/stockdesk/') return 'stockdesk-web';
    if (
      raw === '/admin' ||
      raw.startsWith('/admin/') ||
      raw.startsWith('/embajadores/panel') ||
      raw.startsWith('/colaboradores/panel')
    ) {
      return 'private';
    }
    return 'studio';
  };
  let snapshot = {
    canPrompt: false,
    installed: false,
    modalOpen: false,
    platformHint: 'android' as 'ios' | 'android' | 'desktop',
    channel: 'studio' as AppChannel,
  };
  return {
    registerServiceWorker: vi.fn(),
    applyUpdate: vi.fn(),
    resolveAppChannel: vi.fn((p?: string) => resolveChannel(p)),
    syncRoutePwaContext: vi.fn((p?: string) => {
      if (typeof p === 'string') activePath = p;
      const ch = resolveChannel(p);
      snapshot = { ...snapshot, channel: ch, modalOpen: ch === 'private' ? false : snapshot.modalOpen };
    }),
    getActiveUpdateSnapshot: vi.fn((p?: string) => {
      const ch = resolveChannel(p);
      return { channel: ch, pending: ch === 'private' ? false : pendingUpdate, notes: null };
    }),
    dismissActiveUpdateModal: vi.fn(() => {
      pendingUpdate = false;
      updateListener?.();
    }),
    subscribeUpdate: vi.fn((listener: () => void) => {
      updateListener = listener;
      return () => {
        if (updateListener === listener) updateListener = undefined;
      };
    }),
    getInstallSnapshot: vi.fn((p?: string) => {
      const ch = resolveChannel(p);
      return { ...snapshot, channel: ch, modalOpen: ch === 'private' ? false : snapshot.modalOpen };
    }),
    subscribeInstall: vi.fn((listener: () => void) => {
      installListener = listener;
      return () => {
        if (installListener === listener) installListener = undefined;
      };
    }),
    openInstallModal: vi.fn((p?: string) => {
      const ch = resolveChannel(p);
      if (ch === 'private') return;
      snapshot = { ...snapshot, modalOpen: true, channel: ch };
      installListener?.();
    }),
    dismissInstallModal: vi.fn(() => {
      snapshot = { ...snapshot, modalOpen: false };
      installListener?.();
    }),
    promptNativeInstall: vi.fn(async () => {
      snapshot = { ...snapshot, installed: true, canPrompt: false, modalOpen: false };
      installListener?.();
      return 'accepted' as const;
    }),
    triggerInstallPrompt: () => {
      const ch = resolveChannel();
      snapshot = { ...snapshot, canPrompt: true, modalOpen: ch !== 'private', channel: ch };
      installListener?.();
    },
    resetInstall: () => {
      activePath = '/';
      pendingUpdate = false;
      snapshot = { canPrompt: false, installed: false, modalOpen: false, platformHint: 'android', channel: 'studio' };
      installListener = undefined;
    },
    notifyUpdate: () => {
      pendingUpdate = true;
      updateListener?.();
    },
    clearUpdate: () => {
      pendingUpdate = false;
      updateListener = undefined;
    },
  };
});

vi.mock('../pwa', () => ({
  registerServiceWorker: pwaMocks.registerServiceWorker,
  subscribeUpdate: pwaMocks.subscribeUpdate,
  applyUpdate: pwaMocks.applyUpdate,
  resolveAppChannel: pwaMocks.resolveAppChannel,
  syncRoutePwaContext: pwaMocks.syncRoutePwaContext,
  getActiveUpdateSnapshot: pwaMocks.getActiveUpdateSnapshot,
  dismissActiveUpdateModal: pwaMocks.dismissActiveUpdateModal,
  getInstallSnapshot: pwaMocks.getInstallSnapshot,
  subscribeInstall: pwaMocks.subscribeInstall,
  openInstallModal: pwaMocks.openInstallModal,
  dismissInstallModal: pwaMocks.dismissInstallModal,
  promptNativeInstall: pwaMocks.promptNativeInstall,
}));

import { DEFAULT_RELEASE_NOTES, PwaStatus } from './PwaStatus';

describe('PwaStatus', () => {
  beforeEach(() => {
    sessionStorage.clear();
    pwaMocks.registerServiceWorker.mockClear();
    pwaMocks.subscribeUpdate.mockClear();
    pwaMocks.applyUpdate.mockClear();
    pwaMocks.dismissInstallModal.mockClear();
    pwaMocks.dismissActiveUpdateModal.mockClear();
    pwaMocks.promptNativeInstall.mockClear();
    pwaMocks.syncRoutePwaContext.mockClear();
    pwaMocks.clearUpdate();
    pwaMocks.resetInstall();
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('muestra las novedades actuales de Studio Lexair y consulta /release-notes.json', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          title: 'Studio Lexair tiene novedades',
          description: 'Nueva versión con mejoras reales de catálogo y reseñas.',
          features: ['Reseñas verificadas en vivo', 'Pantalla de carga de 4 s', 'Catálogo optimizado'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(<PwaStatus pathname="/" />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(DEFAULT_RELEASE_NOTES.features).not.toContain('Embajadores interactivos');

    act(() => pwaMocks.notifyUpdate());

    const dialog = screen.getByRole('dialog', { name: 'Studio Lexair tiene novedades' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.querySelector('img')).toHaveAttribute('src', '/brand/update-modal.webp');
    await waitFor(() => expect(screen.getByText('Reseñas verificadas en vivo')).toBeInTheDocument());
    expect(screen.queryByText('Embajadores interactivos')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Actualizar ahora/i })).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cerrar aviso de actualización' }));
  });

  it('usa canales separados para StockDesk Web (/stockdesk) y StockDesk Panel (/stockdesk/panel)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/stockdesk/panel-release-notes.json')) {
        return new Response(
          JSON.stringify({
            version: '2026.11.20-sd-panel-v2',
            title: 'Panel StockDesk actualizado',
            features: ['Árbol de cajas mejorado'],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          version: '2026.11.20-sd-web-v2',
          title: 'StockDesk Web actualizado',
          features: ['Descargas directas sin salir a GitHub'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const { rerender } = render(<PwaStatus pathname="/stockdesk" />);
    act(() => pwaMocks.notifyUpdate());

    await waitFor(() => expect(screen.getByText('StockDesk Web actualizado')).toBeInTheDocument());
    expect(screen.getByText('Actualización · StockDesk Web')).toBeInTheDocument();
    expect(fetchSpy.mock.calls.some(([u]) => String(u).includes('/stockdesk/release-notes.json'))).toBe(true);

    rerender(<PwaStatus pathname="/stockdesk/panel" />);
    await waitFor(() => expect(screen.getByText('Panel StockDesk actualizado')).toBeInTheDocument());
    expect(screen.getByText('Actualización · StockDesk Panel')).toBeInTheDocument();
    expect(fetchSpy.mock.calls.some(([u]) => String(u).includes('/stockdesk/panel-release-notes.json'))).toBe(true);
  });

  it('no abre el modal público de instalación dentro de /admin', () => {
    render(<PwaStatus pathname="/admin" />);
    act(() => pwaMocks.triggerInstallPrompt());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('permite posponer el aviso sin iniciar la actualización', async () => {
    const user = userEvent.setup();
    render(<PwaStatus pathname="/" />);
    act(() => pwaMocks.notifyUpdate());

    await user.click(screen.getByRole('button', { name: 'Ahora no' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(pwaMocks.applyUpdate).not.toHaveBeenCalled();
  });

  it('solicita al service worker aplicar la versión nueva', async () => {
    const user = userEvent.setup();
    render(<PwaStatus pathname="/" />);
    act(() => pwaMocks.notifyUpdate());

    await user.click(screen.getByRole('button', { name: /Actualizar ahora/i }));

    expect(pwaMocks.applyUpdate).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: /Actualizando/i })).toBeDisabled();
  });

  it('acepta tanto features como notes heredados en release-notes.json', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          version: '2026.11.20-stockdesk-ux-v5',
          title: 'Actualización con notas claras',
          notes: ['Detección automática de dispositivo', 'Nuevo panel de actualización'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(<PwaStatus pathname="/" />);
    act(() => pwaMocks.notifyUpdate());

    await waitFor(() => expect(screen.getByText('Actualización con notas claras')).toBeInTheDocument());
    expect(screen.getByText('Detección automática de dispositivo')).toBeInTheDocument();
    expect(screen.getByText('2026.11.20-stockdesk-ux-v5')).toBeInTheDocument();
  });

  it('cierra el modal con Escape', async () => {
    const user = userEvent.setup();
    render(<PwaStatus pathname="/" />);
    act(() => pwaMocks.notifyUpdate());

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('reemplaza el banner pegajoso por un modal de instalación limpio que se puede cerrar y reabrir luego', async () => {
    const user = userEvent.setup();
    const { container } = render(<PwaStatus pathname="/" />);

    expect(container.querySelector('.pwa-bar')).toBeNull();

    act(() => pwaMocks.triggerInstallPrompt());
    const installDialog = screen.getByRole('dialog', { name: /Instala Studio Lexair en tu dispositivo/i });
    expect(installDialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('button', { name: /Instalar ahora/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ahora no' }));
    expect(pwaMocks.dismissInstallModal).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    act(() => pwaMocks.openInstallModal());
    expect(screen.getByRole('dialog', { name: /Instala Studio Lexair en tu dispositivo/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Instalar ahora/i }));
    expect(pwaMocks.promptNativeInstall).toHaveBeenCalledOnce();
  });
});
