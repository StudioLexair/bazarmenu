import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { BazarBusiness, BazarPaidResult, BazarProduct } from '../lib/bazar';

const mocks = vi.hoisted(() => ({ paid: vi.fn(), undo: vi.fn() }));

vi.mock('../lib/bazar', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/bazar')>();
  return { ...actual, applyBazarPaidChanges: mocks.paid, undoBazarOperation: mocks.undo };
});

import { BazarAgentPanel } from './BazarAgentPanel';
import { agentPlanExecution, buildAgentPlan } from '../lib/bazarAgent';
import { makeBusiness, makeProduct } from '../test/fixtures';

const BIZ: BazarBusiness = makeBusiness({
  id: 'biz-a', owner_id: 'o', slug: 'tienda-a', name: 'Tienda A', description: '', categories: ['Ropa y Moda'], catalog_mode: 'bazar',
  external_url: '', province: 'Villa Clara', municipality: 'Santa Clara', marquee_text: '', specialty_badge: '', store_style: 'clasico',
  baz_credits: 7000, bazr_credits: 700, delivery_enabled: true, agent_config_json: {},
});

const PRODUCTS: BazarProduct[] = [
  makeProduct({ id: 'p1', business_id: 'biz-a', title: 'Blusa', price_cup: 1000, bazar_category: 'Ropa y Moda', stock_qty: 0, active: true, is_featured: false }),
  makeProduct({ id: 'p2', business_id: 'biz-a', title: 'Jeans', price_cup: 2000, bazar_category: 'Ropa y Moda', stock_qty: 9, active: true, is_featured: false }),
];

function paidResult(cost: number, over: Partial<BazarPaidResult> = {}): BazarPaidResult {
  return { operationId: 'x', replayed: false, costBaz: cost, bazBalance: 7000 - cost, business: null, createdProductIds: [],
    updatedProductIds: [], createdCategoryIds: [], undoAvailable: true, ...over };
}

function renderPanel(biz: BazarBusiness = BIZ, products: BazarProduct[] = PRODUCTS) {
  const props = { onBusinessUpdated: vi.fn(), onReloadStore: vi.fn(async () => {}), onFlash: vi.fn(), onGoRecharge: vi.fn() };
  render(<BazarAgentPanel biz={biz} products={products} {...props} />);
  return props;
}

function ask(text: string) {
  const input = screen.getByPlaceholderText(/Estilo Shein con:/i);
  fireEvent.change(input, { target: { value: text } });
  fireEvent.submit(input.closest('form')!);
}

describe('Agent: diagnosis → proposal → approval → atomic execution → record', () => {
  beforeEach(() => { mocks.paid.mockReset(); mocks.undo.mockReset(); });

  it('proposal texts never claim that something was already applied', () => {
    const prompts = ['Cambiar mi vitrina a estilo Temu', 'Estilo Shein con: Blusa 3200, Jeans 6800', 'Sube 10% a todos los productos',
      'Auditar y mejorar perfil del negocio', 'Generar promo para WhatsApp', 'Revisar mi stock', 'hola', 'precios'];
    for (const prompt of prompts) {
      const plan = buildAgentPlan(prompt, BIZ, PRODUCTS);
      expect(plan.reply, prompt).not.toMatch(/¡listo|rediseñé|ajusté|apliqué|aplicado|al instante|ejecut/i);
      if (plan.costBaz > 0 && agentPlanExecution(plan, BIZ)) expect(plan.reply, prompt).toMatch(/propuesta|propongo/i);
    }
    const audit = buildAgentPlan('Auditar y mejorar perfil del negocio', BIZ, PRODUCTS);
    expect(JSON.stringify(audit.businessPatch)).not.toMatch(/verificad|rápid|stock real/i);
  });

  it('style cards and quick chips only create proposals (no charge, no change)', async () => {
    const props = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /Estilo Temu/ }));
    fireEvent.click(screen.getByRole('button', { name: /Subir precios 10%/ }));
    expect(await screen.findAllByRole('button', { name: /Aprobar y aplicar/ })).toHaveLength(2);
    expect(mocks.paid).not.toHaveBeenCalled();
    expect(props.onBusinessUpdated).not.toHaveBeenCalled();
  });

  it('discarding a proposal never calls the server', async () => {
    renderPanel();
    ask('Cambiar mi vitrina a estilo Temu');
    fireEvent.click(await screen.findByRole('button', { name: 'Descartar' }));
    expect(screen.getByText(/Propuesta descartada. No se cambió nada ni se cobró/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Aprobar y aplicar/ })).not.toBeInTheDocument();
    expect(mocks.paid).not.toHaveBeenCalled();
  });

  it('insufficient BAZ: no server call, offers the wallet', async () => {
    const props = renderPanel({ ...BIZ, baz_credits: 20 } as BazarBusiness);
    ask('Cambiar mi vitrina a estilo Temu');
    fireEvent.click(await screen.findByRole('button', { name: 'Aprobar y aplicar (100 BAZ)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Comprar BAZ (100 BAZ)' }));
    expect(props.onGoRecharge).toHaveBeenCalled();
    expect(mocks.paid).not.toHaveBeenCalled();
    expect(props.onFlash).toHaveBeenCalledWith('err', expect.stringContaining('No se aplicó ningún cambio'));
  });

  it('an uncertain failure keeps the proposal and the retry reuses the same operation id (never charged twice)', async () => {
    mocks.paid
      .mockRejectedValueOnce(new Error('No pudimos confirmar la operación por un problema de conexión.'))
      .mockResolvedValueOnce(paidResult(100, { replayed: true }));
    const props = renderPanel();
    ask('Sube 10% a todos los productos');
    fireEvent.click(await screen.findByRole('button', { name: 'Aprobar y aplicar (100 BAZ)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar (100 BAZ)' }));
    await waitFor(() => expect(screen.getByText('Aplicado · -100 BAZ')).toBeInTheDocument());
    expect(mocks.paid).toHaveBeenCalledTimes(2);
    expect(mocks.paid.mock.calls[0][2]).toBe(mocks.paid.mock.calls[1][2]);
    expect(mocks.paid.mock.calls[0][1]).toBe('agent_prices');
    expect(mocks.paid.mock.calls[0][3]).toEqual({ products: [
      { id: 'p1', set: { price_cup: 1100 }, expect: { price_cup: 1000 } },
      { id: 'p2', set: { price_cup: 2200 }, expect: { price_cup: 2000 } },
    ] });
    expect(props.onReloadStore).toHaveBeenCalledTimes(1);
  });

  it('a proposal whose data changed is marked expired and not retried', async () => {
    mocks.paid.mockRejectedValueOnce(new Error('El catálogo cambió desde la propuesta (Blusa); genera una propuesta nueva.'));
    renderPanel();
    ask('Sube 10% a todos los productos');
    fireEvent.click(await screen.findByRole('button', { name: 'Aprobar y aplicar (100 BAZ)' }));
    expect(await screen.findByText(/Tu tienda cambió desde esta propuesta. No se aplicó ni se cobró/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reintentar|Aprobar/ })).not.toBeInTheDocument();
    expect(mocks.paid).toHaveBeenCalledTimes(1);
  });

  it('an applied proposal can be undone once, with a fixed undo id and without refund', async () => {
    mocks.paid.mockResolvedValueOnce(paidResult(100));
    mocks.undo.mockResolvedValueOnce({ ...BIZ, store_style: 'clasico' });
    const props = renderPanel();
    ask('Cambiar mi vitrina a estilo Temu');
    fireEvent.click(await screen.findByRole('button', { name: 'Aprobar y aplicar (100 BAZ)' }));
    const undo = await screen.findByRole('button', { name: 'Deshacer (sin reembolso de BAZ)' });
    fireEvent.click(undo);
    fireEvent.click(undo);
    expect(await screen.findByText('Cambios revertidos. Los BAZ de la operación no se devuelven.')).toBeInTheDocument();
    expect(mocks.undo).toHaveBeenCalledTimes(1);
    const [bizId, opId, undoId] = mocks.undo.mock.calls[0];
    expect(bizId).toBe('biz-a');
    expect(opId).toBe(mocks.paid.mock.calls[0][2]);
    expect(undoId).not.toBe(opId);
    expect(props.onFlash).toHaveBeenCalledWith('ok', 'Cambios revertidos. Los BAZ de la operación no se devuelven.');
  });

  it('a diagnosis with nothing to change has no approve button and no charge', async () => {
    renderPanel(BIZ, PRODUCTS.map((p) => ({ ...p, stock_qty: 5 })));
    ask('Revisar mi stock');
    expect(await screen.findByText('Solo diagnóstico · sin coste')).toBeInTheDocument();
    expect(screen.getByText(/No hay cambios que proponer/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Aprobar y aplicar/ })).not.toBeInTheDocument();
    expect(screen.queryByText('50 BAZ')).not.toBeInTheDocument();
    expect(mocks.paid).not.toHaveBeenCalled();
  });

  it('out-of-stock products produce a hide proposal priced by the server list', async () => {
    mocks.paid.mockResolvedValueOnce(paidResult(50));
    renderPanel();
    ask('Revisar mi stock');
    fireEvent.click(await screen.findByRole('button', { name: 'Aprobar y aplicar (50 BAZ)' }));
    await waitFor(() => expect(mocks.paid).toHaveBeenCalledTimes(1));
    expect(mocks.paid.mock.calls[0][1]).toBe('agent_stock');
    expect(mocks.paid.mock.calls[0][3]).toEqual({ products: [{ id: 'p1', set: { active: false }, expect: { active: true } }] });
    expect(await screen.findByText('Listo: se ocultaron 1 producto(s) agotado(s).')).toBeInTheDocument();
  });
});

describe('Legal texts match the agent and registration behaviour', () => {
  it('terms and privacy are different documents, show their versions and describe proposal-then-approval', async () => {
    const { MemoryRouter } = await import('react-router-dom');
    const { BazarLegalPage } = await import('./BazarLegalPage');
    const terms = render(<MemoryRouter><BazarLegalPage /></MemoryRouter>);
    const termsText = terms.container.textContent ?? '';
    terms.unmount();
    const privacy = render(<MemoryRouter><BazarLegalPage privacy /></MemoryRouter>);
    const privacyText = privacy.container.textContent ?? '';
    privacy.unmount();
    expect(termsText).not.toBe(privacyText);
    expect(termsText).toMatch(/Versión 2026-12-01/);
    expect(privacyText).toMatch(/Versión 2026-12-01/);
    expect(termsText).not.toMatch(/ejecución inmediata/i);
    expect(termsText).toMatch(/solo se aplica, y el coste solo se descuenta, cuando apruebas esa propuesta/);
    expect(termsText).toMatch(/deshacerlo no devuelve los BAZ/);
    expect(termsText).toMatch(/una sola vez por cuenta/);
    expect(privacyText).toMatch(/enlace de verificación/);
    expect(privacyText).toMatch(/máximo de 7 días/);
  });
});
