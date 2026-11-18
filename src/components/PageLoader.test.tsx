import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOADER_MIN_MS, PageLoader } from './PageLoader';

describe('PageLoader', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('muestra la animación al menos 4 segundos en cada carga y cambia de etapa antes de cerrarse', () => {
    vi.useFakeTimers();
    render(<PageLoader forceShow />);
    expect(LOADER_MIN_MS).toBeGreaterThanOrEqual(4000);
    expect(screen.getByRole('status', { name: 'Cargando StudioLexair' })).toBeInTheDocument();
    expect(screen.getByText('Iniciando Studio Lexair…')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByText('Cargando proyectos y catálogo en vivo…')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Cargando StudioLexair' })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2400); // 3900 ms total: aún visible (< 4 s)
    });
    expect(screen.getByRole('status', { name: 'Cargando StudioLexair' })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(200); // supera 4000 ms: pasa a estado .is-leaving
    });
    expect(screen.getByRole('status', { name: 'Cargando StudioLexair' })).toHaveClass('is-leaving');

    act(() => {
      vi.advanceTimersByTime(350); // tras 320 ms de transición se desmonta
    });
    expect(screen.queryByRole('status', { name: 'Cargando StudioLexair' })).not.toBeInTheDocument();
  });

  it('permite cerrar manualmente al pulsar Saltar y vuelve a mostrarse al recargar', () => {
    vi.useFakeTimers();
    const first = render(<PageLoader forceShow />);
    fireEvent.click(screen.getByRole('button', { name: 'Saltar' }));
    act(() => {
      vi.advanceTimersByTime(350);
    });
    expect(screen.queryByRole('status', { name: 'Cargando StudioLexair' })).not.toBeInTheDocument();
    first.unmount();

    // Nueva recarga: vuelve a aparecer sin quedar bloqueada en sessionStorage
    render(<PageLoader forceShow />);
    expect(screen.getByRole('status', { name: 'Cargando StudioLexair' })).toBeInTheDocument();
  });

  it('muestra el logotipo incrustado de inmediato sin depender de la red', () => {
    vi.useFakeTimers();
    const { container } = render(<PageLoader forceShow />);
    const img = container.querySelector('img.page-loader__logo');
    expect(img).toBeInTheDocument();
    expect(img?.getAttribute('src') || '').toMatch(/^data:image\/webp;base64,/);
  });
});
