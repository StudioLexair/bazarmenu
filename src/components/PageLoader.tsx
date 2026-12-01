import { useCallback, useEffect, useRef, useState } from 'react';
import { isStandaloneBazarHost } from '../lib/bazarHost';
import logoSquareInline from '../assets/logo-square-256.webp?inline';
import logoBazarInline from '../assets/logo-bazar-square-256.webp?inline';
import stockdeskIconInline from '../assets/stockdesk-icon.webp?inline';

export const LOADER_MIN_MS = 4000;
const LOADER_MAX_MS = 4600;
const BAZAR_LOADER_MS = 850;

const STUDIO_STEPS = [
  'Iniciando Studio Lexair…',
  'Cargando proyectos y catálogo en vivo…',
  'Preparando tu experiencia…',
];

const BAZAR_STEPS = [
  'Abriendo Bazar Studio Lexair…',
  'Cargando catálogos y tiendas activas…',
  'Listo para explorar…',
];

const STOCKDESK_WEB_STEPS = [
  'Conectando Studio Lexair con StockDesk…',
  'Sincronizando catálogo, planes y licencias…',
  'Preparando tu plataforma StockDesk…',
];

const STOCKDESK_PANEL_STEPS = [
  'Conectando Studio Lexair con StockDesk…',
  'Sincronizando panel administrativo y árbol de cajas…',
  'Preparando centro de control StockDesk…',
];

function isStockDeskPlatformPath(pathname: string): boolean {
  const p = pathname.toLowerCase();
  return p === '/stockdesk' || p === '/stockdesk/' || p === '/stockdesk/panel' || p.startsWith('/stockdesk/panel/');
}

function isBazarPlatformPath(pathname: string): boolean {
  if (isStandaloneBazarHost()) return true;
  const p = pathname.toLowerCase();
  return p === '/bazar' || p.startsWith('/bazar/');
}

function resolveScope(pathname: string): 'studio' | 'stockdesk' | 'bazar' {
  if (isStockDeskPlatformPath(pathname)) return 'stockdesk';
  if (isBazarPlatformPath(pathname)) return 'bazar';
  return 'studio';
}

function shouldSkipInEnv(pathname: string): boolean {
  if (typeof window === 'undefined') return true;
  const p = pathname || window.location.pathname || '';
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

export function PageLoader({
  forceShow = false,
  pathname,
  forceMode,
}: {
  forceShow?: boolean;
  pathname?: string;
  forceMode?: 'studio' | 'bazar' | 'stockdesk-web' | 'stockdesk-panel';
} = {}) {
  const activePath =
    typeof pathname === 'string'
      ? pathname
      : typeof window !== 'undefined'
        ? window.location.pathname || '/'
        : '/';

  const resolveMode = useCallback(
    (p: string): 'studio' | 'bazar' | 'stockdesk-web' | 'stockdesk-panel' => {
      if (forceMode) return forceMode;
      const low = p.toLowerCase();
      if (low === '/stockdesk/panel' || low.startsWith('/stockdesk/panel/')) return 'stockdesk-panel';
      if (low === '/stockdesk' || low === '/stockdesk/') return 'stockdesk-web';
      if (isStandaloneBazarHost() || low === '/bazar' || low.startsWith('/bazar/')) return 'bazar';
      return 'studio';
    },
    [forceMode],
  );

  const mode = resolveMode(activePath);
  const isBridge = mode === 'stockdesk-web' || mode === 'stockdesk-panel';
  const isBazar = mode === 'bazar';

  const [visible, setVisible] = useState<boolean>(() => (forceShow ? true : !shouldSkipInEnv(activePath)));
  const [leaving, setLeaving] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [runNonce, setRunNonce] = useState(0);
  const prevScopeRef = useRef<'studio' | 'stockdesk' | 'bazar'>(resolveScope(activePath));

  // Sincroniza el título de la pestaña durante el arranque para que nunca quede el de la vista anterior.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (mode === 'stockdesk-panel') document.title = 'StockDesk Panel · Centro de control';
    else if (mode === 'stockdesk-web') document.title = 'StockDesk · Inventario, Ventas y Control';
    else if (mode === 'bazar') document.title = 'Bazar Studio Lexair · Catálogos y negocios en Cuba';
  }, [mode]);

  // Cuando el usuario entra desde Studio Lexair hacia /stockdesk o /bazar,
  // muestra la pantalla de carga de la aplicación independiente.
  useEffect(() => {
    const nextScope = resolveScope(activePath);
    if (prevScopeRef.current !== nextScope) {
      prevScopeRef.current = nextScope;
      if (!forceShow && !shouldSkipInEnv(activePath) && (nextScope === 'stockdesk' || nextScope === 'bazar')) {
        setLeaving(false);
        setStepIdx(0);
        setVisible(true);
        setRunNonce((n) => n + 1);
      }
    }
  }, [activePath, forceShow]);

  const dismiss = useCallback(() => {
    setLeaving(true);
  }, []);

  useEffect(() => {
    if (!visible) return;
    setStepIdx(0);
    const s1 = window.setTimeout(() => setStepIdx(1), isBazar ? 320 : 1350);
    const s2 = window.setTimeout(() => setStepIdx(2), isBazar ? 640 : 2700);

    const started = Date.now();
    let leaveTimer: number | undefined;
    let maxTimer: number | undefined;
    const minWaitMs = isBazar ? BAZAR_LOADER_MS : forceShow || isBridge ? LOADER_MIN_MS : 260;
    const maxWaitMs = isBazar ? BAZAR_LOADER_MS + 150 : forceShow || isBridge ? LOADER_MAX_MS : 450;

    const triggerDismiss = () => {
      const elapsed = Date.now() - started;
      const wait = Math.max(0, minWaitMs - elapsed);
      window.clearTimeout(leaveTimer);
      leaveTimer = window.setTimeout(dismiss, wait);
    };

    if (document.readyState === 'complete') {
      triggerDismiss();
    } else {
      window.addEventListener('load', triggerDismiss, { once: true });
      maxTimer = window.setTimeout(dismiss, maxWaitMs);
    }

    return () => {
      window.clearTimeout(s1);
      window.clearTimeout(s2);
      window.removeEventListener('load', triggerDismiss);
      window.clearTimeout(leaveTimer);
      window.clearTimeout(maxTimer);
    };
  }, [visible, runNonce, dismiss, forceShow, isBridge, isBazar]);

  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => setVisible(false), 320);
    return () => window.clearTimeout(t);
  }, [leaving]);

  if (!visible) return null;

  const steps =
    mode === 'stockdesk-panel'
      ? STOCKDESK_PANEL_STEPS
      : mode === 'stockdesk-web'
        ? STOCKDESK_WEB_STEPS
        : mode === 'bazar'
          ? BAZAR_STEPS
          : STUDIO_STEPS;

  return (
    <div
      className={`page-loader${isBridge ? ' page-loader--bridge' : ''}${isBazar ? ' page-loader--bazar' : ''}${leaving ? ' is-leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={
        isBridge
          ? 'Sincronizando Studio Lexair con StockDesk'
          : isBazar
            ? 'Cargando Bazar Studio Lexair'
            : 'Cargando StudioLexair'
      }
    >
      <div className={`page-loader__card${isBridge ? ' page-loader__card--bridge' : ''}`}>
        {isBridge ? (
          <div className="page-loader__bridge-stage">
            <div className="page-loader__bridge-node">
              <div className="page-loader__emblem page-loader__emblem--sm" aria-hidden="true">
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
                  width={46}
                  height={46}
                  className="page-loader__logo"
                  loading="eager"
                  decoding="sync"
                />
              </div>
              <strong className="page-loader__node-name">Studio Lexair</strong>
            </div>

            <div className="page-loader__bridge-track" aria-hidden="true">
              <svg viewBox="0 0 120 40" className="page-loader__bridge-svg">
                <defs>
                  <linearGradient id="sdBridgeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#0b5ed7" />
                    <stop offset="50%" stopColor="#6366f1" />
                    <stop offset="100%" stopColor="#f97316" />
                  </linearGradient>
                </defs>
                <line x1="4" y1="14" x2="116" y2="14" className="page-loader__bridge-rail" />
                <line x1="4" y1="26" x2="116" y2="26" className="page-loader__bridge-rail" />
                <line x1="4" y1="14" x2="116" y2="14" stroke="url(#sdBridgeGrad)" className="page-loader__bridge-flow" />
                <line x1="4" y1="26" x2="116" y2="26" stroke="url(#sdBridgeGrad)" className="page-loader__bridge-flow page-loader__bridge-flow--rev" />
                <circle cx="60" cy="20" r="6" className="page-loader__bridge-hub" />
                <circle cx="60" cy="20" r="2.6" className="page-loader__bridge-core" />
              </svg>
            </div>

            <div className="page-loader__bridge-node">
              <div className="page-loader__emblem page-loader__emblem--sm page-loader__emblem--sd" aria-hidden="true">
                <span className="page-loader__glow page-loader__glow--sd" />
                <svg className="page-loader__ring" viewBox="0 0 96 96">
                  <circle className="page-loader__track" cx="48" cy="48" r="42" />
                  <circle className="page-loader__arc page-loader__arc--sd" cx="48" cy="48" r="42" />
                </svg>
                <svg className="page-loader__ring page-loader__ring--inner" viewBox="0 0 96 96">
                  <circle className="page-loader__orbit page-loader__orbit--sd" cx="48" cy="48" r="34" />
                </svg>
                <img
                  src={stockdeskIconInline}
                  alt=""
                  width={46}
                  height={46}
                  className="page-loader__logo"
                  loading="eager"
                  decoding="sync"
                />
              </div>
              <strong className="page-loader__node-name page-loader__node-name--sd">
                {mode === 'stockdesk-panel' ? 'StockDesk Panel' : 'StockDesk'}
              </strong>
            </div>
          </div>
        ) : (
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
              src={isBazar ? logoBazarInline : logoSquareInline}
              alt=""
              width={52}
              height={52}
              className="page-loader__logo"
              loading="eager"
              decoding="sync"
            />
          </div>
        )}

        <div className="page-loader__copy">
          {!isBridge && (
            <strong className="page-loader__brand">
              {isBazar ? 'Bazar Studio Lexair' : 'Studio Lexair'}
            </strong>
          )}
          <span className="page-loader__sub">{steps[stepIdx]}</span>
        </div>

        <div className="page-loader__bar" aria-hidden="true">
          <span className={`page-loader__fill${isBridge ? ' page-loader__fill--bridge' : ''}`} />
        </div>

        <button type="button" className="page-loader__skip" onClick={dismiss}>
          Saltar
        </button>
      </div>
    </div>
  );
}
