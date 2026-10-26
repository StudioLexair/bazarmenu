import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Preloader } from './Preloader';

// Imagen que «carga» al instante (o nunca, según el caso).
class InstantImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_value: string) {
    void Promise.resolve().then(() => this.onload?.());
  }
}
class StalledImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_value: string) {
    // Nunca termina de cargar.
  }
}

const overlay = (container: HTMLElement) => container.querySelector('.preloader');

describe('Preloader', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    cleanup();
  });

  it('se muestra al entrar', () => {
    render(<Preloader />);
    expect(screen.getByRole('status', { name: 'Cargando Studio Lexair' })).toBeInTheDocument();
  });

  it('vuelve a mostrarse en cada visita', () => {
    const first = render(<Preloader />);
    first.unmount();
    render(<Preloader />);
    expect(screen.getByRole('status', { name: 'Cargando Studio Lexair' })).toBeInTheDocument();
  });

  it('se queda al menos 4 segundos aunque las imágenes estén listas antes', async () => {
    vi.stubGlobal('Image', InstantImage);
    const { container } = render(<Preloader />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3900);
    });
    expect(overlay(container)).not.toHaveClass('is-leaving');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(overlay(container)).toHaveClass('is-leaving');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(overlay(container)).toBeNull();
  });

  it('no se va hasta que cargan las imágenes, con un tope de 10 segundos', async () => {
    vi.stubGlobal('Image', StalledImage);
    const { container } = render(<Preloader />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(9500);
    });
    expect(overlay(container)).not.toHaveClass('is-leaving');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(overlay(container)).toHaveClass('is-leaving');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(overlay(container)).toBeNull();
  });
});
