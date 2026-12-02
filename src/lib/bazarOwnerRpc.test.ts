import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const from = vi.fn();
vi.mock('./supabase', () => ({
  SUPABASE_URL: '',
  SUPABASE_PUBLISHABLE_KEY: '',
  getSupabase: () => ({ rpc, from }),
}));

import { adjustBazarStock, deleteBazarProduct, deleteStoreCategory, setBazarBusinessFlags } from './bazar';
import * as bazar from './bazar';

describe('owner catalog writes never touch the tables directly (C6 / M-01)', () => {
  beforeEach(() => { rpc.mockReset(); from.mockReset(); });

  it('stock +1/-1 uses bazar_adjust_stock with a single-unit delta', async () => {
    rpc.mockResolvedValueOnce({ data: { product_id: 'p1', stock_qty: 4 }, error: null });
    await expect(adjustBazarStock('p1', -1)).resolves.toBe(4);
    expect(rpc).toHaveBeenCalledWith('bazar_adjust_stock', { p_product_id: 'p1', p_delta: -1, p_if_unlimited: null });
    rpc.mockResolvedValueOnce({ data: { product_id: 'p2', stock_qty: 1 }, error: null });
    await adjustBazarStock('p2', 1, 1);
    expect(rpc).toHaveBeenLastCalledWith('bazar_adjust_stock', { p_product_id: 'p2', p_delta: 1, p_if_unlimited: 1 });
    expect(from).not.toHaveBeenCalled();
  });

  it('deletes go through ownership-checked RPCs and surface permission errors', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await deleteBazarProduct('p1');
    await deleteStoreCategory('c1');
    expect(rpc).toHaveBeenNthCalledWith(1, 'bazar_delete_product', { p_product_id: 'p1' });
    expect(rpc).toHaveBeenNthCalledWith(2, 'bazar_delete_category', { p_category_id: 'c1' });
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'Producto no encontrado.' } });
    await expect(deleteBazarProduct('foreign')).rejects.toThrow('No tienes permisos sobre este elemento.');
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'internal' } });
    await expect(deleteStoreCategory('c1')).rejects.toThrow('No pudimos borrar la categoría.');
    expect(from).not.toHaveBeenCalled();
  });

  it('admin verify/suspend uses the admin RPC', async () => {
    rpc.mockResolvedValue({ data: { id: 'b1', verified: true, status: 'activo' }, error: null });
    await setBazarBusinessFlags('b1', { verified: true });
    expect(rpc).toHaveBeenCalledWith('bazar_admin_set_business_flags', { p_business_id: 'b1', p_verified: true, p_status: null });
    expect(from).not.toHaveBeenCalled();
  });

  it('no longer exports direct-write helpers for paid fields', () => {
    expect('saveBazarProduct' in bazar).toBe(false);
    expect('saveStoreCategory' in bazar).toBe(false);
    expect('updateBazarBusiness' in bazar).toBe(false);
  });
});
