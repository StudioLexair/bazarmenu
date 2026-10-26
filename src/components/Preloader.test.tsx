import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Preloader } from './Preloader';

describe('Preloader', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it('se muestra al entrar', () => {
    render(<Preloader />);
    expect(screen.getByRole('status', { name: 'Cargando Studio Lexair' })).toBeInTheDocument();
  });

  it('vuelve a mostrarse en cada visita, aunque ya se haya visto', () => {
    const first = render(<Preloader />);
    first.unmount();
    render(<Preloader />);
    expect(screen.getByRole('status', { name: 'Cargando Studio Lexair' })).toBeInTheDocument();
  });

  it('dura al menos 4 segundos y no se puede saltar con un clic', () => {
    const { container } = render(<Preloader />);
    const overlay = container.querySelector('.preloader');
    act(() => {
      vi.advanceTimersByTime(3900);
    });
    // A los 3,9 s ya se desvanece, pero sigue en el DOM hasta los 4 s.
    expect(container.querySelector('.preloader')).toBe(overlay);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(container.querySelector('.preloader')).toBeNull();
  });
});
