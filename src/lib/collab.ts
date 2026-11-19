// Capa de datos del portal de colaboradores, analíticas, tickets, propuestas y eventos.
// - Todo pasa por funciones RPC con permisos en la base (ver supabase/migration_colaboradores.sql).
// - Los eventos de analíticas se guardan en «pending_events» si no hay red y se envían al volver.
// - La clave publicable es pública por diseño; nunca se usa la clave secreta.
import type { Session } from '@supabase/supabase-js';
import { getSupabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase';
import { NETWORK_TIMEOUT_MS } from '../data/repo';

export type PhaseNumber = 1 | 2 | 3 | 4;
export type PaymentStatus = 'pendiente' | 'parcial' | 'pagado_total';
export type Device = 'mobile' | 'tablet' | 'desktop';
export type EventType = 'view' | 'whatsapp_click' | 'viewer_open';
export type RequestType = 'ajuste' | 'error' | 'upgrade_plan' | 'mantenimiento' | 'funcion_nueva';

export interface CollabProject {
  link_id: string;
  business_name: string;
  project: {
    slug: string;
    title: string;
    description: string;
    project_url: string;
    image_url: string | null;
    category: string;
    tags: string[];
    note: string | null;
    embeddable: boolean;
    featured: boolean;
    active: boolean;
  };
  plan: { code: string; name: string; price_cup: number | null };
  phase: PhaseNumber;
  phase_name: string;
  progress_percent: number;
  client_approved_phase?: number;
  client_approved_at?: string | null;
  stockdesk_enabled?: boolean;
  payment: { status: PaymentStatus; paid_cup: number; total_cup: number };
  maintenance_active: boolean;
  revisions: { used: number; total: number };
  deliverables: { unlocked: boolean; apk_download_url: string | null; notes: string };
  counters: { views: number; whatsapp_clicks: number };
  updated_at: string;
}

export interface DailyPoint { day: string; views: number; whatsapp: number; repo: number }

export interface AnalyticsData {
  views: number;
  whatsapp_clicks: number;
  repo_opens: number;
  devices: { mobile: number; tablet: number; desktop: number };
  daily: DailyPoint[];
}

export interface ClientRequest {
  id: string;
  request_type: RequestType;
  title: string;
  description: string;
  status: 'pendiente' | 'en_proceso' | 'completado';
  created_at: string;
}

export interface ProposalData {
  slug: string;
  business_name: string;
  business_category: string;
  custom_message: string;
  discount_badge: string | null;
  valid_until?: string | null;
  weekly_slots?: number | null;
  recommended_plan: { code: string; name: string; price_cup: number } | null;
  demo: { slug: string; title: string; description: string; project_url: string; image_url: string | null; embeddable: boolean } | null;
  views_count: number;
}

export interface ProjectStatus {
  found: boolean;
  business_name?: string;
  project_title?: string;
  phase?: PhaseNumber;
  phase_name?: string;
  progress_percent?: number;
  payment_status?: PaymentStatus;
}

export const INVITE_CODE_RE = /^LEX-[A-F0-9]{4}-[A-F0-9]{4}$/;
export const PENDING_EVENTS_KEY = 'pending_events';
export const MAX_PENDING_EVENTS = 50;
export const PENDING_CLAIM_KEY = 'pending_claim_code';

export const REQUEST_TYPES: { id: RequestType; label: string }[] = [
  { id: 'ajuste', label: 'Ajuste de contenido' },
  { id: 'error', label: 'Reportar un error' },
  { id: 'funcion_nueva', label: 'Función nueva' },
  { id: 'mantenimiento', label: 'Mantenimiento mensual' },
];

export const PHASE_NAMES = ['Análisis y definición', 'Desarrollo', 'Revisión y capacitación', 'Entrega y cierre'] as const;

export function normalizeInviteCode(value: string): string {
  return value.trim().toUpperCase();
}

export function isInviteCode(value: string): boolean {
  return INVITE_CODE_RE.test(normalizeInviteCode(value));
}

/** Dispositivo a partir del ancho de pantalla (móvil < 768, tableta < 1100, PC en el resto). */
export function deviceFor(width: number): Device {
  if (width < 768) return 'mobile';
  if (width < 1100) return 'tablet';
  return 'desktop';
}

export function currentDevice(): Device {
  return typeof window === 'undefined' ? 'desktop' : deviceFor(window.innerWidth);
}

/** Traduce los mensajes de Auth a un texto claro en español. */
export function authMessage(message: string): string {
  if (/Invalid login credentials/i.test(message)) return 'Correo o contraseña incorrectos.';
  if (/Email not confirmed/i.test(message)) return 'Confirma tu correo electrónico antes de iniciar sesión. Revisa tu bandeja o spam.';
  if (/already registered|User already registered/i.test(message)) return 'Ya existe una cuenta con ese correo. Inicia sesión.';
  if (/Password should be at least/i.test(message)) return 'La contraseña debe tener al menos 8 caracteres.';
  if (/rate limit|too many/i.test(message)) return 'Demasiados intentos. Espera unos minutos.';
  return message;
}

function client() {
  const sb = getSupabase();
  if (!sb) throw new Error('El portal no está disponible en este momento.');
  return sb;
}

export function withTimeout<T>(promise: PromiseLike<T>, ms = NETWORK_TIMEOUT_MS): Promise<T> {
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

// ---------- Cuenta ----------

export async function getSession(): Promise<Session | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session;
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await client().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(authMessage(error.message));
}

/** Crea la cuenta. Devuelve true si ya hay sesión (confirmación automática). */
export async function signUp(email: string, password: string, profile?: { fullName: string; phone: string }): Promise<boolean> {
  const emailRedirectTo = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : undefined;
  const options = {
    ...(profile ? { data: { full_name: profile.fullName.trim(), phone: profile.phone } } : {}),
    ...(emailRedirectTo ? { emailRedirectTo } : {}),
  };
  const { data, error } = await client().auth.signUp({ email: email.trim(), password, options });
  if (error) throw new Error(authMessage(error.message));
  return Boolean(data.session);
}

export async function signOut(): Promise<void> {
  await client().auth.signOut();
}

// ---------- Datos del cliente (RPC con permisos de base) ----------

export async function loadMyProjects(): Promise<CollabProject[]> {
  const { data, error } = await withTimeout(client().rpc('my_collaborator_projects'));
  if (error) throw new Error(error.message);
  return (data ?? []) as CollabProject[];
}

export async function claimCode(code: string): Promise<CollabProject> {
  const { data, error } = await withTimeout(client().rpc('claim_project_with_code', { p_invite_code: normalizeInviteCode(code) }));
  if (error) throw new Error(error.message);
  return data as CollabProject;
}

export async function approveCollabPhase(linkId: string, phase: PhaseNumber): Promise<CollabProject> {
  const { data, error } = await withTimeout(client().rpc('approve_collaborator_phase', { p_link_id: linkId, p_phase: phase }));
  if (error) throw new Error(error.message);
  return data as CollabProject;
}

export async function loadAnalytics(linkId: string, days = 14): Promise<AnalyticsData> {
  const { data, error } = await withTimeout(client().rpc('get_my_analytics', { p_link_id: linkId, p_days: days }));
  if (error) throw new Error(error.message);
  return data as AnalyticsData;
}

export async function submitRequest(linkId: string, type: RequestType, title: string, description: string): Promise<string> {
  const { data, error } = await withTimeout(
    client().rpc('submit_client_request', { p_link_id: linkId, p_type: type, p_title: title, p_description: description }),
  );
  if (error) throw new Error(error.message);
  return String(data);
}

export async function loadMyRequests(): Promise<ClientRequest[]> {
  const { data, error } = await withTimeout(
    client().from('web_client_requests').select('id, request_type, title, description, status, created_at').order('created_at', { ascending: false }).limit(20),
  );
  if (error) throw new Error(error.message);
  return (data ?? []) as ClientRequest[];
}

export async function checkStatus(code: string): Promise<ProjectStatus> {
  const { data, error } = await withTimeout(client().rpc('project_status_by_code', { p_invite_code: normalizeInviteCode(code) }));
  if (error) throw new Error(error.message);
  return data as ProjectStatus;
}

// ---------- Propuestas públicas ----------

export async function openProposal(slug: string): Promise<ProposalData | null> {
  const { data, error } = await withTimeout(client().rpc('open_custom_proposal', { p_slug: slug }));
  if (error) throw new Error(error.message);
  return (data ?? null) as ProposalData | null;
}

// ---------- Eventos de analíticas (con cola sin conexión) ----------

interface PendingEvent {
  id: string;
  slug: string;
  event: EventType;
  device: Device;
  referrer: string | null;
}

function readEventQueue(): PendingEvent[] {
  try {
    const raw = localStorage.getItem(PENDING_EVENTS_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? (list as PendingEvent[]) : [];
  } catch {
    return [];
  }
}

function writeEventQueue(list: PendingEvent[]): void {
  try {
    if (list.length === 0) localStorage.removeItem(PENDING_EVENTS_KEY);
    else localStorage.setItem(PENDING_EVENTS_KEY, JSON.stringify(list.slice(-MAX_PENDING_EVENTS)));
  } catch {
    /* sin almacenamiento: el evento se pierde, sin afectar a la web */
  }
}

export function pendingEventCount(): number {
  return readEventQueue().length;
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/** Registra un evento. Si no hay red, se guarda y se envía al volver la conexión. */
export async function recordProjectEvent(slug: string, event: EventType): Promise<'sent' | 'queued' | 'skipped'> {
  const sb = getSupabase();
  if (!sb) return 'skipped';
  const item: PendingEvent = {
    id: newId(),
    slug,
    event,
    device: currentDevice(),
    referrer: typeof document === 'undefined' ? null : document.referrer || null,
  };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    writeEventQueue([...readEventQueue(), item]);
    return 'queued';
  }
  try {
    const { error } = await withTimeout(
      sb.rpc('record_project_event', { p_slug: item.slug, p_event: item.event, p_device: item.device, p_referrer: item.referrer }),
    );
    if (error) throw new Error(error.message);
    return 'sent';
  } catch {
    writeEventQueue([...readEventQueue(), item]);
    return 'queued';
  }
}

export async function flushPendingEvents(): Promise<number> {
  const sb = getSupabase();
  if (!sb || (typeof navigator !== 'undefined' && navigator.onLine === false)) return 0;
  let queue = readEventQueue();
  let sent = 0;
  while (queue.length > 0) {
    const [next, ...rest] = queue;
    try {
      const { error } = await withTimeout(
        sb.rpc('record_project_event', { p_slug: next.slug, p_event: next.event, p_device: next.device, p_referrer: next.referrer }),
      );
      if (error) break;
    } catch {
      break;
    }
    queue = rest;
    sent += 1;
    writeEventQueue(queue);
  }
  return sent;
}

let eventSyncStarted = false;

/** Envía los eventos guardados al iniciar la app y cada vez que vuelve la conexión. */
export function startEventSync(): void {
  if (eventSyncStarted || typeof window === 'undefined') return;
  eventSyncStarted = true;
  window.addEventListener('online', () => void flushPendingEvents());
  void flushPendingEvents();
}

// ---------- Código para el sitio del cliente (pixel) ----------

/** Fragmento de una sola línea para pegar en el sitio del cliente. Solo usa la clave publicable. */
export function pixelSnippet(slug: string): string {
  const code = [
    '(function(){',
    `var u='${SUPABASE_URL}/rest/v1/rpc/record_project_event';`,
    `var k='${SUPABASE_PUBLISHABLE_KEY}';`,
    `var s='${slug}';`,
    "var d=innerWidth<768?'mobile':innerWidth<1100?'tablet':'desktop';",
    'function send(e){fetch(u,{method:"POST",keepalive:true,headers:{apikey:k,Authorization:"Bearer "+k,"Content-Type":"application/json"},',
    'body:JSON.stringify({p_slug:s,p_event:e,p_device:d,p_referrer:document.referrer||null})}).catch(function(){});}',
    "send('view');",
    "document.addEventListener('click',function(ev){var a=ev.target.closest&&ev.target.closest('a[href*=\"wa.me\"],a[href*=\"api.whatsapp.com\"]');if(a)send('whatsapp_click');},true);",
    '})();',
  ].join('');
  return `<script>${code}</script>`;
}

export function isCollabList(v: unknown): v is CollabProject[] {
  return Array.isArray(v) && v.every((x) => x && typeof x === 'object' && typeof (x as CollabProject).link_id === 'string' && typeof (x as CollabProject).project?.slug === 'string');
}

export function isAnalytics(v: unknown): v is AnalyticsData {
  return Boolean(v) && typeof v === 'object' && Array.isArray((v as AnalyticsData).daily) && typeof (v as AnalyticsData).views === 'number';
}

// ---------- Sesión y código pendiente ----------

export interface PortalUser {
  id: string;
  email: string;
}

/** Escucha inicios y cierres de sesión. Devuelve la función para dejar de escuchar. */
export function onAuthChange(cb: (user: PortalUser | null) => void): () => void {
  const sb = getSupabase();
  if (!sb) return () => undefined;
  const { data } = sb.auth.onAuthStateChange((_event, session) => {
    cb(session?.user ? { id: session.user.id, email: session.user.email ?? '' } : null);
  });
  return () => data.subscription.unsubscribe();
}

export async function currentUser(): Promise<PortalUser | null> {
  const session = await getSession();
  return session?.user ? { id: session.user.id, email: session.user.email ?? '' } : null;
}

/** Devuelve true cuando la cuenta actual tiene rol ADMIN en Studio Lexair. */
export async function currentUserIsAdmin(): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  try {
    const session = await getSession();
    if (!session?.user) return false;
    const { data } = await withTimeout(
      sb.from('profiles').select('role').eq('id', session.user.id).maybeSingle(),
      4500,
    );
    return (data as { role?: string } | null)?.role === 'ADMIN';
  } catch {
    return false;
  }
}

/** Guarda un código para canjearlo cuando haya sesión (p. ej. tras confirmar el correo). */
export function savePendingClaim(code: string): void {
  try {
    localStorage.setItem(PENDING_CLAIM_KEY, normalizeInviteCode(code));
  } catch {
    /* sin almacenamiento: el usuario puede volver a escribirlo */
  }
}

/** Lee y borra el código pendiente. Sincrónico para que no se canjee dos veces. */
export function takePendingClaim(): string | null {
  try {
    const code = localStorage.getItem(PENDING_CLAIM_KEY);
    localStorage.removeItem(PENDING_CLAIM_KEY);
    return code && isInviteCode(code) ? code : null;
  } catch {
    return null;
  }
}
