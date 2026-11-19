// Programa de embajadores (T25). Lógica compartida: rangos, validación, enlace ?ref= y llamadas RPC.
// - Rango por clientes con pago real. La comisión de cada cliente la fija la base al aprobar su pago
//   (supabase/migration_embajadores.sql). Esta web solo muestra y valida.
// - Enlace https://studiolexair.ddns.net/?ref=CODIGO. Se valida con RPC y se guarda 30 días en localStorage
//   con una clave distinta del sello viral (lx_ref, ?from=). Gana el primer embajador válido.
// - Datos de cobro: titular, teléfono y número de tarjeta CUP cifrados en Vault. Después de guardarlos,
//   la web solo muestra los últimos 4 dígitos. El número completo lo copia el administrador al transferir.
// - Visitas: id del navegador (lx_vid), huella del IP con sal (la hace la base) y user agent.
import { getSupabase } from './supabase';
import { SITE_URL } from './viral';
import { writeCache } from './cache';

export const AMBASSADOR_CODE_RE = /^EMB-[A-HJ-NP-Z2-9]{6}$/;
export const AMB_REF_KEY = 'lx_amb';
export const AMB_REF_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const AMB_RPC_TIMEOUT_MS = 8000;
export const VISITOR_KEY = 'lx_vid';
export const TIER_CUP_MIN = 500;
export const TIER_CUP_MAX = 500000;
export const TIER_MIN_PAID_MAX = 1000;
export const AMBASSADOR_TIERS_EVENT = 'lexair:ambassador-tiers';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AmbassadorTierConfig {
  rank: number;
  name: string;
  minPaid: number;
  cup: number;
}

export type Tier = AmbassadorTierConfig;

/** Escala oficial (x2). El umbral es el número de clientes con pago real a partir del cual se alcanza el rango. */
export const AMBASSADOR_TIERS: readonly Tier[] = [
  { rank: 1, name: 'Inicial', minPaid: 0, cup: 6000 },
  { rank: 2, name: 'Bronce', minPaid: 3, cup: 7000 },
  { rank: 3, name: 'Plata', minPaid: 6, cup: 8000 },
  { rank: 4, name: 'Oro', minPaid: 10, cup: 9000 },
  { rank: 5, name: 'Máximo Élite', minPaid: 15, cup: 10000 },
] as const;

export function cloneDefaultTiers(): Tier[] {
  return AMBASSADOR_TIERS.map((t) => ({ ...t }));
}

function isCleanTierName(name: string): boolean {
  const s = name.trim();
  if (s.length < 2 || s.length > 40) return false;
  return !/<\s*\/?\s*(script|iframe|object|embed|svg|img|style|link|meta|base|form)/i.test(s)
    && !/javascript\s*:/i.test(s)
    && !/\son[a-z]+\s*=/i.test(s);
}

/** Valida exactamente 5 rangos ordenados (1..5), con minPaid estricto desde 0 y comisión positiva en CUP. */
export function isAmbassadorTierList(value: unknown): value is Tier[] {
  if (!Array.isArray(value) || value.length !== AMBASSADOR_TIERS.length) return false;
  let prevMin = -1;
  for (let i = 0; i < value.length; i += 1) {
    const raw = value[i] as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') return false;
    if (raw.rank !== i + 1) return false;
    if (typeof raw.name !== 'string' || !isCleanTierName(raw.name)) return false;
    const minPaid = raw.minPaid;
    if (typeof minPaid !== 'number' || !Number.isInteger(minPaid)) return false;
    if (i === 0 && minPaid !== 0) return false;
    if (minPaid <= prevMin || minPaid < 0 || minPaid > TIER_MIN_PAID_MAX) return false;
    const cup = raw.cup;
    if (typeof cup !== 'number' || !Number.isInteger(cup) || cup < TIER_CUP_MIN || cup > TIER_CUP_MAX) return false;
    prevMin = minPaid;
  }
  return true;
}

export function normalizeAmbassadorTiers(tiers: readonly Tier[]): Tier[] {
  return tiers.map((t, i) => ({
    rank: i + 1,
    name: String(t.name).trim(),
    minPaid: i === 0 ? 0 : Math.round(Number(t.minPaid)),
    cup: Math.round(Number(t.cup)),
  }));
}

export function tiersCupRange(tiers: readonly Tier[] = AMBASSADOR_TIERS): { min: number; max: number } {
  const active = isAmbassadorTierList(tiers) ? tiers : AMBASSADOR_TIERS;
  const cups = active.map((t) => t.cup);
  return { min: Math.min(...cups), max: Math.max(...cups) };
}

export interface TierInfo {
  rank: number;
  name: string;
  cup: number;
  paid: number;
  next: Tier | null;
  /** Avance hacia el siguiente rango (0-100). En el último rango es 100. */
  percent: number;
  /** Clientes pagados que faltan para el siguiente rango. */
  remaining: number;
}

function paidCount(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/** Rango, comisión y progreso para un número de clientes pagados. Igual que ambassador_tier() en SQL. */
export function tierFor(paid: number, tiers: readonly Tier[] = AMBASSADOR_TIERS): TierInfo {
  const list = isAmbassadorTierList(tiers) ? tiers : AMBASSADOR_TIERS;
  const n = paidCount(paid);
  let current: Tier = list[0];
  for (const t of list) if (n >= t.minPaid) current = t;
  const index = list.indexOf(current);
  const next = list[index + 1] ?? null;
  const percent = next ? Math.round(((n - current.minPaid) / (next.minPaid - current.minPaid)) * 100) : 100;
  return {
    rank: current.rank,
    name: current.name,
    cup: current.cup,
    paid: n,
    next,
    percent: Math.min(100, Math.max(0, percent)),
    remaining: next ? next.minPaid - n : 0,
  };
}

/** Comisión del cliente que se aprueba cuando el embajador ya tiene `paidBefore` clientes pagados. */
export function commissionForNextPayment(paidBefore: number, tiers: readonly Tier[] = AMBASSADOR_TIERS): number {
  return tierFor(paidBefore + 1, tiers).cup;
}

export const AMBASSADOR_STAGES = [
  { stage: 1, label: 'Visitó el enlace / prospecto' },
  { stage: 2, label: 'En contacto con Yolexis' },
  { stage: 3, label: 'Contrató (pendiente de pago)' },
  { stage: 4, label: 'Cliente pagó (comisión aprobada)' },
  { stage: 5, label: 'Comisión enviada por transferencia' },
] as const;

export const PAYOUT_METHODS = ['Tarjeta CUP', 'Transfermóvil'] as const;

export function stageLabel(stage: number): string {
  return AMBASSADOR_STAGES.find((s) => s.stage === stage)?.label ?? 'Sin estado';
}

// ---------- Enlace de referido ----------

/** Enlace público de un embajador. */
export function ambassadorLink(code: string): string {
  return `${SITE_URL}/?ref=${code}`;
}

/** Extrae y normaliza el parámetro ref. Devuelve null si no tiene el formato de código. */
export function parseAmbassadorRef(search: string): string | null {
  const sp = new URLSearchParams(search);
  const raw = sp.get('ref') ?? sp.get('emb') ?? '';
  const code = raw.trim().toUpperCase();
  return AMBASSADOR_CODE_RE.test(code) ? code : null;
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** Embajador vigente guardado en el navegador, o null si no hay o ya caducó. */
export function readAmbassadorRef(now: number = Date.now(), storage: Storage | undefined = safeStorage()): string | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(AMB_REF_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { code?: unknown; at?: unknown };
    if (typeof v.code !== 'string' || typeof v.at !== 'number') return null;
    if (!AMBASSADOR_CODE_RE.test(v.code)) return null;
    if (now - v.at > AMB_REF_TTL_MS) {
      storage.removeItem(AMB_REF_KEY);
      return null;
    }
    return v.code;
  } catch {
    return null;
  }
}

/** Guarda el embajador si no hay uno vigente (primer contacto). Devuelve true si lo guardó. */
export function storeAmbassadorRef(code: string, now: number = Date.now(), storage: Storage | undefined = safeStorage()): boolean {
  if (!storage || !AMBASSADOR_CODE_RE.test(code)) return false;
  if (readAmbassadorRef(now, storage)) return false;
  try {
    storage.setItem(AMB_REF_KEY, JSON.stringify({ code, at: now }));
    return true;
  } catch {
    return false;
  }
}

/** Registra una visita al enlace del embajador. Nunca lanza ni bloquea la web. */
export async function recordAmbassadorVisit(code: string, visitorId: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb || !AMBASSADOR_CODE_RE.test(code) || !UUID_RE.test(visitorId)) return false;
  try {
    const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent.slice(0, 200);
    const { data, error } = await withAmbTimeout(
      sb.rpc('record_ambassador_visit', { p_code: code, p_visitor: visitorId, p_user_agent: ua }),
    );
    return !error && data === true;
  } catch {
    return false;
  }
}

/**
 * Al entrar a la web con ?ref=: valida el código con la base, lo guarda (primer embajador gana)
 * y registra la visita si el enlace es el activo. Devuelve el embajador vigente. Nunca lanza.
 */
export async function captureAmbassadorRef(search: string, now: number = Date.now()): Promise<string | null> {
  const current = readAmbassadorRef(now);
  const code = parseAmbassadorRef(search);
  if (!code) return current;
  if (current) {
    if (current === code) await recordAmbassadorVisit(code, ensureVisitorId());
    return current;
  }
  if (await ambassadorExists(code)) {
    storeAmbassadorRef(code, Date.now());
    await recordAmbassadorVisit(code, ensureVisitorId());
    return code;
  }
  return null;
}

/** Comprueba que el código pertenece a un embajador activo. Nunca lanza. */
export async function ambassadorExists(code: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb || !AMBASSADOR_CODE_RE.test(code)) return false;
  try {
    const { data, error } = await withAmbTimeout(sb.rpc('ambassador_exists', { p_code: code }));
    return !error && data === true;
  } catch {
    return false;
  }
}

// ---------- Validación ----------

/** Deja solo los 4 últimos dígitos (si se pega un número completo, se queda con el final). */
/** Quita espacios y guiones de la tarjeta. */
export function normalizeCard(raw: string): string {
  return raw.replace(/[\s-]/g, '');
}

export function isValidCard(raw: string): boolean {
  return /^\d{16}$/.test(normalizeCard(raw));
}

/** Escribe la tarjeta en grupos de 4 mientras se escribe (solo dígitos, máximo 16). */
export function formatCardInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** Visitante del navegador. Solo se lee; se crea al entrar con un enlace de embajador. */
export function readVisitorId(storage: Storage | undefined = safeStorage()): string | null {
  try {
    const v = storage?.getItem(VISITOR_KEY) ?? null;
    return v && UUID_RE.test(v) ? v : null;
  } catch {
    return null;
  }
}

export function ensureVisitorId(storage: Storage | undefined = safeStorage()): string {
  const existing = readVisitorId(storage);
  if (existing) return existing;
  const fresh = newUuid();
  try {
    storage?.setItem(VISITOR_KEY, fresh);
  } catch {
    /* sin almacenamiento: la visita se cuenta, sin id estable */
  }
  return fresh;
}

function newUuid(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function isValidPhone(value: string): boolean {
  const v = value.trim();
  return /^[+()0-9 -]{6,25}$/.test(v) && v.replace(/\D/g, '').length >= 6;
}

export function isValidHolder(value: string): boolean {
  const v = value.trim();
  return v.length >= 3 && v.length <= 80 && /^[\p{L} .'-]+$/u.test(v);
}

/** Muestra solo los últimos dígitos del teléfono. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 4 ? `•••• ${digits.slice(-4)}` : '••••';
}

/** Muestra solo los 4 últimos dígitos de la tarjeta. */
export function maskLast4(last4: string): string {
  return `•••• •••• •••• ${last4}`;
}

export interface PayoutInput {
  phone: string;
  holder: string;
  /** Número de tarjeta CUP (16 dígitos; espacios opcionales). */
  card: string;
}

/** Mensaje para el primer error de los datos de cobro, o null si todo está bien. */
export function validatePayout(input: PayoutInput): string | null {
  if (!isValidPhone(input.phone)) return 'Revisa el número de teléfono (el que usas para Transfermóvil).';
  if (!isValidHolder(input.holder)) return 'El titular solo puede tener letras, espacios, puntos, guiones y apóstrofes.';
  if (!isValidCard(input.card)) return 'La tarjeta CUP tiene 16 dígitos. Revísala e inténtalo de nuevo.';
  return null;
}

export function validateRegistration(input: PayoutInput & { name: string }): string | null {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 120) return 'Escribe tu nombre completo.';
  return validatePayout(input);
}

/** Resumen de comisiones a partir de los referidos (solo cuentan los que tienen pago real). */
export interface AmbassadorSummary {
  paid: number;
  inProgress: number;
  approvedCup: number;
  transferredCup: number;
  pendingCup: number;
}

export function summarizeReferrals(rows: ReadonlyArray<Pick<Referral, 'stage' | 'paid_at' | 'commission_cup' | 'transfer_sent_at'>>): AmbassadorSummary {
  let paid = 0;
  let inProgress = 0;
  let approvedCup = 0;
  let transferredCup = 0;
  for (const r of rows) {
    if (r.paid_at) {
      paid += 1;
      approvedCup += r.commission_cup ?? 0;
      if (r.transfer_sent_at) transferredCup += r.commission_cup ?? 0;
    } else if (r.stage < 4) {
      inProgress += 1;
    }
  }
  return { paid, inProgress, approvedCup, transferredCup, pendingCup: approvedCup - transferredCup };
}

// ---------- Datos y acciones (RPC y consultas con RLS) ----------

export interface Referral {
  id: string;
  client_name: string;
  client_business: string | null;
  note: string | null;
  stage: number;
  paid_at: string | null;
  commission_cup: number | null;
  transfer_sent_at: string | null;
  created_at: string;
  ambassador_id?: string;
}

export interface MyAmbassador {
  code: string;
  full_name: string;
  status: string;
  phone: string;
  holder: string;
  /** Últimos 4 dígitos de la tarjeta. El número completo nunca llega al navegador del embajador. */
  last4: string;
  referrals: number;
  leads: number;
  visits: number;
  visitors: number;
}

export interface AmbassadorAdminRow {
  id: string;
  code: string;
  full_name: string;
  status: string;
  created_at: string;
}

export interface PayoutForAdmin {
  full_name: string;
  phone: string;
  holder: string;
  last4: string;
}

const AMB_ERRORS: Array<[string, string]> = [
  ['ya_registrado', 'Esta cuenta ya tiene un perfil de embajador.'],
  ['nombre_no_valido', 'Revisa tu nombre completo.'],
  ['telefono_no_valido', 'Revisa el número de teléfono.'],
  ['titular_no_valido', 'El titular solo puede tener letras, espacios, puntos, guiones y apóstrofes.'],
  ['tarjeta_no_valida', 'La tarjeta CUP tiene 16 dígitos. Revísala e inténtalo de nuevo.'],
  ['sin_pago_pendiente', 'La tarjeta solo se copia cuando hay una comisión aprobada pendiente de transferir.'],
  ['cliente_no_valido', 'Escribe el nombre del cliente (mínimo 2 letras).'],
  ['sesion_requerida', 'Inicia sesión para continuar.'],
  ['no_registrado', 'Primero completa tu registro como embajador.'],
  ['solo_admin', 'Esta acción es solo del administrador.'],
];

/** Traduce los errores de la base a un texto claro. */
export function ambassadorErrorMessage(message: string): string {
  const hit = AMB_ERRORS.find(([key]) => message.includes(key));
  return hit ? hit[1] : 'No pudimos completar la acción. Revisa tu conexión e inténtalo de nuevo.';
}

function withAmbTimeout<T>(promise: PromiseLike<T>, ms = AMB_RPC_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Tiempo de espera agotado')), ms);
    Promise.resolve(promise).then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

function client() {
  const sb = getSupabase();
  if (!sb) throw new Error('El programa de embajadores no está disponible en este momento.');
  return sb;
}

function fail(error: { message: string }): never {
  throw new Error(ambassadorErrorMessage(error.message));
}

export async function registerAmbassador(input: PayoutInput & { name: string }): Promise<{ code: string; full_name: string }> {
  const { data, error } = await withAmbTimeout(
    client().rpc('register_ambassador', {
      p_name: input.name.trim(),
      p_phone: input.phone.trim(),
      p_holder: input.holder.trim(),
      p_card: normalizeCard(input.card),
    }),
  );
  if (error) fail(error);
  const row = (data as Array<{ code: string; full_name: string }> | null)?.[0];
  if (!row) throw new Error('No pudimos completar el registro. Inténtalo de nuevo.');
  return row;
}

export async function loadMyAmbassador(): Promise<MyAmbassador | null> {
  const { data, error } = await withAmbTimeout(client().rpc('my_ambassador'));
  if (error) fail(error);
  return ((data as MyAmbassador[] | null) ?? [])[0] ?? null;
}

export async function updatePayout(input: PayoutInput): Promise<void> {
  const { error } = await withAmbTimeout(
    client().rpc('update_ambassador_payout', {
      p_phone: input.phone.trim(),
      p_holder: input.holder.trim(),
      p_card: normalizeCard(input.card),
    }),
  );
  if (error) fail(error);
}

export async function addReferral(input: { client: string; business: string; note: string }): Promise<void> {
  const { error } = await withAmbTimeout(
    client().rpc('add_referral', { p_client: input.client.trim(), p_business: input.business.trim(), p_note: input.note.trim() }),
  );
  if (error) fail(error);
}

export async function listMyReferrals(): Promise<Referral[]> {
  const { data, error } = await withAmbTimeout(
    client()
      .from('web_referrals')
      .select('id, client_name, client_business, note, stage, paid_at, commission_cup, transfer_sent_at, created_at')
      .order('created_at', { ascending: false })
      .limit(200),
  );
  if (error) fail(error);
  return (data ?? []) as Referral[];
}

// ----- Administrador -----

export async function listAmbassadorsAdmin(): Promise<AmbassadorAdminRow[]> {
  const { data, error } = await withAmbTimeout(
    client().from('web_ambassadors').select('id, code, full_name, status, created_at').order('created_at', { ascending: false }).limit(500),
  );
  if (error) fail(error);
  return (data ?? []) as AmbassadorAdminRow[];
}

export async function listReferralsAdmin(): Promise<Array<Referral & { ambassador_id: string }>> {
  const { data, error } = await withAmbTimeout(
    client()
      .from('web_referrals')
      .select('id, ambassador_id, client_name, client_business, note, stage, paid_at, commission_cup, transfer_sent_at, created_at')
      .order('created_at', { ascending: false })
      .limit(1000),
  );
  if (error) fail(error);
  return (data ?? []) as Array<Referral & { ambassador_id: string }>;
}

export async function setReferralStage(id: string, stage: number): Promise<void> {
  if (!Number.isInteger(stage) || stage < 1 || stage > 5) throw new Error('Etapa no válida.');
  const { error } = await withAmbTimeout(client().from('web_referrals').update({ stage }).eq('id', id));
  if (error) fail(error);
}

export async function setAmbassadorStatus(id: string, status: 'activo' | 'pausado'): Promise<void> {
  const { error } = await withAmbTimeout(client().from('web_ambassadors').update({ status }).eq('id', id));
  if (error) fail(error);
}

export async function deleteAmbassadorAdmin(
  ambassadorId: string,
  deleteAccount = false,
): Promise<{ ok: boolean; code: string; account_deleted: boolean }> {
  const { data, error } = await withAmbTimeout(
    client().rpc('admin_delete_ambassador', {
      p_ambassador_id: ambassadorId,
      p_delete_account: deleteAccount,
    }),
  );
  if (error) fail(error);
  return (data ?? { ok: true, code: '', account_deleted: false }) as {
    ok: boolean;
    code: string;
    account_deleted: boolean;
  };
}

export async function saveAmbassadorTiers(tiers: readonly Tier[]): Promise<Tier[]> {
  const clean = normalizeAmbassadorTiers(tiers);
  if (!isAmbassadorTierList(clean)) {
    throw new Error(`Revisa los 5 rangos: nombres de 2 a 40 letras, mínimos ascendentes desde 0 y comisiones entre ${TIER_CUP_MIN} y ${TIER_CUP_MAX} CUP.`);
  }
  const { error } = await withAmbTimeout(
    client().from('web_site_settings').upsert({ key: 'ambassador_tiers', value: clean }, { onConflict: 'key' }),
  );
  if (error) fail(error);
  writeCache('web_ambassador_tiers', clean);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AMBASSADOR_TIERS_EVENT, { detail: clean }));
  }
  return clean;
}

/**
 * Devuelve el número completo de la tarjeta para transferir. Solo el administrador, solo con una comisión
 * aprobada pendiente, y queda registrado en la base. No se guarda en el estado de la pantalla.
 */
export async function copyCardForTransfer(ambassadorId: string): Promise<string> {
  const { data, error } = await withAmbTimeout(client().rpc('admin_card_number_for_transfer', { p_ambassador: ambassadorId }));
  if (error) fail(error);
  const card = typeof data === 'string' ? data : '';
  if (!/^\d{16}$/.test(card)) throw new Error('No pudimos obtener la tarjeta. Inténtalo de nuevo.');
  return card;
}

export async function loadPayoutForAdmin(ambassadorId: string): Promise<PayoutForAdmin | null> {
  const { data, error } = await withAmbTimeout(client().rpc('ambassador_payout_for_admin', { p_ambassador: ambassadorId }));
  if (error) fail(error);
  return ((data as PayoutForAdmin[] | null) ?? [])[0] ?? null;
}

export function ambassadorShareCardLink(code: string): string {
  return `${SITE_URL}/r/${encodeURIComponent(code)}`;
}

export interface AmbassadorPitchTemplate {
  id: string;
  label: string;
  build: (link: string) => string;
}

export const AMBASSADOR_PITCH_TEMPLATES: readonly AmbassadorPitchTemplate[] = [
  {
    id: 'tienda',
    label: 'Para dueño de tienda / negocio',
    build: (link) => `Hola, si quieres dejar de pasar fotos una por una y recibir pedidos ordenados por WhatsApp con catálogo propio, mira estos ejemplos de Studio Lexair. Te dejo mi enlace directo: ${link}`,
  },
  {
    id: 'grupo',
    label: 'Para grupo de emprendedores',
    build: (link) => `Para negocios que quieran web profesional, catálogo interactivo o bots 24/7 en Cuba: en Studio Lexair puedes probar demos en vivo y ver los planes en CUP claros antes de contratar: ${link}`,
  },
  {
    id: 'estado',
    label: 'Para estado de WhatsApp / Instagram',
    build: (link) => `Haz crecer tu negocio con una web rápida y catálogo con pedidos directos a tu WhatsApp. Entra y pruébalo en vivo aquí: ${link}`,
  },
] as const;

export interface TopAmbassadorEntry {
  rank_pos: number;
  initials: string;
  code_hint: string;
  paid_count: number;
}

export async function loadTopAmbassadorsMonth(): Promise<TopAmbassadorEntry[]> {
  const sb = getSupabase();
  if (!sb) return [];
  try {
    const { data, error } = await withAmbTimeout(sb.rpc('top_ambassadors_month'));
    if (error || !Array.isArray(data)) return [];
    return data as TopAmbassadorEntry[];
  } catch {
    return [];
  }
}

