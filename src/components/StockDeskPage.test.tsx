import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  onAuthChange: vi.fn(() => () => {}),
  fetchStockDeskAccess: vi.fn(),
  fetchStockDeskSnapshotMeta: vi.fn(),
  fetchStockDeskDevicesOverview: vi.fn(),
  issueStockDeskToken: vi.fn(),
  activateStockDeskToken: vi.fn(),
  revokeStockDeskDevice: vi.fn(),
  revokeStockDeskToken: vi.fn(),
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
    fetchStockDeskSnapshotMeta: mocks.fetchStockDeskSnapshotMeta,
    fetchStockDeskDevicesOverview: mocks.fetchStockDeskDevicesOverview,
    issueStockDeskToken: mocks.issueStockDeskToken,
    activateStockDeskToken: mocks.activateStockDeskToken,
    revokeStockDeskDevice: mocks.revokeStockDeskDevice,
    revokeStockDeskToken: mocks.revokeStockDeskToken,
  };
});

vi.mock('./SiteAds', () => ({
  SiteAds: () => null,
}));

import { matchesProject } from '../lib/ads';
import { StockDeskPage } from './StockDeskPage';

describe('StockDeskPage producto dedicado y control de acceso', () => {
  beforeEach(() => {
    mocks.currentUser.mockReset();
    mocks.fetchStockDeskAccess.mockReset().mockResolvedValue(null);
    mocks.fetchStockDeskSnapshotMeta.mockReset().mockResolvedValue(null);
    mocks.fetchStockDeskDevicesOverview.mockReset().mockResolvedValue(null);
    mocks.issueStockDeskToken.mockReset();
    mocks.activateStockDeskToken.mockReset();
    mocks.revokeStockDeskDevice.mockReset();
    mocks.revokeStockDeskToken.mockReset();
  });

  it('muestra la página de producto StockDesk sin previsualizador de captura ni acceso gratis abierto', async () => {
    mocks.currentUser.mockResolvedValue(null);
    const { container } = render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: /Iniciar sesión y abrir StockDesk/i })).toBeInTheDocument());
    expect(screen.queryByRole('link', { name: /Abrir StockDesk Online/i })).not.toBeInTheDocument();
    expect(container.querySelector('img[src*="stockdesk-desktop"]')).toBeNull();
    expect(screen.getAllByText(/3 meses gratis/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/todo tipo de negocio/i).length).toBeGreaterThanOrEqual(1);

    expect(screen.getByRole('heading', { name: 'Tu negocio, en orden.' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Ventas' }));
    expect(screen.getByText('Registro ágil de venta')).toBeInTheDocument();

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
    expect(screen.queryByRole('link', { name: /Abrir StockDesk Online/i })).not.toBeInTheDocument();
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
    expect(screen.queryByRole('link', { name: /Abrir StockDesk Online/i })).not.toBeInTheDocument();
  });

  it('desbloquea StockDesk Online con días restantes para colaboradores dentro de los 3 meses', async () => {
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
    mocks.fetchStockDeskSnapshotMeta.mockResolvedValue({
      business_name: 'Tienda La Rosa',
      app_version: '1.0.0',
      updated_at: '2026-11-17T10:00:00Z',
    });
    render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );
    const launch = await screen.findByRole('link', { name: /Abrir StockDesk Online/i });
    expect(launch).toHaveAttribute('href', '/stockdesk/app/');
    expect(screen.getAllByText(/Tienda La Rosa/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/84 días restantes/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Descargas por dispositivo/i })).toBeInTheDocument();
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

  it('muestra el menú hamburguesa limpio para móvil/estrecho y explica la sincronización Madre ↔ Cajas al estar activo', async () => {
    mocks.currentUser.mockResolvedValue({ id: 'u-sync', email: 'madre@negocio.cu' });
    mocks.fetchStockDeskAccess.mockResolvedValue({
      allowed: true,
      is_admin: false,
      reason: 'collaborator',
      role_scope: 'owner',
      user_id: 'u-sync',
      email: 'madre@negocio.cu',
      business_name: 'Tienda Matriz',
      plan_slug: 'sistema',
    });

    render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByText(/Sincronización Madre ↔ Cajas activa:/i)).toBeInTheDocument());
    const toggle = screen.getByRole('button', { name: /Abrir menú de StockDesk/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('sd-mobile-drawer')).toBeInTheDocument();
  });
});
