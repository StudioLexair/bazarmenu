import { getSupabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase';
import { bazarExternalUrl } from './bazarHost';
import type { BazarCategory } from '../data/solutions';

export const BAZAR_FN_URL = `${SUPABASE_URL}/functions/v1/bazar-merchant`;

export type BazarStatus = 'activo' | 'por_vencer' | 'pausado' | 'suspendido';
export type BazarOrderStatus = 'pendiente' | 'confirmado' | 'entregado' | 'cancelado';
export type BazarStoreStyle = 'clasico' | 'shein' | 'temu' | 'amazon' | 'boutique';

export const BAZAR_ADMIN_EMAIL = 'studio.lexair@gmail.com';

export interface BazarAgentConfig {
  style?: BazarStoreStyle;
  api_endpoint?: string;
  api_model?: string;
  api_key?: string;
}

export const BAZAR_STORE_STYLES: readonly {
  id: BazarStoreStyle;
  label: string;
  tagline: string;
  accent: string;
}[] = [
  { id: 'clasico', label: 'Clásico Bazar', tagline: 'Equilibrado, tarjetas claras y navegación directa', accent: '#0284c7' },
  { id: 'shein', label: 'Estilo Shein', tagline: 'Tarjetas verticales 3:4, etiquetas de oferta y look moda', accent: '#0f172a' },
  { id: 'temu', label: 'Estilo Temu', tagline: 'Ofertas destacadas, precios grandes y badges dinámicos', accent: '#ea580c' },
  { id: 'amazon', label: 'Estilo Amazon', tagline: 'Ficha técnica clara, envío visible y compra rápida', accent: '#0369a1' },
  { id: 'boutique', label: 'Boutique Editorial', tagline: 'Espacios amplios y estética elegante minimalista', accent: '#6d28d9' },
];

export const BAZAR_UNIT_REF_PRICE = 2500 / 3000; // ≈ $0.8333 por 1 BAZR (3,000 BAZR ≈ $2,500)
export const BAZAR_DAILY_RATE = 100; // 100 BAZR / día (3,000 BAZR = 30 días)
export const BAZ_PER_BAZR_RATIO = 10; // 1 BAZR = 10 BAZ acumulativos (3,000 BAZR -> 30,000 BAZ)
export const BAZAR_STARTER_TOKENS = 700; // 700 BAZR iniciales (7 días)
export const BAZ_STARTER_TOKENS = 7000; // 7,000 BAZ iniciales (1,000 BAZ/día)

export const BAZ_ACTION_COSTS = {
  save_info: 10,
  save_schedule: 10,
  save_promo: 10,
  save_currency: 20,
  save_category: 10,
  save_product: 10,
  export_csv: 30,
  agent_catalog: 150,
  agent_style: 100,
  agent_prices: 100,
  agent_audit: 100,
  agent_promo: 50,
  agent_stock: 50,
} as const;

export function formatTokenRefMoney(value: number): string {
  if (!Number.isFinite(value)) return '$0';
  if (Math.abs(value) > 0 && Math.abs(value) < 10) {
    return `$${value.toFixed(4)}`;
  }
  return `$${Math.round(value).toLocaleString('es-ES')}`;
}

export interface BazarCurrencyEntry {
  code: string;
  symbol: string;
  name: string;
  rate_to_cup: number;
  active: boolean;
  is_default: boolean;
}

export interface BazarSocials {
  facebook?: string;
  instagram?: string;
  telegram?: string;
  youtube?: string;
  website?: string;
  website2?: string;
}

export interface BazarBillingInfo {
  legal_name?: string;
  tax_id?: string;
  billing_email?: string;
  billing_phone?: string;
  billing_address?: string;
}

export interface BazarNotificationPrefs {
  new_order?: boolean;
  low_credit?: boolean;
  weekly_summary?: boolean;
}

export interface BazarBusiness {
  id: string;
  owner_id: string;
  slug: string;
  name: string;
  description: string;
  categories: string[];
  catalog_mode: 'bazar' | 'external';
  external_url: string;
  logo_url: string;
  cover_url: string;
  country: string;
  province: string;
  municipality: string;
  address: string;
  lat: number;
  lng: number;
  orders_phone: string;
  whatsapp_phone: string;
  calls_phone?: string;
  phone_country?: string;
  contact_email: string;
  delivery_enabled: boolean;
  pickup_enabled: boolean;
  currency: string;
  usd_rate: number;
  currencies_json?: BazarCurrencyEntry[];
  accent_color?: string;
  specialty_badge?: string;
  socials_json?: BazarSocials;
  billing_json?: BazarBillingInfo;
  notifications_json?: BazarNotificationPrefs;
  schedule_text: string;
  marquee_text: string;
  plan_tier: 'bazar' | 'unica_bazar' | 'pago_unico';
  credits_cup: number;
  daily_rate_cup: number;
  bazr_credits?: number;
  bazr_daily_rate?: number;
  baz_credits?: number;
  store_style?: BazarStoreStyle;
  agent_config_json?: BazarAgentConfig;
  trial_ends_at: string;
  active_until: string;
  last_deduction_at: string;
  status: BazarStatus;
  verified: boolean;
  is_listed: boolean;
  views_count: number;
  orders_count: number;
  referral_code: string | null;
  created_at: string;
  updated_at: string;
}

export interface BazarStoreCategory {
  id: string;
  business_id: string;
  name: string;
  sort_order: number;
  active: boolean;
  created_at: string;
}

export interface BazarProduct {
  id: string;
  business_id: string;
  store_category_id: string | null;
  bazar_category: string;
  title: string;
  description: string;
  price_cup: number;
  compare_price_cup: number | null;
  currency: string;
  image_url: string;
  stock_qty: number | null;
  variants: string[];
  is_featured: boolean;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface BazarOrderItem {
  productId: string;
  title: string;
  variant?: string;
  qty: number;
  priceCup: number;
}

export interface BazarOrder {
  id: string;
  business_id: string;
  customer_name: string;
  customer_phone: string;
  fulfillment: 'domicilio' | 'recogida';
  delivery_address: string;
  notes: string;
  items: BazarOrderItem[];
  total_cup: number;
  status: BazarOrderStatus;
  created_at: string;
}

export interface BazarCreditEntry {
  id: string;
  business_id: string;
  wallet?: 'bazr' | 'baz';
  kind: 'conversion' | 'bono_prueba' | 'bono_baz' | 'recarga' | 'recarga_baz' | 'consumo_diario' | 'consumo_baz' | 'ajuste_admin' | 'referido' | 'solicitud_recarga';
  amount_cup: number;
  days_delta: number;
  balance_after_cup: number;
  cycle_id: string | null;
  reference: string;
  note: string;
  status: 'aplicado' | 'pendiente' | 'rechazado';
  created_at: string;
}

export const BAZAR_COUNTRIES = [
  { name: 'Cuba', dial: '+53', code: 'CU' },
  { name: 'España', dial: '+34', code: 'ES' },
  { name: 'Estados Unidos', dial: '+1', code: 'US' },
  { name: 'México', dial: '+52', code: 'MX' },
  { name: 'Panamá', dial: '+507', code: 'PA' },
  { name: 'Colombia', dial: '+57', code: 'CO' },
  { name: 'República Dominicana', dial: '+1', code: 'DO' },
  { name: 'Venezuela', dial: '+58', code: 'VE' },
  { name: 'Canadá', dial: '+1', code: 'CA' },
  { name: 'Brasil', dial: '+55', code: 'BR' },
  { name: 'Argentina', dial: '+54', code: 'AR' },
  { name: 'Chile', dial: '+56', code: 'CL' },
  { name: 'Perú', dial: '+51', code: 'PE' },
  { name: 'Costa Rica', dial: '+506', code: 'CR' },
  { name: 'Uruguay', dial: '+598', code: 'UY' },
  { name: 'Reino Unido', dial: '+44', code: 'GB' },
  { name: 'Otro país', dial: '+', code: 'INT' },
] as const;

export const BAZAR_CURRENCY_PRESETS: readonly Omit<BazarCurrencyEntry, 'active' | 'is_default'>[] = [
  { code: 'CUP', symbol: '$', name: 'Peso Cubano', rate_to_cup: 1 },
  { code: 'USD', symbol: '$', name: 'Dólar Estadounidense', rate_to_cup: 920 },
  { code: 'MLC', symbol: '$', name: 'Moneda Libremente Convertible', rate_to_cup: 320 },
  { code: 'EUR', symbol: '€', name: 'Euro', rate_to_cup: 980 },
  { code: 'CUPT', symbol: '$', name: 'CUP Transfermóvil / EnZona', rate_to_cup: 1 },
  { code: 'ZELLE', symbol: '$', name: 'Zelle USD', rate_to_cup: 920 },
  { code: 'USDT', symbol: '₮', name: 'Tether USDT', rate_to_cup: 920 },
  { code: 'CAD', symbol: '$', name: 'Dólar Canadiense', rate_to_cup: 650 },
  { code: 'MXN', symbol: '$', name: 'Peso Mexicano', rate_to_cup: 46 },
  { code: 'GBP', symbol: '£', name: 'Libra Esterlina', rate_to_cup: 1150 },
  { code: 'COP', symbol: '$', name: 'Peso Colombiano', rate_to_cup: 0.21 },
  { code: 'BRL', symbol: 'R$', name: 'Real Brasileño', rate_to_cup: 160 },
  { code: 'VEF', symbol: 'Bs', name: 'Bolívar Venezolano', rate_to_cup: 18 },
  { code: 'CRC', symbol: '₡', name: 'Colón Costarricense', rate_to_cup: 1.8 },
  { code: 'UYU', symbol: '$', name: 'Peso Uruguayo', rate_to_cup: 22 },
  { code: 'GYD', symbol: '$', name: 'Dólar Guyanés', rate_to_cup: 4.4 },
  { code: 'RUB', symbol: '₽', name: 'Rublo Ruso', rate_to_cup: 9.2 },
  { code: 'BTC', symbol: '₿', name: 'Bitcoin', rate_to_cup: 85000000 },
];

export const CUBA_PROVINCES = [
  'Villa Clara',
  'La Habana',
  'Artemisa',
  'Mayabeque',
  'Matanzas',
  'Cienfuegos',
  'Sancti Spíritus',
  'Ciego de Ávila',
  'Camagüey',
  'Las Tunas',
  'Holguín',
  'Granma',
  'Santiago de Cuba',
  'Guantánamo',
  'Pinar del Río',
  'Isla de la Juventud',
] as const;

export const CUBA_PROVINCE_COORDS: Record<string, [number, number]> = {
  'Villa Clara': [22.4069, -79.9647],
  'La Habana': [23.1136, -82.3666],
  Artemisa: [22.8136, -82.7619],
  Mayabeque: [22.9614, -82.1511],
  Matanzas: [23.0411, -81.5775],
  Cienfuegos: [22.1456, -80.4364],
  'Sancti Spíritus': [21.9297, -79.4425],
  'Ciego de Ávila': [21.8481, -78.7619],
  'Camagüey': [21.3808, -77.9169],
  'Las Tunas': [20.9617, -76.9511],
  'Holguín': [20.8872, -76.2631],
  Granma: [20.3817, -76.6431],
  'Santiago de Cuba': [20.0247, -75.8219],
  'Guantánamo': [20.1444, -75.2092],
  'Pinar del Río': [22.4175, -83.6981],
  'Isla de la Juventud': [21.8833, -82.8],
};

export interface RechargePackage {
  id: string;
  label: string;
  cycleId: string;
  amountCup: number; // Cantidad de BAZR acreditados (acumulativos)
  bazBonus: number; // 1 BAZR = 10 BAZ incluidos
  priceRef: number; // Valor de compra ($0.8333 / BAZR)
  daysAdded: number;
  badge?: string;
  desc: string;
}

export const BAZAR_RECHARGE_PACKAGES: readonly RechargePackage[] = [
  {
    id: 'bazr-600',
    label: '600 BAZR',
    cycleId: 'tokens_600',
    amountCup: 600,
    bazBonus: 6000,
    priceRef: 500,
    daysAdded: 6,
    desc: 'Acumulativo · +6 días de visibilidad y +6,000 BAZ incluidos.',
  },
  {
    id: 'bazr-1200',
    label: '1,200 BAZR',
    cycleId: 'tokens_1200',
    amountCup: 1200,
    bazBonus: 12000,
    priceRef: 1000,
    daysAdded: 12,
    desc: 'Acumulativo · +12 días de visibilidad y +12,000 BAZ incluidos.',
  },
  {
    id: 'bazr-3000',
    label: '3,000 BAZR',
    cycleId: 'tokens_3000',
    amountCup: 3000,
    bazBonus: 30000,
    priceRef: 2500,
    daysAdded: 30,
    badge: 'Más comprado',
    desc: 'Equivale a 30 días (100 BAZR/día) + 30k BAZ (1,000/día).',
  },
  {
    id: 'bazr-6000',
    label: '6,000 BAZR',
    cycleId: 'tokens_6000',
    amountCup: 6000,
    bazBonus: 60000,
    priceRef: 5000,
    daysAdded: 60,
    desc: 'Acumulativo · +60 días de visibilidad y +60,000 BAZ incluidos.',
  },
  {
    id: 'bazr-15000',
    label: '15,000 BAZR',
    cycleId: 'tokens_15000',
    amountCup: 15000,
    bazBonus: 150000,
    priceRef: 12500,
    daysAdded: 150,
    badge: 'Alto volumen',
    desc: 'Acumulativo · +150 días de visibilidad y +150,000 BAZ incluidos.',
  },
];

export const BAZAR_BAZ_PACKAGES: readonly {
  id: string;
  label: string;
  amountBaz: number;
  priceRef: number;
  badge?: string;
  desc: string;
}[] = [
  {
    id: 'baz-5000',
    label: '5,000 BAZ',
    amountBaz: 5000,
    priceRef: 500,
    desc: 'Acumulativo · Ideal para cambios rápidos, CSV y tareas puntuales.',
  },
  {
    id: 'baz-15000',
    label: '15,000 BAZ',
    amountBaz: 15000,
    priceRef: 1250,
    desc: 'Acumulativo · Decenas de prompts y rediseños en Modo Agente Pro.',
  },
  {
    id: 'baz-30000',
    label: '30,000 BAZ',
    amountBaz: 30000,
    priceRef: 2500,
    badge: 'Popular (30k)',
    desc: 'Acumulativo · Reserva completa para edición intensiva y Modo Agente.',
  },
  {
    id: 'baz-100000',
    label: '100,000 BAZ',
    amountBaz: 100000,
    priceRef: 7500,
    badge: '-10%',
    desc: 'Acumulativo · Máxima capacidad para catálogos grandes y automatización.',
  },
];

const BAZAR_RESERVED_SLUGS = new Set([
  'registro', 'acceder', 'login', 'panel', 'admin', 'tienda', 'bienvenida', 'ayuda', 'planes',
]);

export function slugifyBazar(raw: string): string {
  const s = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return BAZAR_RESERVED_SLUGS.has(s) ? `${s}-tienda` : s;
}

export function formatMoneyCup(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  return `$${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)} CUP`;
}

export function formatBazr(value: number): string {
  const num = Math.max(0, Number.isFinite(value) ? value : 0);
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(num))} BAZR`;
}

export function formatBaz(value: number): string {
  const num = Math.max(0, Number.isFinite(value) ? value : 0);
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(num))} BAZ`;
}

export function resolveBusinessCurrencies(
  biz?: Pick<BazarBusiness, 'currency' | 'usd_rate' | 'currencies_json'> | null,
): BazarCurrencyEntry[] {
  const raw = Array.isArray(biz?.currencies_json) ? biz.currencies_json : [];
  if (raw.length > 0) {
    return raw.map((c) => ({
      code: String(c.code || 'CUP').toUpperCase(),
      symbol: String(c.symbol || '$'),
      name: String(c.name || c.code || 'Moneda'),
      rate_to_cup: Math.max(0.0001, Number(c.rate_to_cup || 1)),
      active: c.active !== false,
      is_default: Boolean(c.is_default),
    }));
  }
  const usdRate = Number(biz?.usd_rate || 0) > 0 ? Number(biz?.usd_rate) : 920;
  return [
    { code: 'CUP', symbol: '$', name: 'Peso Cubano', rate_to_cup: 1, active: true, is_default: (biz?.currency || 'CUP') === 'CUP' },
    { code: 'USD', symbol: '$', name: 'Dólar Estadounidense', rate_to_cup: usdRate, active: true, is_default: biz?.currency === 'USD' },
  ];
}

export function formatConvertedPrice(priceCup: number, currency: BazarCurrencyEntry): string {
  const rate = Math.max(0.0001, Number(currency.rate_to_cup || 1));
  const converted = priceCup / rate;
  const formatted =
    rate === 1
      ? Math.round(converted).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
      : converted.toFixed(2);
  return `${currency.symbol}${formatted} ${currency.code}`;
}

export function permanenceSummary(
  biz: Pick<BazarBusiness, 'credits_cup' | 'daily_rate_cup' | 'bazr_credits' | 'bazr_daily_rate' | 'baz_credits' | 'active_until' | 'trial_ends_at' | 'status'>,
) {
  const bazrCredits = Math.max(0, Number(biz.bazr_credits ?? biz.credits_cup ?? 0));
  const dailyRateBazr = Math.max(1, Number(biz.bazr_daily_rate ?? biz.daily_rate_cup ?? BAZAR_DAILY_RATE));
  const bazCredits = Math.max(0, Number(biz.baz_credits ?? 0));
  const creditsCup = bazrCredits;
  const dailyRateCup = dailyRateBazr;
  const msLeft = Math.max(0, Date.parse(biz.active_until) - Date.now());
  const daysFromDate = msLeft / (24 * 60 * 60 * 1000);
  const daysFromBalance = bazrCredits / dailyRateBazr;
  const daysFloat = Math.max(0, Math.min(daysFromDate, daysFromBalance));
  const daysLeft = bazrCredits <= 0 || msLeft <= 0 ? 0 : Math.max(1, Math.ceil(daysFloat));
  const isTrial = Date.parse(biz.trial_ends_at) > Date.now();
  const isPaused = biz.status === 'pausado' || biz.status === 'suspendido' || daysLeft <= 0;
  const tone: 'ok' | 'warn' | 'paused' = isPaused ? 'paused' : daysLeft <= 3 ? 'warn' : 'ok';
  const label =
    biz.status === 'suspendido'
      ? 'Suspendido'
      : isPaused
        ? 'Pausado · BAZR agotados'
        : isTrial
          ? `Prueba gratis · ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}`
          : `Activo · ${daysLeft} ${daysLeft === 1 ? 'día' : 'días'}`;
  return {
    bazrCredits,
    bazCredits,
    dailyRateBazr,
    creditsCup,
    dailyRateCup,
    daysLeft,
    isTrial,
    isPaused,
    tone,
    label,
    activeUntilFormatted: new Date(biz.active_until).toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
  };
}

export function publicStoreUrl(biz: Pick<BazarBusiness, 'slug' | 'catalog_mode' | 'external_url'>): string {
  if (biz.catalog_mode === 'external' && /^https?:\/\//i.test(biz.external_url)) {
    return biz.external_url;
  }
  return bazarExternalUrl(`/${biz.slug}`);
}

export async function compressBazarImage(file: File, maxSide = 900, maxChars = 280_000): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)) {
    throw new Error('Selecciona una imagen PNG, JPG o WEBP.');
  }
  const bmp = await createImageBitmap(file).catch(() => {
    throw new Error('No pudimos leer esa imagen. Prueba con otro archivo.');
  });
  const encode = (side: number, quality: number) => {
    const scale = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('El navegador no pudo procesar la imagen.');
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const webp = canvas.toDataURL('image/webp', quality);
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality);
  };
  let out = encode(maxSide, 0.84);
  if (out.length > maxChars) out = encode(Math.round(maxSide * 0.72), 0.72);
  if (out.length > maxChars) out = encode(Math.round(maxSide * 0.55), 0.62);
  if (out.length > maxChars) throw new Error('La imagen pesa demasiado. Usa una foto más ligera.');
  return out;
}

export async function checkBazarSlug(slug: string): Promise<{ slug: string; available: boolean; reason?: string }> {
  const clean = slugifyBazar(slug);
  if (!clean) return { slug: '', available: false, reason: 'invalid' };
  const r = await fetch(`${BAZAR_FN_URL}?check=${encodeURIComponent(clean)}`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
  });
  if (!r.ok) throw new Error('No pudimos validar el enlace.');
  return (await r.json()) as { slug: string; available: boolean; reason?: string };
}

export interface BazarSignupPayload {
  name: string;
  slug?: string;
  category: Exclude<BazarCategory, 'Todos'>;
  catalog_mode: 'bazar' | 'external';
  external_url?: string;
  country: string;
  province: string;
  municipality: string;
  phone: string;
  email: string;
  password: string;
}

export async function registerBazarMerchant(payload: BazarSignupPayload): Promise<BazarBusiness> {
  const sb = getSupabase();
  if (!sb) throw new Error('El registro no está disponible sin conexión.');
  const r = await fetch(`${BAZAR_FN_URL}?action=signup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify(payload),
  });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; business?: BazarBusiness };
  if (!r.ok || !j.business) {
    throw new Error(j.error || 'No pudimos completar el registro.');
  }
  const signed = await sb.auth.signInWithPassword({
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
  });
  if (signed.error) {
    throw new Error('Negocio creado, pero no pudimos iniciar sesión automática. Entra desde Acceder.');
  }
  return j.business;
}

export async function createBazarBusinessForSession(
  payload: Omit<BazarSignupPayload, 'email' | 'password'>,
): Promise<BazarBusiness> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Inicia sesión para crear un negocio.');
  const r = await fetch(`${BAZAR_FN_URL}?action=create_business`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; business?: BazarBusiness };
  if (!r.ok || !j.business) throw new Error(j.error || 'No pudimos crear el negocio.');
  return j.business;
}

export async function signInBazarMerchant(email: string, password: string) {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) {
    if (/Invalid login credentials/i.test(error.message)) {
      throw new Error('Correo o contraseña incorrectos.');
    }
    throw new Error(error.message);
  }
  return data.user;
}

export async function signOutBazarMerchant() {
  const sb = getSupabase();
  if (!sb) return;
  await sb.auth.signOut();
}

export async function fetchActiveBazarDirectory(): Promise<{
  businesses: BazarBusiness[];
  featuredProducts: (BazarProduct & { business: BazarBusiness })[];
}> {
  const sb = getSupabase();
  if (!sb) return { businesses: [], featuredProducts: [] };

  const { data: bizRows } = await sb
    .from('bazar_businesses')
    .select('*')
    .eq('is_listed', true)
    .in('status', ['activo', 'por_vencer'])
    .gt('active_until', new Date().toISOString())
    .order('verified', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(60);

  const businesses = (bizRows ?? []) as BazarBusiness[];
  if (!businesses.length) return { businesses: [], featuredProducts: [] };

  const bizMap = new Map(businesses.map((b) => [b.id, b]));
  const { data: prodRows } = await sb
    .from('bazar_products')
    .select('*')
    .in('business_id', businesses.map((b) => b.id))
    .eq('active', true)
    .eq('is_featured', true)
    .order('created_at', { ascending: false })
    .limit(24);

  const featuredProducts = ((prodRows ?? []) as BazarProduct[])
    .map((p) => {
      const b = bizMap.get(p.business_id);
      return b ? { ...p, business: b } : null;
    })
    .filter((x): x is BazarProduct & { business: BazarBusiness } => Boolean(x));

  return { businesses, featuredProducts };
}

export async function fetchBazarStoreBySlug(slug: string): Promise<{
  business: BazarBusiness | null;
  categories: BazarStoreCategory[];
  products: BazarProduct[];
}> {
  const sb = getSupabase();
  if (!sb || !slug) return { business: null, categories: [], products: [] };

  const { data: biz } = await sb
    .from('bazar_businesses')
    .select('*')
    .eq('slug', slug.toLowerCase())
    .maybeSingle();

  if (!biz) return { business: null, categories: [], products: [] };
  const business = biz as BazarBusiness;

  const [{ data: cats }, { data: prods }] = await Promise.all([
    sb
      .from('bazar_store_categories')
      .select('*')
      .eq('business_id', business.id)
      .eq('active', true)
      .order('sort_order', { ascending: true }),
    sb
      .from('bazar_products')
      .select('*')
      .eq('business_id', business.id)
      .eq('active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false }),
  ]);

  void sb.rpc('bazar_increment_view', { p_slug: business.slug }).then(() => undefined, () => undefined);

  return {
    business,
    categories: (cats ?? []) as BazarStoreCategory[],
    products: (prods ?? []) as BazarProduct[],
  };
}

export async function fetchMerchantBusinesses(): Promise<BazarBusiness[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data: authData } = await sb.auth.getUser();
  const uid = authData.user?.id;
  if (!uid) return [];

  const { data } = await sb
    .from('bazar_businesses')
    .select('*')
    .eq('owner_id', uid)
    .order('created_at', { ascending: true });

  const list = (data ?? []) as BazarBusiness[];
  if (!list.length) return [];
  const synced = await Promise.all(
    list.map(async (b) => {
      const { data: s } = await sb.rpc('bazar_sync_permanence', { p_business_id: b.id });
      return (s as BazarBusiness | null) ?? b;
    }),
  );
  const { data: configs, error: cfgError } = await sb.from('bazar_agent_settings')
    .select('business_id,config').in('business_id', list.map((b) => b.id));
  if (cfgError) throw new Error('No pudimos cargar la configuración privada del agente.');
  return synced.map((b) => ({ ...b, agent_config_json:
    configs?.find((c) => c.business_id === b.id)?.config ?? {} }));
}

export async function updateBazarBusiness(id: string, patch: Partial<BazarBusiness>): Promise<BazarBusiness> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { agent_config_json: config, ...publicPatch } = patch;
  if (config !== undefined) {
    const { error } = await sb.from('bazar_agent_settings')
      .upsert({ business_id: id, config, updated_at: new Date().toISOString() });
    if (error) throw new Error('No pudimos guardar la configuración privada del agente.');
  }
  const query = Object.keys(publicPatch).length
    ? sb.from('bazar_businesses').update(publicPatch).eq('id', id).select('*')
    : sb.from('bazar_businesses').select('*').eq('id', id);
  const { data, error } = await query.single();
  if (error || !data) throw new Error(error?.message || 'No pudimos guardar los cambios.');
  return { ...data, ...(config !== undefined ? { agent_config_json: config } : {}) } as BazarBusiness;
}

export async function fetchMerchantStoreData(businessId: string): Promise<{
  categories: BazarStoreCategory[];
  products: BazarProduct[];
  orders: BazarOrder[];
  ledger: BazarCreditEntry[];
}> {
  const sb = getSupabase();
  if (!sb) return { categories: [], products: [], orders: [], ledger: [] };

  const [cRes, pRes, oRes, lRes] = await Promise.all([
    sb.from('bazar_store_categories').select('*').eq('business_id', businessId).order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
    sb.from('bazar_products').select('*').eq('business_id', businessId).order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
    sb.from('bazar_orders').select('*').eq('business_id', businessId).order('created_at', { ascending: false }).limit(80),
    sb.from('bazar_credit_ledger').select('*').eq('business_id', businessId).order('created_at', { ascending: false }).limit(80),
  ]);

  return {
    categories: (cRes.data ?? []) as BazarStoreCategory[],
    products: (pRes.data ?? []) as BazarProduct[],
    orders: (oRes.data ?? []) as BazarOrder[],
    ledger: (lRes.data ?? []) as BazarCreditEntry[],
  };
}

export async function saveStoreCategory(
  businessId: string,
  payload: { id?: string; name: string; active: boolean; sort_order?: number },
): Promise<BazarStoreCategory> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  if (payload.id) {
    const { data, error } = await sb
      .from('bazar_store_categories')
      .update({ name: payload.name.trim(), active: payload.active, sort_order: payload.sort_order ?? 0 })
      .eq('id', payload.id)
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message || 'No pudimos actualizar la categoría.');
    return data as BazarStoreCategory;
  }
  const { data, error } = await sb
    .from('bazar_store_categories')
    .insert({ business_id: businessId, name: payload.name.trim(), active: payload.active, sort_order: payload.sort_order ?? 0 })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message || 'No pudimos crear la categoría.');
  return data as BazarStoreCategory;
}

export async function deleteStoreCategory(id: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.from('bazar_store_categories').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function saveBazarProduct(
  businessId: string,
  payload: Partial<BazarProduct> & { id?: string; title: string },
): Promise<BazarProduct> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const body = {
    business_id: businessId,
    store_category_id: payload.store_category_id || null,
    bazar_category: payload.bazar_category || 'Tienda general',
    title: payload.title.trim(),
    description: (payload.description ?? '').trim(),
    price_cup: Math.max(0, Number(payload.price_cup ?? 0)),
    compare_price_cup: payload.compare_price_cup ? Math.max(0, Number(payload.compare_price_cup)) : null,
    currency: payload.currency || 'CUP',
    image_url: payload.image_url ?? '',
    stock_qty: payload.stock_qty === null || payload.stock_qty === undefined ? null : Math.max(0, Math.round(Number(payload.stock_qty))),
    variants: payload.variants ?? [],
    is_featured: Boolean(payload.is_featured),
    active: payload.active !== false,
    sort_order: payload.sort_order ?? 0,
  };
  if (payload.id) {
    const { data, error } = await sb.from('bazar_products').update(body).eq('id', payload.id).select('*').single();
    if (error || !data) throw new Error(error?.message || 'No pudimos actualizar el producto.');
    return data as BazarProduct;
  }
  const { data, error } = await sb.from('bazar_products').insert(body).select('*').single();
  if (error || !data) throw new Error(error?.message || 'No pudimos crear el producto.');
  return data as BazarProduct;
}

export async function deleteBazarProduct(id: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.from('bazar_products').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function updateBazarOrderStatus(id: string, status: BazarOrderStatus): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.from('bazar_orders').update({ status }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function placeBazarStoreOrder(params: {
  businessId: string;
  customerName: string;
  customerPhone: string;
  fulfillment: 'domicilio' | 'recogida';
  deliveryAddress: string;
  notes: string;
  items: BazarOrderItem[];
  totalCup: number;
}): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc('bazar_place_order', {
    p_business_id: params.businessId,
    p_customer_name: params.customerName,
    p_customer_phone: params.customerPhone,
    p_fulfillment: params.fulfillment,
    p_delivery_address: params.deliveryAddress,
    p_notes: params.notes,
    p_items: params.items,
    p_total_cup: params.totalCup,
  });
  if (error) return null;
  return (data as string) ?? null;
}

export async function requestBazarRecharge(
  businessId: string,
  amountCup: number,
  cycleId: string,
  note: string,
  wallet: 'bazr' | 'baz' = 'bazr',
): Promise<BazarCreditEntry> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data, error } = await sb.rpc('bazar_request_recharge', {
    p_business_id: businessId,
    p_amount_cup: amountCup,
    p_cycle_id: cycleId,
    p_note: note,
    p_wallet: wallet,
  });
  if (error || !data) throw new Error(error?.message || 'No pudimos registrar la solicitud.');
  return data as BazarCreditEntry;
}

export async function consumeBazarBaz(
  businessId: string,
  amount: number,
  action: string,
  note: string,
): Promise<BazarBusiness> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data, error } = await sb.rpc('bazar_consume_baz', {
    p_business_id: businessId,
    p_amount: amount,
    p_action: action,
    p_note: note,
  });
  if (error || !data) throw new Error(error?.message || 'No pudimos descontar créditos BAZ.');
  return data as BazarBusiness;
}

export async function adminSetBazarWallets(
  businessId: string,
  bazrCredits: number,
  bazCredits: number,
  note = '',
): Promise<BazarBusiness> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data, error } = await sb.rpc('bazar_admin_set_wallets', {
    p_business_id: businessId,
    p_bazr: bazrCredits,
    p_baz: bazCredits,
    p_note: note,
  });
  if (error || !data) throw new Error(error?.message || 'No pudimos actualizar las billeteras.');
  return data as BazarBusiness;
}

export async function updateBazarPassword(newPassword: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { error } = await sb.auth.updateUser({ password: newPassword });
  if (error) throw new Error(error.message);
}

// ---------- Funciones de Superadmin (/admin -> pestaña Bazar) ----------
export async function adminListBazarBusinesses(): Promise<BazarBusiness[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const rows: BazarBusiness[] = [];
  for (let offset = 0; ; offset += 200) {
    const { data, error } = await sb.from('bazar_businesses').select('*').order('created_at', { ascending: false }).order('id').range(offset, offset + 199);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []) as BazarBusiness[]);
    if (!data || data.length < 200) return rows;
  }
}

export async function adminListBazarRecharges(): Promise<(BazarCreditEntry & { business_name?: string; business_slug?: string })[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const [{ data: entries }, { data: bizs }] = await Promise.all([
    sb.from('bazar_credit_ledger').select('*').eq('kind', 'solicitud_recarga').order('created_at', { ascending: false }).limit(100),
    sb.from('bazar_businesses').select('id,name,slug'),
  ]);
  const map = new Map(((bizs ?? []) as { id: string; name: string; slug: string }[]).map((b) => [b.id, b]));
  return ((entries ?? []) as BazarCreditEntry[]).map((e) => ({
    ...e,
    business_name: map.get(e.business_id)?.name,
    business_slug: map.get(e.business_id)?.slug,
  }));
}

export async function adminApplyBazarCredit(params: {
  businessId: string;
  amountCup: number;
  cycleId?: string;
  note?: string;
  requestId?: string;
  wallet?: 'bazr' | 'baz';
}): Promise<BazarBusiness> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data, error } = await sb.rpc('bazar_admin_apply_credit', {
    p_business_id: params.businessId,
    p_amount_cup: params.amountCup,
    p_cycle_id: params.cycleId ?? 'tokens_bazr',
    p_note: params.note ?? '',
    p_request_id: params.requestId ?? null,
    p_wallet: params.wallet ?? 'bazr',
  });
  if (error || !data) throw new Error(error?.message || 'No se pudo acreditar el saldo.');
  return data as BazarBusiness;
}
