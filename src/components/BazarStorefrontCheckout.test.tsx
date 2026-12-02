import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
const PRODUCT: BazarProduct = {
  id: 'p-1', business_id: 'biz-1', store_category_id: null, bazar_category: 'Ropa', title: 'Camisa', description: '',
  price_cup: 90, compare_price_cup: null, currency: 'CUP', image_url: '', stock_qty: 1, variants: ['M', 'L'],
  is_featured: false, active: true, sort_order: 0, created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z',
};

const placeBazarStoreOrder = vi.fn();
vi.mock('../lib/bazar', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/bazar')>();
  return {
    ...actual,
    fetchBazarStoreBySlug: vi.fn(async () => ({ business: PUBLIC_BIZ, categories: [], products: [PRODUCT], paused: false })),
    placeBazarStoreOrder: (...args: unknown[]) => placeBazarStoreOrder(...args),
  };
});
import { BazarStorefrontPage } from './BazarStorefrontPage';

const openSpy = vi.fn();
beforeEach(() => { placeBazarStoreOrder.mockReset(); openSpy.mockReset(); vi.stubGlobal('open', openSpy); });
afterEach(() => { vi.unstubAllGlobals(); });

async function renderStore() {
  const view = render(
    <MemoryRouter initialEntries={['/tienda']}>
      <Routes><Route path="/:slug" element={<BazarStorefrontPage />} /></Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Tienda Real' });
  return view;
}

async function addShirtAndOpenCart() {
  fireEvent.change(screen.getByLabelText('Variante de Camisa'), { target: { value: 'L' } });
  fireEvent.click(screen.getByRole('button', { name: 'Agregar al carrito' }));
  fireEvent.click(screen.getByRole('button', { name: /Pedido \(1\)/ }));
  const dialog = await screen.findByRole('heading', { name: /Tu pedido en Tienda Real/ });
  return dialog.closest('.bazar-modal-card') as HTMLElement;
}

function fillCheckout(card: HTMLElement) {
  fireEvent.click(within(card).getByRole('button', { name: /Recoger en tienda/ }));
  fireEvent.change(within(card).getByPlaceholderText('Nombre y apellido'), { target: { value: 'Ana Pérez' } });
  fireEvent.change(within(card).getByPlaceholderText('+53 5...'), { target: { value: '+53 5555 1111' } });
}

describe('Storefront checkout uses real, server-confirmed results', () => {
  it('shows no fabricated ratings or shipping promises', async () => {
    const { container } = await renderStore();
    expect(container.textContent).not.toMatch(/★/);
    expect(container.textContent).not.toMatch(/Envío rápido/i);
  });

  it('requires an explicit variant and caps quantity at stock', async () => {
    await renderStore();
    const addButton = screen.getByRole('button', { name: 'Elige una opción' });
    expect(addButton).toBeDisabled();
    const card = await addShirtAndOpenCart();
    expect(within(card).getByText(/Camisa · L/)).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /Añadir otra unidad de Camisa/ })).toBeDisabled();
  });

  it('keeps the cart and does not open WhatsApp when the server rejects the order; retry reuses the key', async () => {
    await renderStore();
    const card = await addShirtAndOpenCart();
    fillCheckout(card);
    placeBazarStoreOrder.mockRejectedValueOnce(new Error('Stock insuficiente para Camisa.'));
    fireEvent.submit(card.querySelector('form')!);
    expect(await within(card).findByRole('alert')).toHaveTextContent('Stock insuficiente para Camisa. Tu carrito se conserva.');
    expect(openSpy).not.toHaveBeenCalled();
    expect(within(card).getByText(/Camisa · L/)).toBeInTheDocument();
    placeBazarStoreOrder.mockRejectedValueOnce(new Error('Sin conexión'));
    fireEvent.submit(card.querySelector('form')!);
    await waitFor(() => expect(placeBazarStoreOrder).toHaveBeenCalledTimes(2));
    expect(placeBazarStoreOrder.mock.calls[1][0].requestId).toBe(placeBazarStoreOrder.mock.calls[0][0].requestId);
  });

  it('uses a new key when the customer edits the order after a failed attempt (server rejects a reused key with other content)', async () => {
    await renderStore();
    const card = await addShirtAndOpenCart();
    fillCheckout(card);
    placeBazarStoreOrder.mockRejectedValueOnce(new Error('Sin conexión'));
    fireEvent.submit(card.querySelector('form')!);
    await waitFor(() => expect(placeBazarStoreOrder).toHaveBeenCalledTimes(1));
    const notes = card.querySelector<HTMLInputElement>('input[placeholder="Talla, color, horario..."]');
    expect(notes).not.toBeNull();
    fireEvent.change(notes!, { target: { value: 'Llamar antes de llegar' } });
    placeBazarStoreOrder.mockRejectedValueOnce(new Error('Sin conexión'));
    fireEvent.submit(card.querySelector('form')!);
    await waitFor(() => expect(placeBazarStoreOrder).toHaveBeenCalledTimes(2));
    expect(placeBazarStoreOrder.mock.calls[1][0].requestId).not.toBe(placeBazarStoreOrder.mock.calls[0][0].requestId);
  });

  it('sends no client prices and uses the server total in the confirmation and WhatsApp message', async () => {
    await renderStore();
    const card = await addShirtAndOpenCart();
    fillCheckout(card);
    placeBazarStoreOrder.mockResolvedValueOnce({
      orderId: 'abcdef12-0000-4000-8000-000000000000', totalCup: 100, replayed: false,
      items: [{ productId: 'p-1', title: 'Camisa', variant: 'L', qty: 1, priceCup: 100, lineTotalCup: 100 }],
    });
    fireEvent.submit(card.querySelector('form')!);
    expect(await within(card).findByText('Pedido registrado')).toBeInTheDocument();
    const sent = placeBazarStoreOrder.mock.calls[0][0];
    expect(sent.items).toEqual([{ productId: 'p-1', qty: 1, variant: 'L' }]);
    expect(JSON.stringify(sent)).not.toMatch(/priceCup|totalCup/);
    expect(within(card).getByText(/#ABCDEF12/)).toBeInTheDocument();
    const url = decodeURIComponent(String(openSpy.mock.calls[0][0]));
    expect(url).toContain('https://wa.me/5355550000');
    expect(url).toContain('*Total:* 100 CUP');
    expect(url).not.toContain('90 CUP');
  });
});
