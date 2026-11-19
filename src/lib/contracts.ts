// Contratos digitales (herramienta 6). La validación real está en la base de datos (migration_herramientas2.sql);
// aquí solo se valida el formato para dar mensajes claros antes de enviar.
import { getSupabase } from './supabase';
import { WARRANTY } from '../content';

/** Anticipo por defecto: 50 % del total (pago único aprobado: 50 % al iniciar). */
export const ADVANCE_RATE = 0.5;
export const SIGNATURE_MAX = 300000;
export const SIGNATURE_RE = /^data:image\/png;base64,[A-Za-z0-9+/=]{200,}$/;
export const CONTRACT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Las condiciones de cancelación son las publicadas en /condiciones; el contrato no fija otra política. */
export const CANCELLATION_NOTE = 'Cancelación: se aplica lo publicado en las condiciones de Studio Lexair (apartado Cambios y cancelación).';
export const DEFAULT_TIMELINE = 'La fecha se escribe en el acuerdo al terminar la primera fase, cuando ya sabemos exactamente qué construir.';

export function defaultWarranty(): string {
  return `${WARRANTY.covers} ${WARRANTY.excludes} ${CANCELLATION_NOTE}`;
}

export function advanceFor(totalCup: number): number {
  return Math.round(totalCup * ADVANCE_RATE);
}

export function isValidSignature(value: string): boolean {
  return value.length <= SIGNATURE_MAX && SIGNATURE_RE.test(value);
}

export function isContractId(value: string): boolean {
  return CONTRACT_ID_RE.test(value);
}

export function contractLink(origin: string, id: string): string {
  return `${origin.replace(/\/$/, '')}/contrato/${id}`;
}

/** Huella corta del hash para mostrar en el sello (solo lectura). */
export function shortHash(hash: string | null): string {
  return hash ? hash.slice(0, 12).toUpperCase() : 'SIN FIRMA';
}

export const CONTRACT_ERRORS: Record<string, string> = {
  contrato_no_encontrado: 'Este contrato no existe o el enlace está incompleto.',
  ya_firmado: 'Este contrato ya está firmado.',
  contenido_cambiado: 'El contrato cambió después de abrirlo. Recarga la página y vuelve a firmar.',
  firma_invalida: 'La firma no es válida. Dibuja tu firma e inténtalo otra vez.',
  firma_grande: 'La firma es demasiado grande. Limpia el recuadro y firma de nuevo.',
  nombre_invalido: 'Escribe tu nombre completo (entre 2 y 80 caracteres).',
  no_autorizado: 'Tu sesión no tiene permiso para esta acción.',
};

export function contractError(error: unknown): string {
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? '');
  for (const [code, text] of Object.entries(CONTRACT_ERRORS)) {
    if (message.includes(code)) return text;
  }
  return 'No pudimos completar la operación. Revisa tu conexión e inténtalo de nuevo.';
}

export interface ContractPhase {
  name: string;
  days: number;
}

export interface ContractView {
  contractNumber: string;
  clientName: string;
  planName: string;
  totalCup: number;
  advanceCup: number;
  scope: string[];
  phases: ContractPhase[];
  timeline: string;
  warranty: string;
  contentHash: string;
  status: 'borrador' | 'firmado';
  signerName: string | null;
  signedAt: string | null;
  signatureHash: string | null;
}

type ContractRow = {
  out_contract_number: string;
  out_client_name: string;
  out_plan_name: string;
  out_total_cup: number;
  out_advance_cup: number;
  out_scope_items: unknown;
  out_phases: unknown;
  out_timeline_text: string;
  out_warranty_text: string;
  out_content_hash: string;
  out_status: 'borrador' | 'firmado';
  out_signer_name: string | null;
  out_signed_at: string | null;
  out_signature_hash: string | null;
};

function toPhases(value: unknown): ContractPhase[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((p) => {
    if (!p || typeof p !== 'object') return [];
    const name = String((p as { name?: unknown }).name ?? '');
    const days = Number((p as { days?: unknown }).days);
    return name && Number.isFinite(days) ? [{ name, days }] : [];
  });
}

function toView(row: ContractRow): ContractView {
  return {
    contractNumber: row.out_contract_number,
    clientName: row.out_client_name,
    planName: row.out_plan_name,
    totalCup: row.out_total_cup,
    advanceCup: row.out_advance_cup,
    scope: Array.isArray(row.out_scope_items) ? row.out_scope_items.map(String) : [],
    phases: toPhases(row.out_phases),
    timeline: row.out_timeline_text,
    warranty: row.out_warranty_text,
    contentHash: row.out_content_hash,
    status: row.out_status,
    signerName: row.out_signer_name,
    signedAt: row.out_signed_at,
    signatureHash: row.out_signature_hash,
  };
}

function client() {
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión con el servidor.');
  return sb;
}

/** null si el contrato no existe. */
export async function fetchContract(id: string): Promise<ContractView | null> {
  const { data, error } = await client().rpc('get_contract', { p_id: id });
  if (error) throw error;
  const row = (data as ContractRow[] | null)?.[0];
  return row ? toView(row) : null;
}

export interface SignInput {
  id: string;
  signer: string;
  signature: string;
  contentHash: string;
}

export async function signContract(input: SignInput): Promise<{ contractNumber: string; signedAt: string; signatureHash: string }> {
  const { data, error } = await client().rpc('sign_contract', {
    p_id: input.id,
    p_signer: input.signer,
    p_signature: input.signature,
    p_content_hash: input.contentHash,
  });
  if (error) throw error;
  const row = (data as { out_contract_number: string; out_signed_at: string; out_signature_hash: string }[] | null)?.[0];
  if (!row) throw new Error('contrato_no_encontrado');
  return { contractNumber: row.out_contract_number, signedAt: row.out_signed_at, signatureHash: row.out_signature_hash };
}

export interface NewContract {
  clientName: string;
  clientPhone: string;
  planName: string;
  totalCup: number;
  advanceCup: number;
  scope: string[];
  phases: ContractPhase[];
  timeline: string;
  warranty: string;
}

export interface DiscountTokenValidation {
  valid: boolean;
  reason?: string;
  message?: string;
  id?: string;
  code?: string;
  title?: string;
  platform?: 'studiolexair' | 'stockdesk' | 'all' | string;
  discount_type?: 'porcentaje' | 'monto_fijo';
  discount_value?: number;
  usage_mode?: 'single' | 'multi' | 'unlimited';
  max_uses?: number | null;
  uses_count?: number;
  expires_at?: string | null;
  applies_to_plans?: string[];
}

export async function validateDiscountToken(
  code: string,
  platform: 'studiolexair' | 'stockdesk' | 'all' | null = 'studiolexair',
  planCode: string | null = null,
): Promise<DiscountTokenValidation> {
  const { data, error } = await client().rpc('validate_discount_token', {
    p_code: code.trim().toUpperCase(),
    p_platform: platform,
    p_plan_code: planCode,
  });
  if (error) throw error;
  return (data ?? { valid: false, message: 'No pudimos validar el token.' }) as DiscountTokenValidation;
}

export async function redeemDiscountToken(code: string): Promise<void> {
  await client().rpc('redeem_discount_token', { p_code: code.trim().toUpperCase() });
}

export async function setContractMeta(input: {
  contractId: string;
  projectName?: string;
  planCode?: string;
  discountToken?: string;
  discountCup?: number;
  originalTotalCup?: number;
}): Promise<void> {
  const { error } = await client().rpc('admin_set_contract_meta', {
    p_contract_id: input.contractId,
    p_project_name: input.projectName ?? null,
    p_plan_code: input.planCode ?? null,
    p_discount_token: input.discountToken ?? null,
    p_discount_cup: input.discountCup ?? 0,
    p_original_total_cup: input.originalTotalCup ?? null,
  });
  if (error) throw error;
}

export async function createContract(input: NewContract): Promise<{ id: string; contractNumber: string }> {
  const { data, error } = await client().rpc('admin_create_contract', {
    p_client_name: input.clientName,
    p_client_phone: input.clientPhone,
    p_plan_name: input.planName,
    p_total_cup: input.totalCup,
    p_advance_cup: input.advanceCup,
    p_scope: input.scope,
    p_phases: input.phases,
    p_timeline: input.timeline,
    p_warranty: input.warranty,
  });
  if (error) throw error;
  const row = (data as { out_id: string; out_contract_number: string }[] | null)?.[0];
  if (!row) throw new Error('No se creó el contrato.');
  return { id: row.out_id, contractNumber: row.out_contract_number };
}

export interface ContractRowSummary {
  id: string;
  contract_number: string;
  client_name: string;
  plan_name: string;
  total_cup: number;
  status: 'borrador' | 'firmado';
  signed_at: string | null;
  created_at: string;
}

export async function listContracts(): Promise<ContractRowSummary[]> {
  const { data, error } = await client()
    .from('web_contracts')
    .select('id, contract_number, client_name, plan_name, total_cup, status, signed_at, created_at')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as ContractRowSummary[];
}

/** Una línea por punto del alcance. Las líneas vacías se ignoran. */
export function parseScope(text: string): string[] {
  return text.split('\n').map((l) => l.trim()).filter(Boolean);
}

/** Una línea por fase, con el formato «Nombre | días». Devuelve null si alguna línea no cumple el formato. */
export function parsePhases(text: string): ContractPhase[] | null {
  const out: ContractPhase[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const [name, days, ...rest] = line.split('|').map((p) => p.trim());
    if (!name || rest.length > 0 || !/^[0-9]{1,3}$/.test(days ?? '')) return null;
    out.push({ name, days: Number(days) });
  }
  return out;
}

/** Teléfono cubano de 8 dígitos o internacional (+ y 8 a 16 dígitos). Devuelve solo dígitos, o null. */
export function normalizePhone(value: string): string | null {
  const clean = value.replace(/[\s().-]/g, '');
  if (!/^\+?[0-9]{8,16}$/.test(clean)) return null;
  const digits = clean.replace(/^\+/, '');
  return digits.length === 8 ? `53${digits}` : digits;
}

/** Enlace de WhatsApp al cliente con el mensaje ya escrito. */
export function contractShareUrl(phoneDigits: string, message: string): string {
  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`;
}
