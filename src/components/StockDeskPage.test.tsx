import { render, screen, waitFor } from '@testing-library/react';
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

vi.mock('../data/useRepoData', () => ({
  usePlans: () => [{ code: 'sistema', position: 4, name: 'Web + Sistema de Gestión', subtitle: '', price_cup: 68500, badge: null, points: [], active: true }],
}));

import { matchesProject } from '../lib/ads';
import { StockDeskPage } from './StockDeskPage';

describe('StockDeskPage y control de acceso', () => {
  beforeEach(() => {
    mocks.currentUser.mockReset();
    mocks.fetchStockDeskAccess.mockReset();
    mocks.fetchStockDeskSnapshotMeta.mockReset();
  });

  it('bloquea el acceso directo a usuarios anónimos y muestra login de colaborador', async () => {
    mocks.currentUser.mockResolvedValue(null);
    render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: /Iniciar sesión y abrir Stock Desk/i })).toBeInTheDocument());
    expect(screen.queryByRole('link', { name: /Abrir Stock Desk Online/i })).not.toBeInTheDocument();
    expect(screen.getByText(/La herramienta en línea no es gratuita/i)).toBeInTheDocument();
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
    expect(screen.queryByRole('link', { name: /Abrir Stock Desk Online/i })).not.toBeInTheDocument();
  });

  it('desbloquea Stock Desk Online para compradores / colaboradores verificados', async () => {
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
      app_version: '2.1.0',
      updated_at: '2026-11-17T10:00:00Z',
    });
    render(
      <MemoryRouter>
        <StockDeskPage />
      </MemoryRouter>,
    );
    const launch = await screen.findByRole('link', { name: /Abrir Stock Desk Online/i });
    expect(launch).toHaveAttribute('href', '/stockdesk/app/');
    expect(screen.getAllByText(/Tienda La Rosa/).length).toBeGreaterThanOrEqual(1);
  });

  it('unifica la segmentación de anuncios entre stock-desk y stockdesk', () => {
    expect(matchesProject({ target_mode: 'selected', target_projects: ['stock-desk'] }, 'stockdesk')).toBe(true);
    expect(matchesProject({ target_mode: 'selected', target_projects: ['stockdesk'] }, 'stock-desk')).toBe(true);
    expect(matchesProject({ target_mode: 'selected', target_projects: ['avs'] }, 'stock-desk')).toBe(false);
  });
});
