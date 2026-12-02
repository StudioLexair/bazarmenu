import { getSupabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase';
import { bazarExternalUrl } from './bazarHost';
import type { BazarCategory } from '../data/bazarCategories';
import { bazarSlugBase } from '../../supabase/functions/bazar-merchant/slug';

export const BAZAR_FN_URL = `${SUPABASE_URL}/functions/v1/bazar-merchant`;

export type BazarStatus = 'activo' | 'por_vencer' | 'pausado' | 'suspendido';
export type BazarOrderStatus = 'pendiente' | 'confirmado' | 'entregado' | 'cancelado';
export type BazarStoreStyle = 'clasico' | 'shein' | 'temu' | 'amazon' | 'boutique';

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
  { id: 'amazon', label: 'Estilo Amazon', tagline: 'Ficha técnica clara y compra directa', accent: '#0369a1' },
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
  // Catalog draft + style change in one approved operation (price unchanged: 150 + 5).
  agent_catalog_style: 155,
  agent_style: 100,
  agent_prices: 100,
  agent_audit: 100,
  agent_promo: 50,
  agent_stock: 50,
} as const;

/** Server price list (bazar_action_costs) mirrors these values; a unit test keeps both in sync. */
export type BazarPaidAction = keyof typeof BAZ_ACTION_COSTS;

// Recharge request limits, enforced again by bazar_request_recharge.
export const BAZAR_RECHARGE_MIN = 100;
export const BAZAR_RECHARGE_MAX = 5_000_000;
export const BAZAR_MAX_PENDING_RECHARGES = 3;

export function newBazarOperationId(): string {
  return crypto.randomUUID();
}

/** Two-decimal, finite, inside [min, max]: same rule as bazar__valid_amount in SQL. */
export function isValidWalletAmount(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max && Math.round(value * 100) === value * 100;
}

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
  /** Full image (may be a large Base64 data URL). Public lists do not load it: see BAZAR_PRODUCT_LIST_COLUMNS. */
  image_url: string;
  /** Small thumbnail (≤ 20,000 chars) used by lists and cards. */
  thumb_url?: string;
  /** True when a full image exists, even if it was not downloaded. */
  has_image?: boolean;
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

/** Line sent by the browser. Prices/titles are never trusted: the server reads them from the catalog. */
export interface BazarOrderRequestItem {
  productId: string;
  qty: number;
  variant?: string;
}

/** Server-confirmed order (authoritative prices in CUP). */
export interface BazarPlacedOrder {
  orderId: string;
  totalCup: number;
  items: (BazarOrderItem & { lineTotalCup?: number })[];
  replayed: boolean;
}

export const BAZAR_PUBLIC_BUSINESS_COLUMNS = [
  'id', 'slug', 'name', 'description', 'categories', 'catalog_mode', 'external_url', 'logo_url', 'cover_url',
  'country', 'province', 'municipality', 'address', 'lat', 'lng', 'orders_phone', 'whatsapp_phone', 'calls_phone',
  'phone_country', 'delivery_enabled', 'pickup_enabled', 'currency', 'usd_rate', 'currencies_json',
  'schedule_text', 'marquee_text', 'verified', 'accent_color', 'specialty_badge', 'socials_json',
  'store_style', 'created_at',
] as const;
/** Allowlisted storefront data (view bazar_public_businesses). No owner, contact, billing or wallet fields. */
export type BazarPublicBusiness = Pick<BazarBusiness, (typeof BAZAR_PUBLIC_BUSINESS_COLUMNS)[number]>;

export const BAZAR_PRODUCT_COLUMNS = 'id,business_id,store_category_id,bazar_category,title,description,price_cup,compare_price_cup,currency,image_url,stock_qty,variants,is_featured,active,sort_order,created_at,updated_at';
/**
 * L-08: explicit column lists instead of select('*'), so a future private column is never downloaded by accident and
 * orders/ledger omit internal hashes and keys. They mirror the TypeScript interfaces above.
 */
export const BAZAR_BUSINESS_COLUMNS = 'id,owner_id,slug,name,description,categories,catalog_mode,external_url,logo_url,cover_url,country,province,municipality,address,lat,lng,orders_phone,whatsapp_phone,calls_phone,phone_country,contact_email,delivery_enabled,pickup_enabled,currency,usd_rate,currencies_json,accent_color,specialty_badge,socials_json,billing_json,notifications_json,schedule_text,marquee_text,plan_tier,credits_cup,daily_rate_cup,bazr_credits,bazr_daily_rate,baz_credits,store_style,agent_config_json,trial_ends_at,active_until,last_deduction_at,status,verified,is_listed,views_count,orders_count,referral_code,created_at,updated_at';
/** Owner panel: includes the full image_url, needed to edit the photo and to derive missing thumbnails. */
export const BAZAR_OWNER_PRODUCT_COLUMNS = 'id,business_id,store_category_id,bazar_category,title,description,price_cup,compare_price_cup,currency,image_url,thumb_url,has_image,stock_qty,variants,is_featured,active,sort_order,created_at,updated_at';
export const BAZAR_CATEGORY_COLUMNS = 'id,business_id,name,sort_order,active,created_at';
export const BAZAR_ORDER_COLUMNS = 'id,business_id,customer_name,customer_phone,fulfillment,delivery_address,notes,items,total_cup,status,created_at';
export const BAZAR_LEDGER_COLUMNS = 'id,business_id,wallet,kind,amount_cup,days_delta,balance_after_cup,cycle_id,reference,note,status,created_at';

/** Public lists: thumbnail + has_image instead of the full Base64 image_url. */
export const BAZAR_PRODUCT_LIST_COLUMNS = 'id,business_id,store_category_id,bazar_category,title,description,price_cup,compare_price_cup,currency,thumb_url,has_image,stock_qty,variants,is_featured,active,sort_order,created_at,updated_at';
export const BAZAR_DIRECTORY_PAGE_SIZE = 60;
export const BAZAR_STORE_PAGE_SIZE = 48;

/** List rows come without image_url; give them the field so existing components keep a string. */
function listProduct(row: BazarProduct): BazarProduct {
  return { ...row, image_url: row.image_url ?? '' };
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

/** Canonical slug shared with the Edge Function and SQL (L-01); reserved words get a "-tienda" suffix. */
export function slugifyBazar(raw: string): string {
  const s = bazarSlugBase(raw);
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

export { compressBazarImage } from './bazarImages';

export async function checkBazarSlug(slug: string): Promise<{ slug: string; available: boolean; reason?: string }> {
  const clean = slugifyBazar(slug);
  if (!clean) return { slug: '', available: false, reason: 'invalid' };
  const r = await fetch(`${BAZAR_FN_URL}?check=${encodeURIComponent(clean)}`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
  });
  if (!r.ok) throw new Error('No pudimos validar el enlace.');
  return (await r.json()) as { slug: string; available: boolean; reason?: string };
}

/** Versions of the legal texts the merchant accepts; the server rejects any other version. */
export const BAZAR_TERMS_VERSION = '2026-12-01';
export const BAZAR_PRIVACY_VERSION = '2026-12-01';

export interface BazarBusinessDraft {
  name: string;
  slug?: string;
  category: Exclude<BazarCategory, 'Todos'>;
  catalog_mode: 'bazar' | 'external';
  external_url?: string;
  country: string;
  province: string;
  municipality: string;
  phone: string;
}

export interface BazarSignupPayload {
  email: string;
  password: string;
  name: string;
  phone: string;
  /** Honeypot: real people never fill it. */
  website?: string;
  /** Milliseconds the form was open before submitting (anti-bot). */
  elapsed_ms: number;
  captcha_token?: string;
}

export const BAZAR_SIGNUP_SENT_MESSAGE =
  'Si el correo es válido, te enviamos un enlace de verificación. Ábrelo en este dispositivo para terminar de crear tu negocio. Si ya tenías cuenta, inicia sesión.';

const BAZAR_DRAFT_KEY = 'bazar:registro:pendiente';

/** The business form is kept locally (never the password) until the e-mail is verified. */
export function saveBazarBusinessDraft(draft: BazarBusinessDraft, requestId: string) {
  try { window.localStorage.setItem(BAZAR_DRAFT_KEY, JSON.stringify({ draft, requestId, savedAt: Date.now() })); }
  catch (e) { console.warn('[bazar] no se pudo guardar el borrador de registro', e); }
}

export function loadBazarBusinessDraft(): { draft: BazarBusinessDraft; requestId: string } | null {
  try {
    const raw = window.localStorage.getItem(BAZAR_DRAFT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { draft?: BazarBusinessDraft; requestId?: string; savedAt?: number };
    if (!v.draft || typeof v.requestId !== 'string' || !v.savedAt || Date.now() - v.savedAt > 7 * 86400000) return null;
    return { draft: v.draft, requestId: v.requestId };
  } catch (e) {
    console.warn('[bazar] borrador de registro ilegible', e);
    return null;
  }
}

export function clearBazarBusinessDraft() {
  try { window.localStorage.removeItem(BAZAR_DRAFT_KEY); }
  catch (e) { console.warn('[bazar] no se pudo limpiar el borrador de registro', e); }
}

/**
 * Creates an unverified account. GoTrue e-mails the verification link; nothing is provisioned and no
 * session is opened until the owner verifies. The answer is deliberately identical for new and existing e-mails.
 */
export async function registerBazarMerchant(payload: BazarSignupPayload): Promise<{ message: string }> {
  const email = payload.email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Escribe un correo electrónico válido.');
  if (payload.password.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
  let r: Response;
  try {
    r = await fetch(`${BAZAR_FN_URL}?action=signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify({ ...payload, email, terms_version: BAZAR_TERMS_VERSION, privacy_version: BAZAR_PRIVACY_VERSION }),
    });
  } catch {
    throw new Error('Sin conexión. Revisa tu internet e inténtalo de nuevo.');
  }
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; message?: string };
  if (r.status === 429) throw new Error(j.error || 'Demasiados intentos. Espera un rato antes de volver a intentarlo.');
  if (!r.ok || !j.ok) throw new Error(j.error || 'No pudimos completar el registro. Inténtalo de nuevo.');
  return { message: j.message || BAZAR_SIGNUP_SENT_MESSAGE };
}

/**
 * Atomic, idempotent provisioning for a verified session (business + welcome ledger + category + legal acceptance).
 * Retrying with the same requestId returns the same business instead of creating another one.
 */
export type BazarProvisionedBusiness = BazarBusiness & { welcome_bonus?: boolean; replayed?: boolean };

export async function provisionBazarBusiness(draft: BazarBusinessDraft, requestId: string): Promise<BazarProvisionedBusiness> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  if (!requestId) throw new Error('Referencia de solicitud requerida.');
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Inicia sesión para crear un negocio.');
  let r: Response;
  try {
    r = await fetch(`${BAZAR_FN_URL}?action=create_business`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` },
      body: JSON.stringify({ request_id: requestId, payload: draft, terms_version: BAZAR_TERMS_VERSION, privacy_version: BAZAR_PRIVACY_VERSION }),
    });
  } catch {
    throw new Error('Sin conexión. Tus datos siguen aquí; vuelve a pulsar cuando tengas internet.');
  }
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; business?: BazarProvisionedBusiness };
  if (!r.ok || !j.business) throw new Error(j.error || 'No pudimos crear el negocio. No se creó nada; inténtalo de nuevo.');
  return j.business;
}

/** Kept for existing callers: a signed-in owner creates another business through the same atomic path. */
export async function createBazarBusinessForSession(draft: BazarBusinessDraft, requestId: string): Promise<BazarProvisionedBusiness> {
  return provisionBazarBusiness(draft, requestId);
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
    if (/not confirmed/i.test(error.message)) {
      throw new Error('Confirma tu correo con el enlace que te enviamos antes de acceder.');
    }
    if (error.status === 429) throw new Error('Demasiados intentos. Espera unos minutos.');
    console.error('[bazar] acceso', error.status);
    throw new Error('No pudimos iniciar sesión. Inténtalo de nuevo.');
  }
  return data.user;
}

export async function signOutBazarMerchant() {
  const sb = getSupabase();
  if (!sb) return;
  await sb.auth.signOut();
}

export async function fetchActiveBazarDirectory(offset = 0): Promise<{
  businesses: BazarPublicBusiness[];
  featuredProducts: (BazarProduct & { business: BazarPublicBusiness })[];
  hasMore: boolean;
}> {
  const sb = getSupabase();
  if (!sb) return { businesses: [], featuredProducts: [], hasMore: false };

  // Public data only comes from the allowlisted view; the private table is not readable by anon.
  const { data: bizRows, error: bizError } = await sb
    .from('bazar_public_businesses')
    .select(BAZAR_PUBLIC_BUSINESS_COLUMNS.join(','))
    .order('verified', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })
    // One extra row tells whether another page exists without a COUNT query.
    .range(offset, offset + BAZAR_DIRECTORY_PAGE_SIZE)
    .overrideTypes<BazarPublicBusiness[], { merge: false }>();
  if (bizError) throw new Error('No pudimos cargar el directorio de negocios.');

  const hasMore = (bizRows ?? []).length > BAZAR_DIRECTORY_PAGE_SIZE;
  const businesses = (bizRows ?? []).slice(0, BAZAR_DIRECTORY_PAGE_SIZE);
  if (!businesses.length) return { businesses: [], featuredProducts: [], hasMore: false };
  // Featured products are loaded with the first page only.
  if (offset > 0) return { businesses, featuredProducts: [], hasMore };

  const bizMap = new Map(businesses.map((b) => [b.id, b]));
  const { data: prodRows, error: prodError } = await sb
    .from('bazar_products')
    .select(BAZAR_PRODUCT_LIST_COLUMNS)
    .in('business_id', businesses.map((b) => b.id))
    .eq('active', true)
    .eq('is_featured', true)
    .order('created_at', { ascending: false })
    .limit(24)
    .overrideTypes<BazarProduct[], { merge: false }>();
  if (prodError) throw new Error('No pudimos cargar los productos destacados.');

  // Legacy featured products without a thumbnail yet: fetch just those full images (bounded by the 24-item limit).
  const legacyIds = (prodRows ?? []).filter((p) => p.has_image && !p.thumb_url).map((p) => p.id);
  const legacyImages = new Map<string, string>();
  if (legacyIds.length) {
    const { data: imgRows } = await sb.from('bazar_products').select('id,image_url').in('id', legacyIds)
      .overrideTypes<{ id: string; image_url: string | null }[], { merge: false }>();
    for (const row of imgRows ?? []) legacyImages.set(row.id, row.image_url ?? '');
  }

  const featuredProducts = (prodRows ?? [])
    .map((p) => ({ ...p, image_url: legacyImages.get(p.id) ?? '' }))
    .map((p) => {
      const b = bizMap.get(p.business_id);
      return b ? { ...p, business: b } : null;
    })
    .filter((x): x is BazarProduct & { business: BazarPublicBusiness } => Boolean(x));

  return { businesses, featuredProducts, hasMore };
}

export async function fetchBazarStoreBySlug(slug: string): Promise<{
  business: BazarPublicBusiness | null;
  categories: BazarStoreCategory[];
  products: BazarProduct[];
  /** True only when the signed-in owner/admin views a store that is paused for the public. */
  paused: boolean;
  hasMoreProducts: boolean;
}> {
  const empty = { business: null, categories: [], products: [], paused: false, hasMoreProducts: false };
  const sb = getSupabase();
  const cleanSlug = slug.trim().toLowerCase();
  if (!sb || !cleanSlug) return empty;

  const { data: publicBiz, error: publicError } = await sb
    .from('bazar_public_businesses')
    .select(BAZAR_PUBLIC_BUSINESS_COLUMNS.join(','))
    .eq('slug', cleanSlug)
    .limit(1)
    .overrideTypes<BazarPublicBusiness[], { merge: false }>();
  if (publicError) throw new Error('No pudimos cargar la tienda.');

  let business: BazarPublicBusiness | null = publicBiz?.[0] ?? null;
  let paused = false;
  if (!business) {
    // Not public: RLS only returns the row to its signed-in owner or an admin.
    const { data: ownRows, error: ownError } = await sb
      .from('bazar_businesses')
      .select(BAZAR_BUSINESS_COLUMNS)
      .eq('slug', cleanSlug)
      .limit(1)
      .overrideTypes<BazarBusiness[], { merge: false }>();
    const ownBusiness = ownRows?.[0];
    if (ownError || !ownBusiness) return empty;
    business = ownBusiness;
    paused = permanenceSummary(ownBusiness).isPaused;
  }

  const [cats, prods] = await Promise.all([
    sb
      .from('bazar_store_categories')
      .select('id,business_id,name,sort_order,active,created_at')
      .eq('business_id', business.id)
      .eq('active', true)
      .order('sort_order', { ascending: true })
      .overrideTypes<BazarStoreCategory[], { merge: false }>(),
    fetchBazarStoreProducts(business.id, 0),
  ]);
  if (cats.error) throw new Error('No pudimos cargar el catálogo de la tienda.');

  if (!paused) {
    if (shouldCountView(business.slug)) void sb.rpc('bazar_increment_view', { p_slug: business.slug }).then(() => undefined, () => undefined);
  }

  return { business, categories: cats.data ?? [], products: prods.products, paused, hasMoreProducts: prods.hasMore };
}

/** One storefront page (thumbnails only), in the storefront order. */
export async function fetchBazarStoreProducts(businessId: string, offset: number): Promise<{ products: BazarProduct[]; hasMore: boolean }> {
  const sb = getSupabase();
  if (!sb) return { products: [], hasMore: false };
  const { data, error } = await sb
    .from('bazar_products')
    .select(BAZAR_PRODUCT_LIST_COLUMNS)
    .eq('business_id', businessId)
    .eq('active', true)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false })
    .order('id', { ascending: true })
    .range(offset, offset + BAZAR_STORE_PAGE_SIZE)
    .overrideTypes<BazarProduct[], { merge: false }>();
  if (error) throw new Error('No pudimos cargar el catálogo de la tienda.');
  const rows = data ?? [];
  return { products: rows.slice(0, BAZAR_STORE_PAGE_SIZE).map(listProduct), hasMore: rows.length > BAZAR_STORE_PAGE_SIZE };
}

const fullImageCache = new Map<string, Promise<string>>();

/** Full image of one product, fetched only when it is actually displayed (legacy rows without thumbnail). */
export function fetchBazarProductImage(productId: string): Promise<string> {
  const cached = fullImageCache.get(productId);
  if (cached) return cached;
  const sb = getSupabase();
  if (!sb) return Promise.resolve('');
  const request = Promise.resolve(
    sb.from('bazar_products').select('image_url').eq('id', productId).limit(1)
      .overrideTypes<{ image_url: string | null }[], { merge: false }>(),
  ).then(({ data, error }) => {
    if (error) {
      // Not cached: a transient failure can be retried by the next render.
      fullImageCache.delete(productId);
      return '';
    }
    return data?.[0]?.image_url ?? '';
  });
  fullImageCache.set(productId, request);
  return request;
}

/** Owner: store browser-generated thumbnails (free, only for products that have an image). */
export async function saveBazarProductThumbs(businessId: string, items: { id: string; thumb_url: string }[]): Promise<number> {
  if (!items.length) return 0;
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data, error } = await sb.rpc('bazar_set_product_thumbs', { p_business_id: businessId, p_items: items });
  if (error) throw walletRpcError(error, 'No pudimos guardar las miniaturas.');
  return Number(data ?? 0);
}

export async function fetchMerchantBusinesses(): Promise<BazarBusiness[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data: authData } = await sb.auth.getUser();
  const uid = authData.user?.id;
  if (!uid) return [];

  const { data } = await sb
    .from('bazar_businesses')
    .select(BAZAR_BUSINESS_COLUMNS)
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

/** Private agent configuration (no tariff, no financial effect): owner RLS on bazar_agent_settings. */
export async function saveBazarAgentConfig(business: BazarBusiness, config: BazarAgentConfig): Promise<BazarBusiness> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { error } = await sb.from('bazar_agent_settings')
    .upsert({ business_id: business.id, config, updated_at: new Date().toISOString() });
  if (error) throw new Error('No pudimos guardar la configuración privada del agente.');
  return { ...business, agent_config_json: config };
}

/** Admin only (verified badge, suspend/reactivate). Owners cannot change these fields. */
export async function setBazarBusinessFlags(id: string, flags: { verified?: boolean; status?: 'activo' | 'suspendido' }): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { error } = await sb.rpc('bazar_admin_set_business_flags', {
    p_business_id: id, p_verified: flags.verified ?? null, p_status: flags.status ?? null,
  });
  if (error) throw ownerRpcError(error, 'No pudimos cambiar el estado del negocio.');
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
    sb.from('bazar_store_categories').select(BAZAR_CATEGORY_COLUMNS).eq('business_id', businessId).order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
    sb.from('bazar_products').select(BAZAR_OWNER_PRODUCT_COLUMNS).eq('business_id', businessId).order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
    sb.from('bazar_orders').select(BAZAR_ORDER_COLUMNS).eq('business_id', businessId).order('created_at', { ascending: false }).limit(80),
    sb.from('bazar_credit_ledger').select(BAZAR_LEDGER_COLUMNS).eq('business_id', businessId).order('created_at', { ascending: false }).limit(80),
  ]);
  // Errors are surfaced (the panel shows a retry message) instead of silently rendering an empty store.
  if (cRes.error || pRes.error || oRes.error || lRes.error) throw new Error('No pudimos cargar los datos de la tienda.');

  return {
    categories: (cRes.data ?? []) as BazarStoreCategory[],
    products: (pRes.data ?? []) as BazarProduct[],
    orders: (oRes.data ?? []) as BazarOrder[],
    ledger: (lRes.data ?? []) as BazarCreditEntry[],
  };
}

/** Owner writes on catalog tables are revoked (M-01): free operations use ownership-checked RPCs. */
function ownerRpcError(error: { code?: string; message?: string }, fallback: string): Error {
  if (error.code === '22023' && error.message) return new Error(error.message);
  if (error.code === '42501') return new Error('No tienes permisos sobre este elemento.');
  return new Error(fallback);
}

/** Free (no tariff): delete a category; its products stay, without category. */
export async function deleteStoreCategory(id: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { error } = await sb.rpc('bazar_delete_category', { p_category_id: id });
  if (error) throw ownerRpcError(error, 'No pudimos borrar la categoría.');
}

/** Normalized product fields for a paid change (products are stored in CUP). */
export function productChangeSet(payload: Partial<BazarProduct> & { title: string }): BazarChangeSet {
  return {
    store_category_id: payload.store_category_id || null,
    bazar_category: payload.bazar_category || 'Tienda general',
    title: payload.title.trim(),
    description: (payload.description ?? '').trim(),
    price_cup: Math.max(0, Number(payload.price_cup ?? 0)),
    compare_price_cup: payload.compare_price_cup ? Math.max(0, Number(payload.compare_price_cup)) : null,
    image_url: payload.image_url ?? '',
    stock_qty: payload.stock_qty === null || payload.stock_qty === undefined ? null : Math.max(0, Math.round(Number(payload.stock_qty))),
    variants: payload.variants ?? [],
    is_featured: Boolean(payload.is_featured),
    active: payload.active !== false,
  };
}

/**
 * Free (no tariff, as before): stock +1/-1 from the stock list. The server clamps at 0 and locks the row, so it
 * composes with concurrent orders. For unlimited products the panel starts tracking at 1 (+1) or 10 (-1).
 */
export async function adjustBazarStock(productId: string, delta: 1 | -1, ifUnlimited?: 1 | 10): Promise<number> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data, error } = await sb.rpc('bazar_adjust_stock', { p_product_id: productId, p_delta: delta, p_if_unlimited: ifUnlimited ?? null });
  if (error) throw ownerRpcError(error, 'No pudimos actualizar las existencias.');
  const stock = Number((data as { stock_qty?: unknown } | null)?.stock_qty);
  if (!Number.isFinite(stock)) throw new Error('No pudimos actualizar las existencias.');
  return stock;
}

/** Free (no tariff, as before): delete a product of an owned business. */
export async function deleteBazarProduct(id: string): Promise<void> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { error } = await sb.rpc('bazar_delete_product', { p_product_id: id });
  if (error) throw ownerRpcError(error, 'No pudimos borrarlo. Inténtalo de nuevo.');
}

/**
 * Orders are read-only for the panel (M-06). Status changes go through bazar_set_order_status, which checks
 * ownership, allowed transitions, returns reserved stock exactly once on cancellation and records the history.
 */
export async function updateBazarOrderStatus(id: string, status: BazarOrderStatus): Promise<{ changed: boolean; restockedUnits: number }> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión con Bazar.');
  const { data, error } = await sb.rpc('bazar_set_order_status', { p_order_id: id, p_status: status });
  if (error) {
    if (error.code === '22023' && error.message) throw new Error(error.message);
    if (error.code === '42501') throw new Error('No tienes permisos sobre este pedido.');
    throw new Error('No pudimos cambiar el estado del pedido. Inténtalo de nuevo.');
  }
  const row = (data ?? {}) as { changed?: unknown; restocked?: unknown };
  const restocked = Array.isArray(row.restocked) ? row.restocked : [];
  const restockedUnits = restocked.reduce((sum: number, r) => sum + (Number((r as { qty?: unknown })?.qty) || 0), 0);
  return { changed: row.changed === true, restockedUnits };
}

/** Messages raised deliberately by bazar_place_order (SQLSTATE 22023) are safe to show; anything else is generic. */
const ORDER_GENERIC_ERROR = 'No pudimos registrar el pedido. Inténtalo de nuevo en unos segundos.';

function parsePlacedOrder(data: unknown): BazarPlacedOrder | null {
  if (!data || typeof data !== 'object') return null;
  const row = data as Record<string, unknown>;
  if (typeof row.order_id !== 'string' || !Array.isArray(row.items)) return null;
  const totalCup = Number(row.total_cup);
  if (!Number.isFinite(totalCup)) return null;
  const items = row.items.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const it = raw as Record<string, unknown>;
    const qty = Number(it.qty);
    const priceCup = Number(it.priceCup);
    if (typeof it.productId !== 'string' || typeof it.title !== 'string' || !Number.isFinite(qty) || !Number.isFinite(priceCup)) return [];
    return [{
      productId: it.productId,
      title: it.title,
      qty,
      priceCup,
      ...(typeof it.variant === 'string' ? { variant: it.variant } : {}),
      ...(Number.isFinite(Number(it.lineTotalCup)) ? { lineTotalCup: Number(it.lineTotalCup) } : {}),
    }];
  });
  if (items.length !== row.items.length) return null;
  return { orderId: row.order_id, totalCup, items, replayed: row.replayed === true };
}

export async function placeBazarStoreOrder(params: {
  businessId: string;
  customerName: string;
  customerPhone: string;
  fulfillment: 'domicilio' | 'recogida';
  deliveryAddress: string;
  notes: string;
  items: BazarOrderRequestItem[];
  /** Stable per checkout attempt: retries replay the same order instead of duplicating it. */
  requestId: string;
}): Promise<BazarPlacedOrder> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión con Bazar. Tu carrito se conserva.');
  const { data, error } = await sb.rpc('bazar_place_order', {
    p_business_id: params.businessId,
    p_customer_name: params.customerName,
    p_customer_phone: params.customerPhone,
    p_fulfillment: params.fulfillment,
    p_delivery_address: params.deliveryAddress,
    p_notes: params.notes,
    p_items: params.items.map((it) => ({ productId: it.productId, qty: it.qty, ...(it.variant ? { variant: it.variant } : {}) })),
    p_request_id: params.requestId,
  });
  if (error) throw new Error(error.code === '22023' && error.message ? error.message : ORDER_GENERIC_ERROR);
  const order = parsePlacedOrder(data);
  if (!order) throw new Error(ORDER_GENERIC_ERROR);
  return order;
}

function walletRpcError(error: { code?: string; message?: string } | null, fallback: string): Error {
  if (error?.code === '22023' && error.message) return new Error(error.message);
  if (error?.code === '42501') return new Error('No tienes permisos para esta operación.');
  return new Error(fallback);
}

/** The request may or may not have committed; retry with the same operation id to learn the outcome safely. */
export class BazarUncertainOperationError extends Error {
  constructor() {
    super('No pudimos confirmar la operación por un problema de conexión. Reintenta: si ya se aplicó, no se cobrará dos veces.');
    this.name = 'BazarUncertainOperationError';
  }
}

export async function requestBazarRecharge(params: {
  businessId: string;
  amount: number;
  wallet: 'bazr' | 'baz';
  idempotencyKey: string;
  cycleId?: string;
  note?: string;
}): Promise<BazarCreditEntry> {
  if (!isValidWalletAmount(params.amount, BAZAR_RECHARGE_MIN, BAZAR_RECHARGE_MAX)) {
    throw new Error(`La recarga debe estar entre ${BAZAR_RECHARGE_MIN.toLocaleString('es-ES')} y ${BAZAR_RECHARGE_MAX.toLocaleString('es-ES')} tokens.`);
  }
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data, error } = await sb.rpc('bazar_request_recharge', {
    p_business_id: params.businessId,
    p_amount: params.amount,
    p_wallet: params.wallet,
    p_idempotency_key: params.idempotencyKey,
    p_cycle_id: params.cycleId ?? 'tokens_custom',
    p_note: params.note ?? '',
  });
  if (error || !data) throw walletRpcError(error, 'No pudimos registrar la solicitud.');
  return data as BazarCreditEntry;
}

export type BazarChangeSet = Record<string, unknown>;
export interface BazarPaidChanges {
  business?: Partial<BazarBusiness>;
  /** Values the proposal was computed from; the server rejects the change if they moved. */
  business_expect?: Partial<BazarBusiness>;
  products?: { id?: string; set: BazarChangeSet; expect?: BazarChangeSet }[];
  categories?: { id?: string; set: { name?: string; active?: boolean; sort_order?: number } }[];
}

export interface BazarPaidResult {
  operationId: string;
  replayed: boolean;
  costBaz: number;
  bazBalance: number;
  business: BazarBusiness | null;
  createdProductIds: string[];
  updatedProductIds: string[];
  createdCategoryIds: string[];
  undoAvailable: boolean;
}

function idList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

export function parsePaidResult(data: unknown): BazarPaidResult | null {
  if (!data || typeof data !== 'object') return null;
  const row = data as Record<string, unknown>;
  const result = (row.result && typeof row.result === 'object' ? row.result : {}) as Record<string, unknown>;
  const costBaz = Number(row.cost_baz);
  const bazBalance = Number(row.baz_balance);
  if (typeof row.operation_id !== 'string' || !Number.isFinite(costBaz) || !Number.isFinite(bazBalance)) return null;
  return {
    operationId: row.operation_id,
    replayed: row.replayed === true,
    costBaz,
    bazBalance,
    business: row.business && typeof row.business === 'object' ? row.business as BazarBusiness : null,
    createdProductIds: idList(result.created_product_ids),
    updatedProductIds: idList(result.updated_product_ids),
    createdCategoryIds: idList(result.created_category_ids),
    undoAvailable: row.undo_available === true,
  };
}

/**
 * Applies a paid change and its BAZ debit in ONE database transaction: if the change fails nothing is charged.
 * Reusing the same operationId after an uncertain failure returns the original result instead of charging again.
 */
export async function applyBazarPaidChanges(
  businessId: string,
  action: BazarPaidAction,
  operationId: string,
  changes: BazarPaidChanges,
  note: string,
): Promise<BazarPaidResult> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data, error } = await sb.rpc('bazar_apply_paid_changes', {
    p_business_id: businessId,
    p_action: action,
    p_operation_id: operationId,
    p_changes: changes,
    p_note: note.slice(0, 240),
  });
  const parsed = error ? null : parsePaidResult(data);
  if (parsed) return parsed;
  // A PostgreSQL error code means the transaction was rolled back. Without one (network, timeout) the outcome is
  // unknown: retrying with the same operationId is safe and never charges twice.
  if (error?.code && /^[0-9A-Z]{5}$/.test(error.code)) throw walletRpcError(error, 'No pudimos completar la operación. No se descontaron BAZ.');
  throw new BazarUncertainOperationError();
}

/** Debit for a paid action without database changes (e.g. CSV export); idempotent by operationId. */
export async function chargeBazarAction(businessId: string, action: BazarPaidAction, operationId: string, note: string): Promise<BazarPaidResult> {
  return applyBazarPaidChanges(businessId, action, operationId, {}, note);
}

/** Compensation for an applied paid change: restores the previous values once (balances are not touched). */
export async function undoBazarOperation(businessId: string, operationId: string, undoOperationId: string): Promise<BazarBusiness | null> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data, error } = await sb.rpc('bazar_undo_operation', {
    p_business_id: businessId,
    p_operation_id: operationId,
    p_undo_operation_id: undoOperationId,
  });
  if (error || !data || typeof data !== 'object') throw walletRpcError(error, 'No pudimos deshacer la operación.');
  const business = (data as { business?: unknown }).business;
  return business && typeof business === 'object' ? business as BazarBusiness : null;
}

/** Admin: set exact balances. The server records signed per-wallet deltas and rejects stale expectations. */
export async function adminSetBazarWallets(params: {
  businessId: string;
  bazr: number;
  baz: number;
  expectedBazr: number;
  expectedBaz: number;
  operationId: string;
  note: string;
}): Promise<BazarBusiness> {
  if (!isValidWalletAmount(params.bazr, 0, 10_000_000) || !isValidWalletAmount(params.baz, 0, 100_000_000)) {
    throw new Error('Saldos inválidos (BAZR 0 a 10,000,000; BAZ 0 a 100,000,000; máximo 2 decimales).');
  }
  if (params.note.trim().length < 5) throw new Error('Indica el motivo del ajuste (mínimo 5 caracteres).');
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data, error } = await sb.rpc('bazar_admin_set_wallets', {
    p_business_id: params.businessId,
    p_bazr: params.bazr,
    p_baz: params.baz,
    p_expected_bazr: params.expectedBazr,
    p_expected_baz: params.expectedBaz,
    p_operation_id: params.operationId,
    p_note: params.note.trim(),
  });
  if (error || !data) throw walletRpcError(error, 'No pudimos actualizar las billeteras.');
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
    const { data, error } = await sb.from('bazar_businesses').select(BAZAR_BUSINESS_COLUMNS).order('created_at', { ascending: false }).order('id').range(offset, offset + 199);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []) as BazarBusiness[]);
    if (!data || data.length < 200) return rows;
  }
}

export async function adminListBazarRecharges(): Promise<(BazarCreditEntry & { business_name?: string; business_slug?: string })[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const [{ data: entries }, { data: bizs }] = await Promise.all([
    sb.from('bazar_credit_ledger').select(BAZAR_LEDGER_COLUMNS).eq('kind', 'solicitud_recarga').order('created_at', { ascending: false }).limit(100),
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
  amount: number;
  wallet: 'bazr' | 'baz';
  operationId: string;
  requestId?: string;
  cycleId?: string;
  note?: string;
}): Promise<BazarBusiness> {
  if (!isValidWalletAmount(params.amount, 1, 10_000_000)) throw new Error('Cantidad inválida (1 a 10,000,000 por operación).');
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data, error } = await sb.rpc('bazar_admin_apply_credit', {
    p_business_id: params.businessId,
    p_amount: params.amount,
    p_wallet: params.wallet,
    p_operation_id: params.operationId,
    p_request_id: params.requestId ?? null,
    p_cycle_id: params.cycleId ?? '',
    p_note: params.note ?? '',
  });
  if (error || !data) throw walletRpcError(error, 'No se pudo acreditar el saldo.');
  return data as BazarBusiness;
}

export async function adminRejectBazarRecharge(requestId: string, operationId: string, reason: string): Promise<void> {
  if (reason.trim().length < 5) throw new Error('Indica el motivo del rechazo.');
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { error } = await sb.rpc('bazar_admin_reject_recharge', { p_request_id: requestId, p_operation_id: operationId, p_reason: reason.trim() });
  if (error) throw walletRpcError(error, 'No se pudo rechazar la solicitud.');
}

export interface BazarWalletReconciliationRow {
  business_id: string;
  wallet: 'bazr' | 'baz';
  balance: number;
  expected: number;
  drift: number;
  chain_breaks: number;
  mirror_ok: boolean;
  legacy_drift: number;
}

export async function adminWalletReconciliation(): Promise<BazarWalletReconciliationRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc('bazar_wallet_reconciliation');
  if (error) throw walletRpcError(error, 'No se pudo conciliar el libro contable.');
  return (data ?? []) as BazarWalletReconciliationRow[];
}

/** L-06: one view per store and browser session (the database also caps views per store and minute). */
export function shouldCountView(slug: string, storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof sessionStorage === 'undefined' ? null : sessionStorage): boolean {
  const key = `bazar:view:${slug}`;
  try {
    if (!storage) return true;
    if (storage.getItem(key)) return false;
    storage.setItem(key, '1');
  } catch {
    // Private mode / storage disabled: count it; the server-side cap still applies.
  }
  return true;
}
