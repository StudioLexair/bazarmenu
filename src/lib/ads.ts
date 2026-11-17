// Motor compartido y utilidades del sistema centralizado de anuncios multi-proyecto (web_ads).
import { FALLBACK_PROJECTS } from '../data/repo';
import { getSupabase, SUPABASE_URL } from './supabase';

export type AdMediaType = 'image' | 'gif' | 'video';
export type AdPlacement = 'corner' | 'banner' | 'inline' | 'modal';
export type AdPosition = 'bottom-right' | 'bottom-left' | 'top' | 'bottom';
export type AdTargetMode = 'all' | 'selected';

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
  muted: boolean;
  exclude_paths: string[];
  priority: number;
  starts_at: string | null;
  ends_at: string | null;
  active: boolean;
  impressions: number;
  clicks: number;
  created_at: string;
  updated_at?: string;
}

export interface AdTargetOption {
  slug: string;
  label: string;
  url: string;
}

export const DEFAULT_EXCLUDE_PATHS = ['/admin', '/editor', '/contrato', '/checkout', '/pago'];

export const KNOWN_AD_PROJECTS: AdTargetOption[] = [
  { slug: 'studiolexair', label: 'Studio Lexair (Web principal)', url: 'https://studiolexair.ddns.net/' },
  ...FALLBACK_PROJECTS.map((p) => ({ slug: p.slug, label: p.title, url: p.project_url })),
];

export const PLACEMENT_LABELS: Record<AdPlacement, string> = {
  corner: 'Mini-tarjeta en esquina',
  banner: 'Barra delgada (superior o inferior)',
  inline: 'Bloque integrado en página',
  modal: 'Ventana modal ocasional',
};

export const POSITION_OPTIONS_BY_PLACEMENT: Record<AdPlacement, Array<{ value: AdPosition; label: string }>> = {
  corner: [
    { value: 'bottom-right', label: 'Abajo derecha' },
    { value: 'bottom-left', label: 'Abajo izquierda' },
  ],
  banner: [
    { value: 'top', label: 'Arriba de la página' },
    { value: 'bottom', label: 'Abajo de la página' },
  ],
  inline: [
    { value: 'bottom', label: 'Integrado en el contenido' },
  ],
  modal: [
    { value: 'top', label: 'Centro destacado (modal)' },
  ],
};

export const ADS_MEDIA_MAX_BYTES = 15 * 1024 * 1024; // 15 MB límite duro del bucket
export const ADS_MEDIA_WARN_BYTES = 5 * 1024 * 1024; // Aviso para cuidar egress mensual (5 GB Free)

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
  return ad.target_projects.some((item) => item.trim().toLowerCase() === slug);
}

const DISMISS_PREFIX = 'lexair_ad_dismiss_';
const SESSION_PREFIX = 'lexair_ad_views_';

export function isAdOnCooldown(adId: string, cooldownHours: number, nowMs = Date.now()): boolean {
  try {
    const raw = localStorage.getItem(`${DISMISS_PREFIX}${adId}`);
    if (!raw) return false;
    const until = Number(raw);
    if (!Number.isFinite(until)) return false;
    const maxWindowEnd = nowMs + Math.max(1, cooldownHours) * 3_600_000;
    const effectiveUntil = Math.min(until, maxWindowEnd);
    if (effectiveUntil > nowMs) return true;
    localStorage.removeItem(`${DISMISS_PREFIX}${adId}`);
    return false;
  } catch {
    return false;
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

export function selectAdsForVisit(
  ads: WebAd[],
  opts: { projectSlug: string; pathname: string; nowMs?: number },
): { floating: WebAd | null; inline: WebAd | null } {
  const nowMs = opts.nowMs ?? Date.now();
  const eligible = ads
    .filter((ad) =>
      isSafeAdUrl(ad.media_url) &&
      isSafeAdUrl(ad.target_url) &&
      isAdWithinWindow(ad, nowMs) &&
      matchesProject(ad, opts.projectSlug) &&
      !isPathExcluded(opts.pathname, ad.exclude_paths) &&
      !isAdOnCooldown(ad.id, ad.cooldown_hours, nowMs) &&
      getSessionAdViews(ad.id) < ad.max_views_per_session,
    )
    .sort((a, b) => b.priority - a.priority || Date.parse(b.created_at) - Date.parse(a.created_at));

  const floating = eligible.find((ad) => ad.placement !== 'inline') ?? null;
  const inline = eligible.find((ad) => ad.placement === 'inline') ?? null;
  return { floating, inline };
}

export async function fetchActiveAds(signal?: AbortSignal): Promise<WebAd[]> {
  const sb = getSupabase();
  if (!sb) return [];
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

export async function recordAdEvent(adId: string, event: 'impression' | 'click'): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  await sb.rpc('record_ad_event', { p_ad_id: adId, p_event: event });
}

export async function uploadAdMedia(file: File): Promise<{ url: string; mediaType: AdMediaType }> {
  const sb = getSupabase();
  if (!sb) throw new Error('Supabase no configurado.');
  if (file.size > ADS_MEDIA_MAX_BYTES) {
    throw new Error(`El archivo pesa ${(file.size / 1048576).toFixed(1)} MB y supera el límite de 15 MB. Comprímelo o usa un enlace externo.`);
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

export function buildEmbedCode(projectSlug: string, includeInlineSlot = false): string {
  const cleanSlug = projectSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '') || 'studiolexair';
  const scriptTag = `<script src="https://studiolexair.ddns.net/ads.js" data-project="${cleanSlug}" defer></script>`;
  if (!includeInlineSlot) return scriptTag;
  return `${scriptTag}\n<!-- Opcional: ubica un bloque integrado donde quieras mostrar anuncios inline -->\n<div data-lexair-ad-slot="inline"></div>`;
}
