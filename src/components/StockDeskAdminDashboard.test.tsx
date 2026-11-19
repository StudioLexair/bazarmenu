import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  onAuthChange: vi.fn(() => () => {}),
  fetchStockDeskAccess: vi.fn(),
  fetchStockDeskDevicesOverview: vi.fn(),
  fetchStockDeskCloudSnapshot: vi.fn(),
  issueStockDeskToken: vi.fn(),
  setStockDeskDeviceLink: vi.fn(),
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
    fetchStockDeskDevicesOverview: mocks.fetchStockDeskDevicesOverview,
    fetchStockDeskCloudSnapshot: mocks.fetchStockDeskCloudSnapshot,
    issueStockDeskToken: mocks.issueStockDeskToken,
    setStockDeskDeviceLink: mocks.setStockDeskDeviceLink,
    revokeStockDeskDevice: mocks.revokeStockDeskDevice,
    revokeStockDeskToken: mocks.revokeStockDeskToken,
  };
});

import { StockDeskAdminDashboard } from './StockDeskAdminDashboard';

describe('StockDeskAdminDashboard árbol Madre-Hijos, Kardex y tokens con ojo', () => {
  beforeEach(() => {
    mocks.currentUser.mockReset();
    mocks.fetchStockDeskAccess.mockReset().mockResolvedValue(null);
    mocks.fetchStockDeskDevicesOverview.mockReset().mockResolvedValue(null);
    mocks.fetchStockDeskCloudSnapshot.mockReset().mockResolvedValue(null);
    mocks.issueStockDeskToken.mockReset();
    mocks.setStockDeskDeviceLink.mockReset();
    mocks.revokeStockDeskDevice.mockReset();
    mocks.revokeStockDeskToken.mockReset();
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  it('muestra acceso limpio si no hay sesión iniciada', async () => {
    mocks.currentUser.mockResolvedValue(null);
    render(
      <MemoryRouter>
        <StockDeskAdminDashboard />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText(/Inicia sesión para gestionar tu negocio/i)).toBeInTheDocument());
  });

  it('renderiza el árbol con Semilla Madre, cajas con soga editable, Kardex y tokens ocultos con ojo + copiar', async () => {
    mocks.currentUser.mockResolvedValue({ id: 'u-admin', email: 'studio.lexair@gmail.com' });
    mocks.fetchStockDeskAccess.mockResolvedValue({
      allowed: true,
      is_admin: true,
      reason: 'admin',
      role_scope: 'owner',
      user_id: 'u-admin',
      email: 'studio.lexair@gmail.com',
      business_name: 'Studio Lexair Store',
      plan_slug: 'sistema',
      stockdesk_plan: 'negocio',
      max_devices: 11,
      active_devices: 2,
    });
    const devCaja2 = {
      id: 'dev-caja2',
      device_fingerprint: 'wid-c2',
      device_name: 'Caja 2',
      platform: 'web',
      token_used: 'SDK-6605-D12D-38C5',
      parent_device_id: null,
      rope_label: 'Mostrador',
      is_owner_account: false,
      active: true,
      last_seen_at: '2026-11-18T12:00:00Z',
      revoked_at: null,
    };
    const tok1 = {
      id: 'tok-1',
      token_code: 'SDK-6605-D12D-38C5',
      signature_digest: 'abcd1234',
      label: 'Caja 3',
      platform_hint: 'web',
      status: 'pending',
      expires_at: '2026-12-18T00:00:00Z',
      used_at: null,
      revoked_at: null,
      created_at: '2026-11-18T10:00:00Z',
    };
    mocks.fetchStockDeskDevicesOverview.mockResolvedValue({
      allowed: true,
      stockdesk_plan: 'negocio',
      max_devices: 11,
      active_devices: 2,
      role_scope: 'owner',
      devices: [devCaja2],
      tokens: [tok1],
    });
    mocks.fetchStockDeskCloudSnapshot.mockResolvedValue({
      empty: false,
      business_name: 'Studio Lexair Store',
      updated_at: '2026-11-18T12:05:00Z',
      products: [{ id: 1, name: 'Café Cubano', category: 'Bebidas', stock: 24, price: 350 }],
      sales: [{ id: 99, total: 700, customer: 'Elena', deviceLabel: 'Caja 2', date: '2026-11-18T12:04:00Z' }],
      kardex: [{ id: 10, productName: 'Café Cubano', type: 'salida', quantity: 2, balance: 24, reason: 'Venta #99' }],
    });
    mocks.setStockDeskDeviceLink.mockResolvedValue({
      allowed: true,
      stockdesk_plan: 'negocio',
      max_devices: 11,
      active_devices: 2,
      devices: [{ ...devCaja2, rope_label: 'Almacén Norte' }],
      tokens: [tok1],
    });

    render(
      <MemoryRouter>
        <StockDeskAdminDashboard />
      </MemoryRouter>,
    );

    // Árbol con Semilla Madre + Caja 2 + Caja 3 pendiente + Kardex en vivo
    expect(await screen.findByLabelText(/Semilla Madre Studio Lexair Store/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Equipo Caja 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Token pendiente Caja 3' })).toBeInTheDocument();
    expect(screen.getByText('Café Cubano')).toBeInTheDocument();
    expect(screen.getByText(/^-2$/)).toBeInTheDocument();

    // Seleccionar Caja 2 y guardar soga
    fireEvent.click(screen.getByRole('button', { name: 'Equipo Caja 2' }));
    const ropeInput = screen.getByPlaceholderText('Ej: Mostrador, Almacén');
    fireEvent.change(ropeInput, { target: { value: 'Almacén Norte' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar soga' }));
    await waitFor(() => expect(mocks.setStockDeskDeviceLink).toHaveBeenCalledWith('dev-caja2', null, 'Almacén Norte'));

    // Pestaña Tokens SDK: oculto por defecto -> ojo lo revela -> copiar copia el token completo
    fireEvent.click(screen.getByRole('tab', { name: /Tokens SDK/i }));
    expect(screen.getByText('SDK-••••-••••-38C5')).toBeInTheDocument();
    expect(screen.queryByText('SDK-6605-D12D-38C5')).not.toBeInTheDocument();

    const eyeBtn = screen.getByRole('button', { name: /Ver token completo de Caja 3/i });
    fireEvent.click(eyeBtn);
    expect(screen.getByText('SDK-6605-D12D-38C5')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Copiar/i }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('SDK-6605-D12D-38C5');

    fireEvent.click(screen.getByRole('button', { name: /Ocultar token de Caja 3/i }));
    expect(screen.getByText('SDK-••••-••••-38C5')).toBeInTheDocument();

    // Botón hamburguesa del Dashboard abre panel lateral deslizante y modal local sin salir
    const burger = screen.getByRole('button', { name: /Abrir menú del Dashboard/i });
    const panelDrawer = document.getElementById('sd-panel-drawer');
    expect(panelDrawer).not.toHaveClass('is-open');
    fireEvent.click(burger);
    expect(panelDrawer).toHaveClass('is-open');
    fireEvent.click(screen.getByRole('button', { name: /Configuración y Controles StockDesk/i }));
    expect(screen.getByRole('dialog', { name: /Mapa funcional de controles · StockDesk Panel/i })).toBeInTheDocument();
  });
});
