import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BazarProduct, BazarPublicBusiness } from '../lib/bazar';

const PUBLIC_BIZ: BazarPublicBusiness = {
  id: 'biz-1', slug: 'tienda', name: 'Tienda Real', description: '', categories: ['Ropa'], catalog_mode: 'bazar',
  external_url: '', logo_url: 'none', cover_url: '', country: 'Cuba', province: 'Villa Clara', municipality: 'Santa Clara',
  address: '', lat: 22.4, lng: -79.9, orders_phone: '+5355550000', whatsapp_phone: '+5355550000', calls_phone: '',
  phone_country: '+53', delivery_enabled: true, pickup_enabled: true, currency: 'CUP', usd_rate: 400,
  currencies_json: [{ code: 'CUP', symbol: '$', name: 'Peso Cubano', rate_to_cup: 1, active: true, is_default: true }],
  schedule_text: '', marquee_text: '', verified: false, accent_color: '#0284c7', specialty_badge: '', socials_json: {},
  store_style: 'amazon', created_at: '2026-11-01T00:00:00Z',
};

const product = (id: string, extra: Partial<BazarProduct> = {}): BazarProduct => ({
  id, business_id: 'biz-1', store_category_id: null, bazar_category: 'Ropa', title: `Producto ${id}`, description: '',
  price_cup: 90, compare_price_cup: null, currency: 'CUP', image_url: '', thumb_url: '', has_image: false, stock_qty: 5, variants: [],
  is_featured: false, active: true, sort_order: 0, created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', ...extra,
});

const mocks = vi.hoisted(() => ({
  page: vi.fn<(businessId: string, offset: number) => Promise<{ products: BazarProduct[]; hasMore: boolean }>>(),
  image: vi.fn<(productId: string) => Promise<string>>(),
}));
vi.mock('../lib/bazar', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/bazar')>();
  return {
    ...actual,
    fetchBazarStoreBySlug: vi.fn(async () => ({
      business: PUBLIC_BIZ, categories: [], paused: false, hasMoreProducts: true,
      products: [product('a', { thumb_url: 'data:image/webp;base64,VEhVTUI=', has_image: true })],
    })),
    fetchBazarStoreProducts: mocks.page,
    fetchBazarProductImage: mocks.image,
  };
});
import { BazarStorefrontPage } from './BazarStorefrontPage';

beforeEach(() => { mocks.page.mockReset(); mocks.image.mockReset(); });

async function renderStore() {
  render(
    <MemoryRouter initialEntries={['/tienda']}>
      <Routes><Route path="/:slug" element={<BazarStorefrontPage />} /></Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Tienda Real' });
}

describe('IMG-01 storefront pagination and thumbnails', () => {
  it('cards use the thumbnail; "Ver más productos" appends the next page without duplicates; legacy images load on demand', async () => {
    mocks.page.mockResolvedValue({ products: [product('a'), product('b', { has_image: true }), product('c')], hasMore: false });
    mocks.image.mockResolvedValue('data:image/jpeg;base64,RlVMTA==');
    await renderStore();
    expect(screen.getByAltText('Producto a').getAttribute('src')).toBe('data:image/webp;base64,VEhVTUI=');
    expect(mocks.image).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Ver más productos' }));
    await screen.findByText('Producto b');
    expect(mocks.page).toHaveBeenCalledWith('biz-1', 1);
    expect(screen.getAllByText('Producto a')).toHaveLength(1);
    await waitFor(() => expect(screen.getByAltText('Producto b').getAttribute('src')).toBe('data:image/jpeg;base64,RlVMTA=='));
    expect(mocks.image).toHaveBeenCalledTimes(1);
    expect(mocks.image).toHaveBeenCalledWith('b');
    expect(screen.queryByAltText('Producto c')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ver más productos' })).toBeNull();
  });

  it('a failed page load shows a real error and keeps the button to retry', async () => {
    mocks.page.mockRejectedValueOnce(new Error('offline'));
    await renderStore();
    fireEvent.click(screen.getByRole('button', { name: 'Ver más productos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar más productos');
    expect(screen.getByRole('button', { name: 'Ver más productos' })).toBeEnabled();
  });
});
