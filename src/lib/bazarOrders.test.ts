import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const calls: { table: string; columns: string }[] = [];
function chain(table: string, result: unknown) {
  const builder: Record<string, unknown> = {};
  const self = () => builder;
  builder.select = (columns: string) => { calls.push({ table, columns }); return builder; };
  for (const m of ['eq', 'in', 'order', 'limit', 'gt', 'range']) builder[m] = self;
  builder.overrideTypes = () => Promise.resolve(result);
  return builder;
}
const from = vi.fn();
vi.mock('./supabase', () => ({
  SUPABASE_URL: '',
  SUPABASE_PUBLISHABLE_KEY: '',
  getSupabase: () => ({ rpc, from }),
}));

import { BAZAR_PUBLIC_BUSINESS_COLUMNS, fetchActiveBazarDirectory, placeBazarStoreOrder } from './bazar';

const baseOrder = {
  businessId: 'biz', customerName: 'Ana', customerPhone: '+53 5555 5555', fulfillment: 'recogida' as const,
  deliveryAddress: '', notes: '', requestId: '11111111-1111-4111-8111-111111111111',
};

describe('placeBazarStoreOrder: the server owns prices and stock', () => {
  beforeEach(() => { rpc.mockReset(); from.mockReset(); calls.length = 0; });

  it('sends only product id, quantity, variant and the idempotency key', async () => {
    rpc.mockResolvedValue({ data: { order_id: 'ord-1', total_cup: 100, items: [{ productId: 'p1', title: 'Real', qty: 1, priceCup: 100, variant: 'M', lineTotalCup: 100 }], replayed: false }, error: null });
    const order = await placeBazarStoreOrder({ ...baseOrder, items: [{ productId: 'p1', qty: 1, variant: 'M' }] });
    const [fn, args] = rpc.mock.calls[0];
    expect(fn).toBe('bazar_place_order');
    expect(args.p_items).toEqual([{ productId: 'p1', qty: 1, variant: 'M' }]);
    expect(args).not.toHaveProperty('p_total_cup');
    expect(args.p_request_id).toBe(baseOrder.requestId);
    expect(order).toEqual({ orderId: 'ord-1', totalCup: 100, items: [{ productId: 'p1', title: 'Real', qty: 1, priceCup: 100, variant: 'M', lineTotalCup: 100 }], replayed: false });
  });

  it('shows deliberate validation messages (22023) and hides internal errors', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'Stock insuficiente para Gorra.' } });
    await expect(placeBazarStoreOrder({ ...baseOrder, items: [{ productId: 'p1', qty: 2 }] })).rejects.toThrow('Stock insuficiente para Gorra.');
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42P01', message: 'relation "secret_table" does not exist' } });
    await expect(placeBazarStoreOrder({ ...baseOrder, items: [{ productId: 'p1', qty: 1 }] })).rejects.toThrow(/No pudimos registrar el pedido/);
  });

  it('never reports success for a missing or malformed confirmation', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(placeBazarStoreOrder({ ...baseOrder, items: [{ productId: 'p1', qty: 1 }] })).rejects.toThrow();
    rpc.mockResolvedValueOnce({ data: { order_id: 'x', total_cup: 'NaN', items: [] }, error: null });
    await expect(placeBazarStoreOrder({ ...baseOrder, items: [{ productId: 'p1', qty: 1 }] })).rejects.toThrow();
  });
});

describe('public directory reads only allowlisted data', () => {
  beforeEach(() => { from.mockReset(); calls.length = 0; });

  it('uses the public view with explicit columns, never select(*) or private fields', async () => {
    from.mockImplementation((table: string) => chain(table, table === 'bazar_public_businesses'
      ? { data: [{ id: 'b1', slug: 'one', name: 'One' }], error: null }
      : { data: [], error: null }));
    await fetchActiveBazarDirectory();
    expect(from).toHaveBeenCalledWith('bazar_public_businesses');
    expect(from).not.toHaveBeenCalledWith('bazar_businesses');
    for (const c of calls) expect(c.columns).not.toBe('*');
    const columns = calls.find((c) => c.table === 'bazar_public_businesses')!.columns.split(',');
    expect(columns).toEqual([...BAZAR_PUBLIC_BUSINESS_COLUMNS]);
    for (const secret of ['owner_id', 'billing_json', 'contact_email', 'baz_credits', 'bazr_credits', 'notifications_json']) {
      expect(columns).not.toContain(secret);
    }
  });

  it('surfaces query errors instead of an empty, fake-success directory', async () => {
    from.mockImplementation((table: string) => chain(table, { data: null, error: { message: 'boom' } }));
    await expect(fetchActiveBazarDirectory()).rejects.toThrow(/directorio/);
  });
});

describe('order status changes go through the server RPC (M-06)', () => {
  beforeEach(() => { rpc.mockReset(); from.mockReset(); });

  it('calls bazar_set_order_status and never writes bazar_orders directly', async () => {
    const { updateBazarOrderStatus } = await import('./bazar');
    rpc.mockResolvedValue({ data: { order_id: 'o1', status: 'cancelado', changed: true, restocked: [{ productId: 'p1', qty: 2 }, { productId: 'p2', qty: 1 }] }, error: null });
    await expect(updateBazarOrderStatus('o1', 'cancelado')).resolves.toEqual({ changed: true, restockedUnits: 3 });
    expect(rpc).toHaveBeenCalledWith('bazar_set_order_status', { p_order_id: 'o1', p_status: 'cancelado' });
    expect(from).not.toHaveBeenCalled();
  });

  it('shows deliberate messages, maps permission errors and hides internal ones', async () => {
    const { updateBazarOrderStatus } = await import('./bazar');
    rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'Un pedido cancelado no se puede reabrir.' } });
    await expect(updateBazarOrderStatus('o1', 'pendiente')).rejects.toThrow('Un pedido cancelado no se puede reabrir.');
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'Pedido no encontrado.' } });
    await expect(updateBazarOrderStatus('o1', 'confirmado')).rejects.toThrow('No tienes permisos sobre este pedido.');
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'internal detail' } });
    await expect(updateBazarOrderStatus('o1', 'confirmado')).rejects.toThrow(/No pudimos cambiar el estado/);
  });
});
