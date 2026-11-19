// Cliente público aislado para el catálogo comercial, eventos de descuento y pedidos de StockDesk.
// Conecta EXCLUSIVAMENTE con la base de datos propia de StockDesk (bfuywgwaabzigghhonyq · stockdesk-licencias),
// sin mezclar tablas ni precios con Studio Lexair.
import { formatCup } from '../data/repo';
import { groupThousands } from './currency';

export const STOCKDESK_DB_REF = 'bfuywgwaabzigghhonyq';
export const STOCKDESK_DB_NAME = 'stockdesk-licencias';
export const STOCKDESK_DB_URL =
  import.meta.env.VITE_STOCKDESK_SUPABASE_URL || 'https://bfuywgwaabzigghhonyq.supabase.co';
export const STOCKDESK_PUBLISHABLE_KEY =
  import.meta.env.VITE_STOCKDESK_PUBLISHABLE_KEY || 'sb_publishable_mBF-ckPrNzV6q_cQIV9Ftg_RvLcnQw6';
export const STOCKDESK_POS_SYNC_URL = `${STOCKDESK_DB_URL}/functions/v1/stockdesk-pos-sync`;

const CATALOG_CACHE_KEY = 'stockdesk_catalog_cache_v2';
export const DEFAULT_STOCKDESK_USD_CUP = 950;

export type StockDeskFamily = 'esencial' | 'profesional' | 'negocio';
export type StockDeskModality = 'mensual' | 'trimestral' | 'semestral' | 'anual' | 'vitalicia';
export type StockDeskBillingCurrency = 'USD' | 'CUP';
export type DiscountBannerTheme = 'naranja' | 'esmeralda' | 'dorado' | 'oscuro' | 'carmesi';

export const STOCKDESK_MODALITIES: ReadonlyArray<{
  id: StockDeskModality;
  label: string;
  shortLabel: string;
  cycleSuffix: string;
  badgeHint: string | null;
  months: number | null;
}> = [
  { id: 'mensual', label: 'Mensual', shortLabel: 'Mensual', cycleSuffix: '/mes', badgeHint: '-50%', months: 1 },
  { id: 'trimestral', label: 'Cada 3 meses', shortLabel: '3 meses', cycleSuffix: ' / 3 meses', badgeHint: '-10%', months: 3 },
  { id: 'semestral', label: 'Cada 6 meses', shortLabel: '6 meses', cycleSuffix: ' / 6 meses', badgeHint: '-15%', months: 6 },
  { id: 'anual', label: 'Al año', shortLabel: 'Anual', cycleSuffix: ' / año', badgeHint: '-20%', months: 12 },
  { id: 'vitalicia', label: 'Pago único', shortLabel: 'Pago único', cycleSuffix: '', badgeHint: 'BD privada', months: null },
];

export const PRIVATE_DB_LABEL = 'Configuración propia de BD privada aparte';

export interface StockDeskAppliedEvent {
  id: string;
  titulo: string;
  badge_texto: string;
  banner_tema: DiscountBannerTheme;
  tipo_descuento: 'porcentaje' | 'monto_cup';
  valor_descuento: number;
  ends_at: string | null;
  mostrar_contador: boolean;
  es_cupon?: boolean;
}

export interface StockDeskDiscountEvent {
  id: string;
  slug: string;
  titulo: string;
  subtitulo: string;
  badge_texto: string;
  banner_tema: DiscountBannerTheme;
  tipo_descuento: 'porcentaje' | 'monto_cup';
  valor_descuento: number;
  aplica_familias: string[];
  aplica_modalidades: string[];
  aplica_plan_codes: string[];
  starts_at: string | null;
  ends_at: string | null;
  mostrar_contador: boolean;
  prioridad: number;
  requiere_cupon?: boolean;
}

export interface StockDeskCatalogPlan {
  code: string;
  version: string;
  familia: StockDeskFamily;
  nombre: string;
  modalidad: StockDeskModality;
  moneda: string;
  moneda_base?: 'CUP' | 'USD';
  precio_usd?: number | null;
  precio_usd_final?: number | null;
  precio_anterior_cup?: number | null;
  descuento_base_pct?: number;
  incluye_bd_privada?: boolean;
  precio_base_cup: number;
  precio_final_cup: number;
  ahorro_cup: number;
  descuento_pct: number;
  usuarios_por_equipo: number;
  dispositivos_por_licencia: number;
  actualizaciones_vitalicias_incluidas: boolean;
  estado: 'en_preparacion' | 'disponible';
  subtitulo: string;
  badge: string | null;
  destacado: boolean;
  beneficios: string[];
  orden: number;
  evento_aplicado: StockDeskAppliedEvent | null;
}

export interface StockDeskUsdPlan {
  code: string;
  nombre: string;
  modalidad: StockDeskModality;
  precio_usd: number;
  cupos_dispositivos: number;
  dias_licencia: number | null;
  activo: boolean;
}

export interface StockDeskCatalogResponse {
  ok: boolean;
  db: string;
  generated_at: string;
  fromFallback?: boolean;
  cupon: {
    codigo: string | null;
    valido: boolean;
    mensaje: string | null;
    evento_id: string | null;
  };
  evento_destacado: StockDeskDiscountEvent | null;
  eventos_activos: StockDeskDiscountEvent[];
  planes: StockDeskCatalogPlan[];
  planes_usd: StockDeskUsdPlan[];
}

export interface StockDeskGroupedPlan {
  id: StockDeskFamily;
  name: string;
  subtitle: string;
  badge: string | null;
  featured: boolean;
  usersPerTeam: number;
  extraDevices: number;
  totalDevices: number;
  usersLabel: string;
  devicesLabel: string;
  privateDbIncluded: boolean;
  benefits: string[];
  byModality: Record<StockDeskModality, StockDeskCatalogPlan>;
  monthly: StockDeskCatalogPlan;
  quarterly: StockDeskCatalogPlan;
  semiannual: StockDeskCatalogPlan;
  annual: StockDeskCatalogPlan;
  lifetime: StockDeskCatalogPlan;
}

interface PlanSpec {
  familia: StockDeskFamily;
  nombre: string;
  usuarios: number;
  cajasExtra: number;
  badge: string | null;
  destacado: boolean;
  subtitleBase: string;
  extraBenefit: string;
}

const FAMILY_SPECS: PlanSpec[] = [
  {
    familia: 'esencial',
    nombre: 'Esencial',
    usuarios: 2,
    cajasExtra: 1,
    badge: null,
    destacado: false,
    subtitleBase: 'Ideal para ordenar catálogo, ventas diarias y caja con configuración propia de BD privada aparte.',
    extraBenefit: 'Inventario, ventas diarias y kardex',
  },
  {
    familia: 'profesional',
    nombre: 'Profesional',
    usuarios: 10,
    cajasExtra: 5,
    badge: 'Más popular',
    destacado: true,
    subtitleBase: 'Para equipos con varios cajeros, control en vivo y configuración propia de BD privada aparte.',
    extraBenefit: 'Sincronización automática y reportes avanzados',
  },
  {
    familia: 'negocio',
    nombre: 'Negocio',
    usuarios: 50,
    cajasExtra: 10,
    badge: null,
    destacado: false,
    subtitleBase: 'Operación multi-sucursal, almacenes y configuración propia de BD privada aparte.',
    extraBenefit: 'Multi-sucursal, almacenes y respaldo nube',
  },
];

function makeFallbackRows(): StockDeskCatalogPlan[] {
  const rows: StockDeskCatalogPlan[] = [];
  const monthlyCup: Record<StockDeskFamily, { price: number; prev: number }> = {
    esencial: { price: 3750, prev: 7500 },
    profesional: { price: 4500, prev: 9000 },
    negocio: { price: 5500, prev: 11000 },
  };
  const lifetimeUsd: Record<StockDeskFamily, number> = {
    esencial: 105,
    profesional: 145,
    negocio: 185,
  };

  let orden = 1;
  const cycleDefs: Array<{
    mod: StockDeskModality;
    short: string;
    mult: number;
    pct: number;
  }> = [
    { mod: 'mensual', short: 'm', mult: 1, pct: 50 },
    { mod: 'trimestral', short: 't', mult: 3, pct: 10 },
    { mod: 'semestral', short: 's', mult: 6, pct: 15 },
    { mod: 'anual', short: 'a', mult: 12, pct: 20 },
  ];

  for (const cy of cycleDefs) {
    for (const sp of FAMILY_SPECS) {
      const m = monthlyCup[sp.familia];
      const prevCup = cy.mod === 'mensual' ? m.prev : m.price * cy.mult;
      const finalCup = cy.mod === 'mensual' ? m.price : Math.round((prevCup * (100 - cy.pct)) / 100);
      rows.push({
        code: `${sp.familia}-${cy.short}-cup-1`,
        version: '2026-10-21-cup-1',
        familia: sp.familia,
        nombre: sp.nombre,
        modalidad: cy.mod,
        moneda: 'CUP',
        moneda_base: 'CUP',
        precio_usd: null,
        precio_usd_final: null,
        precio_anterior_cup: prevCup,
        descuento_base_pct: cy.pct,
        incluye_bd_privada: true,
        precio_base_cup: finalCup,
        precio_final_cup: finalCup,
        ahorro_cup: 0,
        descuento_pct: 0,
        usuarios_por_equipo: sp.usuarios,
        dispositivos_por_licencia: sp.cajasExtra,
        actualizaciones_vitalicias_incluidas: true,
        estado: 'en_preparacion',
        subtitulo: sp.subtitleBase,
        badge: sp.badge,
        destacado: sp.destacado,
        beneficios: [
          PRIVATE_DB_LABEL,
          `1 Máquina Madre + ${sp.cajasExtra} ${sp.cajasExtra === 1 ? 'Caja conectada' : 'Cajas conectadas'}`,
          `Hasta ${sp.usuarios} usuarios por equipo`,
          sp.extraBenefit,
        ],
        orden: orden++,
        evento_aplicado: null,
      });
    }
  }

  for (const sp of FAMILY_SPECS) {
    const usd = lifetimeUsd[sp.familia];
    const cupAt950 = Math.round(usd * DEFAULT_STOCKDESK_USD_CUP);
    rows.push({
      code: `${sp.familia}-v-cup-1`,
      version: '2026-10-21-cup-1',
      familia: sp.familia,
      nombre: sp.nombre,
      modalidad: 'vitalicia',
      moneda: 'CUP',
      moneda_base: 'USD',
      precio_usd: usd,
      precio_usd_final: usd,
      precio_anterior_cup: null,
      descuento_base_pct: 0,
      incluye_bd_privada: true,
      precio_base_cup: cupAt950,
      precio_final_cup: cupAt950,
      ahorro_cup: 0,
      descuento_pct: 0,
      usuarios_por_equipo: sp.usuarios,
      dispositivos_por_licencia: sp.cajasExtra,
      actualizaciones_vitalicias_incluidas: true,
      estado: 'en_preparacion',
      subtitulo: `Pago único con ${PRIVATE_DB_LABEL.toLowerCase()}.`,
      badge: sp.badge,
      destacado: sp.destacado,
      beneficios: [
        PRIVATE_DB_LABEL,
        `1 Máquina Madre + ${sp.cajasExtra} ${sp.cajasExtra === 1 ? 'Caja conectada' : 'Cajas conectadas'}`,
        `Hasta ${sp.usuarios} usuarios por equipo`,
        sp.extraBenefit,
      ],
      orden: orden++,
      evento_aplicado: null,
    });
  }

  return rows;
}

export const FALLBACK_CATALOG_PLANS: StockDeskCatalogPlan[] = makeFallbackRows();

export function fallbackCatalogResponse(): StockDeskCatalogResponse {
  return {
    ok: true,
    db: STOCKDESK_DB_NAME,
    generated_at: new Date().toISOString(),
    fromFallback: true,
    cupon: { codigo: null, valido: false, mensaje: null, evento_id: null },
    evento_destacado: null,
    eventos_activos: [],
    planes: FALLBACK_CATALOG_PLANS,
    planes_usd: [],
  };
}

export function readCachedStockDeskCatalog(): StockDeskCatalogResponse | null {
  try {
    const raw = localStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; data?: StockDeskCatalogResponse };
    if (!parsed?.data?.planes?.length) return null;
    if (parsed.savedAt && Date.now() - parsed.savedAt > 6 * 3600_000) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export async function fetchStockDeskCatalog(couponCode?: string | null): Promise<StockDeskCatalogResponse> {
  const cleanCoupon = couponCode ? couponCode.trim().toUpperCase() : null;
  const res = await fetch(`${STOCKDESK_DB_URL}/rest/v1/rpc/catalogo_con_descuentos`, {
    method: 'POST',
    headers: {
      apikey: STOCKDESK_PUBLISHABLE_KEY,
      Authorization: `Bearer ${STOCKDESK_PUBLISHABLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_cupon: cleanCoupon }),
  });

  if (!res.ok) {
    throw new Error(`No se pudo cargar el catálogo de StockDesk (${res.status})`);
  }
  const data = (await res.json()) as StockDeskCatalogResponse;
  if (!data || !Array.isArray(data.planes) || data.planes.length === 0) {
    throw new Error('Catálogo de StockDesk vacío');
  }
  if (!cleanCoupon) {
    try {
      localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
    } catch {
      /* sin almacenamiento */
    }
  }
  return { ...data, fromFallback: false };
}

export function groupStockDeskPlans(planes: StockDeskCatalogPlan[]): StockDeskGroupedPlan[] {
  const order: StockDeskFamily[] = ['esencial', 'profesional', 'negocio'];
  const byFamily = new Map<StockDeskFamily, Partial<Record<StockDeskModality, StockDeskCatalogPlan>>>();

  for (const item of planes) {
    const fam = item.familia;
    const entry = byFamily.get(fam) ?? {};
    entry[item.modalidad] = item;
    byFamily.set(fam, entry);
  }

  return order.map((fam) => {
    const bag = byFamily.get(fam) ?? {};
    const fb = (mod: StockDeskModality) =>
      FALLBACK_CATALOG_PLANS.find((p) => p.familia === fam && p.modalidad === mod)!;

    const mensual = bag.mensual ?? fb('mensual');
    const trimestral = bag.trimestral ?? fb('trimestral');
    const semestral = bag.semestral ?? fb('semestral');
    const anual = bag.anual ?? fb('anual');
    const vitalicia = bag.vitalicia ?? fb('vitalicia');

    const primary = vitalicia ?? mensual;
    const extraDevices = Math.max(1, Number(primary.dispositivos_por_licencia || 1));
    const totalDevices = extraDevices + 1; // 1 Máquina Madre + cajas adicionales
    const users = Math.max(1, Number(primary.usuarios_por_equipo || 2));

    return {
      id: fam,
      name: primary.nombre || fb('mensual').nombre,
      subtitle: primary.subtitulo || fb('mensual').subtitulo,
      badge: primary.badge ?? mensual.badge ?? null,
      featured: Boolean(primary.destacado || mensual.destacado),
      usersPerTeam: users,
      extraDevices,
      totalDevices,
      usersLabel: `Hasta ${users} usuarios por equipo`,
      devicesLabel: `${totalDevices} equipos (1 Madre + ${extraDevices} ${extraDevices === 1 ? 'Caja' : 'Cajas'})`,
      privateDbIncluded: primary.incluye_bd_privada !== false,
      benefits:
        Array.isArray(primary.beneficios) && primary.beneficios.length > 0
          ? primary.beneficios
          : fb('mensual').beneficios,
      byModality: {
        mensual,
        trimestral,
        semestral,
        anual,
        vitalicia,
      },
      monthly: mensual,
      quarterly: trimestral,
      semiannual: semestral,
      annual: anual,
      lifetime: vitalicia,
    };
  });
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatUsdAmount(amount: number): string {
  const clean = Math.max(0, round2(Number(amount) || 0));
  if (Math.abs(clean - Math.round(clean)) < 0.005) {
    return `$${groupThousands(Math.round(clean))} USD`;
  }
  return `$${clean.toFixed(2)} USD`;
}

export function modalityMeta(mod: StockDeskModality) {
  return STOCKDESK_MODALITIES.find((m) => m.id === mod) ?? STOCKDESK_MODALITIES[4];
}

export interface ResolvedStockDeskPlanPrice {
  isUsdBase: boolean;
  usdRate: number;
  baseCup: number;
  finalCup: number;
  oldCup: number | null;
  baseUsd: number;
  finalUsd: number;
  oldUsd: number | null;
  savingsCup: number;
  savingsUsd: number;
  baseDiscountPct: number;
  promoDiscountPct: number;
  effectiveDiscountPct: number;
  monthlyEquivalentCup: number | null;
  monthlyEquivalentUsd: number | null;
}

/**
 * Resuelve precios finales y equivalencias en USD y CUP usando la tasa en vivo de Studio Lexair
 * (actualmente 950 CUP por 1 USD, editable en /admin).
 */
export function resolveStockDeskPlanPricing(
  plan: StockDeskCatalogPlan,
  usdRate: number,
): ResolvedStockDeskPlanPrice {
  const safeRate = Number.isFinite(usdRate) && usdRate > 0 ? usdRate : DEFAULT_STOCKDESK_USD_CUP;
  const meta = modalityMeta(plan.modalidad);
  const isUsdBase = plan.moneda_base === 'USD' || (plan.modalidad === 'vitalicia' && typeof plan.precio_usd === 'number');

  if (isUsdBase) {
    const baseUsd =
      typeof plan.precio_usd === 'number' && plan.precio_usd > 0
        ? round2(plan.precio_usd)
        : round2(plan.precio_base_cup / safeRate);
    const promoPct = Math.max(0, Number(plan.descuento_pct || 0));
    const finalUsd =
      typeof plan.precio_usd_final === 'number' && plan.precio_usd_final >= 0
        ? round2(plan.precio_usd_final)
        : promoPct > 0
          ? round2((baseUsd * (100 - promoPct)) / 100)
          : baseUsd;
    const baseCup = Math.round(baseUsd * safeRate);
    const finalCup = Math.round(finalUsd * safeRate);
    const hasPromo = finalUsd < baseUsd;

    return {
      isUsdBase: true,
      usdRate: safeRate,
      baseCup,
      finalCup,
      oldCup: hasPromo ? baseCup : null,
      baseUsd,
      finalUsd,
      oldUsd: hasPromo ? baseUsd : null,
      savingsCup: Math.max(0, baseCup - finalCup),
      savingsUsd: Math.max(0, round2(baseUsd - finalUsd)),
      baseDiscountPct: Math.max(0, Number(plan.descuento_base_pct || 0)),
      promoDiscountPct: promoPct,
      effectiveDiscountPct: hasPromo ? promoPct : 0,
      monthlyEquivalentCup: null,
      monthlyEquivalentUsd: null,
    };
  }

  const baseCup = Math.round(Number(plan.precio_base_cup || 0));
  const finalCup = Math.round(Number(plan.precio_final_cup || baseCup));
  const listPrevCup =
    typeof plan.precio_anterior_cup === 'number' && plan.precio_anterior_cup > finalCup
      ? Math.round(plan.precio_anterior_cup)
      : null;
  const oldCup = plan.ahorro_cup > 0 ? (listPrevCup ?? baseCup) : listPrevCup;

  const baseUsd = round2(baseCup / safeRate);
  const finalUsd = round2(finalCup / safeRate);
  const oldUsd = oldCup !== null ? round2(oldCup / safeRate) : null;

  const savingsCup = oldCup !== null ? Math.max(0, oldCup - finalCup) : Math.max(0, Math.round(plan.ahorro_cup || 0));
  const savingsUsd = oldUsd !== null ? Math.max(0, round2(oldUsd - finalUsd)) : 0;

  const baseDiscountPct = Math.max(0, Number(plan.descuento_base_pct || 0));
  const promoDiscountPct = Math.max(0, Number(plan.descuento_pct || 0));
  const effectiveDiscountPct =
    oldCup !== null && oldCup > finalCup
      ? Math.max(1, Math.round(((oldCup - finalCup) * 100) / oldCup))
      : promoDiscountPct || baseDiscountPct;

  const months = meta.months && meta.months > 1 ? meta.months : null;

  return {
    isUsdBase: false,
    usdRate: safeRate,
    baseCup,
    finalCup,
    oldCup,
    baseUsd,
    finalUsd,
    oldUsd,
    savingsCup,
    savingsUsd,
    baseDiscountPct,
    promoDiscountPct,
    effectiveDiscountPct,
    monthlyEquivalentCup: months ? Math.round(finalCup / months) : null,
    monthlyEquivalentUsd: months ? round2(finalUsd / months) : null,
  };
}

export function formatPlanOptionLabel(
  plan: StockDeskCatalogPlan,
  currency: StockDeskBillingCurrency = 'USD',
  usdRate = DEFAULT_STOCKDESK_USD_CUP,
): string {
  const meta = modalityMeta(plan.modalidad);
  const resolved = resolveStockDeskPlanPricing(plan, usdRate);
  const mainPrice =
    currency === 'USD'
      ? `${formatUsdAmount(resolved.finalUsd)}${meta.cycleSuffix}`
      : `${formatCup(resolved.finalCup)}${meta.cycleSuffix}`;
  const altPrice =
    currency === 'USD'
      ? formatCup(resolved.finalCup)
      : formatUsdAmount(resolved.finalUsd);
  return `${plan.nombre} · ${meta.label} (${mainPrice} · ${altPrice})`;
}

export function formatPlanCupOption(plan: StockDeskCatalogPlan, usdRate = DEFAULT_STOCKDESK_USD_CUP): string {
  return formatPlanOptionLabel(plan, 'CUP', usdRate);
}

export interface SubmitStockDeskOrderInput {
  plan_code: string;
  nombre: string;
  negocio?: string;
  contacto: string;
  metodo_pago?: 'transfermovil' | 'enzona' | 'usdt' | 'otro';
  cupon?: string | null;
  tasa_usd_cup?: number;
  referencia?: string;
}

export async function submitStockDeskOrder(
  input: SubmitStockDeskOrderInput,
): Promise<{
  ok: boolean;
  pedido_id: string;
  folio: string;
  plan_code: string;
  monto_cup: number;
  monto_usd?: number;
  descuento_cup: number;
}> {
  const res = await fetch(`${STOCKDESK_DB_URL}/rest/v1/rpc/crear_pedido_con_descuento`, {
    method: 'POST',
    headers: {
      apikey: STOCKDESK_PUBLISHABLE_KEY,
      Authorization: `Bearer ${STOCKDESK_PUBLISHABLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p: input }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((body && body.message) || 'No se pudo registrar el pedido en StockDesk.');
  }
  return body as {
    ok: boolean;
    pedido_id: string;
    folio: string;
    plan_code: string;
    monto_cup: number;
    monto_usd?: number;
    descuento_cup: number;
  };
}

export function formatDiscountCountdown(endsAt: string | null | undefined, nowMs = Date.now()): string | null {
  if (!endsAt) return null;
  const endMs = new Date(endsAt).getTime();
  if (!Number.isFinite(endMs) || endMs <= nowMs) return null;
  const diff = Math.floor((endMs - nowMs) / 1000);
  const d = Math.floor(diff / 86400);
  const h = Math.floor((diff % 86400) / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return d > 0 ? `${d}d ${pad(h)}h ${pad(m)}m ${pad(s)}s` : `${pad(h)}h ${pad(m)}m ${pad(s)}s`;
}
