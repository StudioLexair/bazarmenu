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
  usdRate: 950,
}));

vi.mock('../lib/collab', async (orig) => {
  const actual = await orig<typeof import('../lib/collab')>();
  return {
    ...actual,
    currentUser: mocks.currentUser,
    onAuthChange: mocks.onAuthChange,
  };
});

vi.mock('../data/settings', async (orig) => {
  const actual = await orig<typeof import('../data/settings')>();
  return {
    ...actual,
    useUsdRate: () => mocks.usdRate,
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
    mocks.usdRate = 950;
    mocks.currentUser.mockReset();
    mocks.fetchStockDeskAccess.mockReset().mockResolvedValue(null);
    mocks.activateStockDeskToken.mockReset();
    mocks.fetchStockDeskCatalog.mockReset().mockImplementation(async () => fallbackCatalogResponse());
    mocks.submitStockDeskOrder.mockReset();
  });

  it('muestra la página comercial visual, BD privada aparte, USD/CUP dinámicos y los 5 ciclos de pago', async () => {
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
    expect(screen.getAllByText(/Configuración propia de BD privada aparte/i).length).toBeGreaterThanOrEqual(3);

    expect(screen.getByRole('heading', { name: 'Tu negocio, en orden.' })).toBeInTheDocument();
    expect(screen.getByText('42 uds')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /\+ Simular venta/i }));
    expect(screen.getByText('41 uds')).toBeInTheDocument();
    expect(screen.getByText('19 tickets')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Ventas' }));
    expect(screen.getByText('Ticket #019')).toBeInTheDocument();

    // Por defecto muestra Pago único en USD con equivalencia CUP según tasa Studio Lexair (950 CUP/USD)
    expect(screen.getByText('$105 USD')).toBeInTheDocument();
    expect(screen.getByText('$145 USD')).toBeInTheDocument();
    expect(screen.getByText('$185 USD')).toBeInTheDocument();
    expect(screen.getByText('Equivalente: 99.750 CUP')).toBeInTheDocument();
    expect(screen.getByText('Equivalente: 137.750 CUP')).toBeInTheDocument();
    expect(screen.getByText('Equivalente: 175.750 CUP')).toBeInTheDocument();

    // Al cambiar el selector de moneda a CUP muestra los montos convertidos
    fireEvent.click(screen.getByRole('radio', { name: 'CUP' }));
    expect(screen.getByText('99.750 CUP')).toBeInTheDocument();
    expect(screen.getByText('137.750 CUP')).toBeInTheDocument();
    expect(screen.getByText('175.750 CUP')).toBeInTheDocument();

    // Mensual (-50% sobre 7.500 / 9.000 / 11.000 CUP)
    fireEvent.click(screen.getByRole('tab', { name: /Mensual/i }));
    expect(screen.getByText('3.750 CUP/mes')).toBeInTheDocument();
    expect(screen.getByText('4.500 CUP/mes')).toBeInTheDocument();
    expect(screen.getByText('5.500 CUP/mes')).toBeInTheDocument();
    expect(screen.getByText('7.500 CUP/mes')).toBeInTheDocument();

    // Cada 3 meses (-10%), Cada 6 meses (-15%) y Al año (-20%)
    fireEvent.click(screen.getByRole('tab', { name: /Cada 3 meses/i }));
    expect(screen.getByText('10.125 CUP / 3 meses')).toBeInTheDocument();
    expect(screen.getByText('12.150 CUP / 3 meses')).toBeInTheDocument();
    expect(screen.getByText('14.850 CUP / 3 meses')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Cada 6 meses/i }));
    expect(screen.getByText('19.125 CUP / 6 meses')).toBeInTheDocument();
    expect(screen.getByText('22.950 CUP / 6 meses')).toBeInTheDocument();
    expect(screen.getByText('28.050 CUP / 6 meses')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Al año/i }));
    expect(screen.getByText('36.000 CUP / año')).toBeInTheDocument();
    expect(screen.getByText('43.200 CUP / año')).toBeInTheDocument();
    expect(screen.getByText('52.800 CUP / año')).toBeInTheDocument();

    // Volver a USD muestra mensual equivalente a 950 CUP/USD
    fireEvent.click(screen.getByRole('radio', { name: 'USD' }));
    fireEvent.click(screen.getByRole('tab', { name: /Mensual/i }));
    expect(screen.getByText('$3.95 USD/mes')).toBeInTheDocument();
    expect(screen.getByText('$4.74 USD/mes')).toBeInTheDocument();
    expect(screen.getByText('$5.79 USD/mes')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Nombre'), { target: { value: 'Carlos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Preparar consulta' }));
    expect(screen.getByRole('link', { name: 'Enviar por WhatsApp' })).toHaveAttribute('href', expect.stringContaining('Carlos'));
    expect(screen.getByRole('link', { name: 'Enviar por correo' })).toHaveAttribute('href', expect.stringContaining('mailto:stockdesk.oficial@gmail.com'));
  });

  it('recalcula automáticamente equivalencias en CUP cuando cambia la tasa USD configurada en Studio Lexair', async () => {
    mocks.usdRate = 1000;
    mocks.currentUser.mockResolvedValue(null);
    render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/1 USD = 1000 CUP/i)).toBeInTheDocument();
    expect(screen.getByText('Equivalente: 105.000 CUP')).toBeInTheDocument();
    expect(screen.getByText('Equivalente: 145.000 CUP')).toBeInTheDocument();
    expect(screen.getByText('Equivalente: 185.000 CUP')).toBeInTheDocument();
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
    const openLinks = screen.getAllByRole('link', { name: /Abrir StockDesk/i });
    expect(openLinks.length).toBeGreaterThanOrEqual(1);
    expect(openLinks[0]).toHaveAttribute('href', '/stockdesk/app/');
    const dlLinks = screen.getAllByRole('link', { name: /^Descargar$/i });
    expect(dlLinks.some((a) => (a.getAttribute('href') || '').includes('StockDesk-arm64.apk'))).toBe(true);
    expect(dlLinks.some((a) => (a.getAttribute('href') || '').includes('StockDesk-Setup-x64.exe'))).toBe(true);
    expect(screen.getByText('App móvil oficial')).toBeInTheDocument();
    expect(screen.getByText('App oficial para PC')).toBeInTheDocument();
    expect(screen.queryByText(/Inno Setup|DPAPI|Keystore|SHA-256/i)).not.toBeInTheDocument();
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

    fireEvent.click(screen.getByRole('button', { name: /Configuración y Controles StockDesk/i }));
    expect(screen.getByRole('dialog', { name: /Mapa funcional de controles · StockDesk/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Cerrar mapa de controles/i }));

    const faqBtn = screen.getByRole('button', { name: /¿Quién puede usar los 3 meses gratis\?/i });
    fireEvent.click(faqBtn);
    expect(faqBtn).toHaveAttribute('aria-expanded', 'true');
  });

  it('muestra evento de descuento en vivo en USD/CUP, cupón y calculador de conveniencia', async () => {
    mocks.currentUser.mockResolvedValue(null);
    const base = fallbackCatalogResponse();
    base.fromFallback = false;
    base.evento_destacado = {
      id: 'ev-1',
      slug: 'black-stockdesk',
      titulo: 'Semana Flash StockDesk',
      subtitulo: '20% menos en pago único',
      badge_texto: '-20% FLASH',
      banner_tema: 'esmeralda',
      tipo_descuento: 'porcentaje',
      valor_descuento: 20,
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
            precio_usd: 145,
            precio_usd_final: 116,
            precio_base_cup: 137750,
            precio_final_cup: 110200,
            ahorro_cup: 27550,
            descuento_pct: 20,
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
    expect(screen.getByText('$116 USD')).toBeInTheDocument();
    expect(screen.getByText('$145 USD')).toBeInTheDocument();
    expect(screen.getByText(/Ahorras \$29 USD/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Código promocional de StockDesk/i), {
      target: { value: 'verano25' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await waitFor(() => expect(mocks.fetchStockDeskCatalog).toHaveBeenCalledWith('VERANO25'));
  });

  it('detecta automáticamente Windows o Android, oculta jerga técnica y abre el modal Otras versiones con descarga directa', async () => {
    mocks.currentUser.mockResolvedValue(null);
    const origUa = navigator.userAgent;
    const origPlatform = navigator.platform;
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', configurable: true });
    Object.defineProperty(navigator, 'platform', { value: 'Win32', configurable: true });

    try {
      const { unmount } = render(
        <MemoryRouter>
          <StockDeskPage />
        </MemoryRouter>,
      );

      expect(await screen.findByText(/Equipo detectado · Windows/i)).toBeInTheDocument();
      expect(screen.getByAltText('Logo oficial de StockDesk')).toBeInTheDocument();
      const winBtn = screen.getByRole('link', { name: /Descargar para Windows/i });
      expect(winBtn).toHaveAttribute('href', '/stockdesk/downloads/StockDesk-Setup-x64.exe');
      expect(winBtn).not.toHaveAttribute('target', '_blank');

      fireEvent.click(screen.getAllByRole('button', { name: /Otras versiones/i })[0]);
      const modal = screen.getByRole('dialog', { name: /Otras versiones disponibles/i });
      expect(modal).toBeInTheDocument();
      const zipLink = modal.querySelector('a[href="/stockdesk/downloads/StockDesk-Windows-x64.zip"]');
      expect(zipLink).toBeTruthy();
      expect(zipLink).not.toHaveAttribute('target', '_blank');
      fireEvent.click(zipLink!);
      expect(screen.getAllByText(/Descargando StockDesk-Windows-x64\.zip/i).length).toBeGreaterThanOrEqual(1);
      unmount();

      Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)', configurable: true });
      Object.defineProperty(navigator, 'platform', { value: 'Linux armv8l', configurable: true });

      render(
        <MemoryRouter>
          <StockDeskPage />
        </MemoryRouter>,
      );
      expect(await screen.findByText(/Equipo detectado · Android/i)).toBeInTheDocument();
      const androidBtn = screen.getByRole('link', { name: /Descargar para Android/i });
      expect(androidBtn).toHaveAttribute('href', '/stockdesk/downloads/StockDesk-arm64.apk');
      expect(androidBtn).not.toHaveAttribute('target', '_blank');
    } finally {
      Object.defineProperty(navigator, 'userAgent', { value: origUa, configurable: true });
      Object.defineProperty(navigator, 'platform', { value: origPlatform, configurable: true });
    }
  });
});
