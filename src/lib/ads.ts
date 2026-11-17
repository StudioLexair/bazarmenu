// Motor compartido y utilidades del sistema centralizado de anuncios multi-proyecto (web_ads).
import { FALLBACK_PROJECTS } from '../data/repo';
import { getSupabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './supabase';

export type AdMediaType = 'image' | 'gif' | 'video';
export type AdPlacement = 'corner' | 'banner' | 'inline' | 'modal';
export type AdPosition = 'bottom-right' | 'bottom-left' | 'top' | 'bottom';
export type AdTargetMode = 'all' | 'selected';
export type AdFrequencyMode = 'once' | 'cooldown' | 'session';

export interface WebAd {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  media_type: AdMediaType;
  media_url: string;
  poster_url: string | null;
  cta_label: string;
  target_url: string;
  project_slug: string | null;
  target_mode: AdTargetMode;
  target_projects: string[];
  placement: AdPlacement;
  position: AdPosition;
  delay_seconds: number;
  cooldown_hours: number;
  max_views_per_session: number;
  auto_hide_seconds: number;
  frequency_mode?: AdFrequencyMode;
  dedupe_across_projects?: boolean;
  ab_group?: string | null;
  variant_label?: string;
  target_devices?: string[];
  target_langs?: string[];
  target_paths?: string[];
  muted: boolean;
  exclude_paths: string[];
  priority: number;
  starts_at: string | null;
  ends_at: string | null;
  active: boolean;
  impressions: number;
  unique_users?: number;
  clicks: number;
  unique_clicks?: number;
  created_at: string;
  updated_at?: string;
}

export interface AdProjectStat {
  ad_id: string;
  project: string;
  impressions: number;
  unique_users: number;
  clicks: number;
  unique_clicks: number;
}

export interface AdTargetOption {
  slug: string;
  label: string;
  url: string;
}

export const DEFAULT_EXCLUDE_PATHS = ['/admin', '/embajadores/panel', '/colaboradores/panel', '/editor', '/contrato', '/checkout', '/pago'];

export const KNOWN_AD_PROJECTS: AdTargetOption[] = [
  { slug: 'studiolexair', label: 'Studio Lexair', url: 'https://studiolexair.ddns.net/' },
  ...FALLBACK_PROJECTS.map((p) => ({ slug: p.slug, label: p.title, url: p.project_url })),
];

export const PLACEMENT_LABELS: Record<AdPlacement, string> = {
  corner: 'Esquina',
  banner: 'Barra',
  inline: 'Integrado',
  modal: 'Modal',
};

export const FREQUENCY_LABELS: Record<AdFrequencyMode, string> = {
  once: '1 vez / persona',
  cooldown: 'Cada X horas',
  session: 'Por visita',
};

export const POSITION_OPTIONS_BY_PLACEMENT: Record<AdPlacement, Array<{ value: AdPosition; label: string }>> = {
  corner: [
    { value: 'bottom-right', label: 'Abajo derecha' },
    { value: 'bottom-left', label: 'Abajo izquierda' },
  ],
  banner: [
    { value: 'top', label: 'Arriba' },
    { value: 'bottom', label: 'Abajo' },
  ],
  inline: [
    { value: 'bottom', label: 'En el contenido' },
  ],
  modal: [
    { value: 'top', label: 'Centro destacado' },
  ],
};

export const ADS_MEDIA_MAX_BYTES = 15 * 1024 * 1024;
export const ADS_MEDIA_WARN_BYTES = 5 * 1024 * 1024;

export function isSafeAdUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return trimmed.startsWith('https://') || (trimmed.startsWith('/') && !trimmed.startsWith('//'));
}

export function inferMediaTypeFromFile(file: File): AdMediaType {
  if (file.type.startsWith('video/')) return 'video';
  if (file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif')) return 'gif';
  return 'image';
}

export function inferMediaTypeFromUrl(url: string): AdMediaType {
  const clean = url.split('?')[0].toLowerCase();
  if (/\.(mp4|webm|m4v|mov)$/i.test(clean)) return 'video';
  if (/\.gif$/i.test(clean)) return 'gif';
  return 'image';
}

export function isPathExcluded(pathname: string, excludePaths: string[] = DEFAULT_EXCLUDE_PATHS): boolean {
  const normalized = (pathname || '/').toLowerCase();
  return excludePaths.some((prefix) => {
    const p = prefix.trim().toLowerCase();
    return p.length > 0 && normalized.startsWith(p);
  });
}

export function matchesTargetPaths(pathname: string, targetPaths?: string[] | null): boolean {
  if (!Array.isArray(targetPaths) || targetPaths.length === 0) return true;
  const clean = targetPaths.map((p) => p.trim().toLowerCase()).filter(Boolean);
  if (clean.length === 0) return true;
  const norm = (pathname || '/').toLowerCase();
  return clean.some((p) => (p === '/' ? norm === '/' : norm === p || norm.startsWith(`${p}/`) || norm.startsWith(p)));
}

export function isAdWithinWindow(ad: Pick<WebAd, 'active' | 'starts_at' | 'ends_at'>, nowMs = Date.now()): boolean {
  if (!ad.active) return false;
  if (ad.starts_at) {
    const startMs = Date.parse(ad.starts_at);
    if (Number.isFinite(startMs) && startMs > nowMs) return false;
  }
  if (ad.ends_at) {
    const endMs = Date.parse(ad.ends_at);
    if (Number.isFinite(endMs) && endMs <= nowMs) return false;
  }
  return true;
}

export function matchesProject(ad: Pick<WebAd, 'target_mode' | 'target_projects'>, projectSlug: string): boolean {
  if (ad.target_mode === 'all') return true;
  const slug = projectSlug.trim().toLowerCase();
  const aliases = slug === 'stock-desk' || slug === 'stockdesk' ? ['stock-desk', 'stockdesk'] : [slug];
  return ad.target_projects.some((item) => aliases.includes(item.trim().toLowerCase()));
}

const DISMISS_PREFIX = 'lexair_ad_dismiss_';
const SEEN_PREFIX = 'lexair_ad_seen_';
const CLICKED_PREFIX = 'lexair_ad_clicked_';
const SESSION_PREFIX = 'lexair_ad_views_';
const VISITOR_KEY = 'lexair_vid';

export function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing && existing.length >= 6) return existing;
    const generated = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `v-${crypto.randomUUID()}`
      : `v-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    localStorage.setItem(VISITOR_KEY, generated);
    return generated;
  } catch {
    return 'v-anon';
  }
}

export function isAdOnCooldown(
  adId: string,
  cooldownHours: number,
  nowMs = Date.now(),
  frequencyMode: AdFrequencyMode = 'cooldown',
): boolean {
  try {
    if (localStorage.getItem(`${CLICKED_PREFIX}${adId}`) === '1') return true;

    const dismissRaw = localStorage.getItem(`${DISMISS_PREFIX}${adId}`);
    if (dismissRaw) {
      if (frequencyMode === 'once') return true;
      const until = Number(dismissRaw);
      if (Number.isFinite(until)) {
        const effectiveUntil = Math.min(until, nowMs + Math.max(1, cooldownHours) * 3_600_000);
        if (effectiveUntil > nowMs) return true;
        localStorage.removeItem(`${DISMISS_PREFIX}${adId}`);
      }
    }

    const seenRaw = localStorage.getItem(`${SEEN_PREFIX}${adId}`);
    if (seenRaw) {
      if (frequencyMode === 'once') return true;
      if (frequencyMode === 'cooldown') {
        const seenAt = Number(seenRaw);
        if (Number.isFinite(seenAt) && seenAt + Math.max(1, cooldownHours) * 3_600_000 > nowMs) {
          return true;
        }
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function markAdSeen(adId: string, nowMs = Date.now()): void {
  try {
    localStorage.setItem(`${SEEN_PREFIX}${adId}`, String(nowMs));
  } catch {
    /* modo privado */
  }
}

export function markAdClicked(adId: string): void {
  try {
    localStorage.setItem(`${CLICKED_PREFIX}${adId}`, '1');
  } catch {
    /* modo privado */
  }
}

export function markAdDismissed(adId: string, cooldownHours: number, nowMs = Date.now()): void {
  const ms = Math.max(1, cooldownHours) * 3_600_000;
  try {
    localStorage.setItem(`${DISMISS_PREFIX}${adId}`, String(nowMs + ms));
  } catch {
    /* modo privado */
  }
}

export function getSessionAdViews(adId: string): number {
  try {
    const raw = sessionStorage.getItem(`${SESSION_PREFIX}${adId}`);
    const n = Number(raw ?? '0');
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function incrementSessionAdViews(adId: string): void {
  try {
    const next = getSessionAdViews(adId) + 1;
    sessionStorage.setItem(`${SESSION_PREFIX}${adId}`, String(next));
  } catch {
    /* modo privado */
  }
}

export function getQaPreviewAdId(): string | null {
  try {
    const val = new URLSearchParams(window.location.search).get('ad_preview')?.trim() ?? '';
    return /^[0-9a-f-]{36}$/i.test(val) ? val : null;
  } catch {
    return null;
  }
}

export function detectClientDevice(): 'android' | 'windows' | 'mobile' | 'desktop' {
  try {
    const ua = navigator.userAgent.toLowerCase();
    if (/android/.test(ua)) return 'android';
    if (/iphone|ipad|ipod|mobile/.test(ua)) return 'mobile';
    if (/windows/.test(ua)) return 'windows';
    return 'desktop';
  } catch {
    return 'desktop';
  }
}

export function detectClientLang(): string {
  try {
    return (document.documentElement.lang || navigator.language || 'es').slice(0, 2).toLowerCase() || 'es';
  } catch {
    return 'es';
  }
}

export function matchesDeviceTarget(ad: Pick<WebAd, 'target_devices'>, dev = detectClientDevice()): boolean {
  const list = ad.target_devices;
  if (!Array.isArray(list) || list.length === 0) return true;
  return list.some((t) => {
    const v = String(t).trim().toLowerCase();
    if (!v || v === 'all') return true;
    if (v === 'mobile') return dev === 'mobile' || dev === 'android';
    if (v === 'desktop') return dev === 'desktop' || dev === 'windows';
    return v === dev;
  });
}

export function matchesLangTarget(ad: Pick<WebAd, 'target_langs'>, lang = detectClientLang()): boolean {
  const list = ad.target_langs;
  if (!Array.isArray(list) || list.length === 0) return true;
  return list.some((t) => {
    const v = String(t).trim().toLowerCase();
    return !v || v === 'all' || v === lang;
  });
}

export function selectAdsForVisit(
  ads: WebAd[],
  opts: { projectSlug: string; pathname: string; nowMs?: number; qaPreviewId?: string | null },
): { floating: WebAd | null; inline: WebAd | null } {
  const nowMs = opts.nowMs ?? Date.now();
  const qaId = opts.qaPreviewId ?? getQaPreviewAdId();
  if (qaId) {
    const forced = ads.find((ad) => ad.id === qaId && isSafeAdUrl(ad.media_url) && isSafeAdUrl(ad.target_url));
    if (forced) {
      const qaCopy: WebAd = { ...forced, delay_seconds: 0 };
      return forced.placement === 'inline'
        ? { floating: null, inline: qaCopy }
        : { floating: qaCopy, inline: null };
    }
  }

  const eligible = ads
    .filter((ad) =>
      isSafeAdUrl(ad.media_url) &&
      isSafeAdUrl(ad.target_url) &&
      isAdWithinWindow(ad, nowMs) &&
      matchesProject(ad, opts.projectSlug) &&
      matchesDeviceTarget(ad) &&
      matchesLangTarget(ad) &&
      !isPathExcluded(opts.pathname, ad.exclude_paths) &&
      !isAdOnCooldown(ad.id, ad.cooldown_hours, nowMs, ad.frequency_mode ?? 'cooldown') &&
      getSessionAdViews(ad.id) < ad.max_views_per_session,
    )
    .sort((a, b) => b.priority - a.priority || Date.parse(b.created_at) - Date.parse(a.created_at));

  const floating = eligible.find((ad) => ad.placement !== 'inline') ?? null;
  const inline = eligible.find((ad) => ad.placement === 'inline') ?? null;
  return { floating, inline };
}

export async function fetchActiveAds(signal?: AbortSignal, projectSlug = 'studiolexair', pathname = '/'): Promise<WebAd[]> {
  const sb = getSupabase();
  if (!sb) return [];

  // Preferir Edge Function ads-feed (incluye deduplicación, A/B testing, dispositivo y ?ad_preview=)
  if (SUPABASE_URL.includes('.supabase.co')) {
    try {
      const visitor = getOrCreateVisitorId();
      const previewId = getQaPreviewAdId();
      const dev = detectClientDevice();
      const lang = detectClientLang();
      let feedUrl = `${SUPABASE_URL}/functions/v1/ads-feed?project=${encodeURIComponent(projectSlug)}&visitor=${encodeURIComponent(visitor)}&path=${encodeURIComponent(pathname)}&device=${encodeURIComponent(dev)}&lang=${encodeURIComponent(lang)}&source=web`;
      if (previewId) feedUrl += `&preview=${encodeURIComponent(previewId)}`;
      const res = await fetch(feedUrl, {
        headers: SUPABASE_PUBLISHABLE_KEY ? { apikey: SUPABASE_PUBLISHABLE_KEY } : undefined,
        signal,
      });
      if (res.ok) {
        const json = (await res.json()) as { ok?: boolean; ads?: WebAd[] };
        if (json?.ok && Array.isArray(json.ads)) return json.ads;
      }
    } catch {
      /* fallback directo a tabla web_ads */
    }
  }

  let q = sb
    .from('web_ads')
    .select('*')
    .eq('active', true)
    .order('priority', { ascending: false })
    .order('created_at', { ascending: false });
  if (signal) q = q.abortSignal(signal);
  const { data, error } = await q;
  if (error || !Array.isArray(data)) return [];
  return data as WebAd[];
}

export async function recordAdEvent(adId: string, event: 'impression' | 'click', projectSlug = 'studiolexair'): Promise<void> {
  const sb = getSupabase();
  const visitorId = getOrCreateVisitorId();

  // En navegador real usa keepalive para que no se aborte el clic al cambiar de página
  if (SUPABASE_URL.includes('.supabase.co')) {
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/ads-feed`, {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          ...(SUPABASE_PUBLISHABLE_KEY ? { apikey: SUPABASE_PUBLISHABLE_KEY } : {}),
        },
        body: JSON.stringify({
          ad_id: adId,
          event,
          visitor_id: visitorId,
          project: projectSlug,
          source: 'web',
        }),
      });
      if (res.ok) return;
    } catch {
      /* fallback RPC */
    }
  }

  if (!sb) return;
  await sb.rpc('record_ad_event', {
    p_ad_id: adId,
    p_event: event,
    p_visitor_key: visitorId,
    p_project: projectSlug,
  });
}

export async function uploadAdMedia(file: File): Promise<{ url: string; mediaType: AdMediaType }> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase no configurado.');
  if (file.size > ADS_MEDIA_MAX_BYTES) {
    throw new Error(`El archivo pesa ${(file.size / 1048576).toFixed(1)} MB (máx. 15 MB).`);
  }
  const mediaType = inferMediaTypeFromFile(file);
  const extRaw = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') ?? '';
  const ext = extRaw || (mediaType === 'video' ? 'mp4' : mediaType === 'gif' ? 'gif' : 'webp');
  const baseName = file.name
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'anuncio';
  const objectPath = `ads/${Date.now()}-${baseName}.${ext}`;

  const { error } = await sb.storage
    .from('ads-media')
    .upload(objectPath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || undefined,
    });
  if (error) throw new Error(error.message);

  const { data: pub } = sb.storage.from('ads-media').getPublicUrl(objectPath);
  const publicUrl = pub?.publicUrl || `${SUPABASE_URL}/storage/v1/object/public/ads-media/${objectPath}`;
  return { url: publicUrl, mediaType };
}

export interface VerifiedProjectStatus {
  slug: string;
  title: string;
  url: string;
  http_status: number | null;
  code_detected: boolean;
  code_method: 'html' | 'bundle' | 'none';
  last_seen_at: string | null;
  last_source: string | null;
  hits_count: number;
  impressions: number;
  unique_users: number;
  clicks: number;
  status: 'connected' | 'code_ready' | 'unreachable' | 'missing';
  detail: string;
}

export interface VerifyProjectsResponse {
  ok: boolean;
  checked_at: string;
  projects: VerifiedProjectStatus[];
}

export async function verifyAdProjects(signal?: AbortSignal): Promise<VerifyProjectsResponse | null> {
  if (!SUPABASE_URL.includes('.supabase.co')) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/ads-feed?op=verify`, {
      method: 'GET',
      headers: SUPABASE_PUBLISHABLE_KEY ? { apikey: SUPABASE_PUBLISHABLE_KEY } : undefined,
      signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as VerifyProjectsResponse;
    return json?.ok && Array.isArray(json.projects) ? json : null;
  } catch {
    return null;
  }
}

export function buildEmbedCode(projectSlug: string, includeInlineSlot = false): string {
  const cleanSlug = projectSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '') || 'studiolexair';
  const scriptTag = `<script src="https://studiolexair.ddns.net/ads.js" data-project="${cleanSlug}" defer></script>`;
  if (!includeInlineSlot) return scriptTag;
  return `${scriptTag}\n<div data-lexair-ad-slot="inline"></div>`;
}

export function buildJsonApiExample(projectSlug: string): string {
  const cleanSlug = projectSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '') || 'mi-app';
  const endpoint = `${SUPABASE_URL}/functions/v1/ads-feed`;
  return `// 1) Obtener anuncio listo (GET)\nfetch("${endpoint}?project=${cleanSlug}&visitor=ID_USUARIO")\n  .then(r => r.json())\n  .then(({ floating }) => { /* mostrar floating */ });\n\n// 2) Registrar vista o clic (POST)\nfetch("${endpoint}", {\n  method: "POST",\n  keepalive: true,\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify({ ad_id, event: "click", visitor_id: "ID_USUARIO", project: "${cleanSlug}" })\n});`;
}
