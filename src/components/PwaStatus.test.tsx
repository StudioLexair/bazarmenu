import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const pwaMocks = vi.hoisted(() => {
  let updateListener: (() => void) | undefined;
  let installListener: (() => void) | undefined;
  let snapshot = {
    canPrompt: false,
    installed: false,
    modalOpen: false,
    platformHint: 'android' as 'ios' | 'android' | 'desktop',
  };
  return {
    registerServiceWorker: vi.fn(),
    applyUpdate: vi.fn(),
    subscribeUpdate: vi.fn((listener: () => void) => {
      updateListener = listener;
      return () => {
        if (updateListener === listener) updateListener = undefined;
      };
    }),
    getInstallSnapshot: vi.fn(() => snapshot),
    subscribeInstall: vi.fn((listener: () => void) => {
      installListener = listener;
      return () => {
        if (installListener === listener) installListener = undefined;
      };
    }),
    openInstallModal: vi.fn(() => {
      snapshot = { ...snapshot, modalOpen: true };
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
      snapshot = { ...snapshot, canPrompt: true, modalOpen: true };
      installListener?.();
    },
    resetInstall: () => {
      snapshot = { canPrompt: false, installed: false, modalOpen: false, platformHint: 'android' };
      installListener = undefined;
    },
    notifyUpdate: () => updateListener?.(),
    clearUpdate: () => { updateListener = undefined; },
  };
});

vi.mock('../pwa', () => ({
  registerServiceWorker: pwaMocks.registerServiceWorker,
  subscribeUpdate: pwaMocks.subscribeUpdate,
  applyUpdate: pwaMocks.applyUpdate,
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
    pwaMocks.promptNativeInstall.mockClear();
    pwaMocks.clearUpdate();
    pwaMocks.resetInstall();
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('muestra las novedades actuales (sin los textos antiguos de embajadores) y consulta release-notes.json', async () => {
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

    render(<PwaStatus />);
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

  it('permite posponer el aviso sin iniciar la actualización', async () => {
    const user = userEvent.setup();
    render(<PwaStatus />);
    act(() => pwaMocks.notifyUpdate());

    await user.click(screen.getByRole('button', { name: 'Ahora no' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(pwaMocks.applyUpdate).not.toHaveBeenCalled();
  });

  it('solicita al service worker aplicar la versión nueva', async () => {
    const user = userEvent.setup();
    render(<PwaStatus />);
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

    render(<PwaStatus />);
    act(() => pwaMocks.notifyUpdate());

    await waitFor(() => expect(screen.getByText('Actualización con notas claras')).toBeInTheDocument());
    expect(screen.getByText('Detección automática de dispositivo')).toBeInTheDocument();
    expect(screen.getByText('2026.11.20-stockdesk-ux-v5')).toBeInTheDocument();
  });

  it('cierra el modal con Escape', async () => {
    const user = userEvent.setup();
    render(<PwaStatus />);
    act(() => pwaMocks.notifyUpdate());

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('reemplaza el banner pegajoso por un modal de instalación limpio que se puede cerrar y reabrir luego', async () => {
    const user = userEvent.setup();
    const { container } = render(<PwaStatus />);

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
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
