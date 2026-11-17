// Renderizador no intrusivo de anuncios en la web principal de Studio Lexair.
// Respeta rutas excluidas (/admin, /editor, /contrato, etc.), retraso de aparición,
// descanso tras cerrar (localStorage) y no interrumpe mientras el usuario escribe en un formulario.
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  fetchActiveAds,
  incrementSessionAdViews,
  markAdClicked,
  markAdDismissed,
  markAdSeen,
  recordAdEvent,
  selectAdsForVisit,
  type WebAd,
} from '../lib/ads';
import { Icon } from './Icon';

function isTypingInForm(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable;
}

export function AdMedia({
  ad,
  compact = false,
}: {
  ad: Pick<WebAd, 'media_type' | 'media_url' | 'poster_url' | 'title' | 'muted' | 'badge'>;
  compact?: boolean;
}) {
  const [muted, setMuted] = useState(ad.muted !== false);

  if (compact) {
    return (
      <div className="site-ad__thumb">
        {ad.media_type === 'video' ? (
          <video src={ad.media_url} poster={ad.poster_url ?? undefined} autoPlay loop muted playsInline preload="metadata" />
        ) : (
          <img src={ad.media_url} alt="" loading="lazy" />
        )}
      </div>
    );
  }

  return (
    <div className="site-ad__media">
      {ad.badge && <span className="site-ad__badge">{ad.badge}</span>}
      {ad.media_type === 'video' ? (
        <>
          <video
            src={ad.media_url}
            poster={ad.poster_url ?? undefined}
            autoPlay
            loop
            muted={muted}
            playsInline
            preload="metadata"
          />
          <button
            type="button"
            className="site-ad__mute"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setMuted((m) => !m);
            }}
          >
            {muted ? 'Activar audio' : 'Silenciar'}
          </button>
        </>
      ) : (
        <img src={ad.media_url} alt={ad.title} loading="lazy" />
      )}
    </div>
  );
}

function AdCtaLink({ ad, projectSlug }: { ad: Pick<WebAd, 'id' | 'cta_label' | 'target_url'>; projectSlug: string }) {
  const external = ad.target_url.startsWith('https://');
  return (
    <a
      className="site-ad__cta"
      href={ad.target_url}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
      onClick={() => {
        markAdClicked(ad.id);
        void recordAdEvent(ad.id, 'click', projectSlug).catch(() => undefined);
      }}
    >
      {ad.cta_label || 'Ver más'}
    </a>
  );
}

export function SiteAds({ projectSlug = 'studiolexair', slot = 'floating' }: { projectSlug?: string; slot?: 'floating' | 'inline' }) {
  const { pathname, search } = useLocation();
  const [ads, setAds] = useState<WebAd[]>([]);
  const [visibleAd, setVisibleAd] = useState<WebAd | null>(null);
  const trackedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const ctrl = new AbortController();
    fetchActiveAds(ctrl.signal, projectSlug, pathname)
      .then((rows) => setAds(rows))
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [projectSlug, pathname, search]);

  useEffect(() => {
    setVisibleAd(null);
    if (!ads.length) return;
    const { floating, inline } = selectAdsForVisit(ads, { projectSlug, pathname });
    const candidate = slot === 'inline' ? inline : floating;
    if (!candidate) return;

    let cancelled = false;
    let delayTimer = 0;
    let hideTimer = 0;

    const showNow = () => {
      if (cancelled) return;
      if (isTypingInForm()) {
        delayTimer = window.setTimeout(showNow, 3000);
        return;
      }
      setVisibleAd(candidate);
      incrementSessionAdViews(candidate.id);
      markAdSeen(candidate.id);
      if (!trackedRef.current.has(candidate.id)) {
        trackedRef.current.add(candidate.id);
        void recordAdEvent(candidate.id, 'impression', projectSlug).catch(() => undefined);
      }
      if (candidate.auto_hide_seconds > 0) {
        hideTimer = window.setTimeout(() => {
          if (!cancelled) setVisibleAd(null);
        }, candidate.auto_hide_seconds * 1000);
      }
    };

    const delayMs = Math.max(0, candidate.delay_seconds) * 1000;
    delayTimer = window.setTimeout(showNow, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(delayTimer);
      window.clearTimeout(hideTimer);
    };
  }, [ads, pathname, projectSlug, slot]);

  useEffect(() => {
    if (!visibleAd || visibleAd.placement !== 'modal') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        markAdDismissed(visibleAd.id, visibleAd.cooldown_hours);
        setVisibleAd(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visibleAd]);

  if (!visibleAd) return null;

  const dismiss = () => {
    markAdDismissed(visibleAd.id, visibleAd.cooldown_hours);
    setVisibleAd(null);
  };

  if (visibleAd.placement === 'banner') {
    return (
      <aside
        className={`site-ad site-ad--banner ${visibleAd.position === 'top' ? 'is-top' : 'is-bottom'}`}
        aria-label={`Anuncio: ${visibleAd.title}`}
      >
        <AdMedia ad={visibleAd} compact />
        <div className="site-ad__banner-text">
          <strong>{visibleAd.badge ? `${visibleAd.badge} · ` : ''}{visibleAd.title}</strong>
          {visibleAd.subtitle && <span>{visibleAd.subtitle}</span>}
        </div>
        <AdCtaLink ad={visibleAd} projectSlug={projectSlug} />
        <button type="button" className="site-ad__close" aria-label="Cerrar anuncio" onClick={dismiss}>
          <Icon name="close" size={16} />
        </button>
      </aside>
    );
  }

  if (visibleAd.placement === 'modal') {
    return (
      <div
        className="site-ad-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={visibleAd.title}
        onClick={(e) => {
          if (e.target === e.currentTarget) dismiss();
        }}
      >
        <aside className="site-ad site-ad--modal">
          <div className="site-ad__media-wrap">
            <AdMedia ad={visibleAd} />
            <button type="button" className="site-ad__close site-ad__close--overlay" aria-label="Cerrar anuncio" onClick={dismiss}>
              <Icon name="close" size={16} />
            </button>
          </div>
          <div className="site-ad__body">
            <h3>{visibleAd.title}</h3>
            {visibleAd.subtitle && <p>{visibleAd.subtitle}</p>}
            <div className="site-ad__foot">
              <AdCtaLink ad={visibleAd} projectSlug={projectSlug} />
              <span className="site-ad__tag">Anuncio · Studio Lexair</span>
            </div>
          </div>
        </aside>
      </div>
    );
  }

  if (visibleAd.placement === 'inline') {
    return (
      <div className="container site-ad-inline-wrap">
        <aside className="site-ad site-ad--inline" aria-label={`Destacado: ${visibleAd.title}`}>
          <div className="site-ad__media-wrap">
            <AdMedia ad={visibleAd} />
            <button type="button" className="site-ad__close site-ad__close--overlay" aria-label="Cerrar anuncio" onClick={dismiss}>
              <Icon name="close" size={16} />
            </button>
          </div>
          <div className="site-ad__body">
            <h3>{visibleAd.title}</h3>
            {visibleAd.subtitle && <p>{visibleAd.subtitle}</p>}
            <div className="site-ad__foot">
              <AdCtaLink ad={visibleAd} projectSlug={projectSlug} />
              <span className="site-ad__tag">Destacado · Studio Lexair</span>
            </div>
          </div>
        </aside>
      </div>
    );
  }

  const posClass = visibleAd.position === 'bottom-left' ? 'is-bottom-left' : 'is-bottom-right';
  return (
    <aside className={`site-ad site-ad--corner ${posClass}`} aria-label={`Anuncio: ${visibleAd.title}`}>
      <div className="site-ad__media-wrap">
        <AdMedia ad={visibleAd} />
        <button type="button" className="site-ad__close site-ad__close--overlay" aria-label="Cerrar anuncio" onClick={dismiss}>
          <Icon name="close" size={16} />
        </button>
      </div>
      <div className="site-ad__body">
        <h3>{visibleAd.title}</h3>
        {visibleAd.subtitle && <p>{visibleAd.subtitle}</p>}
        <div className="site-ad__foot">
          <AdCtaLink ad={visibleAd} projectSlug={projectSlug} />
          <span className="site-ad__tag">Studio Lexair</span>
        </div>
      </div>
    </aside>
  );
}
