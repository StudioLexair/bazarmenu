import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  onAuthChange: vi.fn(() => () => {}),
  fetchStockDeskAccess: vi.fn(),
  activateStockDeskToken: vi.fn(),
  fetchStockDeskCatalog: vi.fn(),
  submitStockDeskOrder: vi.fn(),
}));

vi.mock('../lib/collab', async (orig) => {
  const actual = await orig<typeof import('../lib/collab')>();
  return {
    ...actual,
    currentUser: mocks.currentUser,
    onAuthChange: mocks.onAuthChange,
  };
});

vi.mock('../lib/stockdesk', async (orig) => {
  const actual = await orig<typeof import('../lib/stockdesk')>();
  return {
    ...actual,
    fetchStockDeskAccess: mocks.fetchStockDeskAccess,
    activateStockDeskToken: mocks.activateStockDeskToken,
  };
});

vi.mock('../lib/stockdeskCatalog', async (orig) => {
  const actual = await orig<typeof import('../lib/stockdeskCatalog')>();
  return {
    ...actual,
    fetchStockDeskCatalog: mocks.fetchStockDeskCatalog,
    submitStockDeskOrder: mocks.submitStockDeskOrder,
  };
});

vi.mock('./SiteAds', () => ({
  SiteAds: () => null,
}));

import { matchesProject } from '../lib/ads';
import { fallbackCatalogResponse } from '../lib/stockdeskCatalog';
import { StockDeskPage } from './StockDeskPage';

describe('StockDeskPage producto visual e interactivo', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.currentUser.mockReset();
    mocks.fetchStockDeskAccess.mockReset().mockResolvedValue(null);
    mocks.activateStockDeskToken.mockReset();
    mocks.fetchStockDeskCatalog.mockReset().mockImplementation(async () => fallbackCatalogResponse());
    mocks.submitStockDeskOrder.mockReset();
  });

  it('muestra la página comercial visual con simulador interactivo, ilustraciones y planes en CUP', async () => {
    mocks.currentUser.mockResolvedValue(null);
    const { container } = render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: /Iniciar sesión y abrir StockDesk/i })).toBeInTheDocument());
    expect(screen.queryByRole('link', { name: /Abrir Dashboard Administrativo/i })).not.toBeInTheDocument();
    expect(container.querySelector('img[src*="stockdesk-desktop"]')).toBeNull();
    expect(container.querySelector('img[src="/brand/stockdesk/hero-stockdesk.webp"]')).toBeInTheDocument();
    expect(container.querySelector('img[src="/brand/stockdesk/tree-sync-stockdesk.webp"]')).toBeInTheDocument();
    expect(screen.getAllByText(/3 meses gratis/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/todo tipo de negocio/i).length).toBeGreaterThanOrEqual(1);

    expect(screen.getByRole('heading', { name: 'Tu negocio, en orden.' })).toBeInTheDocument();
    expect(screen.getByText('42 uds')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /\+ Simular venta/i }));
    expect(screen.getByText('41 uds')).toBeInTheDocument();
    expect(screen.getByText('19 tickets')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Ventas' }));
    expect(screen.getByText('Ticket #019')).toBeInTheDocument();

    expect(screen.getByText('12.500 CUP')).toBeInTheDocument();
    expect(screen.getByText('16.000 CUP')).toBeInTheDocument();
    expect(screen.getByText('20.000 CUP')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Mensual' }));
    expect(screen.getByText('7.500 CUP/mes')).toBeInTheDocument();
    expect(screen.getByText('9.000 CUP/mes')).toBeInTheDocument();
    expect(screen.getByText('11.000 CUP/mes')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Nombre'), { target: { value: 'Carlos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Preparar consulta' }));
    expect(screen.getByRole('link', { name: 'Enviar por WhatsApp' })).toHaveAttribute('href', expect.stringContaining('Carlos'));
    expect(screen.getByRole('link', { name: 'Enviar por correo' })).toHaveAttribute('href', expect.stringContaining('mailto:stockdesk.oficial@gmail.com'));
  });

  it('mantiene bloqueada una cuenta normal sin código o compra vinculada', async () => {
    mocks.currentUser.mockResolvedValue({ id: 'u-1', email: 'libre@test.cu' });
    mocks.fetchStockDeskAccess.mockResolvedValue({
      allowed: false,
      is_admin: false,
      reason: 'not_collaborator',
      user_id: 'u-1',
      email: 'libre@test.cu',
      business_name: '',
      plan_slug: '',
    });
    render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: /Activar código LEX/i })).toBeInTheDocument());
    expect(screen.queryByRole('link', { name: /Abrir Dashboard Administrativo/i })).not.toBeInTheDocument();
  });

  it('bloquea a colaboradores cuyo periodo gratuito de 3 meses ya venció', async () => {
    mocks.currentUser.mockResolvedValue({ id: 'u-exp', email: 'vencido@negocio.cu' });
    mocks.fetchStockDeskAccess.mockResolvedValue({
      allowed: false,
      is_admin: false,
      is_trial: true,
      reason: 'trial_expired',
      user_id: 'u-exp',
      email: 'vencido@negocio.cu',
      business_name: 'Café Norte',
      plan_slug: 'sistema',
      days_remaining: 0,
      expires_at: '2026-10-01T00:00:00Z',
    });
    render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/3 meses.*ha vencido/i));
    expect(screen.queryByRole('link', { name: /Abrir Dashboard Administrativo/i })).not.toBeInTheDocument();
  });

  it('envía al Dashboard Administrativo /stockdesk/panel cuando detecta cuenta verificada', async () => {
    mocks.currentUser.mockResolvedValue({ id: 'u-colab', email: 'cliente@negocio.cu' });
    mocks.fetchStockDeskAccess.mockResolvedValue({
      allowed: true,
      is_admin: false,
      is_trial: true,
      reason: 'collaborator',
      user_id: 'u-colab',
      email: 'cliente@negocio.cu',
      business_name: 'Tienda La Rosa',
      plan_slug: 'sistema',
      days_remaining: 84,
      expires_at: '2027-02-09T00:00:00Z',
    });
    render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );
    const dashLink = await screen.findByRole('link', { name: /Abrir Dashboard Administrativo/i });
    expect(dashLink).toHaveAttribute('href', '/stockdesk/panel');
    expect(screen.getAllByText(/Tienda La Rosa/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/84 días vigentes/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Abrir Web \/ PWA/i })).toHaveAttribute('href', '/stockdesk/app/');
    expect(screen.getByRole('link', { name: /Descargar APK ARM64/i })).toHaveAttribute('href', expect.stringContaining('stockdesk-cliente-arm64-ensayo.apk'));
    expect(screen.getByRole('link', { name: /Descargar Windows x64/i })).toHaveAttribute('href', expect.stringContaining('stockdesk-cliente-windows-x64-ensayo.zip'));
    const topHeader = document.querySelector('.sd-nav');
    expect(topHeader).toBeInTheDocument();
    expect(topHeader?.textContent).not.toMatch(/Controles/);
  });

  it('unifica la segmentación de anuncios bajo stockdesk con compatibilidad stock-desk', () => {
    expect(matchesProject({ target_mode: 'selected', target_projects: ['stockdesk'] }, 'stockdesk')).toBe(true);
    expect(matchesProject({ target_mode: 'selected', target_projects: ['stock-desk'] }, 'stockdesk')).toBe(true);
    expect(matchesProject({ target_mode: 'selected', target_projects: ['stockdesk'] }, 'stock-desk')).toBe(true);
    expect(matchesProject({ target_mode: 'selected', target_projects: ['avs'] }, 'stockdesk')).toBe(false);
  });

  it('permite desbloquear una caja directamente con Token SDK sin iniciar sesión previa', async () => {
    mocks.currentUser.mockResolvedValue(null);
    mocks.fetchStockDeskAccess.mockResolvedValue(null);
    mocks.activateStockDeskToken.mockResolvedValue({
      ok: true,
      allowed: true,
      reason: 'machine_token',
      role_scope: 'machine',
      business_name: 'Bodega Central',
    });

    render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByRole('tab', { name: /Token SDK \(Caja\)/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('tab', { name: /Token SDK \(Caja\)/i }));

    fireEvent.change(screen.getByPlaceholderText('SDK-XXXX-XXXX-XXXX'), {
      target: { value: 'sdk-abcd-1234-efgh' },
    });
    fireEvent.change(screen.getByPlaceholderText('Ej: Caja 2, Tablet Almacén'), {
      target: { value: 'Caja 2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Desbloquear caja con Token/i }));

    await waitFor(() => expect(mocks.activateStockDeskToken).toHaveBeenCalledWith('SDK-ABCD-1234-EFGH', 'Caja 2'));
    expect(await screen.findByText(/Caja desbloqueada para Bodega Central/i)).toBeInTheDocument();
  });

  it('despliega el menú hamburguesa con panel deslizante, modal local de controles y acordeón FAQ', async () => {
    mocks.currentUser.mockResolvedValue(null);
    render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: /Abrir menú de StockDesk/i })).toBeInTheDocument());
    const toggle = screen.getByRole('button', { name: /Abrir menú de StockDesk/i });
    const drawer = document.getElementById('sd-mobile-drawer');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(drawer).toHaveAttribute('aria-hidden', 'true');
    expect(drawer).not.toHaveClass('is-open');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(drawer).toHaveAttribute('aria-hidden', 'false');
    expect(drawer).toHaveClass('is-open');

    // Al abrir Configuración y Controles desde el panel deslizante, abre modal local en StockDesk
    fireEvent.click(screen.getByRole('button', { name: /Configuración y Controles StockDesk/i }));
    expect(screen.getByRole('dialog', { name: /Mapa funcional de controles · StockDesk/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Cerrar mapa de controles/i }));

    const faqBtn = screen.getByRole('button', { name: /¿Quién puede usar los 3 meses gratis\?/i });
    fireEvent.click(faqBtn);
    expect(faqBtn).toHaveAttribute('aria-expanded', 'true');
  });

  it('muestra precios editados, evento de descuento en vivo, cupón y calculador de conveniencia', async () => {
    mocks.currentUser.mockResolvedValue(null);
    const base = fallbackCatalogResponse();
    base.fromFallback = false;
    base.evento_destacado = {
      id: 'ev-1',
      slug: 'black-stockdesk',
      titulo: 'Semana Flash StockDesk',
      subtitulo: '25% menos en planes vitalicios',
      badge_texto: '-25% FLASH',
      banner_tema: 'esmeralda',
      tipo_descuento: 'porcentaje',
      valor_descuento: 25,
      aplica_familias: ['profesional'],
      aplica_modalidades: ['vitalicia'],
      aplica_plan_codes: [],
      starts_at: null,
      ends_at: new Date(Date.now() + 3600_000).toISOString(),
      mostrar_contador: true,
      prioridad: 10,
    };
    base.planes = base.planes.map((p) =>
      p.code === 'profesional-v-cup-1'
        ? {
            ...p,
            precio_base_cup: 16000,
            precio_final_cup: 12000,
            ahorro_cup: 4000,
            descuento_pct: 25,
            estado: 'disponible',
          }
        : p,
    );
    mocks.fetchStockDeskCatalog.mockResolvedValue(base);

    render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Semana Flash StockDesk')).toBeInTheDocument();
    expect(screen.getByText('12.000 CUP')).toBeInTheDocument();
    expect(screen.getByText('16.000 CUP')).toBeInTheDocument();
    expect(screen.getByText(/Ahorras 4\.000 CUP/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Código promocional de StockDesk/i), {
      target: { value: 'verano25' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await waitFor(() => expect(mocks.fetchStockDeskCatalog).toHaveBeenCalledWith('VERANO25'));
  });
});
