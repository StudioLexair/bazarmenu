// Prospectos (tabla web_leads) con cola offline.
// - Si la red falla o tarda más de 4 s, el prospecto se guarda en localStorage («pending_leads»).
// - La cola se vacía sola al volver la conexión (evento «online»), al volver a la pestaña y al iniciar la app.
// - Cada prospecto lleva un UUID generado en el navegador: si un reintento llega dos veces, la base lo ignora.
// - La web abre WhatsApp en cualquier caso; el guardado nunca bloquea la venta.
import { getSupabase } from './supabase';
import { BRAND } from '../content';

export type LeadSource = 'plan' | 'configurador' | 'repositorio' | 'contacto' | 'formulario';

export interface LeadInput {
  source: LeadSource;
  name?: string;
  phone?: string;
  email?: string;
  business?: string;
  plan_code?: string;
  modules?: string[];
  message?: string;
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
  status: 'nuevo';
}

export type SubmitResult = 'saved' | 'queued' | 'rejected' | 'invalid';

export const PENDING_KEY = 'pending_leads';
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

function clean(value: string | undefined): string | null {
  const v = (value ?? '').trim();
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
  return {
    id: uuid(),
    source: input.source,
    name: clean(input.name),
    phone: clean(input.phone),
    email: clean(input.email),
    business: clean(input.business),
    plan_code: clean(input.plan_code),
    modules: input.modules ?? [],
    message: clean(input.message),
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
    if (error.code && LEAD_CHECK_CODE.test(error.code)) return 'permanent';
    return 'retry';
  } catch {
    return 'retry';
  } finally {
    clearTimeout(timer);
  }
}

/** Guarda un prospecto o lo deja en la cola si no hay red. Nunca lanza. */
export async function submitLead(input: LeadInput): Promise<SubmitResult> {
  if (validateLead(input)) return 'invalid';
  const row = toRow(input);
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
