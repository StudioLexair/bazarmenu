import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { BAZAR_CATEGORIES } from '../data/solutions';
import { BazarPage } from './BazarPage';
import { BAZAR_ICON_PATHS, BazarIcon } from './BazarIcon';
import { PATHS } from './Icon';

vi.mock('../lib/bazar', async (importOriginal) => ({
  ...await importOriginal<typeof import('../lib/bazar')>(),
  fetchActiveBazarDirectory: vi.fn(async () => ({ businesses: [], featuredProducts: [] })),
}));
vi.mock('./SiteAds', () => ({ SiteAds: () => null }));
const page = () => render(<MemoryRouter><BazarPage /></MemoryRouter>);
describe('Bazar v19 iconography and stable discovery controls', () => {
  it('gives every category a real icon, on a consistent decorative SVG grid', () => {
    for (const category of BAZAR_CATEGORIES) {
      expect(BAZAR_ICON_PATHS[category.icon]).toBeTruthy();
      expect(BAZAR_ICON_PATHS[category.icon]).not.toBe(PATHS.globe);
    }
    const view = render(<BazarIcon name="shirt" size={28} />);
    expect(view.container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 24 24');
    expect(view.container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(view.container.querySelector('path')).toHaveAttribute('vector-effect', 'non-scaling-stroke');
  });
  it('selects only one category and keeps icon dimensions unchanged', () => {
    page();
    const rail = screen.getByRole('navigation', { name: 'Categorías del Bazar' });
    const clothing = within(rail).getByRole('button', { name: 'Ropa' });
    const size = clothing.querySelector('svg')?.getAttribute('width');
    fireEvent.click(clothing);
    expect(clothing).toHaveAttribute('aria-pressed', 'true');
    expect(rail.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    expect(clothing.querySelector('svg')).toHaveAttribute('width', size);
    fireEvent.click(within(rail).getByRole('button', { name: 'Todos' }));
    expect(clothing).toHaveAttribute('aria-pressed', 'false');
  });
  it('opens all categories, then collapses the grid on selection', () => {
    page();
    const toggle = screen.getByRole('button', { name: 'Todas las categorías' });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('navigation', { name: 'Categorías del Bazar' })).toHaveClass('is-expanded');
    fireEvent.click(screen.getByRole('button', { name: 'Ropa' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Explorando Ropa')).toBeInTheDocument();
  });
  it('supports keyboard navigation without accidentally changing the filter', () => {
    page();
    const rail = screen.getByRole('navigation', { name: 'Categorías del Bazar' });
    const buttons = within(rail).getAllByRole('button');
    buttons[0].focus(); fireEvent.keyDown(buttons[0], { key: 'ArrowRight' });
    expect(buttons[1]).toHaveFocus();
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(buttons[1], { key: 'End' }); expect(buttons.at(-1)).toHaveFocus();
    fireEvent.keyDown(buttons.at(-1)!, { key: 'Home' }); expect(buttons[0]).toHaveFocus();
  });
  it('clears search with Escape and can reset the category filter', () => {
    page();
    const input = screen.getByRole('searchbox', { name: 'Buscar en Bazar' });
    fireEvent.change(input, { target: { value: 'camisa' } });
    expect(screen.getByRole('button', { name: 'Limpiar búsqueda' })).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Escape' }); expect(input).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Ropa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    expect(screen.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true');
  });
});
