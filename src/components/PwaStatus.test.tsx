import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const pwa = vi.hoisted(() => ({
  listener: null as null | (() => void),
  applyUpdate: vi.fn(),
}));

vi.mock('../pwa', () => ({
  registerServiceWorker: vi.fn(),
  subscribeUpdate: (fn: () => void) => {
    pwa.listener = fn;
    return () => {
      pwa.listener = null;
    };
  },
  applyUpdate: (...args: unknown[]) => (pwa.applyUpdate as (...a: unknown[]) => void)(...args),
}));

import { PwaStatus } from './PwaStatus';

const EMOJI = /\p{Emoji_Presentation}|\u200d|\ufe0f/u;

function announceUpdate() {
  act(() => {
    pwa.listener?.();
  });
}

describe('modal de nueva versión', () => {
  it('no muestra nada hasta que el service worker anuncia la actualización', () => {
    const { container } = render(<PwaStatus />);
    expect(container.querySelector('[data-testid="update-modal"]')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('muestra un modal centrado con ilustración, descripción y acciones, sin emojis', () => {
    const { container } = render(<PwaStatus />);
    announceUpdate();
    const modal = container.querySelector('[data-testid="update-modal"]');
    expect(modal).toBeTruthy();
    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(screen.getByRole('heading', { name: 'Hay una versión nueva y más rápida' })).toBeTruthy();
    expect(screen.getByText(/Tarda unos segundos y no pierdes nada/)).toBeTruthy();
    expect(container.querySelector('.update-modal__art svg')).toBeTruthy();
    const items = container.querySelectorAll('.update-modal__list li');
    expect(items.length).toBe(3);
    expect(screen.getByRole('button', { name: /Actualizar ahora/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Más tarde' })).toBeTruthy();
    expect(EMOJI.test(container.textContent ?? '')).toBe(false);
  });

  it('aplica la actualización al pulsar «Actualizar ahora»', () => {
    render(<PwaStatus />);
    announceUpdate();
    fireEvent.click(screen.getByRole('button', { name: /Actualizar ahora/ }));
    expect(pwa.applyUpdate).toHaveBeenCalledTimes(1);
  });

  it('«Más tarde» cierra el modal y la pastilla flotante lo reabre', () => {
    const { container } = render(<PwaStatus />);
    announceUpdate();
    fireEvent.click(screen.getByRole('button', { name: 'Más tarde' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    const fab = screen.getByRole('button', { name: 'Ver la nueva versión disponible' });
    expect(fab.textContent).toMatch(/Nueva versión/);
    fireEvent.click(fab);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(container.querySelector('.update-fab')).toBeNull();
  });

  it('la tecla Escape cierra el modal', () => {
    render(<PwaStatus />);
    announceUpdate();
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
