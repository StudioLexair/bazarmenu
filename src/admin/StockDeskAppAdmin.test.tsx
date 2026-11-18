import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetchStockDeskAdminOverview: vi.fn(),
  updateStockDeskCupPlan: vi.fn(),
  saveStockDeskDiscountEvent: vi.fn(),
  importStockDeskAppPayload: vi.fn(),
}));

vi.mock('../lib/stockdeskAdmin', async (orig) => {
  const actual = await orig<typeof import('../lib/stockdeskAdmin')>();
  return {
    ...actual,
    fetchStockDeskAdminOverview: mocks.fetchStockDeskAdminOverview,
    updateStockDeskCupPlan: mocks.updateStockDeskCupPlan,
    saveStockDeskDiscountEvent: mocks.saveStockDeskDiscountEvent,
    importStockDeskAppPayload: mocks.importStockDeskAppPayload,
  };
});

vi.mock('../lib/audit', () => ({
  logAdminAction: vi.fn(),
}));

import { StockDeskAppAdmin } from './StockDeskAppAdmin';
import type { StockDeskAdminOverview } from '../lib/stockdeskAdmin';

function sampleOverview(): StockDeskAdminOverview {
  return {
    ok: true,
    isolated: true,
    generatedAt: '2026-11-18T21:00:00Z',
    database: {
      ref: 'bfuywgwaabzigghhonyq',
      host: 'bfuywgwaabzigghhonyq.supabase.co',
      name: 'stockdesk-licencias',
      studioLexairHost: 'ywrspyrplgwxkwdboaiz.supabase.co',
    },
    catalogo: [
      {
        code: 'esencial-m-cup-1',
        version: '2026-10-21-cup-1',
        familia: 'esencial',
        nombre: 'Esencial',
        modalidad: 'mensual',
        moneda: 'CUP',
        precio_cup: 7500,
        usuarios_por_equipo: 2,
        dispositivos_por_licencia: 1,
        actualizaciones_vitalicias_incluidas: true,
        estado: 'en_preparacion',
        subtitulo: 'Ordena catálogo y ventas.',
        badge: null,
        destacado: false,
        beneficios: ['1 Madre + 1 Caja'],
        orden: 1,
      },
    ],
    planesUsd: [
      {
        code: 'profesional-v',
        nombre: 'Vitalicia Profesional',
        modalidad: 'vitalicia',
        precio_usd: 249,
        cupos_dispositivos: 5,
        dias_licencia: null,
        activo: true,
      },
    ],
    descuentos: [],
    pedidos: [],
    licencias: [],
    dispositivos: [],
    eventos: [],
    pos: {
      snapshots: [
        {
          user_id: '62ba7795-43ef-4879-be98-920fa35bda79',
          business_name: 'Studio Lexair Admin',
          app_version: '2026.4.1',
          last_actor_device: 'Máquina Madre',
          updated_at: '2026-11-18T20:09:13Z',
          counts: { products: 4, sales: 2, kardex: 6, customers: 1, suppliers: 1 },
          bytesApprox: 512,
        },
      ],
      devices: [
        {
          id: 'dev-1',
          owner_user_id: '62ba7795-43ef-4879-be98-920fa35bda79',
          device_name: 'caja 2',
          platform: 'windows',
          token_used: 'SDK-6605-D12D-38C5',
          parent_device_id: null,
          rope_label: null,
          active: true,
          last_seen_at: '2026-11-18T20:07:39Z',
          created_at: '2026-11-17T12:30:53Z',
        },
      ],
      tokens: [],
      logs: [],
    },
  };
}

describe('StockDeskAppAdmin · consola aislada', () => {
  beforeEach(() => {
    mocks.fetchStockDeskAdminOverview.mockReset().mockResolvedValue(sampleOverview());
    mocks.updateStockDeskCupPlan.mockReset().mockImplementation(async () => ({ ok: true, overview: sampleOverview() }));
    mocks.saveStockDeskDiscountEvent.mockReset().mockImplementation(async (ev) => ({
      ok: true,
      evento: { id: 'ev-new', ...(ev as Record<string, unknown>) } as StockDeskAdminOverview['descuentos'][number],
      overview: sampleOverview(),
    }));
    mocks.importStockDeskAppPayload.mockReset().mockImplementation(async () => ({
      ok: true,
      message: 'Snapshot cargado en StockDesk DB (aislado).',
      overview: sampleOverview(),
    }));
  });

  it('muestra la base aislada bfuywgwaabzigghhonyq y permite editar planes CUP de StockDesk', async () => {
    render(<StockDeskAppAdmin initialSubTab="planes" />);

    expect(await screen.findByText(/App StockDesk \(stockdesk-licencias\)/i)).toBeInTheDocument();
    expect(screen.getByText('bfuywgwaabzigghhonyq')).toBeInTheDocument();

    const priceInput = screen.getByLabelText('Precio (CUP)');
    fireEvent.change(priceInput, { target: { value: '8200' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar en StockDesk DB/i }));

    await waitFor(() =>
      expect(mocks.updateStockDeskCupPlan).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'esencial-m-cup-1', precio_cup: 8200 }),
      ),
    );
  });

  it('permite previsualizar y crear un evento de descuento y cargar datos POS por separado', async () => {
    render(<StockDeskAppAdmin initialSubTab="descuentos" />);

    await screen.findByText(/Crear evento de descuento de planes/i);
    fireEvent.change(screen.getByLabelText(/Título de la campaña/i), {
      target: { value: 'Black StockDesk' },
    });
    expect(screen.getByText('6.000 CUP')).toBeInTheDocument(); // 7500 - 20% en el simulador en vivo

    fireEvent.click(screen.getByRole('button', { name: /Publicar evento de descuento/i }));
    await waitFor(() =>
      expect(mocks.saveStockDeskDiscountEvent).toHaveBeenCalledWith(
        expect.objectContaining({ titulo: 'Black StockDesk', valor_descuento: 20 }),
      ),
    );

    fireEvent.click(screen.getByRole('tab', { name: /Datos POS \/ Cargar app/i }));
    expect(await screen.findByText('Studio Lexair Admin')).toBeInTheDocument();
    expect(screen.getByText('caja 2')).toBeInTheDocument();
  });
});
