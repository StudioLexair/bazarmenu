// Complete, typed test fixtures: tests override only what they need (no `as unknown as` casts).
import type { BazarBusiness, BazarProduct } from '../lib/bazar';

const BASE_BUSINESS: BazarBusiness = {
  id: 'biz-18',
  owner_id: 'owner-1',
  slug: 'tienda-prueba',
  name: 'Tienda de prueba',
  description: 'Software, catálogos y vitrinas digitales',
  categories: ['Tecnología'],
  catalog_mode: 'bazar',
  external_url: '',
  logo_url: 'none',
  cover_url: '',
  country: 'Cuba',
  province: 'Villa Clara',
  municipality: 'Santa Clara',
  address: 'Calle Maceo #14',
  lat: 22.4069,
  lng: -79.9647,
  orders_phone: '+5355551234',
  whatsapp_phone: '+5355551234',
  calls_phone: '+5355551234',
  phone_country: '+53',
  contact_email: 'owner@example.invalid',
  delivery_enabled: true,
  pickup_enabled: true,
  currency: 'CUP',
  usd_rate: 920,
  currencies_json: [
    { code: 'CUP', symbol: '$', name: 'Peso Cubano', rate_to_cup: 1, active: true, is_default: true },
  ],
  accent_color: '#0284c7',
  specialty_badge: 'Software',
  socials_json: {},
  billing_json: {},
  notifications_json: {},
  schedule_text: 'Lunes a Sábado · 9:00 AM - 6:00 PM',
  marquee_text: 'Envíos rápidos en Santa Clara',
  plan_tier: 'bazar',
  credits_cup: 75000,
  daily_rate_cup: 100,
  bazr_credits: 75000,
  bazr_daily_rate: 100,
  baz_credits: 750000,
  store_style: 'shein',
  agent_config_json: {},
  trial_ends_at: '2028-12-31T00:00:00Z',
  active_until: '2028-12-31T00:00:00Z',
  last_deduction_at: '2026-11-16T00:00:00Z',
  status: 'activo',
  verified: true,
  is_listed: true,
  views_count: 120,
  orders_count: 8,
  referral_code: null,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-16T00:00:00Z',
};

export function makeBusiness(patch: Partial<BazarBusiness> = {}): BazarBusiness {
  return { ...BASE_BUSINESS, ...patch };
}

const BASE_PRODUCT: BazarProduct = {
  id: 'p-0', business_id: 'biz-18', store_category_id: null, bazar_category: 'Tienda general', title: 'Producto', description: '',
  price_cup: 100, compare_price_cup: null, currency: 'CUP', image_url: '', stock_qty: null, variants: [],
  is_featured: false, active: true, sort_order: 0, created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z',
};

export function makeProduct(patch: Partial<BazarProduct> = {}): BazarProduct {
  return { ...BASE_PRODUCT, ...patch };
}
