// Gestión visual de anuncios multi-proyecto en /admin (Ads v3: A/B testing, dispositivo/idioma, métricas por proyecto y QA).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { logAdminAction } from '../lib/audit';
import { notifyAdminToast } from './AdminToast';
import {
  ADS_MEDIA_MAX_BYTES,
  ADS_MEDIA_WARN_BYTES,
  buildEmbedCode,
  buildJsonApiExample,
  DEFAULT_EXCLUDE_PATHS,
  FREQUENCY_LABELS,
  inferMediaTypeFromUrl,
  isSafeAdUrl,
  KNOWN_AD_PROJECTS,
  PLACEMENT_LABELS,
  POSITION_OPTIONS_BY_PLACEMENT,
  uploadAdMedia,
  verifyAdProjects,
  type AdFrequencyMode,
  type AdMediaType,
  type AdPlacement,
  type AdPosition,
  type AdProjectStat,
  type AdTargetMode,
  type VerifiedProjectStatus,
  type WebAd,
} from '../lib/ads';
import { getSupabase } from '../lib/supabase';

export interface AdPrefill {
  title: string;
  subtitle?: string;
  badge?: string;
  media_url?: string;
  target_url: string;
  project_slug?: string;
}

interface AdDraft {
  id: string | null;
  title: string;
  subtitle: string;
  badge: string;
  media_type: AdMediaType;
  media_url: string;
  poster_url: string;
  cta_label: string;
  target_url: string;
  project_slug: string;
  target_mode: AdTargetMode;
  target_projects: string[];
  placement: AdPlacement;
  position: AdPosition;
  delay_seconds: number;
  cooldown_hours: number;
  max_views_per_session: number;
  auto_hide_seconds: number;
  frequency_mode: AdFrequencyMode;
  dedupe_across_projects: boolean;
  ab_group: string;
  variant_label: string;
  target_devices: string[];
  target_langs: string[];
  target_paths_text: string;
  muted: boolean;
  exclude_paths_text: string;
  priority: number;
  starts_at: string;
  ends_at: string;
  active: boolean;
}

const EMPTY_DRAFT: AdDraft = {
  id: null,
  title: '',
  subtitle: '',
  badge: 'Nuevo',
  media_type: 'image',
  media_url: '',
  poster_url: '',
  cta_label: 'Ver más',
  target_url: '/proyectos',
  project_slug: '',
  target_mode: 'all',
  target_projects: ['studiolexair'],
  placement: 'corner',
  position: 'bottom-right',
  delay_seconds: 8,
  cooldown_hours: 48,
  max_views_per_session: 1,
  auto_hide_seconds: 0,
  frequency_mode: 'once',
  dedupe_across_projects: true,
  ab_group: '',
  variant_label: 'A',
  target_devices: ['all'],
  target_langs: ['all'],
  target_paths_text: '',
  muted: true,
  exclude_paths_text: DEFAULT_EXCLUDE_PATHS.join(', '),
  priority: 10,
  starts_at: '',
  ends_at: '',
  active: true,
};

const DEVICE_OPTIONS = [
  { id: 'all', label: 'Todos los equipos' },
  { id: 'mobile', label: 'Móvil' },
  { id: 'desktop', label: 'PC' },
  { id: 'android', label: 'Android' },
  { id: 'windows', label: 'Windows' },
] as const;

const LANG_OPTIONS = [
  { id: 'all', label: 'Todos los idiomas' },
  { id: 'es', label: 'ES' },
  { id: 'en', label: 'EN' },
] as const;

const FORMAT_ITEMS: Array<{ value: AdPlacement; label: string; icon: IconName }> = [
  { value: 'corner', label: 'Esquina', icon: 'layers' },
  { value: 'banner', label: 'Barra', icon: 'sliders' },
  { value: 'inline', label: 'Integrado', icon: 'layout' },
  { value: 'modal', label: 'Modal', icon: 'monitor' },
];

const MEDIA_ITEMS: Array<{ value: AdMediaType; label: string; icon: IconName }> = [
  { value: 'image', label: 'Imagen', icon: 'image' },
  { value: 'gif', label: 'GIF', icon: 'zap' },
  { value: 'video', label: 'Vídeo', icon: 'film' },
];

const FREQ_ITEMS: Array<{ value: AdFrequencyMode; label: string; icon: IconName }> = [
  { value: 'once', label: FREQUENCY_LABELS.once, icon: 'checkCircle' },
  { value: 'cooldown', label: FREQUENCY_LABELS.cooldown, icon: 'clock' },
  { value: 'session', label: FREQUENCY_LABELS.session, icon: 'refresh' },
];

interface LiveWebProject {
  slug: string;
  title: string;
  project_url: string;
}

const VERIFY_BADGE: Record<VerifiedProjectStatus['status'], { label: string; cls: string; icon: IconName }> = {
  connected: { label: 'Conectado', cls: 'is-ok', icon: 'checkCircle' },
  code_ready: { label: 'Código listo', cls: 'is-ready', icon: 'zap' },
  unreachable: { label: 'Sin respuesta', cls: 'is-err', icon: 'close' },
  missing: { label: 'Sin detectar', cls: 'is-muted', icon: 'code' },
};

function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toIsoOrNull(localStr: string): string | null {
  if (!localStr.trim()) return null;
  const d = new Date(localStr);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function adToDraft(ad: WebAd): AdDraft {
  return {
    id: ad.id,
    title: ad.title,
    subtitle: ad.subtitle,
    badge: ad.badge,
    media_type: ad.media_type,
    media_url: ad.media_url,
    poster_url: ad.poster_url ?? '',
    cta_label: ad.cta_label,
    target_url: ad.target_url,
    project_slug: ad.project_slug ?? '',
    target_mode: ad.target_mode,
    target_projects: ad.target_projects?.length ? ad.target_projects : ['studiolexair'],
    placement: ad.placement,
    position: ad.position,
    delay_seconds: ad.delay_seconds,
    cooldown_hours: ad.cooldown_hours,
    max_views_per_session: ad.max_views_per_session,
    auto_hide_seconds: ad.auto_hide_seconds,
    frequency_mode: ad.frequency_mode ?? 'cooldown',
    dedupe_across_projects: ad.dedupe_across_projects !== false,
    ab_group: ad.ab_group ?? '',
    variant_label: ad.variant_label ?? 'A',
    target_devices: ad.target_devices?.length ? ad.target_devices : ['all'],
    target_langs: ad.target_langs?.length ? ad.target_langs : ['all'],
    target_paths_text: (ad.target_paths ?? []).join(', '),
    muted: ad.muted,
    exclude_paths_text: (ad.exclude_paths?.length ? ad.exclude_paths : DEFAULT_EXCLUDE_PATHS).join(', '),
    priority: ad.priority,
    starts_at: toLocalInput(ad.starts_at),
    ends_at: toLocalInput(ad.ends_at),
    active: ad.active,
  };
}

function AdPreview({ draft }: { draft: AdDraft }) {
  const safeMedia = isSafeAdUrl(draft.media_url);
  const title = draft.title.trim() || 'Título del anuncio';
  const subtitle = draft.subtitle.trim() || 'Subtítulo breve.';
  const cta = draft.cta_label.trim() || 'Ver más';

  return (
    <div className="adm-ad-preview">
      <div className="adm-ad-preview__head">
        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Icon name="eye" size={16} /> Vista previa
        </strong>
        <span className="tag">{PLACEMENT_LABELS[draft.placement]}</span>
      </div>

      <div className={`adm-ad-stage is-${draft.placement}`}>
        {draft.placement === 'banner' ? (
          <div className="site-ad site-ad--banner adm-ad-mock">
            <div className="site-ad__thumb">
              {safeMedia ? (
                draft.media_type === 'video' ? (
                  <video src={draft.media_url} muted playsInline autoPlay loop />
                ) : (
                  <img src={draft.media_url} alt="" />
                )
              ) : (
                <div className="adm-ad-placeholder"><Icon name="image" size={16} /></div>
              )}
            </div>
            <div className="site-ad__banner-text">
              <strong>{draft.badge ? `${draft.badge} · ` : ''}{title}</strong>
              <span>{subtitle}</span>
            </div>
            <span className="site-ad__cta">{cta}</span>
          </div>
        ) : (
          <div className={`site-ad site-ad--${draft.placement} adm-ad-mock`}>
            <div className="site-ad__media-wrap">
              <div className="site-ad__media">
                {safeMedia ? (
                  draft.media_type === 'video' ? (
                    <video src={draft.media_url} muted playsInline autoPlay loop />
                  ) : (
                    <img src={draft.media_url} alt="" />
                  )
                ) : (
                  <div className="adm-ad-placeholder">
                    <Icon name="image" size={22} />
                    <span>Sube imagen, GIF o vídeo</span>
                  </div>
                )}
                {draft.badge && <span className="site-ad__badge">{draft.badge}</span>}
              </div>
            </div>
            <div className="site-ad__body">
              <h3>{title}</h3>
              <p>{subtitle}</p>
              <div className="site-ad__foot">
                <span className="site-ad__cta">{cta}</span>
                <span className="site-ad__tag">Studio Lexair</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AdsAdmin({
  onChanged,
  prefill,
  onPrefillConsumed,
}: {
  onChanged?: () => void;
  prefill?: AdPrefill | null;
  onPrefillConsumed?: () => void;
} = {}) {
  const [ads, setAds] = useState<WebAd[]>([]);
  const [projectStats, setProjectStats] = useState<AdProjectStat[]>([]);
  const [liveProjects, setLiveProjects] = useState<LiveWebProject[]>([]);
  const [verifiedProjects, setVerifiedProjects] = useState<VerifiedProjectStatus[] | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifiedAt, setVerifiedAt] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<AdDraft>(EMPTY_DRAFT);
  const [customSlug, setCustomSlug] = useState('');
  const [mediaMode, setMediaMode] = useState<'upload' | 'url'>('upload');
  const [embedTab, setEmbedTab] = useState<'script' | 'api' | 'sites'>('script');
  const [embedProject, setEmbedProject] = useState('pequemodas');
  const [embedInline, setEmbedInline] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!prefill) return;
    setDraft({
      ...EMPTY_DRAFT,
      title: prefill.title,
      subtitle: prefill.subtitle ?? '',
      badge: prefill.badge ?? 'Nuevo proyecto',
      media_url: prefill.media_url ?? '',
      target_url: prefill.target_url,
      project_slug: prefill.project_slug ?? '',
      cta_label: 'Ver proyecto',
    });
    setMediaMode(prefill.media_url ? 'url' : 'upload');
    setFormOpen(true);
    setMsg(null);
  }, [prefill]);

  async function loadAds(silent = false) {
    const sb = getSupabase();
    if (!sb) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    const [adsRes, statsRes, projRes] = await Promise.all([
      sb.from('web_ads').select('*').order('priority', { ascending: false }).order('created_at', { ascending: false }),
      sb.from('web_ad_project_stats').select('ad_id, project, impressions, unique_users, clicks, unique_clicks').order('impressions', { ascending: false }),
      sb.from('web_projects').select('slug, title, project_url').eq('active', true).order('sort_order', { ascending: true }),
    ]);
    if (adsRes.error) {
      setMsg({ kind: 'err', text: `Error al cargar anuncios: ${adsRes.error.message}` });
    } else if (Array.isArray(adsRes.data)) {
      setAds(adsRes.data as WebAd[]);
    }
    if (!statsRes.error && Array.isArray(statsRes.data)) {
      setProjectStats(statsRes.data as AdProjectStat[]);
    }
    if (!projRes.error && Array.isArray(projRes.data)) {
      setLiveProjects(projRes.data as LiveWebProject[]);
    }
    if (!silent) setLoading(false);
  }

  async function runVerification() {
    setVerifying(true);
    setVerifyError(null);
    const res = await verifyAdProjects();
    if (res) {
      setVerifiedProjects(res.projects);
      setVerifiedAt(res.checked_at);
    } else {
      setVerifyError('No pudimos conectar con el verificador en vivo; mostrando datos locales.');
    }
    setVerifying(false);
  }

  useEffect(() => {
    void loadAds();
    const refreshOnReturn = () => {
      if (document.visibilityState !== 'hidden') void loadAds(true);
    };
    window.addEventListener('focus', refreshOnReturn);
    document.addEventListener('visibilitychange', refreshOnReturn);
    return () => {
      window.removeEventListener('focus', refreshOnReturn);
      document.removeEventListener('visibilitychange', refreshOnReturn);
    };
  }, []);

  useEffect(() => {
    if (embedTab === 'sites' && !verifiedProjects && !verifying) {
      void runVerification();
    }
  }, [embedTab, verifiedProjects, verifying]);

  const totals = useMemo(() => {
    const active = ads.filter((a) => a.active).length;
    const impressions = ads.reduce((acc, a) => acc + (a.impressions || 0), 0);
    const uniqueUsers = ads.reduce((acc, a) => acc + (a.unique_users ?? a.impressions ?? 0), 0);
    const clicks = ads.reduce((acc, a) => acc + (a.clicks || 0), 0);
    const uniqueClicks = ads.reduce((acc, a) => acc + (a.unique_clicks ?? a.clicks ?? 0), 0);
    const base = uniqueUsers > 0 ? uniqueUsers : impressions;
    const ctr = base > 0 ? ((uniqueClicks / base) * 100).toFixed(1) : '0.0';
    return { total: ads.length, active, impressions, uniqueUsers, clicks, uniqueClicks, ctr };
  }, [ads]);

  const statsByAd = useMemo(() => {
    const map = new Map<string, AdProjectStat[]>();
    for (const s of projectStats) {
      const list = map.get(s.ad_id) ?? [];
      list.push(s);
      map.set(s.ad_id, list);
    }
    return map;
  }, [projectStats]);

  const abGroups = useMemo(() => {
    const grouped = new Map<string, WebAd[]>();
    for (const ad of ads) {
      const grp = (ad.ab_group ?? '').trim();
      if (!grp) continue;
      const list = grouped.get(grp) ?? [];
      list.push(ad);
      grouped.set(grp, list);
    }
    return Array.from(grouped.entries()).filter(([, list]) => list.length >= 2);
  }, [ads]);

  function resetQaViews() {
    try {
      for (const store of [window.localStorage, window.sessionStorage]) {
        const keys: string[] = [];
        for (let i = 0; i < store.length; i++) {
          const k = store.key(i);
          if (k && k.startsWith('lexair_ad_')) keys.push(k);
        }
        keys.forEach((k) => store.removeItem(k));
      }
      setMsg({ kind: 'ok', text: 'Vista de prueba restablecida en este navegador.' });
    } catch {
      setMsg({ kind: 'err', text: 'No pudimos limpiar el almacenamiento local.' });
    }
  }

  function toggleChip(current: string[], value: string): string[] {
    if (value === 'all') return ['all'];
    const withoutAll = current.filter((x) => x !== 'all');
    const exists = withoutAll.includes(value);
    const next = exists ? withoutAll.filter((x) => x !== value) : [...withoutAll, value];
    return next.length ? next : ['all'];
  }

  const knownProjectSlugs = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of KNOWN_AD_PROJECTS) map.set(p.slug, p.label);
    for (const p of liveProjects) {
      const slug = p.slug.trim().toLowerCase();
      if (slug) map.set(slug, p.title || slug);
    }
    for (const s of draft.target_projects) {
      if (!map.has(s)) map.set(s, s);
    }
    return Array.from(map.entries()).map(([slug, label]) => ({ slug, label }));
  }, [liveProjects, draft.target_projects]);

  const statusRows = useMemo<VerifiedProjectStatus[]>(() => {
    const statsBySlug = new Map<string, { impressions: number; unique_users: number; clicks: number }>();
    for (const s of projectStats) {
      const slug = (s.project || '').trim().toLowerCase();
      if (!slug) continue;
      const cur = statsBySlug.get(slug) ?? { impressions: 0, unique_users: 0, clicks: 0 };
      statsBySlug.set(slug, {
        impressions: cur.impressions + (s.impressions || 0),
        unique_users: cur.unique_users + (s.unique_users || 0),
        clicks: cur.clicks + (s.clicks || 0),
      });
    }

    if (verifiedProjects && verifiedProjects.length > 0) {
      const seen = new Set(verifiedProjects.map((v) => v.slug.toLowerCase()));
      const extra: VerifiedProjectStatus[] = [];
      for (const p of knownProjectSlugs) {
        if (seen.has(p.slug)) continue;
        const st = statsBySlug.get(p.slug) ?? { impressions: 0, unique_users: 0, clicks: 0 };
        extra.push({
          slug: p.slug,
          title: p.label,
          url: '',
          http_status: null,
          code_detected: false,
          code_method: 'none',
          last_seen_at: null,
          last_source: null,
          hits_count: 0,
          impressions: st.impressions,
          unique_users: st.unique_users,
          clicks: st.clicks,
          status: st.impressions > 0 ? 'connected' : 'missing',
          detail: st.impressions > 0 ? `Tráfico activo (${st.impressions} vistas)` : 'Sin URL pública registrada',
        });
      }
      return [...verifiedProjects, ...extra];
    }

    const urlBySlug = new Map<string, string>();
    urlBySlug.set('studiolexair', 'https://studiolexair.ddns.net/');
    for (const lp of liveProjects) {
      if (lp.slug && lp.project_url) urlBySlug.set(lp.slug.toLowerCase(), lp.project_url);
    }

    return knownProjectSlugs.map((p) => {
      const st = statsBySlug.get(p.slug) ?? { impressions: 0, unique_users: 0, clicks: 0 };
      const hasTraffic = st.impressions > 0 || st.clicks > 0;
      return {
        slug: p.slug,
        title: p.label,
        url: urlBySlug.get(p.slug) ?? '',
        http_status: null,
        code_detected: false,
        code_method: 'none',
        last_seen_at: null,
        last_source: null,
        hits_count: 0,
        impressions: st.impressions,
        unique_users: st.unique_users,
        clicks: st.clicks,
        status: hasTraffic ? 'connected' : 'missing',
        detail: hasTraffic
          ? `Tráfico real (${st.unique_users || st.impressions} pers.)`
          : verifying ? 'Comprobando sitio…' : 'Sin verificar en vivo aún',
      };
    });
  }, [verifiedProjects, knownProjectSlugs, liveProjects, projectStats, verifying]);

  const statusCounts = useMemo(() => {
    let connected = 0;
    let ready = 0;
    let missing = 0;
    for (const r of statusRows) {
      if (r.status === 'connected') connected += 1;
      else if (r.status === 'code_ready') ready += 1;
      else missing += 1;
    }
    return { connected, ready, missing };
  }, [statusRows]);

  function openNew() {
    setDraft(EMPTY_DRAFT);
    setMediaMode('upload');
    setMsg(null);
    setFormOpen(true);
  }

  function openEdit(ad: WebAd) {
    setDraft(adToDraft(ad));
    setMediaMode(ad.media_url.includes('/storage/v1/object/public/ads-media/') ? 'upload' : 'url');
    setMsg(null);
    setFormOpen(true);
  }

  function toggleTargetProject(slug: string) {
    setDraft((prev) => {
      const exists = prev.target_projects.includes(slug);
      const next = exists
        ? prev.target_projects.filter((s) => s !== slug)
        : [...prev.target_projects, slug];
      return { ...prev, target_projects: next };
    });
  }

  function addCustomSlug() {
    const clean = customSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!clean) return;
    setDraft((prev) => ({
      ...prev,
      target_mode: 'selected',
      target_projects: prev.target_projects.includes(clean)
        ? prev.target_projects
        : [...prev.target_projects, clean],
    }));
    setCustomSlug('');
  }

  async function handleFileSelect(file: File | null) {
    if (!file) return;
    setMsg(null);
    if (file.size > ADS_MEDIA_MAX_BYTES) {
      setMsg({ kind: 'err', text: `Archivo demasiado grande (${(file.size / 1048576).toFixed(1)} MB · máx. 15 MB).` });
      return;
    }
    setUploading(true);
    try {
      const { url, mediaType } = await uploadAdMedia(file);
      setDraft((prev) => ({ ...prev, media_url: url, media_type: mediaType }));
      const sizeNote = file.size > ADS_MEDIA_WARN_BYTES
        ? ` (${(file.size / 1048576).toFixed(1)} MB · se recomienda < 5 MB)`
        : '';
      setMsg({ kind: 'ok', text: `Archivo subido${sizeNote}.` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo subir el archivo.' });
    } finally {
      setUploading(false);
    }
  }

  async function saveAd(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const sb = getSupabase();
    if (!sb) return;

    if (!draft.title.trim()) {
      setMsg({ kind: 'err', text: 'Falta el título del anuncio.' });
      return;
    }
    if (!isSafeAdUrl(draft.media_url)) {
      setMsg({ kind: 'err', text: 'Sube una imagen/GIF/vídeo o pega una URL https:// válida.' });
      return;
    }
    if (!isSafeAdUrl(draft.target_url)) {
      setMsg({ kind: 'err', text: 'El enlace debe empezar por https:// o /.' });
      return;
    }
    if (draft.target_mode === 'selected' && draft.target_projects.length === 0) {
      setMsg({ kind: 'err', text: 'Marca al menos un proyecto.' });
      return;
    }

    const excludePaths = draft.exclude_paths_text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const targetPaths = draft.target_paths_text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      title: draft.title.trim(),
      subtitle: draft.subtitle.trim(),
      badge: draft.badge.trim(),
      media_type: draft.media_type,
      media_url: draft.media_url.trim(),
      poster_url: draft.poster_url.trim() || null,
      cta_label: draft.cta_label.trim() || 'Ver más',
      target_url: draft.target_url.trim(),
      project_slug: draft.project_slug.trim() || null,
      target_mode: draft.target_mode,
      target_projects: draft.target_mode === 'all' ? [] : draft.target_projects,
      placement: draft.placement,
      position: draft.position,
      delay_seconds: Math.max(0, Math.min(300, Number(draft.delay_seconds) || 0)),
      cooldown_hours: Math.max(1, Math.min(720, Number(draft.cooldown_hours) || 24)),
      max_views_per_session: Math.max(1, Math.min(10, Number(draft.max_views_per_session) || 1)),
      auto_hide_seconds: Math.max(0, Math.min(180, Number(draft.auto_hide_seconds) || 0)),
      frequency_mode: draft.frequency_mode,
      dedupe_across_projects: draft.dedupe_across_projects,
      ab_group: draft.ab_group.trim() || null,
      variant_label: draft.variant_label.trim() || 'A',
      target_devices: draft.target_devices.length ? draft.target_devices : ['all'],
      target_langs: draft.target_langs.length ? draft.target_langs : ['all'],
      target_paths: targetPaths,
      muted: draft.muted,
      exclude_paths: excludePaths.length ? excludePaths : DEFAULT_EXCLUDE_PATHS,
      priority: Number(draft.priority) || 0,
      starts_at: toIsoOrNull(draft.starts_at),
      ends_at: toIsoOrNull(draft.ends_at),
      active: draft.active,
    };

    setSaving(true);
    const { error } = draft.id
      ? await sb.from('web_ads').update(payload).eq('id', draft.id)
      : await sb.from('web_ads').insert(payload);
    setSaving(false);

    if (error) {
      setMsg({ kind: 'err', text: `Error al guardar: ${error.message}` });
      notifyAdminToast('err', error.message);
      return;
    }

    void logAdminAction('anuncios', draft.id ? 'editar_anuncio' : 'crear_anuncio', draft.title.trim());
    onPrefillConsumed?.();
    const okMsg = draft.id ? 'Anuncio actualizado.' : 'Anuncio creado.';
    setMsg({ kind: 'ok', text: okMsg });
    notifyAdminToast('ok', draft.id ? `Campaña «${draft.title.trim()}» actualizada.` : `Campaña «${draft.title.trim()}» publicada.`);
    setFormOpen(false);
    setDraft(EMPTY_DRAFT);
    await loadAds();
    onChanged?.();
  }

  async function toggleActive(ad: WebAd) {
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb.from('web_ads').update({ active: !ad.active }).eq('id', ad.id);
    if (error) {
      setMsg({ kind: 'err', text: error.message });
      notifyAdminToast('err', error.message);
      return;
    }
    setAds((prev) => prev.map((item) => (item.id === ad.id ? { ...item, active: !item.active } : item)));
    void logAdminAction('anuncios', !ad.active ? 'activar_anuncio' : 'pausar_anuncio', ad.title);
    notifyAdminToast('ok', `${ad.title}: ${!ad.active ? 'activado' : 'pausado'}.`);
    onChanged?.();
  }

  async function deleteAd(ad: WebAd) {
    if (!window.confirm(`¿Eliminar "${ad.title}"?`)) return;
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb.from('web_ads').delete().eq('id', ad.id);
    if (error) {
      setMsg({ kind: 'err', text: error.message });
      notifyAdminToast('err', error.message);
      return;
    }
    setAds((prev) => prev.filter((item) => item.id !== ad.id));
    void logAdminAction('anuncios', 'eliminar_anuncio', ad.title);
    setMsg({ kind: 'ok', text: 'Anuncio eliminado.' });
    notifyAdminToast('ok', `Anuncio «${ad.title}» eliminado.`);
    onChanged?.();
  }

  const snippetToCopy = embedTab === 'api'
    ? buildJsonApiExample(embedProject)
    : buildEmbedCode(embedProject, embedInline);

  async function copyEmbed() {
    try {
      await navigator.clipboard.writeText(snippetToCopy);
      setCopiedCode(true);
      notifyAdminToast('ok', 'Código de integración copiado.');
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      /* fallback */
    }
  }

  return (
    <section className="adm-ads" aria-labelledby="adm-ads-h">
      <div className="adm-card__head">
        <div>
          <h2 id="adm-ads-h" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Icon name="megaphone" size={20} /> Anuncios
          </h2>
          <p className="muted">Control centralizado, alcance único y cero repetición molesta.</p>
        </div>
        <div className="adm-actions">
          <button type="button" className="btn btn--ghost btn--small" onClick={resetQaViews}>
            <Icon name="eye" size={14} /> Restablecer vista QA
          </button>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => void loadAds()} disabled={loading}>
            <Icon name="refresh" size={14} /> {loading ? 'Cargando…' : 'Actualizar'}
          </button>
          <button type="button" className="btn btn--primary btn--small" onClick={openNew}>
            <Icon name="plus" size={14} /> Nuevo anuncio
          </button>
        </div>
      </div>

      {msg && (
        <div className={`adm-alert ${msg.kind === 'ok' ? 'is-ok' : 'is-err'}`} role="status">
          {msg.text}
        </div>
      )}

      <div className="adm-ads-kpis">
        <div className="adm-ads-kpi">
          <div className="adm-ads-kpi__ico"><Icon name="megaphone" size={18} /></div>
          <div className="adm-ads-kpi__body">
            <span className="adm-ads-kpi__label">Anuncios</span>
            <strong className="adm-ads-kpi__val">{totals.total}</strong>
            <span className="adm-ads-kpi__sub">En catálogo</span>
          </div>
        </div>
        <div className="adm-ads-kpi">
          <div className="adm-ads-kpi__ico is-ok"><Icon name="zap" size={18} /></div>
          <div className="adm-ads-kpi__body">
            <span className="adm-ads-kpi__label">En vivo</span>
            <strong className="adm-ads-kpi__val">{totals.active}</strong>
            <span className="adm-ads-kpi__sub">Activos ahora</span>
          </div>
        </div>
        <div className="adm-ads-kpi">
          <div className="adm-ads-kpi__ico"><Icon name="users" size={18} /></div>
          <div className="adm-ads-kpi__body">
            <span className="adm-ads-kpi__label">Personas alcanzadas</span>
            <strong className="adm-ads-kpi__val">{totals.uniqueUsers.toLocaleString('es-ES')}</strong>
            <span className="adm-ads-kpi__sub">{totals.impressions.toLocaleString('es-ES')} vistas totales</span>
          </div>
        </div>
        <div className="adm-ads-kpi">
          <div className="adm-ads-kpi__ico"><Icon name="activity" size={18} /></div>
          <div className="adm-ads-kpi__body">
            <span className="adm-ads-kpi__label">Clics</span>
            <strong className="adm-ads-kpi__val">{totals.clicks.toLocaleString('es-ES')}</strong>
            <span className="adm-ads-kpi__sub">{totals.uniqueClicks.toLocaleString('es-ES')} únicos · CTR {totals.ctr}%</span>
          </div>
        </div>
      </div>

      {formOpen && (
        <div className="adm-card">
          <div className="adm-card__head">
            <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Icon name={draft.id ? 'edit' : 'plus'} size={17} />
              {draft.id ? 'Editar anuncio' : 'Nuevo anuncio'}
            </h3>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setFormOpen(false)}>
              <Icon name="close" size={14} /> Cerrar
            </button>
          </div>

          <div className="adm-ads-form-grid">
            <form onSubmit={saveAd} className="adm-form-stack">
              <fieldset className="adm-fieldset">
                <legend><Icon name="edit" size={14} /> Contenido</legend>
                <div className="adm-form-grid">
                  <label className="field">
                    <span>Título *</span>
                    <input
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      placeholder="Ej. StockDesk"
                      required
                    />
                  </label>
                  <label className="field">
                    <span>Etiqueta</span>
                    <input
                      value={draft.badge}
                      onChange={(e) => setDraft({ ...draft, badge: e.target.value })}
                      placeholder="Nuevo / Oferta"
                    />
                  </label>
                </div>
                <label className="field">
                  <span>Subtítulo</span>
                  <input
                    value={draft.subtitle}
                    onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                    placeholder="Descripción corta..."
                  />
                </label>
                <div className="adm-form-grid">
                  <label className="field">
                    <span>Texto del botón</span>
                    <input
                      value={draft.cta_label}
                      onChange={(e) => setDraft({ ...draft, cta_label: e.target.value })}
                      placeholder="Ver más"
                    />
                  </label>
                  <label className="field">
                    <span>Enlace al pulsar *</span>
                    <input
                      value={draft.target_url}
                      onChange={(e) => setDraft({ ...draft, target_url: e.target.value })}
                      placeholder="https://... o /planes"
                      required
                    />
                  </label>
                </div>
              </fieldset>

              <fieldset className="adm-fieldset">
                <legend><Icon name="image" size={14} /> Multimedia</legend>
                <div className="adm-freq-grid">
                  {MEDIA_ITEMS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={`adm-format-card${draft.media_type === item.value ? ' is-on' : ''}`}
                      onClick={() => setDraft({ ...draft, media_type: item.value })}
                    >
                      <Icon name={item.icon} size={18} />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>

                <div className="adm-upload-box">
                  <div className="adm-upload-row">
                    <div className="adm-tabs" role="tablist" aria-label="Origen del archivo">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mediaMode === 'upload'}
                        className={`adm-tab${mediaMode === 'upload' ? ' is-on' : ''}`}
                        onClick={() => setMediaMode('upload')}
                      >
                        <Icon name="upload" size={14} /> Subir
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mediaMode === 'url'}
                        className={`adm-tab${mediaMode === 'url' ? ' is-on' : ''}`}
                        onClick={() => setMediaMode('url')}
                      >
                        <Icon name="link" size={14} /> URL
                      </button>
                    </div>

                    {mediaMode === 'upload' && (
                      <label className="btn btn--ghost btn--small" style={{ cursor: 'pointer' }}>
                        <Icon name="upload" size={14} /> {uploading ? 'Subiendo…' : 'Elegir archivo'}
                        <input
                          ref={fileRef}
                          type="file"
                          accept="image/*,video/mp4,video/webm,.gif"
                          disabled={uploading}
                          style={{ display: 'none' }}
                          onChange={(e) => void handleFileSelect(e.target.files?.[0] ?? null)}
                        />
                      </label>
                    )}
                  </div>

                  <input
                    value={draft.media_url}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) => ({
                        ...prev,
                        media_url: val,
                        media_type: val.startsWith('https://') || val.startsWith('/') ? inferMediaTypeFromUrl(val) : prev.media_type,
                      }));
                    }}
                    placeholder={mediaMode === 'upload' ? 'Se rellena al subir o pega URL…' : 'https://.../banner.webp'}
                    required
                  />
                </div>
              </fieldset>

              <fieldset className="adm-fieldset">
                <legend><Icon name="layout" size={14} /> Formato y ubicación</legend>
                <div className="adm-format-grid">
                  {FORMAT_ITEMS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={`adm-format-card${draft.placement === item.value ? ' is-on' : ''}`}
                      onClick={() => {
                        const firstPos = POSITION_OPTIONS_BY_PLACEMENT[item.value][0]?.value ?? 'bottom-right';
                        setDraft({ ...draft, placement: item.value, position: firstPos });
                      }}
                    >
                      <Icon name={item.icon} size={18} />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>

                <div className="adm-form-grid">
                  <label className="field">
                    <span>Posición</span>
                    <select
                      value={draft.position}
                      onChange={(e) => setDraft({ ...draft, position: e.target.value as AdPosition })}
                    >
                      {POSITION_OPTIONS_BY_PLACEMENT[draft.placement].map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>Prioridad</span>
                    <input
                      type="number"
                      value={draft.priority}
                      onChange={(e) => setDraft({ ...draft, priority: Number(e.target.value) })}
                    />
                  </label>
                </div>
              </fieldset>

              <fieldset className="adm-fieldset">
                <legend><Icon name="globe" size={14} /> Proyectos donde aparece</legend>
                <div className="adm-tabs" role="radiogroup" aria-label="Alcance">
                  <button
                    type="button"
                    className={`adm-tab${draft.target_mode === 'all' ? ' is-on' : ''}`}
                    onClick={() => setDraft({ ...draft, target_mode: 'all' })}
                  >
                    <Icon name="globe" size={14} /> Todos
                  </button>
                  <button
                    type="button"
                    className={`adm-tab${draft.target_mode === 'selected' ? ' is-on' : ''}`}
                    onClick={() => setDraft({ ...draft, target_mode: 'selected' })}
                  >
                    <Icon name="filter" size={14} /> Seleccionados
                  </button>
                </div>

                {draft.target_mode === 'selected' && (
                  <>
                    <div className="adm-project-chips">
                      {knownProjectSlugs.map((proj) => {
                        const checked = draft.target_projects.includes(proj.slug);
                        return (
                          <label key={proj.slug} className={`adm-chip-check${checked ? ' is-on' : ''}`}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTargetProject(proj.slug)}
                            />
                            <span>{proj.label}</span>
                          </label>
                        );
                      })}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        value={customSlug}
                        onChange={(e) => setCustomSlug(e.target.value)}
                        placeholder="Otro slug (ej. mi-tienda)"
                        aria-label="Añadir slug de proyecto"
                      />
                      <button type="button" className="btn btn--ghost btn--small" onClick={addCustomSlug}>
                        <Icon name="plus" size={14} /> Añadir
                      </button>
                    </div>
                  </>
                )}
              </fieldset>

              <fieldset className="adm-fieldset">
                <legend><Icon name="shield" size={14} /> Frecuencia (sin repetir a la misma persona)</legend>
                <div className="adm-freq-grid">
                  {FREQ_ITEMS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={`adm-format-card${draft.frequency_mode === item.value ? ' is-on' : ''}`}
                      onClick={() => setDraft({ ...draft, frequency_mode: item.value })}
                    >
                      <Icon name={item.icon} size={17} />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>

                <div className="adm-form-grid">
                  <label className="field">
                    <span>Espera inicial (s)</span>
                    <input
                      type="number"
                      min={0}
                      max={300}
                      value={draft.delay_seconds}
                      onChange={(e) => setDraft({ ...draft, delay_seconds: Number(e.target.value) })}
                    />
                  </label>
                  <label className="field">
                    <span>Descanso (horas)</span>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      disabled={draft.frequency_mode !== 'cooldown'}
                      value={draft.cooldown_hours}
                      onChange={(e) => setDraft({ ...draft, cooldown_hours: Number(e.target.value) })}
                    />
                  </label>
                  <label className="field">
                    <span>Auto-cierre (s · 0=manual)</span>
                    <input
                      type="number"
                      min={0}
                      max={180}
                      value={draft.auto_hide_seconds}
                      onChange={(e) => setDraft({ ...draft, auto_hide_seconds: Number(e.target.value) })}
                    />
                  </label>
                  <label className="field">
                    <span>Inicio / Fin (opcional)</span>
                    <input
                      type="datetime-local"
                      aria-label="Fecha de inicio"
                      value={draft.starts_at}
                      onChange={(e) => setDraft({ ...draft, starts_at: e.target.value })}
                    />
                  </label>
                </div>

                <div className="adm-project-chips">
                  <label className={`adm-chip-check${draft.dedupe_across_projects ? ' is-on' : ''}`}>
                    <input
                      type="checkbox"
                      checked={draft.dedupe_across_projects}
                      onChange={(e) => setDraft({ ...draft, dedupe_across_projects: e.target.checked })}
                    />
                    <span>No repetir entre proyectos</span>
                  </label>
                  <label className={`adm-chip-check${draft.active ? ' is-on' : ''}`}>
                    <input
                      type="checkbox"
                      checked={draft.active}
                      onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                    />
                    <span>Publicar activo</span>
                  </label>
                </div>
              </fieldset>

              <fieldset className="adm-fieldset">
                <legend><Icon name="sliders" size={14} /> Segmentación y prueba A/B (opcional)</legend>
                <div className="adm-form-grid">
                  <label className="field">
                    <span>Grupo A/B (50/50 automático)</span>
                    <input
                      value={draft.ab_group}
                      placeholder="Ej. verano-2026"
                      maxLength={40}
                      onChange={(e) => setDraft({ ...draft, ab_group: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span>Variante</span>
                    <select value={draft.variant_label} onChange={(e) => setDraft({ ...draft, variant_label: e.target.value })}>
                      <option value="A">Variante A</option>
                      <option value="B">Variante B</option>
                    </select>
                  </label>
                </div>
                <div className="adm-project-chips" aria-label="Dispositivos objetivo">
                  {DEVICE_OPTIONS.map((dev) => {
                    const checked = draft.target_devices.includes(dev.id);
                    return (
                      <label key={dev.id} className={`adm-chip-check${checked ? ' is-on' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setDraft({ ...draft, target_devices: toggleChip(draft.target_devices, dev.id) })}
                        />
                        <span>{dev.label}</span>
                      </label>
                    );
                  })}
                </div>
                <div className="adm-project-chips" aria-label="Idiomas objetivo">
                  {LANG_OPTIONS.map((lg) => {
                    const checked = draft.target_langs.includes(lg.id);
                    return (
                      <label key={lg.id} className={`adm-chip-check${checked ? ' is-on' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setDraft({ ...draft, target_langs: toggleChip(draft.target_langs, lg.id) })}
                        />
                        <span>{lg.label}</span>
                      </label>
                    );
                  })}
                </div>
                <label className="field" style={{ marginTop: 8 }}>
                  <span>Solo mostrar en estas rutas (opcional, separadas por coma)</span>
                  <input
                    value={draft.target_paths_text}
                    placeholder="Ej.: /planes, /servicios, /webs-para (vacío = cualquier página)"
                    onChange={(e) => setDraft({ ...draft, target_paths_text: e.target.value })}
                  />
                </label>
              </fieldset>

              <div className="adm-actions">
                <button type="submit" className="btn btn--primary" disabled={saving || uploading}>
                  <Icon name="check" size={16} /> {saving ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Publicar anuncio'}
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => setFormOpen(false)}>
                  Cancelar
                </button>
              </div>
            </form>

            <div className="adm-ads-side">
              <AdPreview draft={draft} />
            </div>
          </div>
        </div>
      )}

      <div className="adm-ads-grid">
        <div className="adm-card">
          <div className="adm-card__head">
            <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Icon name="layers" size={17} /> Campañas ({ads.length})
            </h3>
          </div>

          {ads.length === 0 ? (
            <div className="adm-empty">
              <p className="muted">Sin anuncios todavía.</p>
            </div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Anuncio</th>
                    <th>Formato</th>
                    <th>Proyectos</th>
                    <th>Alcance</th>
                    <th>Clics</th>
                    <th>Estado</th>
                    <th aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {ads.map((ad) => {
                    const uniqueUsers = ad.unique_users ?? ad.impressions ?? 0;
                    const uniqueClicks = ad.unique_clicks ?? ad.clicks ?? 0;
                    const base = uniqueUsers > 0 ? uniqueUsers : (ad.impressions || 0);
                    const ctr = base > 0 ? ((uniqueClicks / base) * 100).toFixed(1) : '0.0';
                    const fmtIcon = FORMAT_ITEMS.find((f) => f.value === ad.placement)?.icon ?? 'layers';
                    return (
                      <tr key={ad.id}>
                        <td>
                          <div className="adm-ad-row-meta">
                            <div className="adm-ad-mini-thumb">
                              {ad.media_type === 'video' ? (
                                <Icon name="film" size={16} />
                              ) : (
                                <img src={ad.media_url} alt="" loading="lazy" />
                              )}
                            </div>
                            <div style={{ display: 'grid', gap: 2 }}>
                              <strong>
                                {ad.title}
                                {ad.ab_group ? <span className="tag" style={{ marginLeft: 6 }}>{ad.ab_group} · {ad.variant_label || 'A'}</span> : null}
                              </strong>
                              <small className="muted">
                                {FREQUENCY_LABELS[ad.frequency_mode ?? 'cooldown']}
                              </small>
                              {(statsByAd.get(ad.id) ?? []).length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
                                  {(statsByAd.get(ad.id) ?? []).slice(0, 4).map((st) => (
                                    <span key={st.project} className="tag">{st.project}: {st.unique_users}u / {st.clicks}c</span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Icon name={fmtIcon} size={12} /> {PLACEMENT_LABELS[ad.placement]}
                          </span>
                        </td>
                        <td>
                          {ad.target_mode === 'all' ? (
                            <span className="tag">Todos</span>
                          ) : (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {ad.target_projects.map((p) => (
                                <span key={p} className="tag">{p}</span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="adm-ad-stat">
                            <strong>{uniqueUsers.toLocaleString('es-ES')} pers.</strong>
                            <small>{(ad.impressions || 0).toLocaleString('es-ES')} vistas</small>
                          </div>
                        </td>
                        <td>
                          <div className="adm-ad-stat">
                            <strong>{(ad.clicks || 0).toLocaleString('es-ES')}</strong>
                            <small>{uniqueClicks} únicos · {ctr}%</small>
                          </div>
                        </td>
                        <td>
                          <button
                            type="button"
                            className={`adm-status-pill ${ad.active ? 'is-ok' : 'is-muted'}`}
                            onClick={() => void toggleActive(ad)}
                          >
                            {ad.active ? 'Activo' : 'Pausado'}
                          </button>
                        </td>
                        <td>
                          <div className="adm-actions">
                            <a
                              className="btn btn--ghost btn--small"
                              href={`/?ad_preview=${encodeURIComponent(ad.id)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Vista previa QA sin espera ni cooldown"
                            >
                              <Icon name="eye" size={14} /> QA
                            </a>
                            <button type="button" className="btn btn--ghost btn--small" onClick={() => openEdit(ad)}>
                              <Icon name="edit" size={14} /> Editar
                            </button>
                            <button type="button" className="btn btn--ghost btn--small" aria-label={`Eliminar ${ad.title}`} onClick={() => void deleteAd(ad)}>
                              <Icon name="trash" size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {abGroups.length > 0 && (
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--line, #e5e7eb)' }}>
              <h4 style={{ margin: '0 0 8px' }}>Comparativa visual A/B (CTR único)</h4>
              <div className="ab-bars-grid">
                {abGroups.map(([group, items]) => {
                  const scored = items
                    .map((item) => {
                      const base = item.unique_users ?? item.impressions ?? 0;
                      const clicks = item.unique_clicks ?? item.clicks ?? 0;
                      const rate = base > 0 ? (clicks / base) * 100 : 0;
                      return { item, base, clicks, rate };
                    })
                    .sort((a, b) => b.rate - a.rate);
                  const best = scored[0];
                  const maxRate = Math.max(...scored.map((s) => s.rate), 1);
                  return (
                    <div key={group} className="ab-group-card">
                      <strong>{group}</strong>
                      {scored.map((s) => {
                        const isWinner = s.item.id === best.item.id && s.base > 0;
                        const barWidth = Math.max(4, Math.round((s.rate / maxRate) * 100));
                        return (
                          <div key={s.item.id} className={`ab-bar-row${isWinner ? ' is-winner' : ''}`}>
                            <div className="ab-bar-row__meta">
                              <span>
                                <strong>{s.item.variant_label || 'A'}</strong> · {s.item.title}
                                {isWinner && <em className="ab-win-pill">Ganadora</em>}
                              </span>
                              <span>{s.clicks}/{s.base} ({s.rate.toFixed(1)}%)</span>
                            </div>
                            <div className="ab-bar-track" aria-hidden="true">
                              <span style={{ width: `${s.base > 0 ? barWidth : 0}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="adm-card">
          <div className="adm-card__head">
            <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Icon name="code" size={17} /> Conectar proyectos
            </h3>
          </div>

          <div className="adm-code-tabs" role="tablist" aria-label="Modo de integración">
            <button
              type="button"
              role="tab"
              aria-selected={embedTab === 'script'}
              className={`adm-tab${embedTab === 'script' ? ' is-on' : ''}`}
              onClick={() => setEmbedTab('script')}
            >
              <Icon name="globe" size={14} /> Web (1 línea)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={embedTab === 'api'}
              className={`adm-tab${embedTab === 'api' ? ' is-on' : ''}`}
              onClick={() => setEmbedTab('api')}
            >
              <Icon name="code" size={14} /> Apps / API JSON
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={embedTab === 'sites'}
              className={`adm-tab${embedTab === 'sites' ? ' is-on' : ''}`}
              onClick={() => setEmbedTab('sites')}
            >
              <Icon name="checkCircle" size={14} /> Estado
            </button>
          </div>

          {embedTab === 'sites' ? (
            <div className="adm-form-stack">
              <div className="adm-card__head" style={{ marginBottom: 4 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <span className="adm-status-pill is-ok">{statusCounts.connected} conectados</span>
                  <span className="adm-status-pill is-ready">{statusCounts.ready} código listo</span>
                  <span className="adm-status-pill is-muted">{statusCounts.missing} sin detectar</span>
                  {verifiedAt && (
                    <small style={{ color: 'var(--muted)', fontSize: '0.75rem' }}>
                      Comprobado {new Date(verifiedAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                    </small>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  onClick={() => void runVerification()}
                  disabled={verifying}
                >
                  <Icon name="refresh" size={14} /> {verifying ? 'Verificando…' : 'Verificar ahora'}
                </button>
              </div>

              {verifyError && (
                <div className="adm-alert is-err" role="status">{verifyError}</div>
              )}

              <div className="adm-ad-status-list">
                {statusRows.map((row) => {
                  const badge = VERIFY_BADGE[row.status];
                  const shortHost = row.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
                  return (
                    <div key={row.slug} className="adm-ad-status-item">
                      <div className="adm-ad-status-meta">
                        <span>
                          <strong>{row.title}</strong> · <code>{row.slug}</code>
                        </span>
                        <small>{row.detail}</small>
                        {shortHost && (
                          <small>
                            <a href={row.url} target="_blank" rel="noopener noreferrer">{shortHost}</a>
                            {row.impressions > 0 ? ` · ${row.impressions} vistas · ${row.clicks} clics` : ''}
                          </small>
                        )}
                      </div>
                      <span className={`adm-status-pill ${badge.cls}`}>
                        <Icon name={badge.icon} size={12} /> {badge.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="adm-form-stack">
              <div className="adm-form-grid">
                <label className="field">
                  <span>Proyecto</span>
                  <select value={embedProject} onChange={(e) => setEmbedProject(e.target.value)}>
                    {knownProjectSlugs.map((p) => (
                      <option key={p.slug} value={p.slug}>{p.label}</option>
                    ))}
                  </select>
                </label>
                {embedTab === 'script' && (
                  <label className="adm-chip-check" style={{ alignSelf: 'end' }}>
                    <input type="checkbox" checked={embedInline} onChange={(e) => setEmbedInline(e.target.checked)} />
                    <span>+ slot integrado</span>
                  </label>
                )}
              </div>

              <pre className="adm-code-pre" data-copiable><code>{snippetToCopy}</code></pre>

              <button type="button" className="btn btn--ghost btn--small" onClick={() => void copyEmbed()}>
                <Icon name="copy" size={14} /> {copiedCode ? 'Copiado' : 'Copiar código'}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
