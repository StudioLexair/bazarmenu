import { Component, Suspense, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ContentGuard } from './components/ContentGuard';
import { PageLoader } from './components/PageLoader';
import { PwaStatus } from './components/PwaStatus';
import { SyncPill } from './components/SyncPill';
import { clearServiceWorkerCachesAndReload, isChunkLoadError, lazyWithRetry } from './lib/lazyRetry';
import { ResumenPage } from './SalesPages';
const BazarPage = lazyWithRetry(() => import('./components/BazarPage').then((m) => ({ default: m.BazarPage })));
const BazarRegistroPage = lazyWithRetry(() => import('./components/BazarRegistroPage').then((m) => ({ default: m.BazarRegistroPage })));
const BazarBienvenidaPage = lazyWithRetry(() => import('./components/BazarBienvenidaPage').then((m) => ({ default: m.BazarBienvenidaPage })));
const BazarAccederPage = lazyWithRetry(() => import('./components/BazarAccederPage').then((m) => ({ default: m.BazarAccederPage })));
const BazarPanelPage = lazyWithRetry(() => import('./components/BazarPanelPage').then((m) => ({ default: m.BazarPanelPage })));
const BazarStorefrontPage = lazyWithRetry(() => import('./components/BazarStorefrontPage').then((m) => ({ default: m.BazarStorefrontPage })));
const BazarAyudaPage = lazyWithRetry(() => import('./components/BazarAyudaPage').then((m) => ({ default: m.BazarAyudaPage })));
const AdminPage = lazyWithRetry(() => import('./AdminPage').then((m) => ({ default: m.AdminPage })));
const EditorPage = lazyWithRetry(() => import('./components/EditorPage').then((m) => ({ default: m.EditorPage })));
const TemplatesPage = lazyWithRetry(() => import('./components/TemplatesPage').then((m) => ({ default: m.TemplatesPage })));
const CatalogPage = lazyWithRetry(() => import('./components/CatalogPage').then((m) => ({ default: m.CatalogPage })));
// Páginas pesadas o privadas: se cargan solo cuando se visitan.
const ColaboradoresPage = lazyWithRetry(() => import('./components/Colaboradores').then((m) => ({ default: m.ColaboradoresPage })));
const CollaboratorPortalPage = lazyWithRetry(() => import('./components/portal/CollaboratorPortalPage').then((m) => ({ default: m.CollaboratorPortalPage })));
const ProposalPage = lazyWithRetry(() => import('./ProposalPage').then((m) => ({ default: m.ProposalPage })));
const EmbajadoresPage = lazyWithRetry(() => import('./components/Embajadores').then((m) => ({ default: m.EmbajadoresPage })));
const AmbassadorPortalPage = lazyWithRetry(() => import('./components/AmbassadorPortalPage').then((m) => ({ default: m.AmbassadorPortalPage })));
const SignContractPage = lazyWithRetry(() => import('./components/SignContract').then((m) => ({ default: m.SignContractPage })));
const SectorLandingPage = lazyWithRetry(() => import('./components/SectorLandingPage').then((m) => ({ default: m.SectorLandingPage })));
const StockDeskPage = lazyWithRetry(() => import('./components/StockDeskPage').then((m) => ({ default: m.StockDeskPage })));
const StockDeskAdminDashboard = lazyWithRetry(() => import('./components/StockDeskAdminDashboard').then((m) => ({ default: m.StockDeskAdminDashboard })));
const PlatformSettingsPage = lazyWithRetry(() => import('./components/PlatformSettingsPage').then((m) => ({ default: m.PlatformSettingsPage })));
import {
  ConditionsPage, ContactPage, ErrorState, FaqPage, HomePage, NotFoundPage,
  PlansPage, PortfolioPage, PrivacyPage, ProcessPage, ServicesPage,
} from './Pages';

class ErrorBoundary extends Component<
  { children: ReactNode; resetKey?: string },
  { failed: boolean; errorKind: 'chunk' | 'offline' | 'runtime' }
> {
  override state: { failed: boolean; errorKind: 'chunk' | 'offline' | 'runtime' } = {
    failed: false,
    errorKind: 'runtime',
  };

  static getDerivedStateFromError(error: unknown) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { failed: true, errorKind: 'offline' as const };
    }
    if (isChunkLoadError(error)) {
      return { failed: true, errorKind: 'chunk' as const };
    }
    return { failed: true, errorKind: 'runtime' as const };
  }

  override componentDidUpdate(prevProps: { resetKey?: string }) {
    if (this.state.failed && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ failed: false, errorKind: 'runtime' });
    }
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    // Sin envío de datos a terceros: solo registro en consola para depuración.
    console.error('Error de interfaz', error, info.componentStack);
  }

  override render() {
    if (this.state.failed) {
      return (
        <ErrorState
          kind={this.state.errorKind}
          onRetry={() => this.setState({ failed: false, errorKind: 'runtime' })}
          onHardReload={() => void clearServiceWorkerCachesAndReload()}
        />
      );
    }
    return this.props.children;
  }
}

const BRIDGE_ONCE_KEY = 'sd_pos_bridge_v2';

function StaticAppBridge({ to, label }: { to: string; label: string }) {
  const [status, setStatus] = useState<'checking' | 'blocked'>('checking');

  useEffect(() => {
    let cancelled = false;
    async function verifyAndOpen() {
      if (typeof window === 'undefined' || typeof fetch !== 'function' || /jsdom/i.test(navigator.userAgent)) {
        if (!cancelled) setStatus('blocked');
        return;
      }
      try {
        const alreadyTried = sessionStorage.getItem(BRIDGE_ONCE_KEY) === '1';
        const res = await fetch('/stockdesk/app/manifest.webmanifest', { cache: 'no-store' });
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && ct.includes('json') && !alreadyTried) {
          sessionStorage.setItem(BRIDGE_ONCE_KEY, '1');
          window.location.replace(to);
          return;
        }
      } catch {
        /* sin red o bloqueado: mostrar controles manuales sin recargar en bucle */
      }
      if (!cancelled) setStatus('blocked');
    }
    void verifyAndOpen();
    return () => {
      cancelled = true;
    };
  }, [to]);

  const clearOfflineAndOpen = async () => {
    try {
      sessionStorage.removeItem(BRIDGE_ONCE_KEY);
    } catch {
      /* modo privado */
    }
    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.startsWith('studio-lexair-') || k.startsWith('stockdesk-'))
            .map((k) => window.caches.delete(k)),
        );
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          regs.map(async (r) => {
            try {
              if (r.waiting) r.waiting.postMessage({ type: 'SKIP_WAITING' });
              await r.unregister();
            } catch {
              /* ignorar errores al limpiar registro SW */
            }
          }),
        );
      }
    } catch {
      /* ignorar errores de almacenamiento */
    }
    window.location.assign(to);
  };

  return (
    <main className="page-card-wrap" style={{ minHeight: '72vh', display: 'grid', placeItems: 'center', padding: '2rem' }}>
      <div style={{ maxWidth: 460, textAlign: 'center', display: 'grid', gap: '0.9rem', justifyItems: 'center' }}>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 700 }}>
          {status === 'checking' ? `Abriendo ${label}` : `No se pudo cargar ${label} automáticamente`}
        </h1>
        <p style={{ color: 'var(--muted)', fontSize: '0.95rem', lineHeight: 1.55 }}>
          {status === 'checking'
            ? 'Verificando conexión directa sin caché antigua…'
            : 'Una caché offline anterior interceptó la ruta o el servidor está terminando de actualizarse. Pulsa uno de los botones de abajo sin recargar en bucle.'}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', justifyContent: 'center' }}>
          <button type="button" className="btn btn-primary" onClick={() => void clearOfflineAndOpen()}>
            Limpiar caché offline y abrir
          </button>
          <a
            className="btn"
            href={to}
            onClick={() => {
              try {
                sessionStorage.removeItem(BRIDGE_ONCE_KEY);
              } catch {
                /* modo privado */
              }
            }}
          >
            Abrir {label}
          </a>
          <a className="btn" href="/stockdesk">
            Ir a StockDesk Web
          </a>
        </div>
      </div>
    </main>
  );
}

import { isStandaloneBazarHost } from './lib/bazarHost';

export function AppRoutes() {
  const { pathname } = useLocation();
  const standaloneBazar = typeof window !== 'undefined' && isStandaloneBazarHost(window.location.hostname);

  return (
    <>
    <PageLoader pathname={pathname} />
    <ContentGuard />
    <PwaStatus pathname={pathname} />
    <SyncPill />
    <ErrorBoundary resetKey={pathname}>
      <Suspense fallback={null}>
      {standaloneBazar ? (
        <Routes>
          <Route index element={<BazarPage />} />
          <Route path="registro" element={<BazarRegistroPage />} />
          <Route path="bienvenida" element={<BazarBienvenidaPage />} />
          <Route path="acceder" element={<BazarAccederPage />} />
          <Route path="login" element={<Navigate to="/acceder" replace />} />
          <Route path="panel" element={<BazarPanelPage />} />
          <Route path="ayuda" element={<BazarAyudaPage />} />
          <Route path="tienda/:slug" element={<BazarStorefrontPage />} />
          <Route path="bazar" element={<Navigate to="/" replace />} />
          <Route path="bazar/registro" element={<Navigate to="/registro" replace />} />
          <Route path="bazar/bienvenida" element={<Navigate to="/bienvenida" replace />} />
          <Route path="bazar/acceder" element={<Navigate to="/acceder" replace />} />
          <Route path="bazar/panel" element={<Navigate to="/panel" replace />} />
          <Route path="bazar/ayuda" element={<Navigate to="/ayuda" replace />} />
          <Route path="bazar/:slug" element={<BazarStorefrontPage />} />
          <Route element={<Layout />}>
            <Route path="condiciones" element={<ConditionsPage />} />
            <Route path="privacidad" element={<PrivacyPage />} />
          </Route>
          <Route path=":slug" element={<BazarStorefrontPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      ) : (
        <Routes>
        {/* Panel privado: sin cabecera ni pie públicos y sin indexar. */}
        <Route path="admin" element={<AdminPage />} />
        {/* Paneles dedicados de embajadores y colaboradores: sin cabecera ni pie públicos y sin indexar. */}
        <Route path="embajadores/panel" element={<AmbassadorPortalPage />} />
        <Route path="colaboradores/panel" element={<CollaboratorPortalPage />} />
        {/* Página de producto dedicada de StockDesk y su Dashboard administrativo. */}
        <Route path="stockdesk" element={<StockDeskPage />} />
        <Route path="stockdesk/panel" element={<StockDeskAdminDashboard />} />
        <Route path="stockdesk/app" element={<StaticAppBridge to="/stockdesk/app/" label="Stock Desk Online" />} />
        <Route path="stockdesk/app/*" element={<StaticAppBridge to="/stockdesk/app/" label="Stock Desk Online" />} />
        {/* Aplicación independiente del Bazar Studio Lexair: sin barra corporativa ni botón Volver. */}
        <Route path="bazar" element={<BazarPage />} />
        <Route path="bazar/registro" element={<BazarRegistroPage />} />
        <Route path="bazar/bienvenida" element={<BazarBienvenidaPage />} />
        <Route path="bazar/acceder" element={<BazarAccederPage />} />
        <Route path="bazar/login" element={<Navigate to="/bazar/acceder" replace />} />
        <Route path="bazar/panel" element={<BazarPanelPage />} />
        <Route path="bazar/ayuda" element={<BazarAyudaPage />} />
        <Route path="bazar/tienda/:slug" element={<BazarStorefrontPage />} />
        <Route path="bazar/:slug" element={<BazarStorefrontPage />} />
        {/* Editor «Diseña tu web»: pantalla propia que se abre en otra pestaña. */}
        <Route path="editor" element={<EditorPage />} />
        {/* Catálogo temporal de 24 h con nombre propio (enlace compartido, solo lectura). */}
        <Route path="catalogo/plantilla" element={<TemplatesPage />} />
        <Route path="catalogo/plantilla/:slug" element={<CatalogPage template />} />
        <Route path="catalogo/:slug" element={<CatalogPage />} />
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="servicios" element={<ServicesPage />} />
          <Route path="planes" element={<PlansPage />} />
          {/* La comparativa vive ahora en la página de planes. */}
          <Route path="comparacion" element={<Navigate to="/planes#comparativa" replace />} />
          <Route path="proceso" element={<ProcessPage />} />
          <Route path="condiciones" element={<ConditionsPage />} />
          <Route path="faq" element={<FaqPage />} />
          <Route path="contacto" element={<ContactPage />} />
          <Route path="portafolio" element={<PortfolioPage />} />
          <Route path="privacidad" element={<PrivacyPage />} />
          <Route path="resumen" element={<ResumenPage />} />
          <Route path="colaboradores" element={<ColaboradoresPage />} />
          <Route path="embajadores" element={<EmbajadoresPage />} />
          <Route path="para/:slug" element={<ProposalPage />} />
          <Route path="webs-para/:rubro" element={<SectorLandingPage />} />
          <Route path="contrato/:id" element={<SignContractPage />} />
          <Route path="configuracion" element={<PlatformSettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      )}
      </Suspense>
    </ErrorBoundary>
    </>
  );
}
