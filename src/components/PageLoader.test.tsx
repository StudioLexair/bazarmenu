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

  it('muestra la pantalla dual animada Studio Lexair ↔ StockDesk con nombres bajo cada logo en /stockdesk y /stockdesk/panel', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<PageLoader forceShow pathname="/stockdesk" />);

    expect(screen.getByRole('status', { name: 'Sincronizando Studio Lexair con StockDesk' })).toBeInTheDocument();
    const nodes = container.querySelectorAll('.page-loader__bridge-node');
    expect(nodes).toHaveLength(2);
    expect(nodes[0]).toHaveTextContent('Studio Lexair');
    expect(nodes[1]).toHaveTextContent('StockDesk');
    expect(screen.getByText('Conectando Studio Lexair con StockDesk…')).toBeInTheDocument();

    const logos = container.querySelectorAll('img.page-loader__logo');
    expect(logos).toHaveLength(2);
    expect(container.querySelector('.page-loader__bridge-svg')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByText('Sincronizando catálogo, planes y licencias…')).toBeInTheDocument();

    rerender(<PageLoader forceShow pathname="/stockdesk/panel" />);
    expect(container.querySelectorAll('.page-loader__bridge-node')[1]).toHaveTextContent('StockDesk Panel');
    expect(screen.getByText('Sincronizando panel administrativo y árbol de cajas…')).toBeInTheDocument();
  });

  it('muestra un splash rápido y propio sin lobo en el host de Bazar (bazarmenu.pages.dev) que se cierra en menos de 1 segundo', () => {
    vi.useFakeTimers();
    const originalLoc = window.location;
    Object.defineProperty(window, 'location', {
      value: { ...originalLoc, hostname: 'bazarmenu.pages.dev' },
      configurable: true,
    });
    try {
      const { container } = render(<PageLoader forceShow pathname="/" />);
      const loader = screen.getByRole('status', { name: 'Cargando Bazar Studio Lexair' });
      expect(loader).toHaveClass('page-loader--bazar');
      expect(screen.getByText('Bazar Studio Lexair')).toBeInTheDocument();
      expect(screen.getByText('Abriendo Bazar Studio Lexair…')).toBeInTheDocument();
      expect(container.querySelectorAll('img.page-loader__logo')).toHaveLength(1);

      act(() => {
        vi.advanceTimersByTime(900);
      });
      expect(loader).toHaveClass('is-leaving');

      act(() => {
        vi.advanceTimersByTime(350);
      });
      expect(screen.queryByRole('status', { name: 'Cargando Bazar Studio Lexair' })).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(window, 'location', { value: originalLoc, configurable: true });
    }
  });
});
