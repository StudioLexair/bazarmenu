import logoSquareInline from '../../assets/logo-square-256.webp?inline';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { formatCup } from '../../data/repo';
import { repoProjectFromSummary, useAnalytics, useCollabProjects, useRequests } from '../../data/useCollab';
import {
  approveCollabPhase,
  claimCode,
  currentUser,
  currentUserIsAdmin,
  onAuthChange,
  PHASE_NAMES,
  signOut,
  takePendingClaim,
  type CollabProject,
  type PortalUser,
} from '../../lib/collab';
import { getSupabase } from '../../lib/supabase';
import { downloadMonthlyReport } from '../../lib/reportCard';
import { PanelSkeleton } from '../Skeleton';
import { CODE_MAX_FAILS, CODE_WINDOW_MS, checkRate, formatWait, registerAttempt } from '../../lib/guard';
import { Icon } from '../Icon';
import { CommandPalette, type CommandItem } from '../CommandPalette';
import { ControlMapModal, type ControlModalTab } from '../ControlMapModal';
import { useControlBindings } from '../../lib/controlMap';
import { RepoViewer } from '../RepoViewer';
import { AccessPanel } from './Access';
import { DeviceRing, PhaseTimeline, RevisionPips, TrendChart } from './Charts';
import { LinkForm } from './Dashboard';
import { paidPercent, paymentLabel, shortDate } from './format';
import { QrKit } from './QrKit';
import { RequestForm, RequestList, UpsellCards } from './Support';
import '../../portal.css';

export type CollabPortalTab = 'resumen' | 'analiticas' | 'qr' | 'entrega' | 'soporte' | 'vincular';

const TAB_LABELS: Record<CollabPortalTab, string> = {
  resumen: 'Resumen',
  analiticas: 'Analíticas',
  qr: 'Kit QR',
  entrega: 'Estado y entrega',
  soporte: 'Ajustes y mejoras',
  vincular: 'Vincular proyecto',
};

function isDesktopViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth >= 960;
}

function isHoverPcDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth < 960) return false;
  if (typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

export function CollaboratorPortalPage() {
  const [user, setUser] = useState<PortalUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.title = 'Panel de Colaborador | StudioLexair';
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow';
  }, []);

  useEffect(() => {
    let alive = true;
    void currentUser()
      .catch(() => null)
      .then((u) => {
        if (!alive) return;
        setUser(u);
        setReady(true);
      });
    const stop = onAuthChange((u) => {
      setUser(u);
      setReady(true);
    });
    return () => {
      alive = false;
      stop();
    };
  }, []);

  if (!ready) {
    return (
      <CollabGateShell>
        <PanelSkeleton rows={4} />
      </CollabGateShell>
    );
  }

  if (!user) {
    return (
      <CollabGateShell>
        <div className="collab-portal-stack">
          <AccessPanel />
          <p className="adm-small adm-muted">
            ¿Primera vez aquí? <a href="/colaboradores#como-empezar">Ver cómo empezar con tu código LEX</a>
          </p>
        </div>
      </CollabGateShell>
    );
  }

  return <CollaboratorShell user={user} />;
}

const ADMIN_MASTER_PROJECT = (user: PortalUser): CollabProject => ({
  link_id: `admin-master-${user.id.slice(0, 8)}`,
  business_name: 'Studio Lexair Admin · Acceso Maestro',
  project: {
    slug: 'studio-lexair',
    title: 'Plataforma Studio Lexair',
    description: 'Vista de colaborador completa desbloqueada para la administración principal.',
    project_url: 'https://studiolexair.ddns.net/',
    image_url: '/brand/panel-central.webp',
    category: 'Sistema BD / PWA',
    tags: ['Admin Maestro', 'Ilimitado', 'StockDesk Pro'],
    note: 'Modo administrador: todas las funciones, analíticas, Kit QR y StockDesk desbloqueados.',
    embeddable: true,
    featured: true,
    active: true,
  },
  plan: { code: 'sistema', name: 'Web + Sistema (Admin Infinito)', price_cup: 68500 },
  phase: 4,
  phase_name: 'Entrega y cierre',
  progress_percent: 100,
  client_approved_phase: 4,
  client_approved_at: new Date().toISOString(),
  stockdesk_enabled: true,
  payment: { status: 'pagado_total', paid_cup: 68500, total_cup: 68500 },
  maintenance_active: true,
  revisions: { used: 0, total: 99 },
  deliverables: {
    unlocked: true,
    apk_download_url: 'https://studiolexair.ddns.net/downloads/AVS-2.1.0-release-signed.apk',
    notes: 'Acceso total habilitado para la cuenta administradora.',
  },
  counters: { views: 1, whatsapp_clicks: 0 },
  updated_at: new Date().toISOString(),
});

function CollaboratorShell({ user }: { user: PortalUser }) {
  const { data: projects, status, reload } = useCollabProjects(user.id);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [active, setActive] = useState(0);
  const [tab, setTab] = useState<CollabPortalTab>('resumen');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [hoverPc, setHoverPc] = useState<boolean>(() => isHoverPcDevice());
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => !isHoverPcDevice() && isDesktopViewport());
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [ctrlOpen, setCtrlOpen] = useState(false);
  const [ctrlTab, setCtrlTab] = useState<ControlModalTab>('controls');

  useEffect(() => {
    const syncDevice = () => {
      const nextHover = isHoverPcDevice();
      setHoverPc(nextHover);
      if (nextHover) setSidebarHovered(false);
    };
    window.addEventListener('resize', syncDevice);
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(hover: hover) and (pointer: fine)') : null;
    mq?.addEventListener?.('change', syncDevice);
    return () => {
      window.removeEventListener('resize', syncDevice);
      mq?.removeEventListener?.('change', syncDevice);
    };
  }, []);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        setCmdOpen((v) => !v);
        return;
      }
      if (ev.key === 'Escape' && !isDesktopViewport()) setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const claim = async (code: string) => {
    setNotice(null);
    const limit = checkRate('codigos', CODE_MAX_FAILS, CODE_WINDOW_MS);
    if (!limit.allowed) {
      setNotice({ kind: 'err', text: `Hay demasiados intentos con códigos. Vuelve a intentarlo en ${formatWait(limit.retryInMs)}.` });
      return false;
    }
    try {
      const linked = await claimCode(code);
      setNotice({ kind: 'ok', text: `Proyecto vinculado: ${linked.business_name}.` });
      reload();
      setTab('resumen');
      return true;
    } catch (err) {
      registerAttempt('codigos', CODE_WINDOW_MS);
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'No pudimos vincular el código.' });
      return false;
    }
  };

  useEffect(() => {
    const pending = takePendingClaim();
    if (pending) void claim(pending);
    // Solo al montar: el código pendiente se consume una sola vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || typeof sb.channel !== 'function') return;
    const ch = sb
      .channel(`collab-live-${user.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'web_collaborator_links' }, () => reload())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'web_client_requests' }, () => reload())
      .subscribe();
    return () => {
      if (typeof sb.removeChannel === 'function') void sb.removeChannel(ch);
    };
  }, [user.id, reload]);

  useEffect(() => {
    let alive = true;
    void currentUserIsAdmin().then((ok) => {
      if (alive) setIsAdminUser(ok);
    });
    return () => {
      alive = false;
    };
  }, [user.id]);

  const effectiveProjects = projects.length > 0 ? projects : isAdminUser ? [ADMIN_MASTER_PROJECT(user)] : [];
  const project: CollabProject | undefined = effectiveProjects[Math.min(active, Math.max(effectiveProjects.length - 1, 0))];
  const loading = status === 'loading' && projects.length === 0 && !isAdminUser;
  const effectiveSidebarOpen = hoverPc ? sidebarOpen || sidebarHovered : sidebarOpen;
  const hoverFloating = hoverPc && !sidebarOpen && sidebarHovered;
  const shellClass = [
    'adm adm-shell',
    hoverPc ? 'is-hover-pc' : '',
    effectiveSidebarOpen ? 'is-sidebar-open' : 'is-sidebar-collapsed',
    hoverFloating ? 'is-hover-floating' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const navigateTab = useCallback((next: CollabPortalTab) => {
    setTab(next);
    setSidebarHovered(false);
    if (!isDesktopViewport()) setSidebarOpen(false);
  }, []);

  const collabControls = useControlBindings(
    [
      { id: 'col.map', scope: 'colaborador', group: 'Controles del panel', label: 'Abrir mapa funcional de controles', description: 'Ejecuta o personaliza atajos de tu portal de colaborador.', defaultKey: 'Alt+M', onRun: () => setCtrlOpen((v) => !v) },
      { id: 'col.search', scope: 'colaborador', group: 'Controles del panel', label: 'Buscador rápido de secciones', description: 'Abre el buscador de acciones y secciones del panel.', defaultKey: 'Alt+K', onRun: () => setCmdOpen((v) => !v) },
      { id: 'col.sidebar', scope: 'colaborador', group: 'Acciones rápidas', label: 'Expandir / contraer menú lateral', description: 'Alterna la barra lateral de navegación.', defaultKey: 'Alt+B', onRun: () => { setSidebarHovered(false); setSidebarOpen((v) => !v); } },
      { id: 'col.refresh', scope: 'colaborador', group: 'Acciones rápidas', label: 'Recargar datos del proyecto', description: 'Actualiza analíticas, pagos y solicitudes en vivo.', defaultKey: 'Alt+R', onRun: () => reload() },
      { id: 'col.stockdesk', scope: 'colaborador', group: 'Acciones rápidas', label: 'Abrir StockDesk (3 meses gratis)', description: 'Accede a StockDesk y tu prueba gratuita de 90 días.', defaultKey: 'Alt+S', onRun: () => { window.location.assign('/stockdesk#acceso-stockdesk'); } },
      { id: 'col.tab.resumen', scope: 'colaborador', group: 'Secciones de colaborador', label: 'Ir a Resumen', description: 'KPIs rápidos, progreso y estado del pago.', defaultKey: 'Alt+1', onRun: () => navigateTab('resumen') },
      { id: 'col.tab.analiticas', scope: 'colaborador', group: 'Secciones de colaborador', label: 'Ir a Analíticas', description: 'Visitas diarias, dispositivos y reporte descargable.', defaultKey: 'Alt+2', onRun: () => navigateTab('analiticas') },
      { id: 'col.tab.qr', scope: 'colaborador', group: 'Secciones de colaborador', label: 'Ir a Kit QR', description: 'Descarga QR listo para imprimir o compartir.', defaultKey: 'Alt+3', onRun: () => navigateTab('qr') },
      { id: 'col.tab.entrega', scope: 'colaborador', group: 'Secciones de colaborador', label: 'Ir a Estado y entrega', description: 'Fases aprobadas, recibos y APK/archivo final.', defaultKey: 'Alt+4', onRun: () => navigateTab('entrega') },
      { id: 'col.tab.soporte', scope: 'colaborador', group: 'Secciones de colaborador', label: 'Ir a Ajustes y soporte', description: 'Solicita cambios y consulta tus ajustes restantes.', defaultKey: 'Alt+5', onRun: () => navigateTab('soporte') },
      { id: 'col.tab.vincular', scope: 'colaborador', group: 'Secciones de colaborador', label: 'Ir a Vincular proyecto', description: 'Registra un código privado LEX-XXXX-XXXX.', defaultKey: 'Alt+6', onRun: () => navigateTab('vincular') },
    ],
    { enabled: true, paused: cmdOpen || ctrlOpen },
  );

  const collabCommands: CommandItem[] = [
    { id: 'col-cmd-map', group: 'Controles', label: 'Abrir mapa funcional de controles', hint: 'Alt+M', keywords: 'atajos teclas', onSelect: () => setCtrlOpen(true) },
    { id: 'col-cmd-resumen', group: 'Secciones', label: 'Resumen', hint: 'Alt+1', onSelect: () => navigateTab('resumen') },
    { id: 'col-cmd-analiticas', group: 'Secciones', label: 'Analíticas', hint: 'Alt+2', onSelect: () => navigateTab('analiticas') },
    { id: 'col-cmd-qr', group: 'Secciones', label: 'Kit QR', hint: 'Alt+3', onSelect: () => navigateTab('qr') },
    { id: 'col-cmd-entrega', group: 'Secciones', label: 'Estado y entrega', hint: 'Alt+4', onSelect: () => navigateTab('entrega') },
    { id: 'col-cmd-soporte', group: 'Secciones', label: 'Ajustes y soporte', hint: 'Alt+5', onSelect: () => navigateTab('soporte') },
    { id: 'col-cmd-vincular', group: 'Secciones', label: 'Vincular código LEX', hint: 'Alt+6', onSelect: () => navigateTab('vincular') },
    { id: 'col-cmd-refresh', group: 'Acciones', label: 'Recargar proyecto en vivo', hint: 'Alt+R', onSelect: () => reload() },
    { id: 'col-cmd-stockdesk', group: 'Acciones', label: 'Ir a StockDesk (90 días gratis)', hint: 'Alt+S', onSelect: () => window.location.assign('/stockdesk#acceso-stockdesk') },
  ];

  const remainingRevisions = project ? Math.max(0, project.revisions.total - project.revisions.used) : 0;

  return (
    <div className={shellClass}>
      <header className="adm-top">
        <div className="adm-top__left">
          <button
            type="button"
            className="adm-burger"
            aria-label={sidebarOpen ? 'Contraer menú lateral' : 'Expandir menú lateral'}
            aria-expanded={effectiveSidebarOpen}
            aria-controls="collab-sidebar"
            onClick={() => {
              if (hoverPc) setSidebarHovered(false);
              setSidebarOpen((v) => !v);
            }}
          >
            <span className="adm-burger__lines" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
          <a href="/" className="adm-brand" aria-label="Volver a StudioLexair">
            <img src={logoSquareInline} alt="" width={36} height={36} className="adm-brand__logo" />
            <span>Colaborador <strong>StudioLexair</strong></span>
          </a>
          <span className="adm-breadcrumb" aria-current="page">
            {TAB_LABELS[tab]}
          </span>
        </div>

        <div className="adm-session">
          {projects.length > 1 && (
            <label className="collab-project-select">
              <span className="sr-only">Cambiar proyecto activo</span>
              <select
                aria-label="Proyecto activo"
                value={Math.min(active, projects.length - 1)}
                onChange={(e) => setActive(Number(e.target.value))}
              >
                {projects.map((p, i) => (
                  <option key={p.link_id} value={i}>{p.business_name}</option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            className="btn btn--ghost btn--small cmdk-trigger"
            onClick={() => setCmdOpen(true)}
            aria-label="Buscador del portal (Ctrl+K)"
            title="Buscar sección (Ctrl+K)"
          >
            <Icon name="search" size={14} /> <span className="cmdk-trigger__kbd">Ctrl+K</span>
          </button>
          <a href="/colaboradores#como-empezar" className="btn btn--ghost btn--small adm-web-link">
            <Icon name="doc" size={14} /> Guía
          </a>
          <a href="/" target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--small adm-web-link">
            <Icon name="external" size={14} /> Ver web
          </a>
          <span className="adm-user-chip" title={user.email}>
            {project ? project.business_name : user.email}
          </span>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        </div>
      </header>

      <div className="adm-layout">
        {effectiveSidebarOpen && (
          <div
            className="adm-backdrop"
            aria-hidden="true"
            onClick={() => {
              setSidebarOpen(false);
              setSidebarHovered(false);
            }}
          />
        )}

        <aside
          id="collab-sidebar"
          className="adm-sidebar"
          aria-label="Navegación del panel de colaborador"
          onMouseEnter={() => { if (hoverPc) setSidebarHovered(true); }}
          onMouseLeave={() => { if (hoverPc) setSidebarHovered(false); }}
        >
          <nav className="adm-nav" aria-label="Secciones de colaborador">
            <div className="adm-nav__group">
              <p className="adm-nav__title">Mi proyecto</p>
              <div className="adm-nav__list">
                <button
                  type="button"
                  className={`adm-nav__item${tab === 'resumen' ? ' is-active' : ''}`}
                  aria-current={tab === 'resumen' ? 'page' : undefined}
                  title="Resumen"
                  onClick={() => navigateTab('resumen')}
                >
                  <span className="adm-nav__icon"><Icon name="panel" size={18} /></span>
                  <span className="adm-nav__label">Resumen</span>
                </button>
                <button
                  type="button"
                  className={`adm-nav__item${tab === 'analiticas' ? ' is-active' : ''}`}
                  aria-current={tab === 'analiticas' ? 'page' : undefined}
                  title="Analíticas"
                  onClick={() => navigateTab('analiticas')}
                >
                  <span className="adm-nav__icon"><Icon name="chart" size={18} /></span>
                  <span className="adm-nav__label">Analíticas</span>
                </button>
                <button
                  type="button"
                  className={`adm-nav__item${tab === 'qr' ? ' is-active' : ''}`}
                  aria-current={tab === 'qr' ? 'page' : undefined}
                  title="Kit QR"
                  onClick={() => navigateTab('qr')}
                >
                  <span className="adm-nav__icon"><Icon name="qr" size={18} /></span>
                  <span className="adm-nav__label">Kit QR</span>
                </button>
              </div>
            </div>

            <div className="adm-nav__group">
              <p className="adm-nav__title">Gestión y soporte</p>
              <div className="adm-nav__list">
                <button
                  type="button"
                  className={`adm-nav__item${tab === 'entrega' ? ' is-active' : ''}`}
                  aria-current={tab === 'entrega' ? 'page' : undefined}
                  title="Estado y entrega"
                  onClick={() => navigateTab('entrega')}
                >
                  <span className="adm-nav__icon"><Icon name="checkCircle" size={18} /></span>
                  <span className="adm-nav__label">Estado y entrega</span>
                </button>
                <button
                  type="button"
                  className={`adm-nav__item${tab === 'soporte' ? ' is-active' : ''}`}
                  aria-current={tab === 'soporte' ? 'page' : undefined}
                  title="Ajustes y mejoras"
                  onClick={() => navigateTab('soporte')}
                >
                  <span className="adm-nav__icon"><Icon name="sliders" size={18} /></span>
                  <span className="adm-nav__label">Ajustes y mejoras</span>
                  {project && remainingRevisions > 0 && <span className="adm-nav__badge">{remainingRevisions}</span>}
                </button>
                <button
                  type="button"
                  className={`adm-nav__item${tab === 'vincular' ? ' is-active' : ''}`}
                  aria-current={tab === 'vincular' ? 'page' : undefined}
                  title="Vincular proyecto"
                  onClick={() => navigateTab('vincular')}
                >
                  <span className="adm-nav__icon"><Icon name="key" size={18} /></span>
                  <span className="adm-nav__label">Vincular proyecto</span>
                </button>
              </div>
            </div>

            <div className="adm-nav__group">
              <p className="adm-nav__title">Configuración</p>
              <div className="adm-nav__list">
                <button
                  type="button"
                  className="adm-nav__item"
                  title="Mapa de controles (Alt+M)"
                  onClick={() => {
                    setCtrlTab('controls');
                    setCtrlOpen(true);
                    if (!isDesktopViewport()) setSidebarOpen(false);
                  }}
                >
                  <span className="adm-nav__icon"><Icon name="sliders" size={18} /></span>
                  <span className="adm-nav__label">Controles ({collabControls.find((c) => c.id === 'col.map')?.keyCombo || 'Alt+M'})</span>
                </button>
                <button
                  type="button"
                  className="adm-nav__item"
                  title="Ajustes del Portal Colaborador"
                  onClick={() => {
                    setCtrlTab('settings');
                    setCtrlOpen(true);
                    if (!isDesktopViewport()) setSidebarOpen(false);
                  }}
                >
                  <span className="adm-nav__icon"><Icon name="gear" size={18} /></span>
                  <span className="adm-nav__label">Ajustes del portal</span>
                </button>
              </div>
            </div>
          </nav>

          <div className="adm-sidebar__foot">
            <div className="adm-sidebar__status">
              <span className="adm-sidebar__dot" aria-hidden="true" />
              <div>
                <strong>{project ? project.plan.name : 'Portal activo'}</strong>
                <span className="adm-small adm-muted">{user.email}</span>
              </div>
            </div>
          </div>
        </aside>

        <main className="adm-workspace">
          <div className="collab-portal-stack">
            {status === 'cached' && (
              <p className="portal-note" role="status">Sin conexión: mostramos los últimos datos guardados.</p>
            )}
            {status === 'error' && projects.length === 0 && (
              <p className="portal-note portal-note--err" role="alert">
                No pudimos cargar tus proyectos. Revisa tu conexión y recarga la página.
              </p>
            )}
            {notice && (
              <p
                className={notice.kind === 'ok' ? 'portal-note portal-note--ok' : 'portal-note portal-note--err'}
                role={notice.kind === 'ok' ? 'status' : 'alert'}
              >
                {notice.text}
              </p>
            )}

            {loading && <PanelSkeleton rows={4} />}

            {!loading && effectiveProjects.length === 0 && status !== 'error' && (
              <section className="card portal-card portal-empty">
                <h1>Aún no tienes proyectos vinculados</h1>
                <p className="portal-muted">
                  Escribe el código LEX-XXXX-XXXX que te entregamos al contratar para ver tu web, tus analíticas y tu estado de pago.
                </p>
                <LinkForm onClaim={claim} />
              </section>
            )}

            {project && tab !== 'vincular' && (
              <CollaboratorProjectWorkspace
                key={project.link_id}
                project={project}
                user={user}
                tab={tab}
                onNavigate={navigateTab}
                onReload={reload}
              />
            )}

            {tab === 'vincular' && (
              <div className="collab-portal-stack">
                <section className="card portal-card">
                  <h1>Vincular otro proyecto</h1>
                  <p className="portal-muted">Introduce tu código privado LEX-XXXX-XXXX para agregar otro negocio a tu cuenta.</p>
                  <LinkForm onClaim={claim} />
                </section>
                {projects.length > 0 && (
                  <section className="card portal-card">
                    <h2>Tus proyectos vinculados</h2>
                    <ul className="req-list">
                      {projects.map((p, i) => (
                        <li key={p.link_id} className="req-list__item">
                          <div>
                            <strong>{p.business_name}</strong>
                            <span className="portal-muted"> · {p.plan.name} · {p.project.title}</span>
                          </div>
                          <button
                            type="button"
                            className={`btn btn--small ${i === active ? 'btn--primary' : 'btn--ghost'}`}
                            onClick={() => {
                              setActive(i);
                              navigateTab('resumen');
                            }}
                          >
                            {i === active ? 'Activo' : 'Abrir'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        items={collabCommands}
        placeholder="Ir a sección o acción del portal…"
      />
      <ControlMapModal open={ctrlOpen} onClose={() => setCtrlOpen(false)} scopeTitle="Portal Colaborador" initialTab={ctrlTab} controls={collabControls} />
    </div>
  );
}

function CollaboratorProjectWorkspace({
  project,
  user,
  tab,
  onNavigate,
  onReload,
}: {
  project: CollabProject;
  user: PortalUser;
  tab: Exclude<CollabPortalTab, 'vincular'>;
  onNavigate: (next: CollabPortalTab) => void;
  onReload: () => void;
}) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [phaseBusy, setPhaseBusy] = useState(false);
  const [phaseMsg, setPhaseMsg] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [approvedPhase, setApprovedPhase] = useState<number>(project.client_approved_phase ?? 0);
  const analytics = useAnalytics(project.link_id, 14);
  const requests = useRequests(user.id);
  const data = analytics.data;
  const views = data?.views ?? project.counters.views;
  const waClicks = data?.whatsapp_clicks ?? project.counters.whatsapp_clicks;
  const repoOpens = data?.repo_opens ?? 0;
  const mobileShare = data && data.devices.mobile + data.devices.tablet + data.devices.desktop > 0
    ? Math.round((data.devices.mobile / (data.devices.mobile + data.devices.tablet + data.devices.desktop)) * 100)
    : 0;
  const paid = paidPercent(project.payment.paid_cup, project.payment.total_cup);
  const repoProject = repoProjectFromSummary(project.project);
  const remainingRevisions = Math.max(0, project.revisions.total - project.revisions.used);

  const exportReport = async () => {
    setReportBusy(true);
    const monthLabel = new Date().toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    await downloadMonthlyReport({
      businessName: project.business_name,
      projectTitle: project.project.title,
      planName: project.plan.name,
      views,
      whatsappClicks: waClicks,
      mobilePct: mobileShare,
      phaseLabel: PHASE_NAMES[project.phase - 1] ?? project.phase_name,
      monthLabel,
    });
    setReportBusy(false);
  };

  const confirmPhase = async () => {
    setPhaseBusy(true);
    setPhaseMsg(null);
    try {
      await approveCollabPhase(project.link_id, project.phase);
      setApprovedPhase(project.phase);
      setPhaseMsg(`Visto bueno confirmado para la fase ${project.phase} (${PHASE_NAMES[project.phase - 1] ?? project.phase_name}).`);
      onReload();
    } catch (err) {
      setPhaseMsg(err instanceof Error ? err.message : 'No pudimos registrar la aprobación.');
    } finally {
      setPhaseBusy(false);
    }
  };

  const copyProjectUrl = async () => {
    if (!project.project.project_url) return;
    try {
      await navigator.clipboard.writeText(project.project.project_url);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  return (
    <div className="collab-portal-stack">
      {tab === 'resumen' && (
        <>
          <div className="adm-hero-strip adm-card">
            <div className="adm-hero-strip__copy">
              <span className="adm-pill-live">{project.plan.name}</span>
              <h1>{project.business_name}</h1>
              <p className="adm-muted">
                {project.project.title} · actualizado {shortDate(project.updated_at)}
              </p>
            </div>
            <div className="adm-hero-strip__actions">
              <button className="btn btn--primary btn--small" type="button" onClick={() => setViewerOpen(true)}>
                <Icon name="eye" size={15} /> Ver mi web en el repositorio
              </button>
              {project.stockdesk_enabled !== false && (
                <a className="btn btn--ghost btn--small" href="/stockdesk/app/">
                  <Icon name="rocket" size={15} /> Abrir StockDesk Online
                </a>
              )}
              <button className="btn btn--ghost btn--small" type="button" onClick={() => onNavigate('qr')}>
                <Icon name="qr" size={15} /> Kit QR
              </button>
              <button className="btn btn--ghost btn--small" type="button" onClick={() => onNavigate('soporte')}>
                <Icon name="sliders" size={15} /> Solicitar ajuste
              </button>
              <a className="btn btn--ghost btn--small" href="/#resenas">
                <Icon name="star" size={15} /> Dejar reseña
              </a>
            </div>
          </div>

          <div className="kpis" role="list">
            <div className="kpi" role="listitem">
              <span className="kpi__value">{views}</span>
              <span className="kpi__label">Visitas</span>
            </div>
            <div className="kpi" role="listitem">
              <span className="kpi__value">{waClicks}</span>
              <span className="kpi__label">Clics a WhatsApp</span>
            </div>
            <div className="kpi" role="listitem">
              <span className="kpi__value">{repoOpens}</span>
              <span className="kpi__label">Aperturas del repositorio</span>
            </div>
            <div className="kpi" role="listitem">
              <span className="kpi__value">{`${mobileShare} %`}</span>
              <span className="kpi__label">Visitas desde móvil</span>
            </div>
          </div>

          <section className="card portal-card" aria-labelledby={`res-pay-${project.link_id}`}>
            <div className="portal-card__head">
              <h2 id={`res-pay-${project.link_id}`}>Estado del proyecto</h2>
              <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('entrega')}>
                Ver entrega y pagos
              </button>
            </div>
            <PhaseTimeline phase={project.phase} progress={project.progress_percent} />
            <div className="paybox">
              <div className="paybox__head">
                <span>Pago: <strong>{paymentLabel(project.payment.status)}</strong></span>
                <span className="portal-muted">
                  {formatCup(project.payment.paid_cup)} de {formatCup(project.payment.total_cup)}
                </span>
              </div>
              <div className="paybox__track" role="progressbar" aria-label="Porcentaje pagado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={paid}>
                <span style={{ width: `${paid}%` }} />
              </div>
            </div>
          </section>

          <div className="collab-summary-grid">
            <section className="card portal-card">
              <div className="portal-card__head">
                <h2>Analíticas recientes</h2>
                <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('analiticas')}>
                  Ver gráficas
                </button>
              </div>
              {data ? (
                <TrendChart daily={data.daily} />
              ) : (
                <p className="portal-muted">
                  {analytics.status === 'loading' ? 'Cargando analíticas…' : 'Abre la pestaña Analíticas para consultar el detalle diario.'}
                </p>
              )}
            </section>

            <section className="card portal-card">
              <div className="portal-card__head">
                <h2>Ajustes disponibles</h2>
                <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('soporte')}>
                  Ir a soporte
                </button>
              </div>
              <div className="revisions">
                <RevisionPips used={project.revisions.used} total={project.revisions.total} />
                <p>
                  Te quedan <strong>{remainingRevisions}</strong> de {project.revisions.total} ajustes incluidos.
                </p>
              </div>
              <p className="portal-muted">
                {project.deliverables.unlocked
                  ? 'Tu entrega final está desbloqueada en Estado y entrega.'
                  : 'Los archivos de entrega se desbloquean automáticamente al completar el pago total.'}
              </p>
            </section>
          </div>
          <section className="card portal-card collab-refer-card">
            <div>
              <h2>¿Conoces otro negocio que necesite su web?</h2>
              <p className="portal-muted">Recomienda StudioLexair como embajador y gana entre 6.000 y 10.000 CUP por cada cliente confirmado.</p>
            </div>
            <a href="/embajadores" className="btn btn--primary btn--small">
              Ver programa de embajadores <Icon name="arrow" size={14} />
            </a>
          </section>
        </>
      )}

      {tab === 'analiticas' && (
        <>
          <div className="kpis" role="list">
            <div className="kpi" role="listitem">
              <span className="kpi__value">{views}</span>
              <span className="kpi__label">Visitas</span>
            </div>
            <div className="kpi" role="listitem">
              <span className="kpi__value">{waClicks}</span>
              <span className="kpi__label">Clics a WhatsApp</span>
            </div>
            <div className="kpi" role="listitem">
              <span className="kpi__value">{repoOpens}</span>
              <span className="kpi__label">Aperturas del repositorio</span>
            </div>
            <div className="kpi" role="listitem">
              <span className="kpi__value">{`${mobileShare} %`}</span>
              <span className="kpi__label">Visitas desde móvil</span>
            </div>
          </div>

          <section className="card portal-card" aria-labelledby={`an-${project.link_id}`}>
            <div className="portal-card__head">
              <h1 id={`an-${project.link_id}`}>Analíticas de los últimos 14 días</h1>
              <div className="btn-row">
                {analytics.status === 'cached' && <span className="pbadge">Guardado</span>}
                <button type="button" className="btn btn--ghost btn--small" onClick={() => void exportReport()} disabled={reportBusy}>
                  <Icon name="download" size={14} /> {reportBusy ? 'Generando PNG…' : 'Informe mensual (PNG)'}
                </button>
              </div>
            </div>
            {analytics.status === 'loading' && !data && <p className="portal-muted">Cargando analíticas…</p>}
            {analytics.status === 'error' && !data && (
              <p className="portal-note portal-note--err" role="alert">No pudimos cargar las analíticas ahora.</p>
            )}
            {data && (
              <div className="analytics-grid">
                <TrendChart daily={data.daily} />
                <DeviceRing devices={data.devices} />
              </div>
            )}
          </section>
        </>
      )}

      {tab === 'qr' && (
        <section className="card portal-card" aria-labelledby={`qr-${project.link_id}`}>
          <div className="portal-card__head">
            <h1 id={`qr-${project.link_id}`}>Kit digital: código QR</h1>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => void copyProjectUrl()}>
              <Icon name="copy" size={14} /> {copiedUrl ? 'Enlace copiado' : 'Copiar enlace web'}
            </button>
          </div>
          <QrKit url={project.project.project_url || 'https://studiolexair.ddns.net/'} businessName={project.business_name} />
        </section>
      )}

      {tab === 'entrega' && (
        <>
          <section className="card portal-card" aria-labelledby={`pay-${project.link_id}`}>
            <div className="portal-card__head">
              <h1 id={`pay-${project.link_id}`}>Estado del proyecto</h1>
              {approvedPhase >= project.phase ? (
                <span className="pbadge pbadge--ok">
                  <Icon name="checkCircle" size={13} /> Fase {project.phase} aprobada por ti
                </span>
              ) : (
                <button type="button" className="btn btn--primary btn--small" onClick={() => void confirmPhase()} disabled={phaseBusy}>
                  <Icon name="checkCircle" size={14} /> {phaseBusy ? 'Confirmando…' : `Aprobar fase ${project.phase}`}
                </button>
              )}
            </div>
            {phaseMsg && <p className="portal-note portal-note--ok" role="status">{phaseMsg}</p>}
            <PhaseTimeline phase={project.phase} progress={project.progress_percent} />
            <div className="paybox">
              <div className="paybox__head">
                <span>Pago: <strong>{paymentLabel(project.payment.status)}</strong></span>
                <span className="portal-muted">
                  {formatCup(project.payment.paid_cup)} de {formatCup(project.payment.total_cup)}
                </span>
              </div>
              <div className="paybox__track" role="progressbar" aria-label="Porcentaje pagado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={paid}>
                <span style={{ width: `${paid}%` }} />
              </div>
              <p className="portal-muted">
                Montos en pesos cubanos (CUP). Para pagos desde el extranjero hay una referencia en USD en la página de planes.
              </p>
            </div>
          </section>

          <section className="card portal-card" aria-labelledby={`vault-${project.link_id}`}>
            <h2 id={`vault-${project.link_id}`}>Entrega</h2>
            {project.deliverables.unlocked ? (
              <div className="vault">
                {project.deliverables.apk_download_url && (
                  <a className="btn btn--primary" href={project.deliverables.apk_download_url} download>Descargar APK</a>
                )}
                {project.deliverables.notes && <p>{project.deliverables.notes}</p>}
                {!project.deliverables.apk_download_url && !project.deliverables.notes && (
                  <p className="portal-muted">Tu entrega está lista. Escribe a Yolexis si necesitas el archivo.</p>
                )}
              </div>
            ) : (
              <div className="vault vault--locked">
                <p><strong>Se desbloquea al completar el pago total.</strong></p>
                <p className="portal-muted">Aquí aparecerán el archivo de entrega y las notas de uso cuando el pago esté completo.</p>
              </div>
            )}
          </section>
        </>
      )}

      {tab === 'soporte' && (
        <>
          <section className="card portal-card" aria-labelledby={`req-${project.link_id}`}>
            <h1 id={`req-${project.link_id}`}>Ajustes y solicitudes</h1>
            <div className="revisions">
              <RevisionPips used={project.revisions.used} total={project.revisions.total} />
              <p>
                Te quedan <strong>{remainingRevisions}</strong> de {project.revisions.total} ajustes incluidos.
              </p>
            </div>
            <RequestForm linkId={project.link_id} businessName={project.business_name} onSent={() => requests.reload()} />
            <h2>Tus solicitudes</h2>
            {requests.status === 'loading' && requests.data.length === 0 ? (
              <p className="portal-muted">Cargando…</p>
            ) : (
              <RequestList rows={requests.data} />
            )}
          </section>

          <section className="card portal-card" aria-labelledby={`up-${project.link_id}`}>
            <h2 id={`up-${project.link_id}`}>Mejora tu web</h2>
            <UpsellCards
              planCode={project.plan.code}
              maintenanceActive={project.maintenance_active}
              linkId={project.link_id}
              businessName={project.business_name}
            />
          </section>
        </>
      )}

      {viewerOpen && <RepoViewer project={repoProject} onClose={() => setViewerOpen(false)} />}
    </div>
  );
}

function CollabGateShell({ children }: { children: ReactNode }) {
  return (
    <div className="adm">
      <header className="adm-top">
        <a href="/colaboradores" className="adm-brand" aria-label="Volver al portal de colaboradores">
          <img src={logoSquareInline} alt="" width={36} height={36} className="adm-brand__logo" />
          <span>Portal <strong>Colaborador</strong></span>
        </a>
        <div className="adm-session">
          <a href="/colaboradores#como-empezar" className="btn btn--ghost btn--small adm-web-link">
            <Icon name="doc" size={14} /> Guía
          </a>
        </div>
      </header>
      <main className="adm-main">{children}</main>
    </div>
  );
}
