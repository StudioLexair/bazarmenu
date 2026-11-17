// Gestión de anuncios multi-proyecto en /admin: creación de anuncios propios o de proyectos
// con imagen, GIF o vídeo (subida a Supabase Storage o URL externa), reglas anti-molestia
// completamente ajustables, vista previa en vivo y generador de script para sitios externos.
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import {
  ADS_MEDIA_MAX_BYTES,
  ADS_MEDIA_WARN_BYTES,
  buildEmbedCode,
  DEFAULT_EXCLUDE_PATHS,
  inferMediaTypeFromUrl,
  isAdWithinWindow,
  isSafeAdUrl,
  KNOWN_AD_PROJECTS,
  PLACEMENT_LABELS,
  POSITION_OPTIONS_BY_PLACEMENT,
  uploadAdMedia,
  type AdMediaType,
  type AdPlacement,
  type AdPosition,
  type AdTargetMode,
  type AdTargetOption,
  type WebAd,
} from '../lib/ads';
import { getSupabase } from '../lib/supabase';

interface AdFormState {
  id: string | null;
  project_slug: string;
  title: string;
  subtitle: string;
  badge: string;
  media_type: AdMediaType;
  media_url: string;
  poster_url: string;
  cta_label: string;
  target_url: string;
  target_mode: AdTargetMode;
  target_projects: string[];
  placement: AdPlacement;
  position: AdPosition;
  delay_seconds: number;
  cooldown_hours: number;
  max_views_per_session: number;
  auto_hide_seconds: number;
  muted: boolean;
  exclude_paths_text: string;
  priority: number;
  starts_at: string;
  ends_at: string;
  active: boolean;
}

function emptyForm(): AdFormState {
  return {
    id: null,
    project_slug: '',
    title: '',
    subtitle: '',
    badge: 'Nuevo',
    media_type: 'image',
    media_url: '',
    poster_url: '',
    cta_label: 'Ver más',
    target_url: '',
    target_mode: 'all',
    target_projects: ['studiolexair'],
    placement: 'corner',
    position: 'bottom-right',
    delay_seconds: 6,
    cooldown_hours: 24,
    max_views_per_session: 1,
    auto_hide_seconds: 0,
    muted: true,
    exclude_paths_text: DEFAULT_EXCLUDE_PATHS.join(', '),
    priority: 10,
    starts_at: '',
    ends_at: '',
    active: true,
  };
}

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocal(val: string): string | null {
  const t = val.trim();
  if (!t) return null;
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function adStatusLabel(ad: WebAd): { text: string; tone: 'live' | 'warn' | 'muted' } {
  if (!ad.active) return { text: 'Pausado', tone: 'muted' };
  const now = Date.now();
  if (ad.starts_at && Date.parse(ad.starts_at) > now) return { text: 'Programado', tone: 'warn' };
  if (ad.ends_at && Date.parse(ad.ends_at) <= now) return { text: 'Caducado', tone: 'muted' };
  return isAdWithinWindow(ad, now) ? { text: 'En vivo', tone: 'live' } : { text: 'Pausado', tone: 'muted' };
}

function AdLivePreview({ form }: { form: AdFormState }) {
  const [previewMuted, setPreviewMuted] = useState(form.muted);
  useEffect(() => setPreviewMuted(form.muted), [form.muted]);

  const title = form.title.trim() || 'Título de tu anuncio';
  const subtitle = form.subtitle.trim() || 'Descripción breve y clara sin interrumpir al visitante.';
  const cta = form.cta_label.trim() || 'Ver más';
  const hasMedia = isSafeAdUrl(form.media_url);

  return (
    <div className="adm-ad-preview">
      <div className="adm-ad-preview__head">
        <strong>Vista previa en vivo ({PLACEMENT_LABELS[form.placement]})</strong>
        <span className="adm-small adm-muted">
          Espera {form.delay_seconds}s · Descanso {form.cooldown_hours}h al cerrar
        </span>
      </div>

      <div className={`adm-ad-stage is-${form.placement}`}>
        {form.placement === 'banner' ? (
          <div className="site-ad site-ad--banner adm-ad-mock">
            <div className="site-ad__thumb">
              {hasMedia ? (
                form.media_type === 'video' ? (
                  <video src={form.media_url} poster={form.poster_url || undefined} autoPlay loop muted playsInline />
                ) : (
                  <img src={form.media_url} alt="" />
                )
              ) : (
                <div className="adm-ad-placeholder"><Icon name="megaphone" size={18} /></div>
              )}
            </div>
            <div className="site-ad__banner-text">
              <strong>{form.badge ? `${form.badge} · ` : ''}{title}</strong>
              <span>{subtitle}</span>
            </div>
            <span className="site-ad__cta">{cta}</span>
            <span className="site-ad__close" aria-hidden="true"><Icon name="close" size={14} /></span>
          </div>
        ) : (
          <div className={`site-ad adm-ad-mock ${form.placement === 'inline' ? 'site-ad--inline' : 'site-ad--corner'}`}>
            <div className="site-ad__media-wrap">
              <div className="site-ad__media">
                {form.badge.trim() && <span className="site-ad__badge">{form.badge.trim()}</span>}
                {hasMedia ? (
                  form.media_type === 'video' ? (
                    <>
                      <video src={form.media_url} poster={form.poster_url || undefined} autoPlay loop muted={previewMuted} playsInline />
                      <button type="button" className="site-ad__mute" onClick={() => setPreviewMuted((m) => !m)}>
                        {previewMuted ? 'Activar audio' : 'Silenciar'}
                      </button>
                    </>
                  ) : (
                    <img src={form.media_url} alt={title} />
                  )
                ) : (
                  <div className="adm-ad-placeholder">
                    <Icon name="megaphone" size={28} />
                    <span>Sube imagen, GIF o vídeo</span>
                  </div>
                )}
              </div>
              <span className="site-ad__close site-ad__close--overlay" aria-hidden="true">
                <Icon name="close" size={14} />
              </span>
            </div>
            <div className="site-ad__body">
              <h3>{title}</h3>
              {subtitle && <p>{subtitle}</p>}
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

export function AdsAdmin({ onChanged }: { onChanged?: () => void }) {
  const sb = getSupabase();
  const [ads, setAds] = useState<WebAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<AdTargetOption[]>(KNOWN_AD_PROJECTS);
  const [form, setForm] = useState<AdFormState>(emptyForm);
  const [mediaSource, setMediaSource] = useState<'upload' | 'url'>('upload');
  const [uploading, setUploading] = useState(false);
  const [uploadNote, setUploadNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [customSlugInput, setCustomSlugInput] = useState('');
  const [embedSlug, setEmbedSlug] = useState('pequemodas');
  const [includeInlineSlot, setIncludeInlineSlot] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  const loadAll = useCallback(async () => {
    if (!sb) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [{ data: adRows, error: adErr }, { data: projRows }] = await Promise.all([
        sb.from('web_ads').select('*').order('priority', { ascending: false }).order('created_at', { ascending: false }),
        sb.from('web_projects').select('slug, title, project_url, image_url, description').eq('active', true).order('sort_order', { ascending: true }),
      ]);
      if (adErr) throw adErr;
      setAds((adRows ?? []) as WebAd[]);
      if (Array.isArray(projRows) && projRows.length) {
        const merged = new Map<string, AdTargetOption>();
        merged.set('studiolexair', KNOWN_AD_PROJECTS[0]);
        for (const p of KNOWN_AD_PROJECTS.slice(1)) merged.set(p.slug, p);
        for (const p of projRows as Array<{ slug: string; title: string; project_url: string }>) {
          merged.set(p.slug, { slug: p.slug, label: p.title, url: p.project_url });
        }
        setProjects(Array.from(merged.values()));
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No pudimos cargar los anuncios.');
    } finally {
      setLoading(false);
    }
  }, [sb]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const totals = useMemo(() => {
    const activeNow = ads.filter((a) => isAdWithinWindow(a)).length;
    const impressions = ads.reduce((s, a) => s + Number(a.impressions || 0), 0);
    const clicks = ads.reduce((s, a) => s + Number(a.clicks || 0), 0);
    const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(1) : '0.0';
    return { total: ads.length, activeNow, impressions, clicks, ctr };
  }, [ads]);

  const applyProjectPreset = async (slug: string) => {
    setForm((f) => ({ ...f, project_slug: slug }));
    if (!slug) return;
    if (slug === 'studiolexair') {
      setForm((f) => ({
        ...f,
        project_slug: slug,
        title: f.title || 'Crea tu web o catálogo profesional con Studio Lexair',
        subtitle: f.subtitle || 'Planes claros en CUP, entregas rápidas y sistemas a medida.',
        cta_label: 'Ver planes',
        target_url: 'https://studiolexair.ddns.net/planes',
        media_url: f.media_url || 'https://studiolexair.ddns.net/brand/hero-editorial.webp',
        media_type: 'image',
      }));
      return;
    }
    if (sb) {
      const { data } = await sb
        .from('web_projects')
        .select('title, description, project_url, image_url')
        .eq('slug', slug)
        .maybeSingle();
      if (data) {
        const imgUrl = data.image_url?.startsWith('/')
          ? `https://studiolexair.ddns.net${data.image_url}`
          : (data.image_url ?? '');
        setForm((f) => ({
          ...f,
          project_slug: slug,
          title: data.title ?? f.title,
          subtitle: (data.description ?? '').slice(0, 140),
          target_url: data.project_url ?? f.target_url,
          media_url: imgUrl || f.media_url,
          media_type: imgUrl ? inferMediaTypeFromUrl(imgUrl) : f.media_type,
        }));
        return;
      }
    }
    const found = projects.find((p) => p.slug === slug);
    if (found) {
      setForm((f) => ({
        ...f,
        project_slug: slug,
        title: found.label,
        target_url: found.url,
      }));
    }
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setErr(null);
    setUploadNote(null);
    if (file.size > ADS_MEDIA_MAX_BYTES) {
      setErr(`El archivo pesa ${(file.size / 1048576).toFixed(1)} MB (máximo 15 MB). Para vídeos pesados, cambia a "Pegar enlace externo".`);
      return;
    }
    setUploading(true);
    try {
      const { url, mediaType } = await uploadAdMedia(file);
      setForm((f) => ({ ...f, media_url: url, media_type: mediaType }));
      const mb = file.size / 1048576;
      setUploadNote(
        file.size > ADS_MEDIA_WARN_BYTES
          ? `Archivo subido (${mb.toFixed(1)} MB). Consejo: los archivos ligeros (< 5 MB) cuidan tus 5 GB/mes en Supabase Free.`
          : `Archivo subido (${mb.toFixed(2)} MB) a Supabase Storage.`,
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudo subir el archivo.');
    } finally {
      setUploading(false);
    }
  };

  const setPlacement = (placement: AdPlacement) => {
    const validPositions = POSITION_OPTIONS_BY_PLACEMENT[placement];
    const nextPos = validPositions.some((p) => p.value === form.position)
      ? form.position
      : validPositions[0].value;
    setForm((f) => ({
      ...f,
      placement,
      position: nextPos,
      // Sugerencia inteligente para no molestar en modal si estaba en default 24h
      cooldown_hours: placement === 'modal' && f.cooldown_hours < 72 ? 120 : f.cooldown_hours,
    }));
  };

  const toggleTargetProject = (slug: string) => {
    setForm((f) => {
      const has = f.target_projects.includes(slug);
      return {
        ...f,
        target_projects: has
          ? f.target_projects.filter((s) => s !== slug)
          : [...f.target_projects, slug],
      };
    });
  };

  const addCustomProjectSlug = () => {
    const clean = customSlugInput.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (clean.length < 2) return;
    if (!projects.some((p) => p.slug === clean)) {
      setProjects((prev) => [...prev, { slug: clean, label: `${clean} (externo)`, url: '' }]);
    }
    setForm((f) => ({
      ...f,
      target_projects: f.target_projects.includes(clean) ? f.target_projects : [...f.target_projects, clean],
    }));
    setCustomSlugInput('');
  };

  const applyCourtesyPreset = (preset: 'suave' | 'equilibrado' | 'modal') => {
    if (preset === 'suave') {
      setForm((f) => ({ ...f, placement: 'corner', position: 'bottom-right', delay_seconds: 8, cooldown_hours: 48, max_views_per_session: 1, auto_hide_seconds: 25 }));
    } else if (preset === 'equilibrado') {
      setForm((f) => ({ ...f, placement: 'corner', position: 'bottom-right', delay_seconds: 5, cooldown_hours: 24, max_views_per_session: 1, auto_hide_seconds: 0 }));
    } else {
      setForm((f) => ({ ...f, placement: 'modal', position: 'top', delay_seconds: 10, cooldown_hours: 168, max_views_per_session: 1, auto_hide_seconds: 0 }));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    setErr(null);
    setMsg(null);

    if (form.title.trim().length < 2) {
      setErr('Escribe un título de al menos 2 caracteres.');
      return;
    }
    if (!isSafeAdUrl(form.media_url)) {
      setErr('Indica una imagen, GIF o vídeo válido (subido o enlace https://).');
      return;
    }
    if (!isSafeAdUrl(form.target_url)) {
      setErr('El enlace destino debe comenzar por https:// o /.');
      return;
    }
    if (form.target_mode === 'selected' && form.target_projects.length === 0) {
      setErr('Marca al menos un proyecto destino o selecciona "Todos los proyectos".');
      return;
    }

    const excludePaths = form.exclude_paths_text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim(),
      badge: form.badge.trim(),
      media_type: form.media_type,
      media_url: form.media_url.trim(),
      poster_url: form.poster_url.trim() || null,
      cta_label: form.cta_label.trim() || 'Ver más',
      target_url: form.target_url.trim(),
      project_slug: form.project_slug || null,
      target_mode: form.target_mode,
      target_projects: form.target_projects,
      placement: form.placement,
      position: form.position,
      delay_seconds: Math.max(0, Math.min(120, Number(form.delay_seconds) || 0)),
      cooldown_hours: Math.max(1, Math.min(720, Number(form.cooldown_hours) || 24)),
      max_views_per_session: Math.max(1, Math.min(10, Number(form.max_views_per_session) || 1)),
      auto_hide_seconds: Math.max(0, Math.min(300, Number(form.auto_hide_seconds) || 0)),
      muted: form.muted,
      exclude_paths: excludePaths.length ? excludePaths : DEFAULT_EXCLUDE_PATHS,
      priority: Number(form.priority) || 10,
      starts_at: fromDatetimeLocal(form.starts_at),
      ends_at: fromDatetimeLocal(form.ends_at),
      active: form.active,
    };

    setSaving(true);
    try {
      if (form.id) {
        const { error } = await sb.from('web_ads').update(payload).eq('id', form.id);
        if (error) throw error;
        setMsg('Anuncio actualizado en vivo.');
      } else {
        const { error } = await sb.from('web_ads').insert(payload);
        if (error) throw error;
        setMsg('Anuncio creado y publicado según tu programación.');
      }
      setForm(emptyForm());
      setUploadNote(null);
      await loadAll();
      onChanged?.();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'No pudimos guardar el anuncio.');
    } finally {
      setSaving(false);
    }
  };

  const editAd = (ad: WebAd) => {
    setForm({
      id: ad.id,
      project_slug: ad.project_slug ?? '',
      title: ad.title,
      subtitle: ad.subtitle ?? '',
      badge: ad.badge ?? '',
      media_type: ad.media_type,
      media_url: ad.media_url,
      poster_url: ad.poster_url ?? '',
      cta_label: ad.cta_label,
      target_url: ad.target_url,
      target_mode: ad.target_mode,
      target_projects: ad.target_projects ?? [],
      placement: ad.placement,
      position: ad.position,
      delay_seconds: ad.delay_seconds,
      cooldown_hours: ad.cooldown_hours,
      max_views_per_session: ad.max_views_per_session,
      auto_hide_seconds: ad.auto_hide_seconds,
      muted: ad.muted,
      exclude_paths_text: (ad.exclude_paths ?? DEFAULT_EXCLUDE_PATHS).join(', '),
      priority: ad.priority,
      starts_at: toDatetimeLocal(ad.starts_at),
      ends_at: toDatetimeLocal(ad.ends_at),
      active: ad.active,
    });
    setMediaSource(ad.media_url.includes('/storage/v1/object/public/ads-media/') ? 'upload' : 'url');
    setMsg(null);
    setErr(null);
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  };

  const toggleActive = async (ad: WebAd) => {
    if (!sb) return;
    const { error } = await sb.from('web_ads').update({ active: !ad.active }).eq('id', ad.id);
    if (error) {
      setErr(error.message);
      return;
    }
    await loadAll();
    onChanged?.();
  };

  const removeAd = async (ad: WebAd) => {
    if (!sb) return;
    if (typeof window !== 'undefined' && !window.confirm(`¿Eliminar el anuncio "${ad.title}"?`)) return;
    const { error } = await sb.from('web_ads').delete().eq('id', ad.id);
    if (error) {
      setErr(error.message);
      return;
    }
    if (form.id === ad.id) setForm(emptyForm());
    await loadAll();
    onChanged?.();
  };

  const embedSnippet = buildEmbedCode(embedSlug, includeInlineSlot);

  return (
    <div className="adm-ads">
      <section className="adm-mini-stats" aria-label="Resumen de anuncios">
        <div className="adm-mini-stat">
          <span className="adm-small adm-muted">Anuncios creados</span>
          <strong>{totals.total}</strong>
        </div>
        <div className="adm-mini-stat">
          <span className="adm-small adm-muted">Activos ahora</span>
          <strong>{totals.activeNow}</strong>
        </div>
        <div className="adm-mini-stat">
          <span className="adm-small adm-muted">Impresiones</span>
          <strong>{totals.impressions.toLocaleString('es-ES')}</strong>
        </div>
        <div className="adm-mini-stat">
          <span className="adm-small adm-muted">Clics · CTR</span>
          <strong>{totals.clicks.toLocaleString('es-ES')} ({totals.ctr}%)</strong>
        </div>
      </section>

      <div className="adm-ads-grid">
        <form className="adm-card" onSubmit={handleSubmit}>
          <div className="adm-tier-editor__head">
            <div>
              <h2>{form.id ? 'Editar anuncio' : 'Nuevo anuncio multi-proyecto'}</h2>
              <p className="adm-muted adm-small">
                Promociona tus proyectos o crea avisos personalizados con imagen, GIF o vídeo sin molestar al visitante.
              </p>
            </div>
            {form.id && (
              <button type="button" className="btn btn--ghost btn--small" onClick={() => setForm(emptyForm())}>
                Cancelar edición
              </button>
            )}
          </div>

          <label className="field">
            <span>Cargar datos desde un proyecto (opcional)</span>
            <select value={form.project_slug} onChange={(e) => void applyProjectPreset(e.target.value)}>
              <option value="">Anuncio 100 % personalizado…</option>
              {projects.map((p) => (
                <option key={p.slug} value={p.slug}>{p.label}</option>
              ))}
            </select>
          </label>

          <div className="adm-form-grid">
            <label className="field">
              <span>Título del anuncio *</span>
              <input
                type="text"
                required
                maxLength={90}
                value={form.title}
                placeholder="Ej. Descarga AVS gratis en Android"
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Etiqueta corta (badge)</span>
              <input
                type="text"
                maxLength={32}
                value={form.badge}
                placeholder="Nuevo / Promo / App"
                onChange={(e) => setForm((f) => ({ ...f, badge: e.target.value }))}
              />
            </label>
          </div>

          <label className="field">
            <span>Descripción breve (opcional)</span>
            <textarea
              rows={2}
              maxLength={240}
              value={form.subtitle}
              placeholder="Dos cuentas en un mismo Android, rápido y sin publicidad invasiva."
              onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
            />
          </label>

          <div className="adm-form-grid">
            <label className="field">
              <span>Texto del botón *</span>
              <input
                type="text"
                required
                maxLength={40}
                value={form.cta_label}
                onChange={(e) => setForm((f) => ({ ...f, cta_label: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Enlace destino (`https://` o `/ruta`) *</span>
              <input
                type="text"
                required
                value={form.target_url}
                placeholder="https://studiolexair.ddns.net/avs/"
                onChange={(e) => setForm((f) => ({ ...f, target_url: e.target.value }))}
              />
            </label>
          </div>

          <fieldset className="adm-fieldset">
            <legend>Imagen, GIF o vídeo</legend>
            <div className="adm-toolbar">
              <div className="seg" role="tablist" aria-label="Origen de multimedia">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mediaSource === 'upload'}
                  className={`seg__btn${mediaSource === 'upload' ? ' is-on' : ''}`}
                  onClick={() => setMediaSource('upload')}
                >
                  Subir archivo
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mediaSource === 'url'}
                  className={`seg__btn${mediaSource === 'url' ? ' is-on' : ''}`}
                  onClick={() => setMediaSource('url')}
                >
                  Pegar URL externa
                </button>
              </div>
              <label className="adm-inline-field">
                <span className="adm-small adm-muted">Tipo:</span>
                <select
                  value={form.media_type}
                  onChange={(e) => setForm((f) => ({ ...f, media_type: e.target.value as AdMediaType }))}
                >
                  <option value="image">Imagen (WebP/PNG/JPG)</option>
                  <option value="gif">GIF animado</option>
                  <option value="video">Vídeo (MP4/WebM)</option>
                </select>
              </label>
            </div>

            {mediaSource === 'upload' ? (
              <div className="adm-upload-box">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,video/webm"
                  disabled={uploading}
                  onChange={(e) => void handleFileUpload(e.target.files?.[0])}
                />
                <span className="adm-small adm-muted">
                  {uploading ? 'Subiendo archivo a Supabase Storage…' : 'Acepta PNG, JPG, WebP, GIF, MP4 o WebM (máx. 15 MB; recomendado ≤ 5 MB).'}
                </span>
                {uploadNote && <span className="adm-small adm-ok">{uploadNote}</span>}
              </div>
            ) : null}

            <div className="adm-form-grid">
              <label className="field">
                <span>URL del recurso *</span>
                <input
                  type="text"
                  required
                  value={form.media_url}
                  placeholder="https://.../archivo.webp o .gif o .mp4"
                  onChange={(e) => {
                    const nextUrl = e.target.value;
                    setForm((f) => ({
                      ...f,
                      media_url: nextUrl,
                      media_type: nextUrl ? inferMediaTypeFromUrl(nextUrl) : f.media_type,
                    }));
                  }}
                />
              </label>
              {form.media_type === 'video' && (
                <label className="field">
                  <span>Imagen póster del vídeo (opcional)</span>
                  <input
                    type="text"
                    value={form.poster_url}
                    placeholder="https://.../portada.webp"
                    onChange={(e) => setForm((f) => ({ ...f, poster_url: e.target.value }))}
                  />
                </label>
              )}
            </div>
          </fieldset>

          <fieldset className="adm-fieldset">
            <legend>¿En qué proyectos se mostrará?</legend>
            <div className="adm-checks">
              <label className="check">
                <input
                  type="radio"
                  name="ad-target-mode"
                  checked={form.target_mode === 'all'}
                  onChange={() => setForm((f) => ({ ...f, target_mode: 'all' }))}
                />
                <span>En todos los proyectos</span>
              </label>
              <label className="check">
                <input
                  type="radio"
                  name="ad-target-mode"
                  checked={form.target_mode === 'selected'}
                  onChange={() => setForm((f) => ({ ...f, target_mode: 'selected' }))}
                />
                <span>Solo en proyectos seleccionados</span>
              </label>
            </div>

            {form.target_mode === 'selected' && (
              <>
                <div className="adm-project-chips">
                  {projects.map((p) => {
                    const checked = form.target_projects.includes(p.slug);
                    return (
                      <label key={p.slug} className={`adm-chip-check${checked ? ' is-on' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTargetProject(p.slug)}
                        />
                        <span>{p.label}</span>
                      </label>
                    );
                  })}
                </div>
                <div className="adm-toolbar">
                  <input
                    type="text"
                    placeholder="Añadir otro slug de proyecto (ej. mi-tienda)"
                    value={customSlugInput}
                    onChange={(e) => setCustomSlugInput(e.target.value)}
                  />
                  <button type="button" className="btn btn--ghost btn--small" onClick={addCustomProjectSlug}>
                    <Icon name="plus" size={14} /> Añadir proyecto
                  </button>
                </div>
              </>
            )}
          </fieldset>

          <fieldset className="adm-fieldset">
            <legend>Formato y reglas para no molestar al usuario</legend>
            <div className="adm-tier-editor__presets">
              <span className="adm-small adm-muted">Ajuste rápido:</span>
              <button type="button" className="btn btn--ghost btn--small" onClick={() => applyCourtesyPreset('suave')}>
                Muy discreto (8s · 48h)
              </button>
              <button type="button" className="btn btn--ghost btn--small" onClick={() => applyCourtesyPreset('equilibrado')}>
                Equilibrado (5s · 24h)
              </button>
              <button type="button" className="btn btn--ghost btn--small" onClick={() => applyCourtesyPreset('modal')}>
                Modal lanzamiento (10s · 7 días)
              </button>
            </div>

            <div className="adm-form-grid">
              <label className="field">
                <span>Formato visual</span>
                <select value={form.placement} onChange={(e) => setPlacement(e.target.value as AdPlacement)}>
                  <option value="corner">Mini-tarjeta en esquina</option>
                  <option value="banner">Barra delgada (arriba o abajo)</option>
                  <option value="inline">Bloque integrado en página</option>
                  <option value="modal">Ventana modal ocasional</option>
                </select>
              </label>

              <label className="field">
                <span>Posición</span>
                <select value={form.position} onChange={(e) => setForm((f) => ({ ...f, position: e.target.value as AdPosition }))}>
                  {POSITION_OPTIONS_BY_PLACEMENT[form.placement].map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Esperar al entrar (seg)</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={form.delay_seconds}
                  onChange={(e) => setForm((f) => ({ ...f, delay_seconds: Number(e.target.value) }))}
                />
              </label>

              <label className="field">
                <span>Descanso tras cerrar (horas)</span>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={form.cooldown_hours}
                  onChange={(e) => setForm((f) => ({ ...f, cooldown_hours: Number(e.target.value) }))}
                />
              </label>

              <label className="field">
                <span>Auto-ocultar (seg, 0 = manual)</span>
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={form.auto_hide_seconds}
                  onChange={(e) => setForm((f) => ({ ...f, auto_hide_seconds: Number(e.target.value) }))}
                />
              </label>

              <label className="field">
                <span>Máx. veces por sesión</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={form.max_views_per_session}
                  onChange={(e) => setForm((f) => ({ ...f, max_views_per_session: Number(e.target.value) }))}
                />
              </label>
            </div>

            <div className="adm-form-grid">
              <label className="field">
                <span>Rutas donde nunca aparece</span>
                <input
                  type="text"
                  value={form.exclude_paths_text}
                  onChange={(e) => setForm((f) => ({ ...f, exclude_paths_text: e.target.value }))}
                />
              </label>
              <label className="field">
                <span>Prioridad (mayor sale primero)</span>
                <input
                  type="number"
                  min={0}
                  max={999}
                  value={form.priority}
                  onChange={(e) => setForm((f) => ({ ...f, priority: Number(e.target.value) }))}
                />
              </label>
            </div>

            <div className="adm-form-grid">
              <label className="field">
                <span>Inicio programado (opcional)</span>
                <input
                  type="datetime-local"
                  value={form.starts_at}
                  onChange={(e) => setForm((f) => ({ ...f, starts_at: e.target.value }))}
                />
              </label>
              <label className="field">
                <span>Fin programado (opcional)</span>
                <input
                  type="datetime-local"
                  value={form.ends_at}
                  onChange={(e) => setForm((f) => ({ ...f, ends_at: e.target.value }))}
                />
              </label>
            </div>

            <div className="adm-checks">
              <label className="check">
                <input
                  type="checkbox"
                  checked={form.muted}
                  onChange={(e) => setForm((f) => ({ ...f, muted: e.target.checked }))}
                />
                <span>Iniciar vídeo en silencio (recomendado para no molestar)</span>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                />
                <span>Anuncio activo</span>
              </label>
            </div>
          </fieldset>

          {err && <p className="msg msg--err" role="alert">{err}</p>}
          {msg && <p className="adm-ok" role="status">{msg}</p>}

          <div className="adm-actions">
            <button type="submit" className="btn btn--primary" disabled={saving || uploading}>
              {saving ? 'Guardando…' : form.id ? 'Guardar cambios del anuncio' : 'Publicar anuncio'}
            </button>
          </div>
        </form>

        <div className="adm-ads-side">
          <AdLivePreview form={form} />

          <section className="adm-card">
            <h3>Conectar en otros proyectos (`ads.js`)</h3>
            <p className="adm-small adm-muted">
              StudioLexair, <code>/avs/</code> y <code>/lexairdownload/</code> ya cargan los anuncios automáticamente. Para tus proyectos externos (PequeModas, Cataloga, Stock Desk, LexiAI, ForgeAPK, Meñi&apos;s Cake…), pega esta línea antes de <code>&lt;/body&gt;</code>:
            </p>
            <div className="adm-form-grid">
              <label className="field">
                <span>Proyecto destino</span>
                <select value={embedSlug} onChange={(e) => setEmbedSlug(e.target.value)}>
                  {projects.filter((p) => p.slug !== 'studiolexair').map((p) => (
                    <option key={p.slug} value={p.slug}>{p.label} ({p.slug})</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={includeInlineSlot}
                onChange={(e) => setIncludeInlineSlot(e.target.checked)}
              />
              <span>Incluir contenedor opcional para anuncios integrados</span>
            </label>
            <pre className="adm-sql-pre"><code>{embedSnippet}</code></pre>
            <div className="adm-actions">
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => {
                  void navigator.clipboard?.writeText(embedSnippet).then(() => {
                    setCopiedEmbed(true);
                    window.setTimeout(() => setCopiedEmbed(false), 2000);
                  });
                }}
              >
                <Icon name="copy" size={14} /> {copiedEmbed ? '¡Copiado!' : 'Copiar código'}
              </button>
            </div>
          </section>
        </div>
      </div>

      <section className="adm-card">
        <div className="adm-tier-editor__head">
          <div>
            <h3>Anuncios registrados ({ads.length})</h3>
            <p className="adm-small adm-muted">
              Solo se muestra 1 anuncio flotante a la vez por visita para cuidar la experiencia del usuario.
            </p>
          </div>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => void loadAll()} disabled={loading}>
            <Icon name="refresh" size={14} /> Actualizar
          </button>
        </div>

        {loading ? (
          <p className="adm-muted">Cargando anuncios…</p>
        ) : ads.length === 0 ? (
          <div className="adm-empty-box">
            <strong>Aún no has creado anuncios</strong>
            <span className="adm-small adm-muted">Crea el primero arriba con una imagen, GIF o vídeo corto.</span>
          </div>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Anuncio</th>
                  <th>Formato y cortesía</th>
                  <th>Proyectos</th>
                  <th>Métricas</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {ads.map((ad) => {
                  const st = adStatusLabel(ad);
                  const ctr = ad.impressions > 0 ? ((ad.clicks / ad.impressions) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={ad.id}>
                      <td>
                        <div className="adm-ad-row-meta">
                          <div className="adm-ad-mini-thumb">
                            {ad.media_type === 'video' ? (
                              <video src={ad.media_url} muted loop autoPlay playsInline />
                            ) : (
                              <img src={ad.media_url} alt="" />
                            )}
                          </div>
                          <div>
                            <strong>{ad.title}</strong>
                            <div className="adm-small adm-muted">
                              {ad.media_type.toUpperCase()} · {ad.cta_label}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div>{PLACEMENT_LABELS[ad.placement]}</div>
                        <div className="adm-small adm-muted">
                          Espera {ad.delay_seconds}s · Descanso {ad.cooldown_hours}h
                        </div>
                      </td>
                      <td>
                        {ad.target_mode === 'all' ? (
                          <span className="adm-tier-cup-pill">Todos</span>
                        ) : (
                          <span className="adm-small">{ad.target_projects.join(', ')}</span>
                        )}
                      </td>
                      <td>
                        <strong>{ad.impressions}</strong> imp.
                        <div className="adm-small adm-muted">{ad.clicks} clics ({ctr}%)</div>
                      </td>
                      <td>
                        <span className={st.tone === 'live' ? 'adm-pill-live' : st.tone === 'warn' ? 'adm-pill-warn' : 'adm-tier-cup-pill'}>
                          {st.text}
                        </span>
                      </td>
                      <td>
                        <div className="adm-row-actions">
                          <button type="button" className="btn btn--ghost btn--small" onClick={() => void toggleActive(ad)}>
                            {ad.active ? 'Pausar' : 'Activar'}
                          </button>
                          <button type="button" className="btn btn--ghost btn--small" onClick={() => editAd(ad)}>
                            Editar
                          </button>
                          <button type="button" className="btn btn--ghost btn--small" onClick={() => void removeAd(ad)}>
                            Borrar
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
      </section>
    </div>
  );
}
