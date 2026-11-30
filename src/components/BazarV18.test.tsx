import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import {
  BAZAR_BAZ_PACKAGES,
  BAZAR_RECHARGE_PACKAGES,
  BAZAR_STORE_STYLES,
  BAZ_ACTION_COSTS,
  permanenceSummary,
  type BazarBusiness,
  type BazarProduct,
} from '../lib/bazar';
import { buildAgentPlan, detectRequestedStyle, parseCatalogTextList } from '../lib/bazarAgent';
import { BazarAgentPanel } from './BazarAgentPanel';
import { BazarRegistroPage } from './BazarRegistroPage';
import { BazarStorefrontPage } from './BazarStorefrontPage';

const MOCK_BIZ: BazarBusiness = {
  id: 'biz-18',
  owner_id: 'owner-1',
  slug: 'studio-lexair',
  name: 'Studio Lexair',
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
  contact_email: 'studio.lexair@gmail.com',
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
  credits_cup: 7500,
  daily_rate_cup: 10,
  bazr_credits: 7500,
  bazr_daily_rate: 10,
  baz_credits: 7500,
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

const MOCK_PRODUCTS: BazarProduct[] = [
  {
    id: 'prod-1',
    business_id: 'biz-18',
    store_category_id: null,
    bazar_category: 'Tecnología',
    title: 'Web Corporativa Express',
    description: 'Entrega en 48 horas',
    price_cup: 12000,
    compare_price_cup: null,
    currency: 'CUP',
    image_url: '',
    stock_qty: 5,
    variants: [],
    is_featured: true,
    active: true,
    sort_order: 0,
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-16T00:00:00Z',
  },
];

vi.mock('../lib/bazar', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/bazar')>();
  return {
    ...actual,
    fetchBazarStoreBySlug: vi.fn(async (slug: string) => {
      if (slug !== 'studio-lexair') return null;
      return {
        business: MOCK_BIZ,
        categories: [],
        products: MOCK_PRODUCTS,
      };
    }),
  };
});

describe('Bazar v18 Economía Dual (BAZR/BAZ), Modo Agente Pro y fixes visuales', () => {
  it('calcula permanencia con 70 BAZR gratis (10/día = 7d), 850 BAZ iniciales y 7500 admin', () => {
    const nuevo = permanenceSummary({
      ...MOCK_BIZ,
      bazr_credits: 70,
      credits_cup: 70,
      bazr_daily_rate: 10,
      daily_rate_cup: 10,
      baz_credits: 850,
    });
    expect(nuevo.bazrCredits).toBe(70);
    expect(nuevo.bazCredits).toBe(850);
    expect(nuevo.daysLeft).toBe(7);
    expect(nuevo.dailyRateBazr).toBe(10);

    const admin = permanenceSummary(MOCK_BIZ);
    expect(admin.bazrCredits).toBe(7500);
    expect(admin.bazCredits).toBe(7500);
    expect(admin.daysLeft).toBe(750);

    expect(BAZAR_RECHARGE_PACKAGES.length).toBeGreaterThanOrEqual(4);
    expect(BAZAR_BAZ_PACKAGES.length).toBeGreaterThanOrEqual(4);
    expect(BAZ_ACTION_COSTS.agent_catalog).toBe(15);
    expect(BAZAR_STORE_STYLES.map((s) => s.id)).toEqual(['clasico', 'shein', 'temu', 'amazon', 'boutique']);
  });

  it('bazarAgent.ts analiza textos de catálogo, detecta estilos Shein/Temu/Amazon/Boutique y calcula precios en lote', () => {
    const items = parseCatalogTextList('Camisa blanca 2500\nTenis Urbanos - 4200 CUP\nGorra negra: 1200', 'Ropa y Moda');
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ title: 'Camisa blanca', price_cup: 2500 });
    expect(items[1]).toMatchObject({ title: 'Tenis Urbanos', price_cup: 4200 });
    expect(items[2]).toMatchObject({ title: 'Gorra negra', price_cup: 1200 });

    expect(detectRequestedStyle('Pon mi tienda estilo Shein')).toBe('shein');
    expect(detectRequestedStyle('Quiero algo como Temu')).toBe('temu');
    expect(detectRequestedStyle('Diseño tipo Amazon')).toBe('amazon');
    expect(detectRequestedStyle('Vitrina Boutique elegante')).toBe('boutique');

    const catalogPlan = buildAgentPlan('Crea catálogo:\nCamisa blanca 2500\nTenis Urbanos 4200', MOCK_BIZ, MOCK_PRODUCTS);
    expect(catalogPlan.actionKind).toBe('catalog');
    expect(catalogPlan.costBaz).toBe(15);
    expect(catalogPlan.draftProducts).toHaveLength(2);

    const pricePlan = buildAgentPlan('Sube 10% todos los productos', MOCK_BIZ, MOCK_PRODUCTS);
    expect(pricePlan.actionKind).toBe('prices');
    expect(pricePlan.costBaz).toBe(10);
    expect(pricePlan.priceChanges?.[0]).toMatchObject({ oldPrice: 12000, newPrice: 13200 });

    const promoPlan = buildAgentPlan('Genera promo para WhatsApp', MOCK_BIZ, MOCK_PRODUCTS);
    expect(promoPlan.actionKind).toBe('promo');
    expect(promoPlan.costBaz).toBe(5);
  });

  it('BazarAgentPanel muestra saldo BAZ, estilos, vista previa con confirmación y token opcional del usuario', () => {
    const starterBiz = { ...MOCK_BIZ, baz_credits: 850, store_style: 'clasico' as const };
    render(
      <BazarAgentPanel
        biz={starterBiz}
        products={MOCK_PRODUCTS}
        onBusinessUpdated={vi.fn()}
        onReloadStore={vi.fn(async () => {})}
        onFlash={vi.fn()}
        onGoRecharge={vi.fn()}
      />,
    );

    expect(screen.getByText('850 BAZ')).toBeInTheDocument();
    expect(screen.getByText('Estilo Shein')).toBeInTheDocument();
    expect(screen.getByText(/Conectar tu propia API Key \(opcional avanzado\)/i)).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/Estilo Shein con:/i);
    fireEvent.change(input, { target: { value: 'Cambia mi tienda a estilo Temu' } });
    fireEvent.submit(input.closest('form')!);

    expect(screen.getByText(/Aplicar cambios \(10 BAZ\)/i)).toBeInTheDocument();
  });

  it('/bazar/registro muestra el toldo de tienda proporcional (sin aplastarse) y bono dual 70 BAZR + 850 BAZ', () => {
    const { container } = render(
      <MemoryRouter>
        <BazarRegistroPage />
      </MemoryRouter>,
    );
    const svg = container.querySelector('.bazar-signup-awning svg');
    expect(svg).toHaveAttribute('viewBox', '0 0 320 150');
    expect(svg).toHaveAttribute('height', '116');
    expect(screen.getByText(/70 BAZR \+ 850 BAZ/i)).toBeInTheDocument();
  });

  it('/bazar/:slug no usa yoleshop-desktop.webp por defecto, aplica store_style y muestra domicilio/recogida limpios', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/bazar/studio-lexair']}>
        <Routes>
          <Route path="/bazar/:slug" element={<BazarStorefrontPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Studio Lexair' })).toBeInTheDocument();
    });

    expect(container.querySelector('.bazar-store--shein')).toBeInTheDocument();
    expect(container.querySelector('.bazar-store-hero__backdrop')).toBeInTheDocument();
    expect(container.querySelector('.bazar-prod-placeholder')).toBeInTheDocument();
    expect(container.querySelector('img[src="/portfolio/yoleshop-desktop.webp"]')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Domicilio/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Recogida/i })).toBeInTheDocument();
  });
});
