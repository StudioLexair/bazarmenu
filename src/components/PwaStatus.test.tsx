import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const pwaMocks = vi.hoisted(() => {
  let updateListener: (() => void) | undefined;
  return {
    registerServiceWorker: vi.fn(),
    applyUpdate: vi.fn(),
    subscribeUpdate: vi.fn((listener: () => void) => {
      updateListener = listener;
      return () => {
        if (updateListener === listener) updateListener = undefined;
      };
    }),
    notifyUpdate: () => updateListener?.(),
    clearUpdate: () => { updateListener = undefined; },
  };
});

vi.mock('../pwa', () => ({
  registerServiceWorker: pwaMocks.registerServiceWorker,
  subscribeUpdate: pwaMocks.subscribeUpdate,
  applyUpdate: pwaMocks.applyUpdate,
}));

import { PwaStatus } from './PwaStatus';

describe('PwaStatus', () => {
  beforeEach(() => {
    pwaMocks.registerServiceWorker.mockClear();
    pwaMocks.subscribeUpdate.mockClear();
    pwaMocks.applyUpdate.mockClear();
    pwaMocks.clearUpdate();
  });

  it('muestra un modal centrado con imagen y novedades cuando hay una versión lista', () => {
    render(<PwaStatus />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    act(() => pwaMocks.notifyUpdate());

    const dialog = screen.getByRole('dialog', { name: 'Studio Lexair tiene novedades' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.querySelector('img')).toHaveAttribute('src', '/brand/update-modal.webp');
    expect(screen.getByText('Embajadores interactivos')).toBeInTheDocument();
    expect(screen.getByText('Proceso más claro')).toBeInTheDocument();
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

  it('cierra el modal con Escape', async () => {
    const user = userEvent.setup();
    render(<PwaStatus />);
    act(() => pwaMocks.notifyUpdate());

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
