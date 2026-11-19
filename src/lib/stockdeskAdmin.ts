// Cliente autenticado para administrar la app StockDesk desde /admin de Studio Lexair.
// Llama a la Edge Function `stockdesk-admin-bridge` con el JWT del administrador de Studio Lexair;
// toda lectura y escritura ocurre en la base separada `bfuywgwaabzigghhonyq` (stockdesk-licencias).
import { getSupabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase';
import type { DiscountBannerTheme, StockDeskFamily, StockDeskModality } from './stockdeskCatalog';

export interface StockDeskCatalogRowAdmin {
  code: string;
  version: string;
  familia: StockDeskFamily;
  nombre: string;
  modalidad: StockDeskModality;
  moneda: string;
  moneda_base?: 'CUP' | 'USD';
  precio_cup: number;
  precio_usd?: number | null;
  precio_anterior_cup?: number | null;
  descuento_base_pct?: number;
  incluye_bd_privada?: boolean;
  usuarios_por_equipo: number;
  dispositivos_por_licencia: number;
  actualizaciones_vitalicias_incluidas: boolean;
  estado: 'en_preparacion' | 'disponible';
  subtitulo: string;
  badge: string | null;
  destacado: boolean;
  beneficios: string[];
  orden: number;
  updated_at?: string;
}

export interface StockDeskUsdPlanAdmin {
  code: string;
  nombre: string;
  modalidad: StockDeskModality;
  precio_usd: number;
  cupos_dispositivos: number;
  dias_licencia: number | null;
  activo: boolean;
}

export interface StockDeskDiscountRowAdmin {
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
  codigo_cupon: string | null;
  starts_at: string | null;
  ends_at: string | null;
  activo: boolean;
  prioridad: number;
  mostrar_contador: boolean;
  limite_usos: number | null;
  usos_actuales: number;
  creado_en: string;
  actualizado_en: string;
}

export interface StockDeskOrderAdmin {
  id: string;
  plan_code: string;
  nombre: string;
  negocio: string | null;
  contacto: string;
  pais: string | null;
  metodo_pago: string;
  referencia: string | null;
  monto_usd: number | null;
  monto_cup: number | null;
  descuento_cup?: number | null;
  codigo_cupon?: string | null;
  origen?: string | null;
  estado: 'pendiente' | 'pagado' | 'cancelado' | 'reembolsado';
  licencia_id: string | null;
  creado_en: string;
}

export interface StockDeskLicenseAdmin {
  id: string;
  codigo: string;
  plan_code: string;
  estado: 'emitida' | 'activada' | 'revocada' | 'expirada';
  cupos: number;
  pagada: boolean;
  pedido_id: string | null;
  emitida_en: string;
  activada_en: string | null;
  notas: string | null;
}

export interface StockDeskNativeDeviceAdmin {
  id: string;
  licencia_id: string;
  rol: string;
  nombre: string;
  estado: 'pendiente' | 'aprobado' | 'rechazado' | 'revocado';
  creado_en: string;
  aprobado_en: string | null;
  ultimo_visto: string | null;
}

export interface StockDeskPosSnapshotSummary {
  user_id: string;
  business_name: string;
  app_version: string;
  last_actor_device: string | null;
  updated_at: string;
  counts: {
    products: number;
    sales: number;
    kardex: number;
    customers: number;
    suppliers: number;
  };
  bytesApprox: number;
}

export interface StockDeskPosDeviceAdmin {
  id: string;
  owner_user_id: string;
  device_name: string;
  platform: string;
  token_used: string | null;
  parent_device_id: string | null;
  rope_label: string | null;
  active: boolean;
  last_seen_at: string;
  created_at: string;
}

export interface StockDeskPosTokenAdmin {
  id: string;
  owner_user_id: string;
  machine_label: string;
  platform_hint: string;
  status: string;
  expires_at: string;
  activated_at: string | null;
  created_at: string;
}

export interface StockDeskEventAdmin {
  id: number;
  tipo: string;
  detalle: Record<string, unknown>;
  creado_en: string;
}

export interface StockDeskPosSyncLogAdmin {
  id: number;
  owner_user_id: string;
  actor_scope: string;
  device_name: string;
  action: string;
  detail: Record<string, unknown>;
  created_at: string;
}

export interface StockDeskAdminOverview {
  ok: boolean;
  isolated: boolean;
  generatedAt: string;
  database: {
    ref: string;
    host: string;
    name: string;
    studioLexairHost: string;
  };
  catalogo: StockDeskCatalogRowAdmin[];
  planesUsd: StockDeskUsdPlanAdmin[];
  descuentos: StockDeskDiscountRowAdmin[];
  pedidos: StockDeskOrderAdmin[];
  licencias: StockDeskLicenseAdmin[];
  dispositivos: StockDeskNativeDeviceAdmin[];
  eventos: StockDeskEventAdmin[];
  pos: {
    snapshots: StockDeskPosSnapshotSummary[];
    devices: StockDeskPosDeviceAdmin[];
    tokens: StockDeskPosTokenAdmin[];
    logs: StockDeskPosSyncLogAdmin[];
  };
}

async function callStockDeskBridge<T>(payload?: Record<string, unknown>, method: 'GET' | 'POST' = 'POST'): Promise<T> {
  const sb = getSupabase();
  if (!sb) throw new Error('Sesión de Studio Lexair no disponible.');
  const { data: sess } = await sb.auth.getSession();
  const token = sess.session?.access_token;
  if (!token) throw new Error('Inicia sesión como administrador para acceder a StockDesk.');

  const res = await fetch(`${SUPABASE_URL}/functions/v1/stockdesk-admin-bridge`, {
    method,
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
      ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(method === 'POST' ? { body: JSON.stringify(payload ?? { action: 'overview' }) } : {}),
  });

  const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok) {
    throw new Error(body?.error || `Error en puente StockDesk (${res.status})`);
  }
  return body as T;
}

export function fetchStockDeskAdminOverview(): Promise<StockDeskAdminOverview> {
  return callStockDeskBridge<StockDeskAdminOverview>(undefined, 'GET');
}

export function updateStockDeskCupPlan(
  plan: StockDeskCatalogRowAdmin,
): Promise<{ ok: boolean; overview: StockDeskAdminOverview }> {
  return callStockDeskBridge({
    action: 'update_cup_plan',
    ...plan,
  });
}

export function batchSetStockDeskCatalogState(
  estado: 'disponible' | 'en_preparacion',
): Promise<{ ok: boolean; overview: StockDeskAdminOverview }> {
  return callStockDeskBridge({ action: 'batch_catalog_state', estado });
}

export function updateStockDeskUsdPlan(
  plan: StockDeskUsdPlanAdmin,
): Promise<{ ok: boolean; overview: StockDeskAdminOverview }> {
  return callStockDeskBridge({ action: 'update_usd_plan', ...plan });
}

export function saveStockDeskDiscountEvent(
  event: Partial<StockDeskDiscountRowAdmin>,
): Promise<{ ok: boolean; evento: StockDeskDiscountRowAdmin; overview: StockDeskAdminOverview }> {
  return callStockDeskBridge({ action: 'save_discount_event', ...event });
}

export function toggleStockDeskDiscountEvent(
  id: string,
  activo: boolean,
): Promise<{ ok: boolean; overview: StockDeskAdminOverview }> {
  return callStockDeskBridge({ action: 'toggle_discount_event', id, activo });
}

export function deleteStockDeskDiscountEvent(
  id: string,
): Promise<{ ok: boolean; overview: StockDeskAdminOverview }> {
  return callStockDeskBridge({ action: 'delete_discount_event', id });
}

export function emitStockDeskLicense(params: {
  plan_code: string;
  pedido_id?: string | null;
  cupos?: number | null;
}): Promise<{ ok: boolean; codigo: string; overview: StockDeskAdminOverview }> {
  return callStockDeskBridge({ action: 'emit_license', ...params });
}

export function updateStockDeskOrderStatus(
  id: string,
  estado: StockDeskOrderAdmin['estado'],
): Promise<{ ok: boolean; overview: StockDeskAdminOverview }> {
  return callStockDeskBridge({ action: 'update_order_status', id, estado });
}

export function updateStockDeskLicenseStatus(
  id: string,
  estado: StockDeskLicenseAdmin['estado'],
): Promise<{ ok: boolean; overview: StockDeskAdminOverview }> {
  return callStockDeskBridge({ action: 'update_license_status', id, estado });
}

export function toggleStockDeskNativeDevice(
  id: string,
  estado: StockDeskNativeDeviceAdmin['estado'],
): Promise<{ ok: boolean; overview: StockDeskAdminOverview }> {
  return callStockDeskBridge({ action: 'toggle_native_device', id, estado });
}

export function inspectStockDeskPosSnapshot(
  user_id: string,
): Promise<{ ok: boolean; isolated: boolean; snapshot: { user_id: string; business_name: string; app_version: string; updated_at: string; data_json: Record<string, unknown> } }> {
  return callStockDeskBridge({ action: 'inspect_pos_snapshot', user_id });
}

export function importStockDeskAppPayload(params: {
  kind: 'pos_snapshot' | 'external_order';
  user_id?: string;
  business_name?: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; message: string; overview: StockDeskAdminOverview }> {
  return callStockDeskBridge({ action: 'import_app_payload', ...params });
}
