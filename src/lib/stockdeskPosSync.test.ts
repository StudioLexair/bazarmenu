import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

function loadPosRuntime() {
  localStorage.clear();
  sessionStorage.clear();

  const storeCode = readFileSync(resolve(process.cwd(), 'public/stockdesk/app/js/store.js'), 'utf-8');
  const cloudCode = readFileSync(
    resolve(process.cwd(), 'public/stockdesk/app/js/modules/studiolexair-cloud.js'),
    'utf-8',
  );

  const ctx = vm.createContext({
    window: globalThis,
    document: globalThis.document,
    navigator: { onLine: true, userAgent: 'Mozilla/5.0' },
    localStorage: globalThis.localStorage,
    sessionStorage: globalThis.sessionStorage,
    crypto: globalThis.crypto,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    JSON,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Error,
    Promise,
    fetch: vi.fn(),
  });
  (ctx as Record<string, unknown>).window = ctx;
  vm.runInContext(`${storeCode}\n${cloudCode}\nthis.__Store = Store;\nthis.__Cloud = StudioLexairCloud;`, ctx);
  return {
    Store: (ctx as unknown as { __Store: any }).__Store,
    Cloud: (ctx as unknown as { __Cloud: any }).__Cloud,
  };
}

describe('stockdesk POS sync & sequence invariants', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('evita colisión de ID (#2 duplicado) aunque stockdesk_seq esté atrasado respecto a ventas existentes', () => {
    const { Store } = loadPosRuntime();
    Store.init();
    Store.set(Store.KEYS.SALES, [
      { id: 1, date: '2026-11-18T19:00:00Z', total: 100, sync_uid: 'u1' },
      { id: 2, date: '2026-11-18T20:56:16Z', total: 150, sync_uid: 'u2' },
      { id: 4, date: '2026-11-19T20:13:37Z', total: 456, sync_uid: 'u4' },
    ]);
    Store.set(Store.SEQ_KEY, { sales: 1, products: 1 });

    const nextId = Store._nextId('sales');
    expect(nextId).toBe(5);
    expect(Store.get(Store.SEQ_KEY).sales).toBe(5);
  });

  it('solo marca stockEditedAt cuando cambia el stock real de un producto', () => {
    const { Store } = loadPosRuntime();
    Store.init();
    const created = Store.products.add({ name: 'LLave', price: 456, stock: 1, category: 'Ferretería' });
    expect(created.stockEditedAt).toBeTruthy();

    const editedSameStock = Store.products.update(created.id, { name: 'LLave Grande', stock: 1 });
    expect(editedSameStock.stockEditedAt).toBe(created.stockEditedAt);

    const restocked = Store.products.update(created.id, { stock: 5 });
    expect(restocked.stock).toBe(5);
    expect(restocked.stockEditedAt).toBeTruthy();
  });

  it('en Caja hija aplica data_json de sync_child_sale y no descuenta doble el stock pendiente', async () => {
    const { Store, Cloud } = loadPosRuntime();
    Store.init();
    Store.set(Cloud.LICENSE_KEY, {
      verifiedBy: 'studiolexair',
      userId: 'dev-1',
      ownerUserId: 'owner-1',
      codigo: 'SDK-AA-BB-CC',
      roleScope: 'machine',
      deviceName: 'Caja Hija 1',
      lease: { expira: '2099-01-01T00:00:00Z' },
    });
    Cloud.saveMachineAuth({ token_used: 'SDK-AA-BB-CC', device_fingerprint: 'fp-child-1' });

    const prod = Store.products.add({ name: 'LLave', price: 456, stock: 1, category: 'General' });
    const sale = Store.ventas.registrar({
      items: [{ id: prod.id, name: 'LLave', qty: 1, price: 456 }],
      subtotal: 456,
      discount: 0,
      total: 456,
      customer: 'Público General',
      paymentMethod: 'cash',
      paidAmount: 456,
      change: 0,
    });

    // Localmente bajó a 0 y quedó en cola con su sync_uid
    expect(Store.products.getById(prod.id).stock).toBe(0);
    const pendingBefore = Cloud._getPendingChildSales();
    expect(pendingBefore.length).toBe(1);

    // Simular respuesta del servidor donde la venta recibió el ID autoritativo #5
    Cloud._posSync = vi.fn().mockResolvedValue({
      ok: true,
      updated_at: '2026-11-19T20:13:38.000Z',
      data_json: {
        stockdesk_products: [{ ...prod, stock: 0 }],
        stockdesk_sales: [
          { id: 1, date: '2026-11-18T19:00:00Z', total: 100, sync_uid: 'old-1' },
          { ...sale, id: 5 },
        ],
        stockdesk_seq: { products: prod.id, sales: 5, kardex: 1, transactions: 1 },
      },
    });

    await Cloud.flushPendingChildSales({ silent: true });

    expect(Cloud._getPendingChildSales().length).toBe(0);
    expect(Store.products.getById(prod.id).stock).toBe(0);
    expect(Store.sales.getAll().some((s: any) => s.id === 5 && s.sync_uid === sale.sync_uid)).toBe(true);
    expect(Store.get(Store.SEQ_KEY).sales).toBe(5);
  });

  it('en Madre limpia (!dirty) manualSyncNow hace sync_pull primero en lugar de empujar stock viejo', async () => {
    const { Store, Cloud } = loadPosRuntime();
    Store.init();
    Store.set(Cloud.LICENSE_KEY, {
      verifiedBy: 'studiolexair',
      userId: 'owner-1',
      ownerUserId: 'owner-1',
      codigo: 'COLAB-OWNER',
      roleScope: 'owner',
      lease: { expira: '2099-01-01T00:00:00Z' },
    });
    Cloud.ensureValidSession = vi.fn().mockResolvedValue({ access_token: 'jwt-owner', user: { id: 'owner-1' } });
    Store.products.add({ name: 'LLave', price: 456, stock: 1, category: 'General' });
    Cloud._markOwnerDirty(false);
    if (Cloud._pushTimer) {
      clearTimeout(Cloud._pushTimer);
      Cloud._pushTimer = null;
    }

    const actions: string[] = [];
    Cloud._posSync = vi.fn().mockImplementation(async (action: string) => {
      actions.push(action);
      return {
        ok: true,
        empty: false,
        updated_at: '2026-11-19T20:13:39.000Z',
        data_json: {
          stockdesk_products: [{ id: 1, name: 'LLave', price: 456, stock: 0, category: 'General', active: true }],
          stockdesk_sales: [{ id: 4, date: '2026-11-19T20:13:37Z', total: 456, sync_uid: 'child-4' }],
          stockdesk_seq: { products: 1, sales: 4 },
        },
      };
    });

    await Cloud.manualSyncNow({ silent: true });

    expect(actions).toEqual(['sync_pull']);
    expect(Store.products.getAll()[0].stock).toBe(0);
    expect(Store.sales.getAll()[0].id).toBe(4);
  });

  it('en Caja hija offline preserva ventas, transacciones y kardex pendientes hasta que suban sin doble descuento', () => {
    const { Store, Cloud } = loadPosRuntime();
    Store.init();
    Cloud._savePendingChildSales([
      {
        sale: { id: 9, date: '2026-11-19T21:00:00Z', total: 100, sync_uid: 'pending-u9' },
        items: [{ productId: 1, quantity: 1 }],
        transaction: { id: 101, sync_uid: 'tx-pending-u9', type: 'income', amount: 100, description: 'Venta #9' },
        kardexEntries: [{ id: 201, sync_uid: 'kx-pending-u9', productId: 1, type: 'salida', quantity: 1, reason: 'Venta #9' }],
      },
    ]);

    Cloud._applyRemoteSnapshot(
      {
        stockdesk_products: [{ id: 1, name: 'LLave', price: 100, stock: 3, category: 'General', active: true }],
        stockdesk_sales: [{ id: 8, date: '2026-11-19T20:50:00Z', total: 50, sync_uid: 'server-u8' }],
        stockdesk_transactions: [{ id: 100, sync_uid: 'tx-server-u8', type: 'income', amount: 50, description: 'Venta #8' }],
        stockdesk_kardex: [{ id: 200, sync_uid: 'kx-server-u8', productId: 1, type: 'salida', quantity: 1, reason: 'Venta #8' }],
      },
      { preserveLocalPendingCatalog: true },
    );

    expect(Store.products.getAll()[0].stock).toBe(2);
    expect(Store.sales.getAll().map((s: any) => s.id)).toEqual([8, 9]);
    expect(Store.transactions.getAll().some((t: any) => t.sync_uid === 'tx-pending-u9')).toBe(true);
    expect(Store.kardex.getAll().some((k: any) => k.sync_uid === 'kx-pending-u9')).toBe(true);
  });

  it('Edge Function stockdesk-pos-sync incluye sync_head, descuento de missingSales, renumeración offline y stockdesk_seq', () => {
    const fnCode = readFileSync(
      resolve(process.cwd(), 'supabase/stockdesk-functions/stockdesk-pos-sync/index.ts'),
      'utf-8',
    );
    expect(fnCode).toContain("if (action === 'sync_head')");
    expect(fnCode).toContain('missingSales');
    expect(fnCode).toContain('usedServerIds');
    expect(fnCode).toContain('editedAtMs > 0 && saleTimeMs > 0 && editedAtMs > saleTimeMs');
    expect(fnCode).toContain('dataJson.stockdesk_seq');
    expect(fnCode).toContain('merged.stockdesk_seq');
  });
});
