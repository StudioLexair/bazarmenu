import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  currentUser: vi.fn(),
  onAuthChange: vi.fn(() => () => {}),
  fetchStockDeskAccess: vi.fn(),
  fetchStockDeskSnapshotMeta: vi.fn(),
}));

vi.mock('../lib/collab', async (orig) => {
  const actual = await orig<typeof import('../lib/collab')>();
  return {
    ...actual,
    currentUser: mocks.currentUser,
    onAuthChange: mocks.onAuthChange,
  };
});

vi.mock('../lib/stockdesk', () => ({
  fetchStockDeskAccess: mocks.fetchStockDeskAccess,
  fetchStockDeskSnapshotMeta: mocks.fetchStockDeskSnapshotMeta,
}));

import { matchesProject } from '../lib/ads';
import { StockDeskPage } from './StockDeskPage';

describe('StockDeskPage comercial y control de acceso', () => {
  beforeEach(() => {
    mocks.currentUser.mockReset();
    mocks.fetchStockDeskAccess.mockReset();
    mocks.fetchStockDeskSnapshotMeta.mockReset();
  });

  it('muestra la oferta comercial completa de StockDesk, planes en CUP, FAQs y bloquea el acceso web a anónimos', async () => {
    mocks.currentUser.mockResolvedValue(null);
    render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: /Iniciar sesión y abrir StockDesk/i })).toBeInTheDocument());
    expect(screen.queryByRole('link', { name: /Abrir StockDesk Online/i })).not.toBeInTheDocument();
    expect(screen.getByText(/El acceso en línea no es gratuito/i)).toBeInTheDocument();

    // Planes comerciales migrados (modalidad vitalicia por defecto -> switch a mensual)
    expect(screen.getByRole('heading', { name: 'Tu negocio, en orden.' })).toBeInTheDocument();
    expect(screen.getByText('12.500 CUP')).toBeInTheDocument();
    expect(screen.getByText('16.000 CUP')).toBeInTheDocument();
    expect(screen.getByText('20.000 CUP')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Mensual' }));
    expect(screen.getByText('7.500 CUP/mes')).toBeInTheDocument();
    expect(screen.getByText('9.000 CUP/mes')).toBeInTheDocument();
    expect(screen.getByText('11.000 CUP/mes')).toBeInTheDocument();

    // Preparar consulta comercial (WhatsApp / email) sin crear pagos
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

  it('desbloquea StockDesk Online para compradores / colaboradores verificados', async () => {
    mocks.currentUser.mockResolvedValue({ id: 'u-colab', email: 'cliente@negocio.cu' });
    mocks.fetchStockDeskAccess.mockResolvedValue({
      allowed: true,
      is_admin: false,
      reason: 'collaborator',
      user_id: 'u-colab',
      email: 'cliente@negocio.cu',
      business_name: 'Tienda La Rosa',
      plan_slug: 'sistema',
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
  });

  it('unifica la segmentación de anuncios bajo stockdesk con compatibilidad stock-desk', () => {
    expect(matchesProject({ target_mode: 'selected', target_projects: ['stockdesk'] }, 'stockdesk')).toBe(true);
    expect(matchesProject({ target_mode: 'selected', target_projects: ['stock-desk'] }, 'stockdesk')).toBe(true);
    expect(matchesProject({ target_mode: 'selected', target_projects: ['stockdesk'] }, 'stock-desk')).toBe(true);
    expect(matchesProject({ target_mode: 'selected', target_projects: ['avs'] }, 'stockdesk')).toBe(false);
  });
});
