import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BazarBusiness, BazarCreditEntry } from '../lib/bazar';

const mocks = vi.hoisted(() => ({
  recharge: vi.fn(),
  credit: vi.fn(),
  setWallets: vi.fn(),
  reject: vi.fn(),
  reconcile: vi.fn(),
  listBusinesses: vi.fn(),
  listRecharges: vi.fn(),
  toast: vi.fn(),
}));
vi.mock('../lib/supabase', () => ({ SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '', getSupabase: () => null }));
vi.mock('../lib/bazar', async (original) => ({
  ...await original<typeof import('../lib/bazar')>(),
  requestBazarRecharge: mocks.recharge,
  adminApplyBazarCredit: mocks.credit,
  adminSetBazarWallets: mocks.setWallets,
  adminRejectBazarRecharge: mocks.reject,
  adminWalletReconciliation: mocks.reconcile,
  adminListBazarBusinesses: mocks.listBusinesses,
  adminListBazarRecharges: mocks.listRecharges,
}));
vi.mock('../lib/audit', () => ({ logAdminAction: vi.fn(async () => {}) }));
vi.mock('../admin/AdminToast', () => ({ notifyAdminToast: mocks.toast }));

import { BazarWallet } from './BazarWallet';
import { BazarAdmin } from '../admin/BazarAdmin';
import { makeBusiness } from '../test/fixtures';

const business: BazarBusiness = makeBusiness({
  id: 'biz-1', name: 'Tienda Uno', slug: 'tienda-uno', categories: [], province: '', municipality: '', country: 'Cuba',
  contact_email: 'a@example.invalid', whatsapp_phone: '', bazr_credits: 75012.3, baz_credits: 749472, bazr_daily_rate: 100,
  status: 'activo', active_until: '2027-01-01T00:00:00Z', catalog_mode: 'bazar', verified: false,
});
const pending = (id: string): BazarCreditEntry => ({
  id, business_id: 'biz-1', wallet: 'bazr', kind: 'solicitud_recarga', amount_cup: 300, days_delta: 3, balance_after_cup: 0,
  cycle_id: 'tokens_custom', reference: `BZR-${id}`, note: '', status: 'pendiente', created_at: '2026-12-01T00:00:00Z',
});

beforeEach(() => {
  Object.values(mocks).forEach((m) => m.mockReset());
  mocks.listBusinesses.mockResolvedValue([business]);
  mocks.listRecharges.mockResolvedValue([{ ...pending('req-1'), business_name: 'Tienda Uno' }]);
});

function renderWallet(ledger: BazarCreditEntry[] = []) {
  render(<BazarWallet business={business} ledger={ledger} onBusiness={vi.fn()} onRefresh={vi.fn(async () => {})} />);
  fireEvent.click(screen.getByRole('button', { name: 'Recargar' }));
  return screen.getByRole('button', { name: /Solicitar recarga/ });
}

describe('recharge request limits and idempotency (merchant wallet)', () => {
  it('blocks amounts outside 100..5,000,000 and explains the limits', () => {
    const submit = renderWallet();
    expect(screen.getByText(/Entre 100 y 5\.000\.000 por solicitud/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '99' } });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '5000001' } });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '300' } });
    expect(submit).toBeEnabled();
  });

  it('retries an uncertain failure with the same key, and uses a new key for the next request', async () => {
    mocks.recharge.mockRejectedValueOnce(new Error('Sin conexión.')).mockResolvedValue({ reference: 'BZR-OK' });
    const submit = renderWallet();
    fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '300' } });
    fireEvent.click(submit);
    await screen.findByText('Sin conexión.');
    fireEvent.click(submit);
    await screen.findByText(/Solicitud BZR-OK registrada/);
    fireEvent.click(submit);
    await waitFor(() => expect(mocks.recharge).toHaveBeenCalledTimes(3));
    const keys = mocks.recharge.mock.calls.map(([params]) => params.idempotencyKey);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
    expect(mocks.recharge.mock.calls[0][0]).toMatchObject({ businessId: 'biz-1', amount: 300, wallet: 'bazr' });
  });

  it('stops new requests while 3 are pending', () => {
    const submit = renderWallet([pending('a'), pending('b'), pending('c')]);
    expect(submit).toBeDisabled();
    expect(screen.getByText(/máximo 3 pendientes \(tienes 3\)/)).toBeInTheDocument();
  });
});

describe('admin wallet operations', () => {
  it('approves a recharge once even with double clicks, and a retry reuses the operation id', async () => {
    let fail!: (e: Error) => void;
    mocks.credit.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; })).mockResolvedValue(business);
    render(<BazarAdmin />);
    const approve = await screen.findByRole('button', { name: 'Aprobar y acreditar' });
    fireEvent.click(approve);
    fireEvent.click(approve);
    expect(mocks.credit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Acreditando…' })).toBeDisabled();
    fail(new Error('Tiempo de espera agotado'));
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith('err', 'Tiempo de espera agotado'));
    fireEvent.click(await screen.findByRole('button', { name: 'Aprobar y acreditar' }));
    await waitFor(() => expect(mocks.credit).toHaveBeenCalledTimes(2));
    const [first, second] = mocks.credit.mock.calls.map(([params]) => params);
    expect(first).toMatchObject({ businessId: 'biz-1', amount: 300, wallet: 'bazr', requestId: 'req-1' });
    expect(second.operationId).toBe(first.operationId);
  });

  it('adjusts wallets from the exact current balances with a mandatory reason and no preset amounts', async () => {
    mocks.setWallets.mockResolvedValue(business);
    render(<BazarAdmin />);
    fireEvent.click(await screen.findByRole('button', { name: 'Fijar saldos' }));
    expect(screen.getByLabelText('BAZR (Permanencia)')).toHaveValue(75012.3);
    expect(screen.getByLabelText('BAZ (Uso y Modo Agente)')).toHaveValue(749472);
    expect(screen.getByLabelText('Motivo en libro contable (obligatorio)')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('BAZ (Uso y Modo Agente)'), { target: { value: '749000' } });
    fireEvent.change(screen.getByLabelText('Motivo en libro contable (obligatorio)'), { target: { value: 'Corrección de cobro' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar saldos' }));
    await waitFor(() => expect(mocks.setWallets).toHaveBeenCalledTimes(1));
    expect(mocks.setWallets.mock.calls[0][0]).toMatchObject({
      businessId: 'biz-1', bazr: 75012.3, baz: 749000, expectedBazr: 75012.3, expectedBaz: 749472, note: 'Corrección de cobro',
    });
    expect(typeof mocks.setWallets.mock.calls[0][0].operationId).toBe('string');
  });

  it('reports ledger reconciliation results', async () => {
    mocks.reconcile.mockResolvedValue([
      { business_id: 'biz-1', wallet: 'baz', balance: 10, expected: 9, drift: 1, chain_breaks: 0, mirror_ok: true, legacy_drift: 0 },
      { business_id: 'biz-1', wallet: 'bazr', balance: 5, expected: 5, drift: 0, chain_breaks: 0, mirror_ok: true, legacy_drift: 0 },
    ]);
    render(<BazarAdmin />);
    fireEvent.click(await screen.findByRole('button', { name: 'Conciliar libro' }));
    expect(await screen.findByText(/1 billetera\(s\) con diferencias: Tienda Uno BAZ \+1/)).toBeInTheDocument();
  });
});
