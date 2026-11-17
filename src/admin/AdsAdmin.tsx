// Gestión visual de anuncios multi-proyecto en /admin (alcance único, frecuencia anti-repetición e integración externa).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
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
  type AdFrequencyMode,
  type AdMediaType,
  type AdPlacement,
  type AdPosition,
  type AdTargetMode,
  type WebAd,
} from '../lib/ads';
import { getSupabase } from '../lib/supabase';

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
  muted: true,
  exclude_paths_text: DEFAULT_EXCLUDE_PATHS.join(', '),
  priority: 10,
  starts_at: '',
  ends_at: '',
  active: true,
};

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

const BUILTIN_INTEGRATED = new Set(['studiolexair', 'avs', 'lexairdownload']);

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

export function AdsAdmin({ onChanged }: { onChanged?: () => void } = {}) {
  const [ads, setAds] = useState<WebAd[]>([]);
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

  async function loadAds(silent = false) {
    const sb = getSupabase();
    if (!sb) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    const { data, error } = await sb
      .from('web_ads')
      .select('*')
      .order('priority', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) {
      setMsg({ kind: 'err', text: `Error al cargar anuncios: ${error.message}` });
    } else if (Array.isArray(data)) {
      setAds(data as WebAd[]);
    }
    if (!silent) setLoading(false);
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

  const knownProjectSlugs = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of KNOWN_AD_PROJECTS) map.set(p.slug, p.label);
    for (const s of draft.target_projects) {
      if (!map.has(s)) map.set(s, s);
    }
    return Array.from(map.entries()).map(([slug, label]) => ({ slug, label }));
  }, [draft.target_projects]);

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
      return;
    }

    setMsg({ kind: 'ok', text: draft.id ? 'Anuncio actualizado.' : 'Anuncio creado.' });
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
      return;
    }
    setAds((prev) => prev.map((item) => (item.id === ad.id ? { ...item, active: !item.active } : item)));
    onChanged?.();
  }

  async function deleteAd(ad: WebAd) {
    if (!window.confirm(`¿Eliminar "${ad.title}"?`)) return;
    const sb = getSupabase();
    if (!sb) return;
    const { error } = await sb.from('web_ads').delete().eq('id', ad.id);
    if (error) {
      setMsg({ kind: 'err', text: error.message });
      return;
    }
    setAds((prev) => prev.filter((item) => item.id !== ad.id));
    setMsg({ kind: 'ok', text: 'Anuncio eliminado.' });
    onChanged?.();
  }

  const snippetToCopy = embedTab === 'api'
    ? buildJsonApiExample(embedProject)
    : buildEmbedCode(embedProject, embedInline);

  async function copyEmbed() {
    try {
      await navigator.clipboard.writeText(snippetToCopy);
      setCopiedCode(true);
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
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void loadAds()} disabled={loading}>
            <Icon name="refresh" size={14} /> {loading ? 'Cargando…' : 'Actualizar'}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={openNew}>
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
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setFormOpen(false)}>
              <Icon name="close" size={14} /> Cerrar
            </button>
          </div>

          <div className="adm-ads-grid">
            <form onSubmit={saveAd} className="adm-form-stack">
              <fieldset className="adm-fieldset">
                <legend><Icon name="edit" size={14} /> Contenido</legend>
                <div className="adm-form-grid">
                  <label className="field">
                    <span>Título *</span>
                    <input
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      placeholder="Ej. Stock Desk 2.0"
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
                      <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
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
                      <button type="button" className="btn btn-outline btn-sm" onClick={addCustomSlug}>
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

              <div className="adm-actions">
                <button type="submit" className="btn btn-primary" disabled={saving || uploading}>
                  <Icon name="check" size={16} /> {saving ? 'Guardando…' : draft.id ? 'Guardar cambios' : 'Publicar anuncio'}
                </button>
                <button type="button" className="btn btn-outline" onClick={() => setFormOpen(false)}>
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
                              <strong>{ad.title}</strong>
                              <small className="muted">
                                {FREQUENCY_LABELS[ad.frequency_mode ?? 'cooldown']}
                              </small>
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
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => openEdit(ad)}>
                              <Icon name="edit" size={14} /> Editar
                            </button>
                            <button type="button" className="btn btn-outline btn-sm" aria-label={`Eliminar ${ad.title}`} onClick={() => void deleteAd(ad)}>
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
            <div className="adm-ad-status-list">
              {KNOWN_AD_PROJECTS.map((p) => {
                const integrated = BUILTIN_INTEGRATED.has(p.slug);
                return (
                  <div key={p.slug} className="adm-ad-status-item">
                    <span><strong>{p.label}</strong> · <code>{p.slug}</code></span>
                    <span className={`adm-status-pill ${integrated ? 'is-ok' : 'is-muted'}`}>
                      {integrated ? 'Conectado' : 'Pegar script/API'}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="adm-form-stack">
              <div className="adm-form-grid">
                <label className="field">
                  <span>Proyecto</span>
                  <select value={embedProject} onChange={(e) => setEmbedProject(e.target.value)}>
                    {KNOWN_AD_PROJECTS.map((p) => (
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

              <pre className="adm-code-pre"><code>{snippetToCopy}</code></pre>

              <button type="button" className="btn btn-outline btn-sm" onClick={() => void copyEmbed()}>
                <Icon name="copy" size={14} /> {copiedCode ? 'Copiado' : 'Copiar código'}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
