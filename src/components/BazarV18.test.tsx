import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import {
  BAZ_ACTION_COSTS,
  applyBazarPaidChanges,
  BAZ_PER_BAZR_RATIO,
  BAZ_STARTER_TOKENS,
  BAZAR_BAZ_PACKAGES,
  BAZAR_DAILY_RATE,
  BAZAR_RECHARGE_PACKAGES,
  BAZAR_STARTER_TOKENS,
  BAZAR_STORE_STYLES,
  BAZAR_UNIT_REF_PRICE,
  permanenceSummary,
  type BazarBusiness,
  type BazarProduct,
} from '../lib/bazar';
import { buildAgentPlan, detectRequestedStyle, parseCatalogTextList } from '../lib/bazarAgent';
import { bazarExternalUrl, bazarPath, isStandaloneBazarHost } from '../lib/bazarHost';
import * as agentApi from '../lib/bazarAgent';
import { BazarAgentPanel } from './BazarAgentPanel';
import { BazarAyudaPage } from './BazarAyudaPage';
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
    applyBazarPaidChanges: vi.fn(async (_id: string, action: keyof typeof actual.BAZ_ACTION_COSTS, operationId: string, changes: import('../lib/bazar').BazarPaidChanges) => ({
      operationId,
      replayed: false,
      costBaz: actual.BAZ_ACTION_COSTS[action],
      bazBalance: 7000 - actual.BAZ_ACTION_COSTS[action],
      business: { ...MOCK_BIZ, ...(changes.business ?? {}), baz_credits: 7000 - actual.BAZ_ACTION_COSTS[action] },
      createdProductIds: [],
      updatedProductIds: [],
      createdCategoryIds: [],
      undoAvailable: true,
    })),
    saveBazarAgentConfig: vi.fn(async (biz: BazarBusiness, config: BazarBusiness['agent_config_json']) => ({
      ...biz,
      agent_config_json: config,
    })),
  };
});

describe('Bazar v18 + v5 Tokenómica Acumulativa (BAZR/BAZ), Modo Agente Pro y fixes visuales', () => {
  it('resuelve rutas en raíz para Bazar y URL externa bazarmenu.pages.dev desde Studio Lexair', () => {
    expect(isStandaloneBazarHost('bazar.ddns.net')).toBe(true);
    expect(isStandaloneBazarHost('bazarmenu.pages.dev')).toBe(true);
    expect(isStandaloneBazarHost('studiolexair.ddns.net')).toBe(false);

    expect(bazarPath('/')).toBe('/');
    expect(bazarPath('/panel')).toBe('/panel');
    expect(bazarPath('/bazar/studio-lexair')).toBe('/studio-lexair');

    expect(bazarExternalUrl('/panel', 'bazar.ddns.net')).toBe('/panel');
    expect(bazarExternalUrl('/', 'studiolexair.ddns.net')).toBe('https://bazarmenu.pages.dev');
    expect(bazarExternalUrl('/studio-lexair', 'studiolexair.ddns.net')).toBe('https://bazarmenu.pages.dev/studio-lexair');
  });
  it('aplica economía acumulativa v5: 100 BAZR/día, tasa $0.8333, 1 BAZR = 10 BAZ, 700+7000 inicio y 75k+750k admin', () => {
    expect(BAZAR_DAILY_RATE).toBe(100);
    expect(BAZ_PER_BAZR_RATIO).toBe(10);
    expect(BAZAR_UNIT_REF_PRICE).toBeCloseTo(2500 / 3000, 6);
    expect(3000 * BAZAR_UNIT_REF_PRICE).toBeCloseTo(2500, 2);

    const nuevo = permanenceSummary({
      ...MOCK_BIZ,
      bazr_credits: BAZAR_STARTER_TOKENS,
      credits_cup: BAZAR_STARTER_TOKENS,
      bazr_daily_rate: BAZAR_DAILY_RATE,
      daily_rate_cup: BAZAR_DAILY_RATE,
      baz_credits: BAZ_STARTER_TOKENS,
    });
    expect(nuevo.bazrCredits).toBe(700);
    expect(nuevo.bazCredits).toBe(7000);
    expect(nuevo.daysLeft).toBe(7);
    expect(nuevo.dailyRateBazr).toBe(100);

    const admin = permanenceSummary(MOCK_BIZ);
    expect(admin.bazrCredits).toBe(75000);
    expect(admin.bazCredits).toBe(750000);
    expect(admin.daysLeft).toBe(750);

    const pack3k = BAZAR_RECHARGE_PACKAGES.find((p) => p.amountCup === 3000);
    expect(pack3k).toBeDefined();
    expect(pack3k?.bazBonus).toBe(30000);
    expect(pack3k?.priceRef).toBe(2500);
    expect(pack3k?.daysAdded).toBe(30);

    expect(BAZAR_BAZ_PACKAGES.length).toBeGreaterThanOrEqual(4);
    expect(BAZ_ACTION_COSTS.agent_catalog).toBe(150);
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
    expect(catalogPlan.costBaz).toBe(150);
    expect(catalogPlan.draftProducts).toHaveLength(2);

    const pricePlan = buildAgentPlan('Sube 10% todos los productos', MOCK_BIZ, MOCK_PRODUCTS);
    expect(pricePlan.actionKind).toBe('prices');
    expect(pricePlan.costBaz).toBe(100);
    expect(pricePlan.priceChanges?.[0]).toMatchObject({ oldPrice: 12000, newPrice: 13200 });

    const promoPlan = buildAgentPlan('Genera promo para WhatsApp', MOCK_BIZ, MOCK_PRODUCTS);
    expect(promoPlan.actionKind).toBe('promo');
    expect(promoPlan.costBaz).toBe(50);
  });

  it('BazarAgentPanel propone primero, muestra iconos y solo descuenta BAZ tras la aprobación del dueño', async () => {
    vi.mocked(applyBazarPaidChanges).mockClear();
    const onBiz = vi.fn();
    const starterBiz = { ...MOCK_BIZ, baz_credits: 7000, store_style: 'clasico' as const };
    const { container } = render(
      <BazarAgentPanel
        biz={starterBiz}
        products={MOCK_PRODUCTS}
        onBusinessUpdated={onBiz}
        onReloadStore={vi.fn(async () => {})}
        onFlash={vi.fn()}
        onGoRecharge={vi.fn()}
      />,
    );

    expect(container.querySelector('.bazar-token-svg')).toBeInTheDocument();
    expect(container.querySelector('.bazar-agent-walletbox strong')).toHaveTextContent('7000');
    expect(container.querySelector('.bazar-agent-walletbox .bazar-money-label')).toHaveTextContent('BAZ');
    expect(container.querySelector('.bazar-agent-walletbox .bazar-money-label svg')).toBeInTheDocument();
    expect(screen.getByText('Estilo Shein')).toBeInTheDocument();
    expect(screen.getByText(/Conectar tu propia API Key \(opcional avanzado\)/i)).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/Estilo Shein con:/i);
    fireEvent.change(input, { target: { value: 'Cambia mi tienda a estilo Temu' } });
    fireEvent.submit(input.closest('form')!);

    // Diagnosis + proposal: nothing applied, nothing charged.
    expect(await screen.findByText(/Propuesta: cambiar la vitrina/)).toBeInTheDocument();
    expect(screen.queryByText(/Aplicado · -100 BAZ/i)).not.toBeInTheDocument();
    expect(applyBazarPaidChanges).not.toHaveBeenCalled();
    expect(onBiz).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Aprobar y aplicar (100 BAZ)' }));
    await waitFor(() => expect(screen.getByText(/Aplicado · -100 BAZ/i)).toBeInTheDocument());
    expect(applyBazarPaidChanges).toHaveBeenCalledTimes(1);
    const [bizId, action, operationId, changes] = vi.mocked(applyBazarPaidChanges).mock.calls[0];
    expect(bizId).toBe('biz-18');
    expect(action).toBe('agent_style');
    expect(operationId).toMatch(/^[0-9a-f-]{36}$/);
    expect(changes).toEqual({ business: { store_style: 'temu' }, business_expect: { store_style: 'clasico' } });
    expect(onBiz).toHaveBeenCalledTimes(1);
  });

  it('never waits for the optional external API before showing a proposal or applying it', async () => {
    vi.mocked(applyBazarPaidChanges).mockClear();
    const enhance = vi.spyOn(agentApi, 'enhanceTextWithUserApi').mockImplementation(() => new Promise(() => {}));
    try {
      render(<BazarAgentPanel biz={{ ...MOCK_BIZ, agent_config_json: {
        api_endpoint: 'https://api.openai.com/v1/chat/completions', api_key: 'qa-not-a-real-key',
      } }} products={MOCK_PRODUCTS} onBusinessUpdated={vi.fn()} onReloadStore={vi.fn(async () => {})}
        onFlash={vi.fn()} onGoRecharge={vi.fn()} />);
      const input = screen.getByPlaceholderText(/Estilo Shein con:/i);
      fireEvent.change(input, { target: { value: 'Cambia a estilo Temu' } });
      fireEvent.submit(input.closest('form')!);
      expect(await screen.findByRole('button', { name: 'Aprobar y aplicar (100 BAZ)' })).toBeInTheDocument();
      expect(enhance).toHaveBeenCalled();
      expect(input).not.toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: 'Aprobar y aplicar (100 BAZ)' }));
      await waitFor(() => expect(screen.getByText(/Aplicado · -100 BAZ/i)).toBeInTheDocument());
      expect(applyBazarPaidChanges).toHaveBeenCalledTimes(1);
    } finally { enhance.mockRestore(); }
  });

  it('locks duplicate approvals synchronously so an approved proposal is charged only once', async () => {
    vi.mocked(applyBazarPaidChanges).mockClear();
    render(<BazarAgentPanel biz={MOCK_BIZ} products={MOCK_PRODUCTS} onBusinessUpdated={vi.fn()}
      onReloadStore={vi.fn(async () => {})} onFlash={vi.fn()} onGoRecharge={vi.fn()} />);
    const input = screen.getByPlaceholderText(/Estilo Shein con:/i);
    fireEvent.change(input, { target: { value: 'Cambia a estilo Temu' } });
    fireEvent.submit(input.closest('form')!);
    const approve = await screen.findByRole('button', { name: 'Aprobar y aplicar (100 BAZ)' });
    fireEvent.click(approve);
    fireEvent.click(approve);
    await waitFor(() => expect(screen.getByText(/Aplicado · -100 BAZ/i)).toBeInTheDocument());
    expect(applyBazarPaidChanges).toHaveBeenCalledTimes(1);
  });

  it('/bazar/ayuda muestra iconos BAZR/BAZ, relación 1 BAZR = 10 BAZ y cero menciones a CUP', () => {
    const { container } = render(
      <MemoryRouter>
        <BazarAyudaPage />
      </MemoryRouter>,
    );
    expect(container.querySelectorAll('.bazar-token-svg').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/3,000 BAZR/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/1 BAZR = 10 BAZ/i)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\bCUP\b/);
  });

  it('/bazar/registro muestra la ilustración de tienda proporcionada (220x176) y bono dual 700 BAZR + 7,000 BAZ', () => {
    const { container } = render(
      <MemoryRouter>
        <BazarRegistroPage />
      </MemoryRouter>,
    );
    const svg = container.querySelector('.bazar-signup-awning svg');
    expect(svg).toHaveAttribute('viewBox', '0 0 220 176');
    expect(svg).toHaveAttribute('height', '160');
    expect(screen.getByText(/700 BAZR \+ 7,000 BAZ/i)).toBeInTheDocument();
  });

  it('/:slug no usa yoleshop-desktop.webp por defecto, aplica store_style y muestra domicilio/recogida limpios', async () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/studio-lexair']}>
        <Routes>
          <Route path="/:slug" element={<BazarStorefrontPage />} />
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
