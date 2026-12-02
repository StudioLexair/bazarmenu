import migration from '../../infra/bazar/migrations/20261202_002_wallet_ledger.sql?raw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('./supabase', () => ({
  SUPABASE_URL: '',
  SUPABASE_PUBLISHABLE_KEY: '',
  getSupabase: () => ({ rpc }),
}));

import {
  BAZ_ACTION_COSTS,
  BAZAR_RECHARGE_MAX,
  BAZAR_RECHARGE_MIN,
  adminApplyBazarCredit,
  adminSetBazarWallets,
  applyBazarPaidChanges,
  BazarUncertainOperationError,
  isValidWalletAmount,
  requestBazarRecharge,
  type BazarBusiness,
  type BazarProduct,
} from './bazar';
import { agentPlanExecution, buildAgentPlan } from './bazarAgent';
import { makeBusiness, makeProduct } from '../test/fixtures';

beforeEach(() => rpc.mockReset());

describe('server price list mirrors the UI price list', () => {
  it('bazar_action_costs seeds exactly BAZ_ACTION_COSTS (no silent price change)', () => {
    const seeded = new Map<string, number>();
    for (const match of migration.matchAll(/\('([a-z_]+)', (\d+(?:\.\d+)?), array\[|\('([a-z_]+)', (\d+(?:\.\d+)?), '\{\}'/g)) {
      seeded.set(match[1] ?? match[3], Number(match[2] ?? match[4]));
    }
    expect(Object.fromEntries(seeded)).toEqual(BAZ_ACTION_COSTS);
  });
});

describe('wallet amount rules', () => {
  it('accepts finite two-decimal amounts inside the range only', () => {
    expect(isValidWalletAmount(100, 100, 5_000_000)).toBe(true);
    expect(isValidWalletAmount(12.34, 0, 10)).toBe(false);
    expect(isValidWalletAmount(1.23, 0, 10)).toBe(true);
    expect(isValidWalletAmount(1.234, 0, 10)).toBe(false);
    expect(isValidWalletAmount(Number.NaN, 0, 10)).toBe(false);
    expect(isValidWalletAmount(Number.POSITIVE_INFINITY, 0, Number.POSITIVE_INFINITY)).toBe(false);
    expect(isValidWalletAmount(-1, 0, 10)).toBe(false);
  });
});

describe('recharge requests', () => {
  it('rejects out-of-range amounts before contacting the server', async () => {
    for (const amount of [BAZAR_RECHARGE_MIN - 1, BAZAR_RECHARGE_MAX + 1, Number.NaN]) {
      await expect(requestBazarRecharge({ businessId: 'b', amount, wallet: 'bazr', idempotencyKey: 'k' })).rejects.toThrow(/entre/);
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it('always sends the idempotency key and wallet', async () => {
    rpc.mockResolvedValue({ data: { id: 'r1', reference: 'BZR-1' }, error: null });
    await requestBazarRecharge({ businessId: 'b', amount: 300, wallet: 'baz', idempotencyKey: 'key-1' });
    expect(rpc).toHaveBeenCalledWith('bazar_request_recharge', expect.objectContaining({
      p_business_id: 'b', p_amount: 300, p_wallet: 'baz', p_idempotency_key: 'key-1',
    }));
  });
});

describe('paid changes', () => {
  it('sends action, operation id and changes in one call and maps the server result', async () => {
    rpc.mockResolvedValue({ data: { operation_id: 'op-1', replayed: true, cost_baz: 10, baz_balance: 690, business: { id: 'b' }, result: { created_product_ids: ['p1'] } }, error: null });
    const result = await applyBazarPaidChanges('b', 'save_product', 'op-1', { products: [{ set: { title: 'x' } }] }, 'nota');
    expect(rpc).toHaveBeenCalledWith('bazar_apply_paid_changes', {
      p_business_id: 'b', p_action: 'save_product', p_operation_id: 'op-1', p_changes: { products: [{ set: { title: 'x' } }] }, p_note: 'nota',
    });
    expect(result).toMatchObject({ operationId: 'op-1', replayed: true, costBaz: 10, bazBalance: 690, createdProductIds: ['p1'] });
  });

  it('shows validation messages but never raw internal errors, and states nothing was charged', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'Saldo BAZ insuficiente.' } });
    await expect(applyBazarPaidChanges('b', 'save_info', 'op', {}, '')).rejects.toThrow('Saldo BAZ insuficiente.');
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'relation "secret_table" does not exist' } });
    await expect(applyBazarPaidChanges('b', 'save_info', 'op', {}, '')).rejects.toThrow('No se descontaron BAZ');
  });
});

describe('admin wallet operations', () => {
  it('sends expected balances, operation id and reason for an exact adjustment', async () => {
    rpc.mockResolvedValue({ data: { id: 'b' }, error: null });
    await adminSetBazarWallets({ businessId: 'b', bazr: 800, baz: 6500, expectedBazr: 700, expectedBaz: 7000, operationId: 'op', note: ' Corrección ' });
    expect(rpc).toHaveBeenCalledWith('bazar_admin_set_wallets', {
      p_business_id: 'b', p_bazr: 800, p_baz: 6500, p_expected_bazr: 700, p_expected_baz: 7000, p_operation_id: 'op', p_note: 'Corrección',
    });
  });

  it('refuses adjustments without a reason or with invalid balances', async () => {
    await expect(adminSetBazarWallets({ businessId: 'b', bazr: 1, baz: 1, expectedBazr: 0, expectedBaz: 0, operationId: 'op', note: 'x' })).rejects.toThrow(/motivo/);
    await expect(adminSetBazarWallets({ businessId: 'b', bazr: -1, baz: 1, expectedBazr: 0, expectedBaz: 0, operationId: 'op', note: 'Motivo válido' })).rejects.toThrow(/inválidos/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('requires an operation id for credits and links approvals to their request', async () => {
    rpc.mockResolvedValue({ data: { id: 'b' }, error: null });
    await adminApplyBazarCredit({ businessId: 'b', amount: 100, wallet: 'bazr', operationId: 'op', requestId: 'req' });
    expect(rpc).toHaveBeenCalledWith('bazar_admin_apply_credit', expect.objectContaining({ p_operation_id: 'op', p_request_id: 'req', p_amount: 100, p_wallet: 'bazr' }));
  });
});

describe('agent plans become one exact paid operation', () => {
  const biz: BazarBusiness = makeBusiness({ id: 'b', slug: 's', name: 'Tienda', categories: ['Ropa y Moda'], store_style: 'clasico', marquee_text: 'Viejo', description: '', specialty_badge: '', delivery_enabled: true, province: 'La Habana', municipality: '' });
  const products: BazarProduct[] = [
    makeProduct({ id: 'p1', title: 'Camisa', price_cup: 100, is_featured: true, active: true, stock_qty: 0, bazar_category: 'Ropa y Moda' }),
    makeProduct({ id: 'p2', title: 'Gorra', price_cup: 50, is_featured: false, active: false, stock_qty: 0, bazar_category: 'Ropa y Moda' }),
  ];

  it('price changes carry the previous price so stale proposals are rejected', () => {
    const exec = agentPlanExecution(buildAgentPlan('Sube 10% todos los productos', biz, products), biz);
    expect(exec).toEqual({ action: 'agent_prices', changes: { products: [
      { id: 'p1', set: { price_cup: 110 }, expect: { price_cup: 100 } },
      { id: 'p2', set: { price_cup: 55 }, expect: { price_cup: 50 } },
    ] } });
  });

  it('stock action hides only visible out-of-stock products; guides cost nothing', () => {
    expect(agentPlanExecution(buildAgentPlan('Revisa mi stock', biz, products), biz)).toEqual({
      action: 'agent_stock', changes: { products: [{ id: 'p1', set: { active: false }, expect: { active: true } }] },
    });
    expect(agentPlanExecution(buildAgentPlan('hola', biz, products), biz)).toBeNull();
  });

  it('catalog + style is a single 155 BAZ operation with the style change included', () => {
    const exec = agentPlanExecution(buildAgentPlan('Estilo Shein con: Blusa 3200, Jeans 6800', biz, products), biz);
    expect(exec?.action).toBe('agent_catalog_style');
    expect(BAZ_ACTION_COSTS.agent_catalog_style).toBe(155);
    expect(exec?.changes.business).toEqual({ store_style: 'shein' });
    expect(exec?.changes.products).toHaveLength(2);
  });

  it('promo and style proposals pin the values they replace', () => {
    expect(agentPlanExecution(buildAgentPlan('Genera promo para WhatsApp', biz, products), biz)?.changes.business_expect).toEqual({ marquee_text: 'Viejo' });
    expect(agentPlanExecution(buildAgentPlan('Cambia a estilo Temu', biz, products), biz)?.changes.business_expect).toEqual({ store_style: 'clasico' });
  });
});

describe('uncertain paid operations (P3)', () => {
  it('a PostgreSQL error code means rolled back: definitive error that states nothing was charged', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'Saldo BAZ insuficiente.' } });
    const err = await applyBazarPaidChanges('b', 'agent_style', 'op-1', { business: { store_style: 'temu' } }, 'n').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(BazarUncertainOperationError);
    expect(String(err)).toMatch(/No se descontaron BAZ/);
  });

  it('an error without code (network/timeout) is uncertain: never claims "no se descontaron" and asks for a same-id retry', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'TypeError: Failed to fetch' } });
    const err = await applyBazarPaidChanges('b', 'agent_style', 'op-1', { business: { store_style: 'temu' } }, 'n').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BazarUncertainOperationError);
    expect(String(err)).not.toMatch(/No se descontaron/);
    expect(String(err)).toMatch(/no se cobrará dos veces/);
  });

  it('an unparseable success payload is also uncertain (not reported as failed-without-charge)', async () => {
    rpc.mockResolvedValue({ data: { unexpected: true }, error: null });
    await expect(applyBazarPaidChanges('b', 'agent_style', 'op-1', {}, 'n')).rejects.toBeInstanceOf(BazarUncertainOperationError);
  });
});
