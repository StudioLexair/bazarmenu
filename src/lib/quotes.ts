// Cotizaciones con folio (COT-AAAA-XXXXXX). Vigencia de 7 días con precio congelado.
// La base calcula montos y vigencia (create_quote, get_quote). Aquí solo validamos y mostramos.
import { getSupabase } from './supabase';
import { CYCLES, PAY_MODE_LABEL, type Cycle, type PayMode } from '../data/pricing';
import { BRAND, whatsappLink } from '../content';
import { NETWORK_TIMEOUT_MS, formatCup } from '../data/repo';

export const FOLIO_RE = /^COT-[0-9]{4}-[A-HJ-NP-Z2-9]{6}$/;
export const QUOTE_VALID_DAYS = 7;

export interface QuoteRecord {
  folio: string;
  plan_name: string;
  payment_mode: PayMode;
  cycle: Cycle | null;
  total_cup: number;
  first_payment_cup: number | null;
  periodic_cup: number | null;
  expires_at: string;
  expired?: boolean;
  created_at?: string;
}

export interface QuoteForm {
  name: string;
  phone: string;
  planCode: string;
  mode: PayMode;
  cycle: Cycle;
}

export type QuoteFormErrors = Partial<Record<'name' | 'phone' | 'planCode', string>>;

/** Pasa a mayúsculas, quita espacios y restituye los guiones: «cot 2026 abcdef» → «COT-2026-ABCDEF». */
export function normalizeFolio(value: string): string {
  const compact = value.replace(/\s+/g, '').toUpperCase();
  const m = compact.match(/^COT-?([0-9]{4})-?([A-Z0-9]{6})$/);
  return m ? `COT-${m[1]}-${m[2]}` : compact;
}

export function isValidFolio(value: string): boolean {
  return FOLIO_RE.test(normalizeFolio(value));
}

/** Errores de los datos del formulario (la base vuelve a validar). */
export function validateQuoteForm(f: QuoteForm): QuoteFormErrors {
  const errors: QuoteFormErrors = {};
  if (f.name.trim().length < 2 || f.name.trim().length > 120) errors.name = 'Indica tu nombre (entre 2 y 120 caracteres).';
  const phone = f.phone.trim();
  if (!/^[+()0-9 -]{6,25}$/.test(phone) || phone.replace(/\D/g, '').length < 6) {
    errors.phone = 'Indica tu número de WhatsApp (mínimo 6 dígitos).';
  }
  if (!f.planCode) errors.planCode = 'Elige un plan.';
  return errors;
}

/** Tiempo que queda hasta el vencimiento. */
export function quoteTimeLeft(expiresAt: string, now: number = Date.now()): { expired: boolean; days: number; hours: number } {
  const ms = new Date(expiresAt).getTime() - now;
  if (!Number.isFinite(ms) || ms <= 0) return { expired: true, days: 0, hours: 0 };
  const totalHours = Math.floor(ms / 3600000);
  return { expired: false, days: Math.floor(totalHours / 24), hours: totalHours % 24 };
}

export function formatQuoteDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Líneas de montos que se muestran y se dibujan en la imagen. */
export function quoteAmountLines(q: QuoteRecord): Array<{ label: string; value: string }> {
  const fmt = formatCup;
  if (q.payment_mode === 'unico') return [{ label: 'Pago único', value: fmt(q.total_cup) }];
  const cycle = CYCLES.find((c) => c.id === q.cycle);
  const lines = [{ label: 'Pago inicial', value: fmt(q.first_payment_cup ?? q.total_cup) }];
  if (q.periodic_cup) lines.push({ label: `Cuota ${cycle?.phrase ?? ''}`.trim(), value: fmt(q.periodic_cup) });
  return lines;
}

export function quoteWhatsappMessage(q: QuoteRecord): string {
  return `Hola, quiero confirmar la cotización ${q.folio} (${q.plan_name}). Vence el ${formatQuoteDate(q.expires_at)}.`;
}

export function quoteWhatsappLink(q: QuoteRecord): string {
  return whatsappLink(quoteWhatsappMessage(q));
}

export const QUOTE_BRAND_LINE = `${BRAND.name} · ${BRAND.whatsappDisplay}`;

type Row = Record<string, unknown>;

function toQuote(row: Row | undefined): QuoteRecord | null {
  if (!row || typeof row.folio !== 'string' || typeof row.expires_at !== 'string') return null;
  return {
    folio: row.folio,
    plan_name: String(row.plan_name ?? ''),
    payment_mode: row.payment_mode === 'cuotas' ? 'cuotas' : 'unico',
    cycle: (CYCLES.find((c) => c.id === row.cycle)?.id ?? null) as Cycle | null,
    total_cup: Number(row.total_cup ?? 0),
    first_payment_cup: row.first_payment_cup == null ? null : Number(row.first_payment_cup),
    periodic_cup: row.periodic_cup == null ? null : Number(row.periodic_cup),
    expires_at: row.expires_at,
    expired: row.expired === true,
    created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
  };
}

export type CreateResult =
  | { ok: true; quote: QuoteRecord }
  | { ok: false; reason: 'invalid' | 'limit' | 'network' | 'unavailable' };

/** Crea la cotización en la base. No se guarda en cola: el folio debe existir al momento. */
export async function createQuote(f: QuoteForm, referredBy: string | null): Promise<CreateResult> {
  const sb = getSupabase();
  if (!sb) return { ok: false, reason: 'unavailable' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
  try {
    const { data, error } = await sb
      .rpc('create_quote', {
        p_name: f.name.trim(),
        p_phone: f.phone.trim(),
        p_plan_code: f.planCode,
        p_mode: f.mode,
        p_cycle: f.mode === 'cuotas' ? f.cycle : null,
        p_referred_by: referredBy,
      })
      .abortSignal(controller.signal);
    if (error) {
      const msg = error.message ?? '';
      if (msg.includes('demasiadas_cotizaciones')) return { ok: false, reason: 'limit' };
      if (msg.includes('nombre_no_valido') || msg.includes('telefono_no_valido') || msg.includes('plan_no_valido') || msg.includes('ciclo_no_valido') || msg.includes('modalidad_no_valida')) {
        return { ok: false, reason: 'invalid' };
      }
      // Sin código de PostgREST: fallo de transporte (sin red o tiempo agotado). Se puede encolar.
      if (!(error as { code?: string }).code) return { ok: false, reason: 'network' };
      return { ok: false, reason: 'unavailable' };
    }
    const quote = toQuote(Array.isArray(data) ? (data[0] as Row | undefined) : (data as Row | undefined));
    return quote ? { ok: true, quote } : { ok: false, reason: 'unavailable' };
  } catch {
    return { ok: false, reason: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

export type LookupResult =
  | { ok: true; quote: QuoteRecord }
  | { ok: false; reason: 'notfound' | 'locked' | 'invalid' | 'network' | 'unavailable' };

/** Consulta por folio y los últimos 4 dígitos del teléfono. */
export async function lookupQuote(folio: string, last4: string): Promise<LookupResult> {
  const f = normalizeFolio(folio);
  if (!FOLIO_RE.test(f) || !/^[0-9]{4}$/.test(last4)) return { ok: false, reason: 'invalid' };
  const sb = getSupabase();
  if (!sb) return { ok: false, reason: 'unavailable' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
  try {
    const { data, error } = await sb.rpc('get_quote', { p_folio: f, p_last4: last4 }).abortSignal(controller.signal);
    if (error) {
      if ((error.message ?? '').includes('cotizacion_bloqueada')) return { ok: false, reason: 'locked' };
      return { ok: false, reason: 'unavailable' };
    }
    const quote = toQuote(Array.isArray(data) ? (data[0] as Row | undefined) : undefined);
    return quote ? { ok: true, quote } : { ok: false, reason: 'notfound' };
  } catch {
    return { ok: false, reason: 'network' };
  } finally {
    clearTimeout(timer);
  }
}

export const MODE_LABEL = PAY_MODE_LABEL;
