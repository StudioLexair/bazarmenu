import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { formatConvertedPrice, resolveBusinessCurrencies, type BazarBusiness } from '../lib/bazar';
import { BazarBienvenidaPage } from './BazarBienvenidaPage';
import { BazarPage } from './BazarPage';
import { BazarRegistroPage } from './BazarRegistroPage';
import { Icon } from './Icon';

describe('Bazar v16 mejoras visuales, iconos, registro centrado y multimoneda', () => {
  it('renderiza chevronLeft y chevronRight distintos a globe', () => {
    const { container: leftC } = render(<Icon name="chevronLeft" />);
    const { container: rightC } = render(<Icon name="chevronRight" />);
    const { container: globeC } = render(<Icon name="globe" />);
    expect(leftC.innerHTML).not.toBe(globeC.innerHTML);
    expect(rightC.innerHTML).not.toBe(globeC.innerHTML);
    expect(leftC.innerHTML).not.toBe(rightC.innerHTML);
  });

  it('/bazar muestra flechas de categoría reales y mantiene el layout limpio sin textos de prueba gratis', () => {
    render(
      <MemoryRouter>
        <BazarPage />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('Desplazar categorías hacia la izquierda')).toBeInTheDocument();
    expect(screen.getByLabelText('Desplazar categorías hacia la derecha')).toBeInTheDocument();
    expect(screen.queryByText(/7 días gratis/i)).not.toBeInTheDocument();
  });

  it('/bazar/registro está centrado sin tabla de planes ni "7 días gratis"', () => {
    render(
      <MemoryRouter>
        <BazarRegistroPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: /Publica tu negocio en Bazar Studio Lexair/ })).toBeInTheDocument();
    expect(screen.queryByText(/7 días gratis/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ciclos de permanencia/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Regístrate/i })).toHaveAttribute('href', '#crear-catalogo');
  });

  it('/bazar/bienvenida no muestra "7 días gratis"', () => {
    render(
      <MemoryRouter>
        <BazarBienvenidaPage />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/7 días gratis/i)).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Acceder/i }).length).toBeGreaterThan(0);
  });

  it('convierte y formatea monedas personalizadas en tienda', () => {
    const mockBiz = {
      currency: 'CUP',
      usd_rate: 920,
      currencies_json: [
        { code: 'CUP', symbol: '$', name: 'Peso Cubano', rate_to_cup: 1, active: true, is_default: true },
        { code: 'USD', symbol: '$', name: 'Dólar USD', rate_to_cup: 920, active: true, is_default: false },
        { code: 'MLC', symbol: '$', name: 'MLC', rate_to_cup: 320, active: true, is_default: false },
      ],
    } as unknown as BazarBusiness;

    const list = resolveBusinessCurrencies(mockBiz);
    expect(list).toHaveLength(3);
    expect(formatConvertedPrice(9200, list[0])).toContain('CUP');
    expect(formatConvertedPrice(9200, list[1])).toBe('$10.00 USD');
    expect(formatConvertedPrice(3200, list[2])).toBe('$10.00 MLC');
  });
});
