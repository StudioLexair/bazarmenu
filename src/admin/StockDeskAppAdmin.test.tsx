import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetchStockDeskAdminOverview: vi.fn(),
  updateStockDeskCupPlan: vi.fn(),
  saveStockDeskDiscountEvent: vi.fn(),
  importStockDeskAppPayload: vi.fn(),
}));

vi.mock('../data/settings', async (orig) => {
  const actual = await orig<typeof import('../data/settings')>();
  return {
    ...actual,
    useUsdRate: () => 950,
  };
});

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
    generatedAt: '2026-11-19T12:00:00Z',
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
        moneda_base: 'CUP',
        precio_cup: 3750,
        precio_usd: null,
        precio_anterior_cup: 7500,
        descuento_base_pct: 50,
        incluye_bd_privada: true,
        usuarios_por_equipo: 2,
        dispositivos_por_licencia: 1,
        actualizaciones_vitalicias_incluidas: true,
        estado: 'en_preparacion',
        subtitulo: 'Ordena catálogo y ventas con BD privada aparte.',
        badge: null,
        destacado: false,
        beneficios: ['Configuración propia de BD privada aparte', '1 Madre + 1 Caja'],
        orden: 1,
      },
      {
        code: 'esencial-v-cup-1',
        version: '2026-10-21-cup-1',
        familia: 'esencial',
        nombre: 'Esencial',
        modalidad: 'vitalicia',
        moneda: 'CUP',
        moneda_base: 'USD',
        precio_cup: 99750,
        precio_usd: 105,
        precio_anterior_cup: null,
        descuento_base_pct: 0,
        incluye_bd_privada: true,
        usuarios_por_equipo: 2,
        dispositivos_por_licencia: 1,
        actualizaciones_vitalicias_incluidas: true,
        estado: 'en_preparacion',
        subtitulo: 'Pago único con BD privada aparte.',
        badge: null,
        destacado: false,
        beneficios: ['Configuración propia de BD privada aparte', '1 Madre + 1 Caja'],
        orden: 13,
      },
    ],
    planesUsd: [
      {
        code: 'profesional-v',
        nombre: 'Pago único Profesional · BD privada',
        modalidad: 'vitalicia',
        precio_usd: 145,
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

  it('muestra la base aislada bfuywgwaabzigghhonyq, filtros de los 5 ciclos y permite editar CUP/USD', async () => {
    render(<StockDeskAppAdmin initialSubTab="planes" />);

    expect(await screen.findByText(/App StockDesk \(stockdesk-licencias\)/i)).toBeInTheDocument();
    expect(screen.getByText('bfuywgwaabzigghhonyq')).toBeInTheDocument();
    expect(screen.getByText(/1 USD = 950 CUP/i)).toBeInTheDocument();

    expect(screen.getByRole('tab', { name: 'Cada 3 meses' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Cada 6 meses' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Al año' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Pago único' })).toBeInTheDocument();

    const priceInputs = screen.getAllByLabelText(/Precio \(CUP\)/i);
    fireEvent.change(priceInputs[0], { target: { value: '4200' } });
    const saveButtons = screen.getAllByRole('button', { name: /Guardar en StockDesk DB/i });
    fireEvent.click(saveButtons[0]);

    await waitFor(() =>
      expect(mocks.updateStockDeskCupPlan).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'esencial-m-cup-1', precio_cup: 4200 }),
      ),
    );

    // Al editar precio oficial USD del plan Pago único sincroniza su equivalente CUP a tasa 950
    const usdInput = screen.getByLabelText('Precio oficial (USD)');
    fireEvent.change(usdInput, { target: { value: '110' } });
    fireEvent.click(saveButtons[1]);

    await waitFor(() =>
      expect(mocks.updateStockDeskCupPlan).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'esencial-v-cup-1', precio_usd: 110, precio_cup: 104500 }),
      ),
    );
  });

  it('permite previsualizar y crear un evento de descuento en todas las modalidades y cargar datos POS', async () => {
    render(<StockDeskAppAdmin initialSubTab="descuentos" />);

    await screen.findByText(/Crear evento de descuento de planes/i);
    fireEvent.change(screen.getByLabelText(/Título de la campaña/i), {
      target: { value: 'Black StockDesk' },
    });
    expect(screen.getByText('3.000 CUP')).toBeInTheDocument(); // 3750 - 20% en el simulador en vivo

    fireEvent.click(screen.getByRole('button', { name: /Publicar evento de descuento/i }));
    await waitFor(() =>
      expect(mocks.saveStockDeskDiscountEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          titulo: 'Black StockDesk',
          valor_descuento: 20,
          aplica_modalidades: ['mensual', 'trimestral', 'semestral', 'anual', 'vitalicia'],
        }),
      ),
    );

    fireEvent.click(screen.getByRole('tab', { name: /Datos POS \/ Cargar app/i }));
    expect(await screen.findByText('Studio Lexair Admin')).toBeInTheDocument();
    expect(screen.getByText('caja 2')).toBeInTheDocument();
  });
});
