// Cola offline-first: las acciones que fallan por red se guardan en localStorage y se reenvían en orden
// al recuperar la conexión. Los prospectos siguen su propia cola (leads.ts) y se reconcilian aquí.
// Las cotizaciones se encolan porque el folio lo asigna la base al crearse; la web avisa cuando se registra.

import { flushPendingLeads, pendingCount as pendingLeadCount } from './leads';
import { createQuote, type QuoteForm } from './quotes';
import { readReferral } from './referral';

export const OPS_KEY = 'lx_offline_ops_v1';
const MAX_OPS = 30;
const MAX_ATTEMPTS = 8;
export const POLL_MS = 3_000;
const RETRY_MS = 20_000;

export type OpKind = 'quote';
export interface QuoteOpPayload { form: QuoteForm; referredBy: string | null }
export interface PendingOp { id: string; kind: OpKind; payload: QuoteOpPayload; queuedAt: number; attempts: number }
export type SyncStatus = 'online' | 'offline' | 'syncing' | 'pending' | 'synced';
export interface SyncSnapshot { status: SyncStatus; pending: number; message: string | null }

let lastMessage: string | null = null;
let flushing = false;

function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function isQuotePayload(p: unknown): p is QuoteOpPayload {
  if (!p || typeof p !== 'object') return false;
  const form = (p as QuoteOpPayload).form;
  return !!form && typeof form.name === 'string' && typeof form.phone === 'string' && typeof form.planCode === 'string';
}

export function readOps(): PendingOp[] {
  try {
    const raw = localStorage.getItem(OPS_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    return list.filter((o): o is PendingOp => !!o && typeof o.id === 'string' && o.kind === 'quote' && isQuotePayload(o.payload));
  } catch {
    return [];
  }
}

function writeOps(list: PendingOp[]): void {
  try {
    if (list.length === 0) localStorage.removeItem(OPS_KEY);
    else localStorage.setItem(OPS_KEY, JSON.stringify(list.slice(-MAX_OPS)));
  } catch {
    // Sin almacenamiento disponible (modo privado estricto): la acción se pierde y el usuario ya fue avisado.
  }
}

const listeners = new Set<() => void>();

export function subscribeSync(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function emit(): void {
  listeners.forEach((fn) => fn());
}

/** Estado derivado: sin red, sincronizando, pendiente o al día. Función pura para pruebas. */
export function computeStatus(online: boolean, syncing: boolean, pending: number): SyncStatus {
  if (!online) return 'offline';
  if (syncing) return 'syncing';
  if (pending > 0) return 'pending';
  return 'synced';
}

export function pendingTotal(): number {
  return readOps().length + pendingLeadCount();
}

export function syncSnapshot(): SyncSnapshot {
  const pending = pendingTotal();
  return { status: computeStatus(isOnline(), flushing, pending), pending, message: lastMessage };
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Guarda una cotización para enviarla al recuperar la conexión. */
export function enqueueQuote(form: QuoteForm, referredBy: string | null = readReferral()): PendingOp {
  const op: PendingOp = { id: newId(), kind: 'quote', payload: { form, referredBy }, queuedAt: Date.now(), attempts: 0 };
  writeOps([...readOps(), op]);
  lastMessage = null;
  emit();
  return op;
}

type RunResult = { outcome: 'done'; folio: string } | { outcome: 'retry' } | { outcome: 'drop'; reason: string };

const handlers: { [K in OpKind]: (p: QuoteOpPayload) => Promise<RunResult> } = {
  quote: async (p) => {
    const r = await createQuote(p.form, p.referredBy);
    if (r.ok) return { outcome: 'done', folio: r.quote.folio };
    if (r.reason === 'invalid') return { outcome: 'drop', reason: 'invalid' };
    return { outcome: 'retry' }; // network, limit o unavailable: se reintenta más tarde
  },
};

/** Envía las operaciones en orden. Se detiene al primer fallo de red para conservar el orden. */
export async function flushOps(): Promise<number> {
  if (flushing || !isOnline()) return 0;
  flushing = true;
  emit();
  let sent = 0;
  try {
    for (const op of readOps()) {
      const result = await handlers[op.kind](op.payload);
      if (result.outcome === 'retry') {
        const attempts = op.attempts + 1;
        if (attempts < MAX_ATTEMPTS) {
          writeOps(readOps().map((o) => (o.id === op.id ? { ...o, attempts } : o)));
          break;
        }
        writeOps(readOps().filter((o) => o.id !== op.id));
        lastMessage = 'Una cotización no pudo enviarse. Escríbenos por WhatsApp para revisarla.';
        continue;
      }
      writeOps(readOps().filter((o) => o.id !== op.id));
      if (result.outcome === 'done') {
        sent += 1;
        lastMessage = `Cotización ${result.folio} registrada.`;
      } else {
        lastMessage = 'Una cotización no pudo enviarse porque sus datos no son válidos. Escríbenos por WhatsApp.';
      }
    }
  } finally {
    flushing = false;
    emit();
  }
  return sent;
}

/** Reconciliación completa: prospectos primero, cotizaciones después. */
export async function flushAll(): Promise<number> {
  await flushPendingLeads();
  return flushOps();
}

let started = false;

/** Activa la sincronización automática (una vez por carga). */
export function startOfflineSync(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('online', () => { emit(); void flushAll().finally(emit); });
  window.addEventListener('offline', emit);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void flushAll().finally(emit);
  });
  window.setInterval(() => {
    if (pendingTotal() > 0 && isOnline()) void flushAll().finally(emit);
  }, RETRY_MS);
  void flushAll().finally(emit);
}

