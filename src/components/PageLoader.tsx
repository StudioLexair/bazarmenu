import { useCallback, useEffect, useState } from 'react';
import logoSquareInline from '../assets/logo-square-256.webp?inline';

export const LOADER_MIN_MS = 4000;
const LOADER_MAX_MS = 4600;

const LOADER_STEPS = [
  'Iniciando Studio Lexair…',
  'Cargando proyectos y catálogo en vivo…',
  'Preparando tu experiencia…',
];

function shouldSkipInEnv(): boolean {
  if (typeof window === 'undefined') return true;
  const p = window.location.pathname || '';
  if (
    p === '/stockdesk/app' ||
    p.startsWith('/stockdesk/app/') ||
    p === '/lexairdownload' ||
    p.startsWith('/lexairdownload/') ||
    p === '/avs' ||
    p.startsWith('/avs/')
  ) {
    return true;
  }
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
}

export function PageLoader({ forceShow = false }: { forceShow?: boolean } = {}) {
  const [visible, setVisible] = useState<boolean>(() => (forceShow ? true : !shouldSkipInEnv()));
  const [leaving, setLeaving] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);

  const dismiss = useCallback(() => {
    setLeaving(true);
  }, []);

  useEffect(() => {
    if (!visible) return;
    setStepIdx(0);
    const s1 = window.setTimeout(() => setStepIdx(1), 1350);
    const s2 = window.setTimeout(() => setStepIdx(2), 2700);

    const started = Date.now();
    let leaveTimer: number | undefined;
    let maxTimer: number | undefined;

    const triggerDismiss = () => {
      const elapsed = Date.now() - started;
      const wait = Math.max(0, LOADER_MIN_MS - elapsed);
      window.clearTimeout(leaveTimer);
      leaveTimer = window.setTimeout(dismiss, wait);
    };

    if (document.readyState === 'complete') {
      triggerDismiss();
    } else {
      window.addEventListener('load', triggerDismiss, { once: true });
      maxTimer = window.setTimeout(dismiss, LOADER_MAX_MS);
    }

    return () => {
      window.clearTimeout(s1);
      window.clearTimeout(s2);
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
          <span className="page-loader__glow" />
          <svg className="page-loader__ring" viewBox="0 0 96 96">
            <circle className="page-loader__track" cx="48" cy="48" r="42" />
            <circle className="page-loader__arc" cx="48" cy="48" r="42" />
          </svg>
          <svg className="page-loader__ring page-loader__ring--inner" viewBox="0 0 96 96">
            <circle className="page-loader__orbit" cx="48" cy="48" r="34" />
          </svg>
          <img
            src={logoSquareInline}
            alt=""
            width={52}
            height={52}
            className="page-loader__logo"
            loading="eager"
            decoding="sync"
          />
        </div>

        <div className="page-loader__copy">
          <strong className="page-loader__brand">Studio Lexair</strong>
          <span className="page-loader__sub">{LOADER_STEPS[stepIdx]}</span>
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
