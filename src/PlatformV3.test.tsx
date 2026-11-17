import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { matchesTargetPaths } from './lib/ads';
import { toCsv } from './lib/exportData';
import { RoiCalculator } from './components/RoiCalculator';
import { CommandPalette } from './components/CommandPalette';
import { PlanCompare } from './components/Plans';
import { FALLBACK_PLANS } from './data/repo';
import { SectorLandingPage } from './components/SectorLandingPage';
import { ReviewsSection } from './components/ReviewsSection';
import type { WebReview } from './lib/reviews';

vi.mock('./lib/collab', () => ({
  currentUser: async () => null,
  onAuthChange: () => () => {},
}));

describe('Platform v3 features', () => {
  it('toCsv protege contra inyección de fórmulas y añade BOM UTF-8', () => {
    const csv = toCsv([{ nombre: '=SUM(A1)', notas: 'Hola "mundo"' }]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"\'=SUM(A1)"');
    expect(csv).toContain('"Hola ""mundo"""');
  });

  it('matchesTargetPaths filtra rutas exactas y prefijos', () => {
    expect(matchesTargetPaths('/planes', [])).toBe(true);
    expect(matchesTargetPaths('/planes', ['/planes', '/servicios'])).toBe(true);
    expect(matchesTargetPaths('/webs-para/ropa', ['/webs-para'])).toBe(true);
    expect(matchesTargetPaths('/contacto', ['/planes'])).toBe(false);
  });

  it('RoiCalculator recalcula ventas estimadas y recomienda plan según volumen', () => {
    render(<RoiCalculator />);
    expect(screen.getByText(/Plan sugerido:/i)).toBeInTheDocument();
    expect(screen.getByText('Web Avanzada')).toBeInTheDocument();
    const chatsSlider = screen.getByLabelText(/Consultas por semana/i);
    fireEvent.change(chatsSlider, { target: { value: '90' } });
    expect(screen.getByText('Web con Bots IA')).toBeInTheDocument();
  });

  it('CommandPalette filtra opciones y ejecuta onSelect', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(
      <CommandPalette
        open
        onClose={onClose}
        items={[
          { id: '1', group: 'Precios', label: 'Ver planes CUP', onSelect },
          { id: '2', group: 'Demos', label: 'Plantillas gratis', onSelect: vi.fn() },
        ]}
      />,
    );
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'planes' } });
    expect(screen.queryByText('Plantillas gratis')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: /Ver planes CUP/i }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('PlanCompare muestra tooltips contextuales al tocar el icono ?', () => {
    render(<PlanCompare plans={FALLBACK_PLANS} />);
    const tipBtn = screen.getByRole('button', { name: /Qué significa Catálogo dinámico y pedidos/i });
    fireEvent.click(tipBtn);
    expect(screen.getByRole('note')).toHaveTextContent(/Tus clientes eligen productos/i);
  });

  it('SectorLandingPage renderiza solución por rubro con demo y FAQs', () => {
    render(
      <MemoryRouter initialEntries={['/webs-para/tiendas-de-ropa']}>
        <Routes>
          <Route path="webs-para/:rubro" element={<SectorLandingPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: /Tu tienda de ropa con tallas/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Probar demo interactiva/i })).toHaveAttribute('href', '/catalogo/plantilla/tienda-ropa');
  });

  it('ReviewsSection muestra enlace "Ver web de este cliente" cuando existe project_url seguro', () => {
    const sample: WebReview[] = [{
      id: 'rv-1',
      user_id: 'u-1',
      author_name: 'Ana',
      business_name: 'Tienda Sol',
      author_role: 'Cliente verificado',
      project_slug: 'tienda-sol',
      project_url: 'https://tiendasol.pages.dev',
      rating: 5,
      comment: 'Excelente catálogo y atención inmediata desde el inicio.',
      visible: true,
      featured: true,
      created_at: '2026-11-15T10:00:00Z',
      updated_at: '2026-11-15T10:00:00Z',
    }];
    render(<ReviewsSection reviews={sample} />);
    const link = screen.getByRole('link', { name: /Ver web de este cliente/i });
    expect(link).toHaveAttribute('href', 'https://tiendasol.pages.dev');
  });
});
