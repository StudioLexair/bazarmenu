import { act, cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Preloader, PRELOADER_KEY } from './Preloader';

describe('Preloader', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it('se muestra en la primera carga de la sesión y se marca como vista', () => {
    render(<Preloader />);
    expect(screen.getByRole('status', { name: 'Cargando Studio Lexair' })).toBeInTheDocument();
    expect(sessionStorage.getItem(PRELOADER_KEY)).toBe('1');
  });

  it('no vuelve a mostrarse en la misma sesión', () => {
    sessionStorage.setItem(PRELOADER_KEY, '1');
    render(<Preloader />);
    expect(screen.queryByRole('status', { name: 'Cargando Studio Lexair' })).not.toBeInTheDocument();
  });

  it('dura al menos 4 segundos y no se puede saltar con un clic', () => {
    const { container } = render(<Preloader />);
    const overlay = container.querySelector('.preloader');
    fireEvent.click(screen.getByRole('status', { name: 'Cargando Studio Lexair' }));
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
