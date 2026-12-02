import { describe, expect, it } from 'vitest';
import source from './bazar.ts?raw';
import {
  BAZAR_BUSINESS_COLUMNS, BAZAR_CATEGORY_COLUMNS, BAZAR_LEDGER_COLUMNS, BAZAR_ORDER_COLUMNS, BAZAR_OWNER_PRODUCT_COLUMNS,
  BAZAR_PRODUCT_LIST_COLUMNS, shouldCountView,
} from './bazar';

const cols = (list: string) => list.split(',');

describe('explicit column lists (L-08)', () => {
  it('the data layer never selects every column', () => {
    expect(source.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\.select\(\s*['"]\*['"]/);
  });

  it('orders and ledger omit internal hashes, keys and stock bookkeeping', () => {
    for (const hidden of ['request_hash', 'customer_phone_hash', 'request_id', 'stock_reserved', 'stock_restored_at']) expect(cols(BAZAR_ORDER_COLUMNS)).not.toContain(hidden);
    for (const hidden of ['idempotency_key', 'ledger_seq', 'operation_id']) expect(cols(BAZAR_LEDGER_COLUMNS)).not.toContain(hidden);
  });

  it('lists are duplicate-free; public product lists never carry the full image', () => {
    for (const list of [BAZAR_BUSINESS_COLUMNS, BAZAR_CATEGORY_COLUMNS, BAZAR_LEDGER_COLUMNS, BAZAR_ORDER_COLUMNS, BAZAR_OWNER_PRODUCT_COLUMNS]) {
      expect(new Set(cols(list)).size).toBe(cols(list).length);
    }
    expect(cols(BAZAR_PRODUCT_LIST_COLUMNS)).not.toContain('image_url');
    expect(cols(BAZAR_OWNER_PRODUCT_COLUMNS)).toContain('image_url');
  });
});

describe('view counting once per session (L-06, client side)', () => {
  it('counts the first visit to a store only', () => {
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } };
    expect(shouldCountView('pizzeria', storage)).toBe(true);
    expect(shouldCountView('pizzeria', storage)).toBe(false);
    expect(shouldCountView('otra', storage)).toBe(true);
  });

  it('still counts when storage is unavailable (the database cap applies)', () => {
    const throwing = { getItem: () => { throw new Error('denied'); }, setItem: () => undefined };
    expect(shouldCountView('x', throwing)).toBe(true);
    expect(shouldCountView('x', null)).toBe(true);
  });
});
