// Cliente público aislado para el catálogo comercial, eventos de descuento y pedidos de StockDesk.
// Conecta EXCLUSIVAMENTE con la base de datos propia de StockDesk (bfuywgwaabzigghhonyq · stockdesk-licencias),
// sin mezclar tablas ni precios con Studio Lexair.
import { formatCup } from '../data/repo';

export const STOCKDESK_DB_REF = 'bfuywgwaabzigghhonyq';
export const STOCKDESK_DB_NAME = 'stockdesk-licencias';
export const STOCKDESK_DB_URL =
  import.meta.env.VITE_STOCKDESK_SUPABASE_URL || 'https://bfuywgwaabzigghhonyq.supabase.co';
export const STOCKDESK_PUBLISHABLE_KEY =
  import.meta.env.VITE_STOCKDESK_PUBLISHABLE_KEY || 'sb_publishable_mBF-ckPrNzV6q_cQIV9Ftg_RvLcnQw6';
export const STOCKDESK_POS_SYNC_URL = `${STOCKDESK_DB_URL}/functions/v1/stockdesk-pos-sync`;

const CATALOG_CACHE_KEY = 'stockdesk_catalog_cache_v1';

export type StockDeskFamily = 'esencial' | 'profesional' | 'negocio';
export type StockDeskModality = 'mensual' | 'vitalicia';
export type DiscountBannerTheme = 'naranja' | 'esmeralda' | 'dorado' | 'oscuro' | 'carmesi';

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
  benefits: string[];
  monthly: StockDeskCatalogPlan;
  lifetime: StockDeskCatalogPlan;
}

export const FALLBACK_CATALOG_PLANS: StockDeskCatalogPlan[] = [
  {
    code: 'esencial-m-cup-1',
    version: '2026-10-21-cup-1',
    familia: 'esencial',
    nombre: 'Esencial',
    modalidad: 'mensual',
    moneda: 'CUP',
    precio_base_cup: 7500,
    precio_final_cup: 7500,
    ahorro_cup: 0,
    descuento_pct: 0,
    usuarios_por_equipo: 2,
    dispositivos_por_licencia: 1,
    actualizaciones_vitalicias_incluidas: true,
    estado: 'en_preparacion',
    subtitulo: 'Ideal para ordenar catálogo, ventas diarias y caja.',
    badge: null,
    destacado: false,
    beneficios: ['1 Máquina Madre + 1 Caja conectada', 'Hasta 2 usuarios por equipo', 'Inventario, ventas diarias y kardex'],
    orden: 1,
    evento_aplicado: null,
  },
  {
    code: 'profesional-m-cup-1',
    version: '2026-10-21-cup-1',
    familia: 'profesional',
    nombre: 'Profesional',
    modalidad: 'mensual',
    moneda: 'CUP',
    precio_base_cup: 9000,
    precio_final_cup: 9000,
    ahorro_cup: 0,
    descuento_pct: 0,
    usuarios_por_equipo: 10,
    dispositivos_por_licencia: 5,
    actualizaciones_vitalicias_incluidas: true,
    estado: 'en_preparacion',
    subtitulo: 'Para equipos con varios cajeros y control en vivo.',
    badge: 'Más popular',
    destacado: true,
    beneficios: ['1 Máquina Madre + 5 Cajas conectadas', 'Hasta 10 usuarios por equipo', 'Sincronización automática y reportes avanzados'],
    orden: 2,
    evento_aplicado: null,
  },
  {
    code: 'negocio-m-cup-1',
    version: '2026-10-21-cup-1',
    familia: 'negocio',
    nombre: 'Negocio',
    modalidad: 'mensual',
    moneda: 'CUP',
    precio_base_cup: 11000,
    precio_final_cup: 11000,
    ahorro_cup: 0,
    descuento_pct: 0,
    usuarios_por_equipo: 50,
    dispositivos_por_licencia: 10,
    actualizaciones_vitalicias_incluidas: true,
    estado: 'en_preparacion',
    subtitulo: 'Operación multi-sucursal con alto volumen y almacenes.',
    badge: null,
    destacado: false,
    beneficios: ['1 Máquina Madre + 10 Cajas conectadas', 'Hasta 50 usuarios por equipo', 'Multi-sucursal, almacenes y respaldo nube'],
    orden: 3,
    evento_aplicado: null,
  },
  {
    code: 'esencial-v-cup-1',
    version: '2026-10-21-cup-1',
    familia: 'esencial',
    nombre: 'Esencial',
    modalidad: 'vitalicia',
    moneda: 'CUP',
    precio_base_cup: 12500,
    precio_final_cup: 12500,
    ahorro_cup: 0,
    descuento_pct: 0,
    usuarios_por_equipo: 2,
    dispositivos_por_licencia: 1,
    actualizaciones_vitalicias_incluidas: true,
    estado: 'en_preparacion',
    subtitulo: 'Ideal para ordenar catálogo, ventas diarias y caja.',
    badge: null,
    destacado: false,
    beneficios: ['1 Máquina Madre + 1 Caja conectada', 'Hasta 2 usuarios por equipo', 'Inventario, ventas diarias y kardex'],
    orden: 4,
    evento_aplicado: null,
  },
  {
    code: 'profesional-v-cup-1',
    version: '2026-10-21-cup-1',
    familia: 'profesional',
    nombre: 'Profesional',
    modalidad: 'vitalicia',
    moneda: 'CUP',
    precio_base_cup: 16000,
    precio_final_cup: 16000,
    ahorro_cup: 0,
    descuento_pct: 0,
    usuarios_por_equipo: 10,
    dispositivos_por_licencia: 5,
    actualizaciones_vitalicias_incluidas: true,
    estado: 'en_preparacion',
    subtitulo: 'Para equipos con varios cajeros y control en vivo.',
    badge: 'Más popular',
    destacado: true,
    beneficios: ['1 Máquina Madre + 5 Cajas conectadas', 'Hasta 10 usuarios por equipo', 'Sincronización automática y reportes avanzados'],
    orden: 5,
    evento_aplicado: null,
  },
  {
    code: 'negocio-v-cup-1',
    version: '2026-10-21-cup-1',
    familia: 'negocio',
    nombre: 'Negocio',
    modalidad: 'vitalicia',
    moneda: 'CUP',
    precio_base_cup: 20000,
    precio_final_cup: 20000,
    ahorro_cup: 0,
    descuento_pct: 0,
    usuarios_por_equipo: 50,
    dispositivos_por_licencia: 10,
    actualizaciones_vitalicias_incluidas: true,
    estado: 'en_preparacion',
    subtitulo: 'Operación multi-sucursal con alto volumen y almacenes.',
    badge: null,
    destacado: false,
    beneficios: ['1 Máquina Madre + 10 Cajas conectadas', 'Hasta 50 usuarios por equipo', 'Multi-sucursal, almacenes y respaldo nube'],
    orden: 6,
    evento_aplicado: null,
  },
];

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
  const byFamily = new Map<StockDeskFamily, { monthly?: StockDeskCatalogPlan; lifetime?: StockDeskCatalogPlan }>();

  for (const item of planes) {
    const fam = item.familia;
    const entry = byFamily.get(fam) ?? {};
    if (item.modalidad === 'mensual') entry.monthly = item;
    else entry.lifetime = item;
    byFamily.set(fam, entry);
  }

  return order
    .map((fam) => {
      const pair = byFamily.get(fam);
      const fallbackM = FALLBACK_CATALOG_PLANS.find((p) => p.familia === fam && p.modalidad === 'mensual')!;
      const fallbackV = FALLBACK_CATALOG_PLANS.find((p) => p.familia === fam && p.modalidad === 'vitalicia')!;
      const monthly = pair?.monthly ?? fallbackM;
      const lifetime = pair?.lifetime ?? fallbackV;
      const primary = lifetime ?? monthly;
      const extraDevices = Math.max(1, Number(primary.dispositivos_por_licencia || 1));
      const totalDevices = extraDevices + 1; // 1 Máquina Madre + cajas adicionales
      const users = Math.max(1, Number(primary.usuarios_por_equipo || 2));

      return {
        id: fam,
        name: primary.nombre || fallbackM.nombre,
        subtitle: primary.subtitulo || fallbackM.subtitulo,
        badge: primary.badge ?? monthly.badge ?? null,
        featured: Boolean(primary.destacado || monthly.destacado),
        usersPerTeam: users,
        extraDevices,
        totalDevices,
        usersLabel: `${users} usuarios por equipo`,
        devicesLabel: `${totalDevices} equipos (1 Madre + ${extraDevices} ${extraDevices === 1 ? 'Caja' : 'Cajas'})`,
        benefits:
          Array.isArray(primary.beneficios) && primary.beneficios.length > 0
            ? primary.beneficios
            : fallbackM.beneficios,
        monthly,
        lifetime,
      };
    });
}

export function formatPlanCupOption(plan: StockDeskCatalogPlan): string {
  const price = `${formatCup(plan.precio_final_cup)}${plan.modalidad === 'mensual' ? '/mes' : ''}`;
  const modLabel = plan.modalidad === 'mensual' ? 'Mensual' : 'Vitalicia';
  return `${plan.nombre} · ${modLabel} (${price})`;
}

export interface SubmitStockDeskOrderInput {
  plan_code: string;
  nombre: string;
  negocio?: string;
  contacto: string;
  metodo_pago?: 'transfermovil' | 'enzona' | 'usdt' | 'otro';
  cupon?: string | null;
  referencia?: string;
}

export async function submitStockDeskOrder(
  input: SubmitStockDeskOrderInput,
): Promise<{ ok: boolean; pedido_id: string; folio: string; plan_code: string; monto_cup: number; descuento_cup: number }> {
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
  return body as { ok: boolean; pedido_id: string; folio: string; plan_code: string; monto_cup: number; descuento_cup: number };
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
