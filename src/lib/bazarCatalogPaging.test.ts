import migration from '../../infra/bazar/migrations/20261204_004_images_pagination.sql?raw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Call = { table: string; select: string; ops: [string, unknown[]][] };
const calls: Call[] = [];
let responder: (call: Call) => { data: unknown; error: unknown } = () => ({ data: [], error: null });

function builder(table: string) {
  const call: Call = { table, select: '', ops: [] };
  calls.push(call);
  const chain = {
    select(columns: string) { call.select = columns; return chain; },
    eq(...args: unknown[]) { call.ops.push(['eq', args]); return chain; },
    in(...args: unknown[]) { call.ops.push(['in', args]); return chain; },
    order(...args: unknown[]) { call.ops.push(['order', args]); return chain; },
    range(...args: unknown[]) { call.ops.push(['range', args]); return chain; },
    limit(...args: unknown[]) { call.ops.push(['limit', args]); return chain; },
    overrideTypes() { return chain; },
    then<T>(resolve: (value: { data: unknown; error: unknown }) => T, reject?: (reason: unknown) => T) {
      return Promise.resolve(responder(call)).then(resolve, reject);
    },
  };
  return chain;
}
const rpc = vi.fn<(name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>>();
vi.mock('./supabase', () => ({
  SUPABASE_URL: '',
  SUPABASE_PUBLISHABLE_KEY: '',
  getSupabase: () => ({ from: builder, rpc }),
}));

import {
  BAZAR_DIRECTORY_PAGE_SIZE,
  BAZAR_PRODUCT_LIST_COLUMNS,
  BAZAR_STORE_PAGE_SIZE,
  fetchActiveBazarDirectory,
  fetchBazarProductImage,
  fetchBazarStoreProducts,
  saveBazarProductThumbs,
} from './bazar';
import { BAZAR_THUMB_MAX_CHARS, isValidBazarThumb } from './bazarImages';

const product = (id: string, extra: Record<string, unknown> = {}) => ({
  id, business_id: 'b1', title: id, price_cup: 1, variants: [], active: true, is_featured: true, thumb_url: '', has_image: false, ...extra,
});

beforeEach(() => { calls.length = 0; rpc.mockReset(); responder = () => ({ data: [], error: null }); });

describe('IMG-01 lists never select the full Base64 image', () => {
  it('list columns use thumb_url/has_image and exclude image_url', () => {
    const cols = BAZAR_PRODUCT_LIST_COLUMNS.split(',');
    expect(cols).toContain('thumb_url');
    expect(cols).toContain('has_image');
    expect(cols).not.toContain('image_url');
  });

  it('storefront pages are ranged, stably ordered, thumbnail-only, and report hasMore from one extra row', async () => {
    responder = () => ({ data: Array.from({ length: BAZAR_STORE_PAGE_SIZE + 1 }, (_, i) => product(`p${i}`)), error: null });
    const page = await fetchBazarStoreProducts('b1', 48);
    expect(calls).toHaveLength(1);
    expect(calls[0].select).toBe(BAZAR_PRODUCT_LIST_COLUMNS);
    expect(calls[0].ops).toContainEqual(['range', [48, 48 + BAZAR_STORE_PAGE_SIZE]]);
    expect(calls[0].ops.filter(([op]) => op === 'order').map(([, args]) => args[0])).toEqual(['sort_order', 'created_at', 'id']);
    expect(page.products).toHaveLength(BAZAR_STORE_PAGE_SIZE);
    expect(page.hasMore).toBe(true);
    expect(page.products[0].image_url).toBe('');
  });

  it('last storefront page: hasMore false', async () => {
    responder = () => ({ data: [product('a')], error: null });
    expect((await fetchBazarStoreProducts('b1', 0)).hasMore).toBe(false);
  });

  it('directory: page of businesses, featured products with thumbnails; full image only for legacy items without thumbnail', async () => {
    responder = (call) => {
      if (call.table === 'bazar_public_businesses') return { data: Array.from({ length: BAZAR_DIRECTORY_PAGE_SIZE + 1 }, (_, i) => ({ id: i === 0 ? 'b1' : `b${i + 1}`, slug: `s${i}` })), error: null };
      if (call.select === BAZAR_PRODUCT_LIST_COLUMNS) return { data: [product('thumbed', { thumb_url: 'data:image/webp;base64,AAAA', has_image: true }), product('legacy', { has_image: true }), product('none')], error: null };
      return { data: [{ id: 'legacy', image_url: 'data:image/jpeg;base64,FULL' }], error: null };
    };
    const res = await fetchActiveBazarDirectory();
    expect(res.hasMore).toBe(true);
    expect(res.businesses).toHaveLength(BAZAR_DIRECTORY_PAGE_SIZE);
    const legacyCall = calls.find((c) => c.select === 'id,image_url');
    expect(legacyCall?.ops).toContainEqual(['in', ['id', ['legacy']]]);
    expect(Object.fromEntries(res.featuredProducts.map((p) => [p.id, p.thumb_url || p.image_url]))).toEqual({
      thumbed: 'data:image/webp;base64,AAAA', legacy: 'data:image/jpeg;base64,FULL', none: '',
    });
  });

  it('directory next page skips featured products', async () => {
    responder = (call) => call.table === 'bazar_public_businesses' ? { data: [{ id: 'b9', slug: 's9' }], error: null } : { data: [], error: null };
    const res = await fetchActiveBazarDirectory(60);
    expect(calls.map((c) => c.table)).toEqual(['bazar_public_businesses']);
    expect(calls[0].ops).toContainEqual(['range', [60, 60 + BAZAR_DIRECTORY_PAGE_SIZE]]);
    expect(res).toMatchObject({ hasMore: false, featuredProducts: [] });
  });

  it('full images are fetched on demand once per product and not cached on error', async () => {
    responder = () => ({ data: [{ image_url: 'data:image/png;base64,QQ==' }], error: null });
    expect(await fetchBazarProductImage('img-1')).toBe('data:image/png;base64,QQ==');
    expect(await fetchBazarProductImage('img-1')).toBe('data:image/png;base64,QQ==');
    expect(calls).toHaveLength(1);
    responder = () => ({ data: null, error: { message: 'offline' } });
    expect(await fetchBazarProductImage('img-2')).toBe('');
    responder = () => ({ data: [{ image_url: 'data:image/png;base64,Qg==' }], error: null });
    expect(await fetchBazarProductImage('img-2')).toBe('data:image/png;base64,Qg==');
  });
});

describe('IMG-02 thumbnails', () => {
  it('client rule matches the database constraint', () => {
    expect(migration).toContain(`char_length(thumb_url) <= ${BAZAR_THUMB_MAX_CHARS}`);
    expect(migration).toContain("thumb_url ~ '^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$'");
    expect(isValidBazarThumb('data:image/webp;base64,UklGRg==')).toBe(true);
    expect(isValidBazarThumb('javascript:alert(1)')).toBe(false);
    expect(isValidBazarThumb('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isValidBazarThumb(`data:image/webp;base64,${'A'.repeat(BAZAR_THUMB_MAX_CHARS)}`)).toBe(false);
  });

  it('saving thumbnails uses the free RPC and maps permission errors', async () => {
    rpc.mockResolvedValueOnce({ data: 2, error: null });
    expect(await saveBazarProductThumbs('b1', [{ id: 'p1', thumb_url: 'data:image/webp;base64,AA==' }])).toBe(2);
    expect(rpc).toHaveBeenCalledWith('bazar_set_product_thumbs', { p_business_id: 'b1', p_items: [{ id: 'p1', thumb_url: 'data:image/webp;base64,AA==' }] });
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'Sin permisos.' } });
    await expect(saveBazarProductThumbs('b1', [{ id: 'p1', thumb_url: 'x' }])).rejects.toThrow(/permisos/);
    expect(await saveBazarProductThumbs('b1', [])).toBe(0);
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('migration keeps existing images: no update/delete of image_url, only additive columns', () => {
    expect(migration).not.toMatch(/set\s+image_url/i);
    expect(migration).not.toMatch(/delete\s+from/i);
    expect(migration).not.toMatch(/drop\s+column/i);
  });
});
