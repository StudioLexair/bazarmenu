// Prospectos (tabla web_leads) con cola offline.
// - Si la red falla o tarda más de 4 s, el prospecto se guarda en localStorage («pending_leads»).
// - La cola se vacía sola al volver la conexión (evento «online»), al volver a la pestaña y al iniciar la app.
// - Cada prospecto lleva un UUID generado en el navegador: si un reintento llega dos veces, la base lo ignora.
// - La web abre WhatsApp en cualquier caso; el guardado nunca bloquea la venta.
import { getSupabase } from './supabase';
import { BRAND } from '../content';
import { looksAutomated, sanitizeText } from './guard';
import { readReferral, SLUG_RE } from './referral';
import { AMBASSADOR_CODE_RE, readAmbassadorRef, readVisitorId } from './ambassadors';

export type LeadSource = 'plan' | 'configurador' | 'repositorio' | 'contacto' | 'editor';

export interface LeadInput {
  source: LeadSource;
  name?: string;
  phone?: string;
  email?: string;
  business?: string;
  plan_code?: string;
  modules?: string[];
  message?: string;
  catalog_slug?: string | null;
  /** Proyecto de cliente que trajo la visita (sello viral). Si no se indica, se usa el guardado en el navegador. */
  referred_by_slug?: string | null;
  /** Embajador que trajo la visita (?ref=). Si no se indica, se usa el guardado en el navegador. */
  ambassador_code?: string | null;
  /** Identificador del navegador que entró por el enlace del embajador. Si no se indica, se usa el guardado. */
  visitor_id?: string | null;
  /** Campo trampa (debe llegar vacío) y momento en que se mostró el formulario. */
  hp?: string;
  startedAt?: number;
}

export interface LeadRow {
  id: string;
  source: LeadSource;
  name: string | null;
  phone: string | null;
  email: string | null;
  business: string | null;
  plan_code: string | null;
  modules: string[];
  message: string | null;
  catalog_slug?: string | null;
  referred_by_slug: string | null;
  ambassador_code: string | null;
  visitor_id: string | null;
  status: 'nuevo';
}

export type SubmitResult = 'saved' | 'queued' | 'rejected' | 'invalid';

export const PENDING_KEY = 'pending_leads';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_PENDING = 100;
export const LEAD_TIMEOUT_MS = 4000;
export const MAX_MESSAGE = 4000;

const LEAD_CHECK_CODE = /^(23|42)/; // violación de restricción o permiso: no se reintenta

// Validación mínima antes de enviar (la base también limita longitudes).
export function validateLead(input: LeadInput): string | null {
  const phone = (input.phone ?? '').trim();
  if (phone && !/^[+()\d\s-]{6,25}$/.test(phone)) return 'Revisa el número de WhatsApp.';
  const email = (input.email ?? '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return 'Revisa el correo electrónico.';
  if ((input.message ?? '').length > MAX_MESSAGE) return 'El mensaje es demasiado largo.';
  return null;
}

// Límites iguales a los CHECK existentes de web_leads (supabase_schema.sql).
function clean(value: string | undefined, max: number): string | null {
  const v = sanitizeText(value, max);
  return v ? v : null;
}

export function uuid(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function toRow(input: LeadInput): LeadRow {
  const catalogSlug = clean(input.catalog_slug ?? undefined, 50);
  return {
    id: uuid(),
    source: input.source,
    name: clean(input.name, 120),
    phone: clean(input.phone, 40),
    email: clean(input.email, 160),
    business: clean(input.business, 120),
    plan_code: clean(input.plan_code, 40),
    modules: (input.modules ?? []).map((m) => sanitizeText(m, 60)).filter(Boolean).slice(0, 20),
    message: clean(input.message, MAX_MESSAGE),
    ...(catalogSlug ? { catalog_slug: catalogSlug } : {}),
    referred_by_slug: input.referred_by_slug && SLUG_RE.test(input.referred_by_slug) ? input.referred_by_slug : null,
    ambassador_code: input.ambassador_code && AMBASSADOR_CODE_RE.test(input.ambassador_code) ? input.ambassador_code : null,
    visitor_id: input.visitor_id && UUID_RE.test(input.visitor_id) ? input.visitor_id : null,
    status: 'nuevo',
  };
}

// ---------- Cola local ----------

function isLeadRow(v: unknown): v is LeadRow {
  return typeof v === 'object' && v !== null && typeof (v as LeadRow).id === 'string' && typeof (v as LeadRow).source === 'string';
}

export function readQueue(): LeadRow[] {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(isLeadRow) : [];
  } catch {
    return [];
  }
}

function writeQueue(list: LeadRow[]): void {
  try {
    if (list.length === 0) localStorage.removeItem(PENDING_KEY);
    else localStorage.setItem(PENDING_KEY, JSON.stringify(list.slice(-MAX_PENDING)));
  } catch {
    /* almacenamiento no disponible: el prospecto se pierde solo de la cola local */
  }
}

function enqueue(row: LeadRow): void {
  writeQueue([...readQueue(), row]);
}

function removeFromQueue(id: string): void {
  writeQueue(readQueue().filter((r) => r.id !== id));
}

export function pendingCount(): number {
  return readQueue().length;
}

// ---------- Envío ----------

type InsertOutcome = 'ok' | 'retry' | 'permanent';

async function insertRow(row: LeadRow): Promise<InsertOutcome> {
  const sb = getSupabase();
  if (!sb) return 'permanent';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LEAD_TIMEOUT_MS);
  try {
    // Sin select: la alta pública no tiene permiso de lectura (RLS).
    const { error } = await sb.from('web_leads').insert(row).abortSignal(controller.signal);
    if (!error) return 'ok';
    if (error.code === '23505') return 'ok'; // ya guardado en un intento anterior
    // Origen no válido (proyecto o embajador ya no existen): se quita un origen cada vez
    // y se guarda el prospecto en lugar de perderlo.
    if (error.code === '23503' && (row.ambassador_code || row.referred_by_slug)) {
      return retryWithoutOrigin(sb, row, controller.signal);
    }
    if (error.code && LEAD_CHECK_CODE.test(error.code)) return 'permanent';
    return 'retry';
  } catch {
    return 'retry';
  } finally {
    clearTimeout(timer);
  }
}

// Quita primero el embajador y después el proyecto de origen, hasta que la base acepte el prospecto.
async function retryWithoutOrigin(sb: NonNullable<ReturnType<typeof getSupabase>>, row: LeadRow, signal: AbortSignal): Promise<InsertOutcome> {
  let candidate = row;
  const fields: Array<'ambassador_code' | 'referred_by_slug'> = [];
  if (row.ambassador_code) fields.push('ambassador_code');
  if (row.referred_by_slug) fields.push('referred_by_slug');
  for (const field of fields) {
    candidate = { ...candidate, [field]: null };
    const retry = await sb.from('web_leads').insert(candidate).abortSignal(signal);
    if (!retry.error || retry.error.code === '23505') return 'ok';
    if (retry.error.code !== '23503') {
      return retry.error.code && LEAD_CHECK_CODE.test(retry.error.code) ? 'permanent' : 'retry';
    }
  }
  return 'retry';
}

/** Guarda un prospecto o lo deja en la cola si no hay red. Nunca lanza. */
export async function submitLead(input: LeadInput): Promise<SubmitResult> {
  // Envío automático: no se guarda ni se reintenta. Para el usuario real, WhatsApp ya se abrió.
  if (looksAutomated({ honeypot: input.hp, startedAt: input.startedAt })) return 'rejected';
  if (validateLead(input)) return 'invalid';
  const row = toRow({
    ...input,
    referred_by_slug: input.referred_by_slug ?? readReferral(),
    ambassador_code: input.ambassador_code ?? readAmbassadorRef(),
    visitor_id: input.visitor_id ?? readVisitorId(),
  });
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueue(row);
    return 'queued';
  }
  const outcome = await insertRow(row);
  if (outcome === 'ok') return 'saved';
  if (outcome === 'permanent') return 'rejected';
  enqueue(row);
  return 'queued';
}

let flushing = false;

/** Envía los prospectos pendientes en orden. Se detiene al primer fallo de red. */
export async function flushPendingLeads(): Promise<number> {
  if (flushing) return 0;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const row of readQueue()) {
      const outcome = await insertRow(row);
      if (outcome === 'retry') break;
      removeFromQueue(row.id);
      if (outcome === 'ok') sent += 1;
    }
  } finally {
    flushing = false;
  }
  return sent;
}

let started = false;

/** Activa la sincronización automática (una sola vez por carga de la app). */
export function startLeadSync(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('online', () => void flushPendingLeads());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void flushPendingLeads();
  });
  void flushPendingLeads();
}

export const LEAD_CONTACT = BRAND.whatsappDisplay;
