import { Component, lazy, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ContentGuard } from './components/ContentGuard';
import { PageLoader } from './components/PageLoader';
import { PwaStatus } from './components/PwaStatus';
import { SyncPill } from './components/SyncPill';
import { ResumenPage } from './SalesPages';
const AdminPage = lazy(() => import('./AdminPage').then((m) => ({ default: m.AdminPage })));
const EditorPage = lazy(() => import('./components/EditorPage').then((m) => ({ default: m.EditorPage })));
const TemplatesPage = lazy(() => import('./components/TemplatesPage').then((m) => ({ default: m.TemplatesPage })));
const CatalogPage = lazy(() => import('./components/CatalogPage').then((m) => ({ default: m.CatalogPage })));
// Páginas pesadas o privadas: se cargan solo cuando se visitan.
const ColaboradoresPage = lazy(() => import('./components/Colaboradores').then((m) => ({ default: m.ColaboradoresPage })));
const CollaboratorPortalPage = lazy(() => import('./components/portal/CollaboratorPortalPage').then((m) => ({ default: m.CollaboratorPortalPage })));
const ProposalPage = lazy(() => import('./ProposalPage').then((m) => ({ default: m.ProposalPage })));
const EmbajadoresPage = lazy(() => import('./components/Embajadores').then((m) => ({ default: m.EmbajadoresPage })));
const AmbassadorPortalPage = lazy(() => import('./components/AmbassadorPortalPage').then((m) => ({ default: m.AmbassadorPortalPage })));
const SignContractPage = lazy(() => import('./components/SignContract').then((m) => ({ default: m.SignContractPage })));
const SectorLandingPage = lazy(() => import('./components/SectorLandingPage').then((m) => ({ default: m.SectorLandingPage })));
const StockDeskPage = lazy(() => import('./components/StockDeskPage').then((m) => ({ default: m.StockDeskPage })));
const PlatformSettingsPage = lazy(() => import('./components/PlatformSettingsPage').then((m) => ({ default: m.PlatformSettingsPage })));
import {
  ConditionsPage, ContactPage, ErrorState, FaqPage, HomePage, NotFoundPage,
  PlansPage, PortfolioPage, PrivacyPage, ProcessPage, ServicesPage,
} from './Pages';

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    // Sin envío de datos a terceros: solo registro en consola para depuración.
    console.error('Error de interfaz', error, info.componentStack);
  }

  override render() {
    if (this.state.failed) {
      return <ErrorState onRetry={() => this.setState({ failed: false })} />;
    }
    return this.props.children;
  }
}

export function AppRoutes() {
  return (
    <>
    <PageLoader />
    <ContentGuard />
    <PwaStatus />
    <SyncPill />
    <ErrorBoundary>
      <Suspense fallback={null}>
      <Routes>
        {/* Panel privado: sin cabecera ni pie públicos y sin indexar. */}
        <Route path="admin" element={<AdminPage />} />
        {/* Paneles dedicados de embajadores y colaboradores: sin cabecera ni pie públicos y sin indexar. */}
        <Route path="embajadores/panel" element={<AmbassadorPortalPage />} />
        <Route path="colaboradores/panel" element={<CollaboratorPortalPage />} />
        {/* Página de producto dedicada de StockDesk (como AVS y Lexair Download). */}
        <Route path="stockdesk" element={<StockDeskPage />} />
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
