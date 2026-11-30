import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import {
  BAZAR_CURRENCY_PRESETS,
  formatConvertedPrice,
  publicStoreUrl,
  resolveBusinessCurrencies,
  type BazarBusiness,
} from '../lib/bazar';
import { BazarBienvenidaPage } from './BazarBienvenidaPage';
import { BazarPage } from './BazarPage';
import { BazarRegistroPage } from './BazarRegistroPage';
import { CountryFlagIcon, CurrencyBadgeIcon } from './BazarVisualControls';
import { Icon } from './Icon';

describe('Bazar v17 mejoras visuales, banderas, monedas, rutas /bazar/:slug y scroll inteligente', () => {
  it('renderiza chevronLeft y chevronRight distintos a globe', () => {
    const { container: leftC } = render(<Icon name="chevronLeft" />);
    const { container: rightC } = render(<Icon name="chevronRight" />);
    const { container: globeC } = render(<Icon name="globe" />);
    expect(leftC.innerHTML).not.toBe(globeC.innerHTML);
    expect(rightC.innerHTML).not.toBe(globeC.innerHTML);
    expect(leftC.innerHTML).not.toBe(rightC.innerHTML);
  });

  it('/bazar oculta la flecha izquierda al principio y muestra/oculta flechas según la posición de scroll', () => {
    const { container } = render(
      <MemoryRouter>
        <BazarPage />
      </MemoryRouter>,
    );
    expect(screen.queryByLabelText('Desplazar categorías hacia la izquierda')).not.toBeInTheDocument();
    expect(screen.queryByText(/7 días gratis/i)).not.toBeInTheDocument();

    const rail = container.querySelector('.bazar-cat-rail') as HTMLElement;
    Object.defineProperty(rail, 'scrollWidth', { value: 1200, configurable: true });
    Object.defineProperty(rail, 'clientWidth', { value: 360, configurable: true });
    Object.defineProperty(rail, 'scrollLeft', { value: 200, writable: true, configurable: true });

    fireEvent.scroll(rail);
    expect(screen.getByLabelText('Desplazar categorías hacia la izquierda')).toBeInTheDocument();
    expect(screen.getByLabelText('Desplazar categorías hacia la derecha')).toBeInTheDocument();

    rail.scrollLeft = 840;
    fireEvent.scroll(rail);
    expect(screen.getByLabelText('Desplazar categorías hacia la izquierda')).toBeInTheDocument();
    expect(screen.queryByLabelText('Desplazar categorías hacia la derecha')).not.toBeInTheDocument();
  });

  it('/bazar/registro usa enlace directo /bazar/, banderas de país e iconos en tipo de negocio', () => {
    render(
      <MemoryRouter>
        <BazarRegistroPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: /Publica tu negocio en Bazar Studio Lexair/ })).toBeInTheDocument();
    expect(screen.getByText('/bazar/')).toBeInTheDocument();
    expect(screen.queryByText('/bazar/tienda/')).not.toBeInTheDocument();
    expect(screen.queryByText(/7 días gratis/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Ciclos de permanencia/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Regístrate/i })).toHaveAttribute('href', '#crear-catalogo');
  });

  it('/bazar/bienvenida apunta directo a /bazar/:slug sin "7 días gratis"', () => {
    render(
      <MemoryRouter initialEntries={['/bazar/bienvenida?s=yole-shop&n=Yole%20Shop']}>
        <BazarBienvenidaPage />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/7 días gratis/i)).not.toBeInTheDocument();
    expect(screen.getByText(/\/bazar\/yole-shop/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver mi vitrina pública/i })).toHaveAttribute('href', '/bazar/yole-shop');
  });

  it('publicStoreUrl devuelve /bazar/:slug y soporta 18 monedas con banderas y logotipos', () => {
    expect(publicStoreUrl({ slug: 'mi-tienda', catalog_mode: 'bazar', external_url: '' })).toBe('/bazar/mi-tienda');
    expect(BAZAR_CURRENCY_PRESETS.length).toBeGreaterThanOrEqual(18);

    const { container: fC } = render(<CountryFlagIcon code="CU" />);
    const { container: cC } = render(<CurrencyBadgeIcon code="USDT" />);
    expect(fC.querySelector('svg')).toBeTruthy();
    expect(cC.querySelector('svg')).toBeTruthy();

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
