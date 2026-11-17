import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageLoader } from './PageLoader';

describe('PageLoader', () => {
  afterEach(() => {
    vi.useRealTimers();
    window.sessionStorage.clear();
  });

  it('muestra la animación editorial de entrada y se cierra al pulsar Saltar', () => {
    vi.useFakeTimers();
    render(<PageLoader forceShow />);
    expect(screen.getByRole('status', { name: 'Cargando StudioLexair' })).toBeInTheDocument();
    expect(screen.getByText('Studio Lexair')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Saltar' }));
    expect(window.sessionStorage.getItem('lexair_splash_seen')).toBe('1');
    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(screen.queryByRole('status', { name: 'Cargando StudioLexair' })).not.toBeInTheDocument();
  });
});
