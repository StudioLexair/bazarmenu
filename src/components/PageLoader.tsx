import { useCallback, useEffect, useState } from 'react';

const SPLASH_KEY = 'lexair_splash_seen';

function shouldSkipByDefault(): boolean {
  if (typeof window === 'undefined') return true;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return true;
  const path = window.location.pathname;
  if (path.startsWith('/admin') || path.startsWith('/editor') || path.endsWith('/panel')) return true;
  try {
    return window.sessionStorage.getItem(SPLASH_KEY) === '1';
  } catch {
    return false;
  }
}

export function PageLoader({ forceShow = false }: { forceShow?: boolean } = {}) {
  const [visible, setVisible] = useState<boolean>(() => (forceShow ? true : !shouldSkipByDefault()));
  const [leaving, setLeaving] = useState(false);

  const dismiss = useCallback(() => {
    try {
      window.sessionStorage.setItem(SPLASH_KEY, '1');
    } catch {
      /* almacenamiento no disponible */
    }
    setLeaving(true);
  }, []);

  useEffect(() => {
    if (!visible) return;
    try {
      window.sessionStorage.setItem(SPLASH_KEY, '1');
    } catch {
      /* almacenamiento no disponible */
    }

    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const minWait = reduced ? 160 : 680;
    const maxWait = reduced ? 320 : 1350;
    const started = Date.now();
    let leaveTimer: number | undefined;
    let maxTimer: number | undefined;

    const triggerDismiss = () => {
      const elapsed = Date.now() - started;
      const wait = Math.max(0, minWait - elapsed);
      window.clearTimeout(leaveTimer);
      leaveTimer = window.setTimeout(dismiss, wait);
    };

    if (document.readyState === 'complete') {
      triggerDismiss();
    } else {
      window.addEventListener('load', triggerDismiss, { once: true });
      maxTimer = window.setTimeout(dismiss, maxWait);
    }

    return () => {
      window.removeEventListener('load', triggerDismiss);
      window.clearTimeout(leaveTimer);
      window.clearTimeout(maxTimer);
    };
  }, [visible, dismiss]);

  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => setVisible(false), 320);
    return () => window.clearTimeout(t);
  }, [leaving]);

  if (!visible) return null;

  return (
    <div
      className={`page-loader${leaving ? ' is-leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Cargando StudioLexair"
    >
      <div className="page-loader__card">
        <div className="page-loader__emblem" aria-hidden="true">
          <svg className="page-loader__ring" viewBox="0 0 96 96">
            <circle className="page-loader__track" cx="48" cy="48" r="42" />
            <circle className="page-loader__arc" cx="48" cy="48" r="42" />
          </svg>
          <img
            src="/brand/logo-square-256.webp"
            alt=""
            width={52}
            height={52}
            className="page-loader__logo"
            decoding="async"
          />
        </div>

        <div className="page-loader__copy">
          <strong className="page-loader__brand">Studio Lexair</strong>
          <span className="page-loader__sub">Preparando experiencia web…</span>
        </div>

        <div className="page-loader__bar" aria-hidden="true">
          <span className="page-loader__fill" />
        </div>

        <button type="button" className="page-loader__skip" onClick={dismiss}>
          Saltar
        </button>
      </div>
    </div>
  );
}
