import { Component, Suspense, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ContentGuard } from './components/ContentGuard';
import { PageLoader } from './components/PageLoader';
import { PwaStatus } from './components/PwaStatus';
import { SyncPill } from './components/SyncPill';
import { clearServiceWorkerCachesAndReload, isChunkLoadError, lazyWithRetry } from './lib/lazyRetry';
import { ResumenPage } from './SalesPages';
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

function StaticAppBridge({ to, label }: { to: string; label: string }) {
  useEffect(() => {
    // Si una caché antigua del SPA intercepta /stockdesk/app, forzamos recarga directa desde el servidor.
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/assets/')) {
      try {
        window.location.replace(to);
      } catch {
        /* fallback visual debajo */
      }
    }
  }, [to]);

  return (
    <main className="page-card-wrap" style={{ minHeight: '70vh', display: 'grid', placeItems: 'center', padding: '2rem' }}>
      <div style={{ maxWidth: 420, textAlign: 'center', display: 'grid', gap: '0.85rem', justifyItems: 'center' }}>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Abriendo {label}</h1>
        <p style={{ color: 'var(--muted)', fontSize: '0.95rem' }}>
          Estamos cargando la aplicación independiente directamente desde el servidor.
        </p>
        <a className="btn btn-primary" href={to}>
          Abrir {label}
        </a>
      </div>
    </main>
  );
}

export function AppRoutes() {
  const { pathname } = useLocation();
  return (
    <>
    <PageLoader />
    <ContentGuard />
    <PwaStatus />
    <SyncPill />
    <ErrorBoundary resetKey={pathname}>
      <Suspense fallback={null}>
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
      </Suspense>
    </ErrorBoundary>
    </>
  );
}
