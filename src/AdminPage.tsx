import logoSquareInline from './assets/logo-square-256.webp?inline';
import { SiteStatus } from './components/SiteStatus';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Icon } from './components/Icon';
import { ClientsAdmin, slugifyLocal, type ProposalPrefill } from './admin/ClientsAdmin';
import { AmbassadorsAdmin } from './admin/AmbassadorsAdmin';
import { AdminToastHost, notifyAdminToast } from './admin/AdminToast';
import { ContractsAdmin, type ContractPrefill } from './admin/ContractsAdmin';
import { InfraAdmin } from './admin/InfraAdmin';
import { AdsAdmin, type AdPrefill } from './admin/AdsAdmin';
import { BazarAdmin } from './admin/BazarAdmin';
import { PlansAdmin } from './admin/PlansAdmin';
import { StockDeskAppAdmin, type StockDeskAdminSubTab } from './admin/StockDeskAppAdmin';
import { OverviewAdmin, type AdminCounts, type AdminTab } from './admin/OverviewAdmin';
import { CommandPalette, type CommandItem } from './components/CommandPalette';
import { ControlMapModal, type ControlModalTab } from './components/ControlMapModal';
import { useControlBindings } from './lib/controlMap';
import { PanelSkeleton } from './components/Skeleton';
import { exportCsv as downloadTableCsv, exportJson } from './lib/exportData';
import { RepoViewer } from './components/RepoViewer';
import { logAdminAction } from './lib/audit';
import { getSupabase, SUPABASE_URL } from './lib/supabase';
import { selloHtml } from './lib/viral';
import { formatQuoteDate, type QuoteRecord } from './lib/quotes';
import {
  PROJECT_CATEGORIES,
  formatCup,
  type ProjectCategory,
  type RepoProject,
} from './data/repo';

// Panel privado /admin. El acceso real lo decide Supabase: solo un perfil con rol ADMIN
// puede leer o escribir en las tablas web_* (políticas RLS con is_admin()).
type Lead = {
  id: string;
  created_at: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  business: string | null;
  source: string;
  plan_code: string | null;
  modules: string[];
  message: string | null;
  status: string;
  ambassador_code: string | null;
  catalog_slug?: string | null;
  follow_up_at?: string | null;
  follow_up_note?: string | null;
};

const LEAD_STATUS = ['nuevo', 'contactado', 'cerrado'] as const;

const EMPTY_COUNTS: AdminCounts = {
  projectsActive: 0,
  projectsTotal: 0,
  projectsFeatured: 0,
  plansActive: 4,
  leadsTotal: 0,
  leadsNew: 0,
  quotesTotal: 0,
  ambassadorsActive: 0,
  ambassadorsTotal: 0,
  referralsPaid: 0,
  pendingTransferCup: 0,
  pendingTransferCount: 0,
  contractsTotal: 0,
  contractsSigned: 0,
  linksTotal: 0,
};

interface NavItem {
  id: AdminTab;
  label: string;
  icon: string;
  badge?: (c: AdminCounts) => string | null;
  alert?: (c: AdminCounts) => boolean;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'General',
    items: [
      { id: 'resumen', label: 'Resumen', icon: 'chart' },
    ],
  },
  {
    title: 'Catálogo',
    items: [
      { id: 'publicar', label: 'Publicar proyecto', icon: 'send' },
      {
        id: 'proyectos',
        label: 'Proyectos',
        icon: 'grid',
        badge: (c) => (c.projectsTotal > 0 ? `${c.projectsActive}/${c.projectsTotal}` : null),
      },
      { id: 'anuncios', label: 'Anuncios', icon: 'megaphone' },
      {
        id: 'planes',
        label: 'Planes y tasas',
        icon: 'cart',
        badge: (c) => (c.plansActive > 0 ? String(c.plansActive) : null),
      },
    ],
  },
  {
    title: 'Operación',
    items: [
      {
        id: 'prospectos',
        label: 'Prospectos',
        icon: 'users',
        badge: (c) => (c.leadsNew > 0 ? `${c.leadsNew} nuevos` : c.leadsTotal > 0 ? String(c.leadsTotal) : null),
        alert: (c) => c.leadsNew > 0,
      },
      {
        id: 'clientes',
        label: 'Clientes',
        icon: 'key',
        badge: (c) => (c.linksTotal > 0 ? String(c.linksTotal) : null),
      },
      {
        id: 'embajadores',
        label: 'Embajadores',
        icon: 'star',
        badge: (c) => (c.pendingTransferCount > 0 ? `${c.pendingTransferCount} por pagar` : c.ambassadorsTotal > 0 ? String(c.ambassadorsTotal) : null),
        alert: (c) => c.pendingTransferCount > 0,
      },
      {
        id: 'contratos',
        label: 'Contratos',
        icon: 'doc',
        badge: (c) => (c.contractsTotal > 0 ? String(c.contractsTotal) : null),
      },
    ],
  },
  {
    title: 'Apps conectadas',
    items: [
      {
        id: 'bazar',
        label: 'Bazar Studio Lexair',
        icon: 'store',
        badge: () => 'Vivo',
      },
      {
        id: 'stockdesk',
        label: 'StockDesk POS',
        icon: 'layers',
        badge: () => 'Activa',
      },
    ],
  },
  {
    title: 'Sistema',
    items: [
      { id: 'infra', label: 'Bases y límites', icon: 'database' },
      { id: 'estado', label: 'Estado del sitio', icon: 'pulse' },
    ],
  },
];

const TAB_LABELS: Record<AdminTab, string> = {
  resumen: 'Resumen ejecutivo',
  publicar: 'Publicar proyecto',
  proyectos: 'Proyectos publicados',
  anuncios: 'Anuncios multi-proyecto',
  planes: 'Planes y tasas',
  bazar: 'Bazar Studio Lexair · Comercios',
  stockdesk: 'StockDesk POS · Administración',
  prospectos: 'Prospectos y folios',
  clientes: 'Clientes y enlaces',
  embajadores: 'Embajadores y rangos',
  contratos: 'Contratos digitales',
  infra: 'Bases de datos y límites',
  estado: 'Estado del sitio',
};

function slugify(s: string): string {
  return s
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'proyecto';
}

function isValidUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidImage(v: string): boolean {
  return v.startsWith('/') || isValidUrl(v);
}

function csvCell(value: unknown): string {
  const s = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function isDesktopViewport(): boolean {
  return typeof window === 'undefined' ? true : window.innerWidth >= 960;
}

function isHoverPcDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth < 960) return false;
  if (typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

export function AdminPage() {
  const sb = getSupabase();
  const [session, setSession] = useState<{ email: string; id: string } | null>(null);
  const [checking, setChecking] = useState(true);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>('resumen');
  const [ambView, setAmbView] = useState<'gestion' | 'rangos'>('gestion');
  const [clientsSubTab, setClientsSubTab] = useState<'vinculos' | 'tickets' | 'propuestas'>('vinculos');
  const [stockdeskSubTab, setStockdeskSubTab] = useState<StockDeskAdminSubTab>('planes');
  const [contractPrefill, setContractPrefill] = useState<ContractPrefill | null>(null);
  const [proposalPrefill, setProposalPrefill] = useState<ProposalPrefill | null>(null);
  const [adPrefill, setAdPrefill] = useState<AdPrefill | null>(null);
  const [hoverPc, setHoverPc] = useState<boolean>(() => isHoverPcDevice());
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => !isHoverPcDevice() && isDesktopViewport());
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [counts, setCounts] = useState<AdminCounts>(EMPTY_COUNTS);
  const [countsLoading, setCountsLoading] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [ctrlOpen, setCtrlOpen] = useState(false);
  const [ctrlTab, setCtrlTab] = useState<ControlModalTab>('controls');
  const [liveAlert, setLiveAlert] = useState<{ text: string; targetTab: AdminTab } | null>(null);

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
    document.title = 'Panel Studio Lexair';
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow';
  }, []);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !isDesktopViewport()) setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const refreshCounts = useCallback(async () => {
    if (!sb) return;
    setCountsLoading(true);
    try {
      const [prj, pln, lds, qts, amb, refs, ctr, lnk] = await Promise.allSettled([
        sb.from('web_projects').select('active, featured'),
        sb.from('web_plans').select('active'),
        sb.from('web_leads').select('status'),
        sb.from('web_quotes').select('folio'),
        sb.from('web_ambassadors').select('status'),
        sb.from('web_referrals').select('stage, paid_at, commission_cup, transfer_sent_at'),
        sb.from('web_contracts').select('signed_at'),
        sb.from('web_collaborator_links').select('id'),
      ]);

      const next: AdminCounts = { ...EMPTY_COUNTS };
      if (prj.status === 'fulfilled' && !prj.value.error && Array.isArray(prj.value.data)) {
        const rows = prj.value.data as Array<{ active: boolean; featured: boolean }>;
        next.projectsTotal = rows.length;
        next.projectsActive = rows.filter((r) => r.active).length;
        next.projectsFeatured = rows.filter((r) => r.featured).length;
      }
      if (pln.status === 'fulfilled' && !pln.value.error && Array.isArray(pln.value.data)) {
        next.plansActive = (pln.value.data as Array<{ active: boolean }>).filter((r) => r.active).length;
      }
      if (lds.status === 'fulfilled' && !lds.value.error && Array.isArray(lds.value.data)) {
        const rows = lds.value.data as Array<{ status: string }>;
        next.leadsTotal = rows.length;
        next.leadsNew = rows.filter((r) => r.status === 'nuevo').length;
      }
      if (qts.status === 'fulfilled' && !qts.value.error && Array.isArray(qts.value.data)) {
        next.quotesTotal = qts.value.data.length;
      }
      if (amb.status === 'fulfilled' && !amb.value.error && Array.isArray(amb.value.data)) {
        const rows = amb.value.data as Array<{ status: string }>;
        next.ambassadorsTotal = rows.length;
        next.ambassadorsActive = rows.filter((r) => r.status === 'activo').length;
      }
      if (refs.status === 'fulfilled' && !refs.value.error && Array.isArray(refs.value.data)) {
        const rows = refs.value.data as Array<{
          stage: number;
          paid_at: string | null;
          commission_cup: number | null;
          transfer_sent_at: string | null;
        }>;
        for (const r of rows) {
          if (r.paid_at) next.referralsPaid += 1;
          if (r.stage === 4 && r.paid_at && !r.transfer_sent_at) {
            next.pendingTransferCount += 1;
            next.pendingTransferCup += r.commission_cup ?? 0;
          }
        }
      }
      if (ctr.status === 'fulfilled' && !ctr.value.error && Array.isArray(ctr.value.data)) {
        const rows = ctr.value.data as Array<{ signed_at: string | null }>;
        next.contractsTotal = rows.length;
        next.contractsSigned = rows.filter((r) => Boolean(r.signed_at)).length;
      }
      if (lnk.status === 'fulfilled' && !lnk.value.error && Array.isArray(lnk.value.data)) {
        next.linksTotal = lnk.value.data.length;
      }
      setCounts(next);
    } finally {
      setCountsLoading(false);
    }
  }, [sb]);

  const verify = useCallback(async () => {
    if (!sb) return;
    const { data } = await sb.auth.getUser();
    if (!data.user) {
      setSession(null);
      setChecking(false);
      return;
    }
    const { data: prof } = await sb.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
    if (prof?.role === 'ADMIN') {
      setSession({ email: data.user.email ?? '', id: data.user.id });
      void refreshCounts();
    } else {
      await sb.auth.signOut();
      setLoginError('Esta cuenta no tiene acceso al panel.');
      setSession(null);
    }
    setChecking(false);
  }, [sb, refreshCounts]);

  useEffect(() => {
    if (!sb) {
      setChecking(false);
      return;
    }
    void verify();
    const { data: sub } = sb.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setSession(null);
    });
    return () => sub.subscription.unsubscribe();
  }, [sb, verify]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!sb || !session || typeof sb.channel !== 'function') return;
    const ch = sb
      .channel('adm-live-events')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'web_leads' }, () => {
        setLiveAlert({ text: 'Nuevo prospecto registrado en vivo.', targetTab: 'prospectos' });
        void refreshCounts();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'web_quotes' }, () => {
        setLiveAlert({ text: 'Nueva cotización generada en vivo.', targetTab: 'prospectos' });
        void refreshCounts();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'web_client_requests' }, () => {
        setLiveAlert({ text: 'Nuevo ticket o ajuste de cliente recibido.', targetTab: 'clientes' });
        void refreshCounts();
      })
      .subscribe();
    return () => {
      if (typeof sb.removeChannel === 'function') void sb.removeChannel(ch);
    };
  }, [sb, session, refreshCounts]);

  const navigate = useCallback((nextTab: AdminTab, subOption?: string) => {
    setTab(nextTab);
    if (nextTab === 'embajadores') {
      setAmbView(subOption === 'rangos' ? 'rangos' : 'gestion');
    }
    if (nextTab === 'clientes' && (subOption === 'vinculos' || subOption === 'tickets' || subOption === 'propuestas')) {
      setClientsSubTab(subOption);
    }
    if (
      nextTab === 'stockdesk' &&
      (subOption === 'planes' || subOption === 'descuentos' || subOption === 'licencias' || subOption === 'datos' || subOption === 'auditoria')
    ) {
      setStockdeskSubTab(subOption);
    }
    if (!isDesktopViewport()) setSidebarOpen(false);
  }, []);

  const adminControls = useControlBindings(
    [
      { id: 'adm.map', scope: 'admin', group: 'Controles /admin', label: 'Abrir mapa funcional de controles', description: 'Ejecuta o personaliza cualquier atajo del panel.', defaultKey: 'Alt+M', onRun: () => setCtrlOpen((v) => !v) },
      { id: 'adm.search', scope: 'admin', group: 'Controles /admin', label: 'Buscador rápido de secciones', description: 'Salta a cualquier módulo escribiendo su nombre.', defaultKey: 'Alt+K', onRun: () => setCmdOpen((v) => !v) },
      { id: 'adm.refresh', scope: 'admin', group: 'Acciones rápidas', label: 'Recargar contadores en vivo', description: 'Actualiza proyectos, prospectos, contratos y clientes.', defaultKey: 'Alt+R', onRun: () => void refreshCounts() },
      { id: 'adm.sidebar', scope: 'admin', group: 'Acciones rápidas', label: 'Expandir / contraer menú lateral', description: 'Alterna el estado del menú izquierdo del panel.', defaultKey: 'Alt+B', onRun: () => { setSidebarOpen((v) => !v); setSidebarHovered(false); } },
      { id: 'adm.web', scope: 'admin', group: 'Acciones rápidas', label: 'Abrir web pública', description: 'Abre Studio Lexair en una nueva pestaña.', defaultKey: 'Alt+W', onRun: () => window.open('/', '_blank', 'noopener,noreferrer') },
      { id: 'adm.tab.resumen', scope: 'admin', group: 'Secciones /admin', label: 'Ir a Resumen', description: 'Métricas generales y actividad del panel.', defaultKey: 'Alt+1', onRun: () => navigate('resumen') },
      { id: 'adm.tab.publicar', scope: 'admin', group: 'Secciones /admin', label: 'Ir a Publicar proyecto', description: 'Formulario para subir un nuevo sitio al repositorio.', defaultKey: 'Alt+2', onRun: () => navigate('publicar') },
      { id: 'adm.tab.proyectos', scope: 'admin', group: 'Secciones /admin', label: 'Ir a Proyectos', description: 'Editar o destacar proyectos publicados.', defaultKey: 'Alt+3', onRun: () => navigate('proyectos') },
      { id: 'adm.tab.anuncios', scope: 'admin', group: 'Secciones /admin', label: 'Ir a Anuncios', description: 'Gestionar campañas, audiencias A/B y SDK externo.', defaultKey: 'Alt+4', onRun: () => navigate('anuncios') },
      { id: 'adm.tab.embajadores', scope: 'admin', group: 'Secciones /admin', label: 'Ir a Embajadores', description: 'Rangos, referidos y transferencias pendientes.', defaultKey: 'Alt+5', onRun: () => navigate('embajadores') },
      { id: 'adm.tab.clientes', scope: 'admin', group: 'Secciones /admin', label: 'Ir a Clientes y StockDesk', description: 'Vínculos LEX, fechas StockDesk, tickets, propuestas y reseñas.', defaultKey: 'Alt+6', onRun: () => navigate('clientes') },
      { id: 'adm.tab.contratos', scope: 'admin', group: 'Secciones /admin', label: 'Ir a Contratos', description: 'Generar y revisar contratos con firma dual.', defaultKey: 'Alt+7', onRun: () => navigate('contratos') },
      { id: 'adm.tab.planes', scope: 'admin', group: 'Secciones /admin', label: 'Ir a Planes y tasas', description: 'Tasas USD/MLC y precios en CUP.', defaultKey: 'Alt+8', onRun: () => navigate('planes') },
      { id: 'adm.tab.stockdesk', scope: 'admin', group: 'Secciones /admin', label: 'Editar planes de app StockDesk', description: 'Planes CUP/USD, eventos de descuento y datos en DB separada.', defaultKey: 'Alt+S', onRun: () => navigate('stockdesk', 'planes') },
      { id: 'adm.tab.prospectos', scope: 'admin', group: 'Secciones /admin', label: 'Ir a Prospectos y cotizaciones', description: 'Solicitudes desde WhatsApp, configurador y folios.', defaultKey: 'Alt+9', onRun: () => navigate('prospectos') },
      { id: 'adm.tab.estado', scope: 'admin', group: 'Secciones /admin', label: 'Ir a Estado e Infraestructura', description: 'Salud en vivo y límites de Supabase / Cloudflare.', defaultKey: 'Alt+0', onRun: () => navigate('estado') },
    ],
    { enabled: Boolean(session), paused: cmdOpen || ctrlOpen },
  );

  if (!sb) {
    return (
      <AuthShell>
        <div className="adm-card adm-card--narrow">
          <h1>Panel no configurado</h1>
          <p className="adm-muted">Falta la clave publicable de Supabase en la configuración de la web.</p>
        </div>
      </AuthShell>
    );
  }

  if (checking) {
    return (
      <AuthShell>
        <PanelSkeleton rows={4} />
      </AuthShell>
    );
  }

  if (!session) {
    return (
      <AuthShell>
        <LoginForm
          error={loginError}
          onSignedIn={() => {
            setLoginError(null);
            setChecking(true);
            void verify();
          }}
        />
      </AuthShell>
    );
  }

  const effectiveSidebarOpen = sidebarOpen || (hoverPc && sidebarHovered);
  const hoverFloating = hoverPc && sidebarHovered && !sidebarOpen;

  const adminCommands: CommandItem[] = [
    {
      id: 'adm-cmd-ctrlmap',
      group: 'Controles',
      label: 'Abrir mapa funcional de controles',
      hint: 'Alt+M',
      keywords: 'atajos teclas mapeo personalizar',
      onSelect: () => setCtrlOpen(true),
    },
    ...NAV_GROUPS.flatMap((g) =>
      g.items.map((it) => ({
        id: `adm-${it.id}`,
        group: g.title,
        label: it.label,
        hint: it.badge?.(counts) ?? undefined,
        onSelect: () => navigate(it.id),
      })),
    ),
    {
      id: 'adm-cmd-bazar',
      group: 'Apps conectadas (DB aparte)',
      label: 'Bazar Studio Lexair · Comercios y Permanencia',
      keywords: 'bazar tiendas comercios recargas cup permanencia',
      onSelect: () => navigate('bazar'),
    },
    {
      id: 'adm-cmd-stockdesk-planes',
      group: 'Apps conectadas (DB aparte)',
      label: 'Editar planes de app StockDesk',
      hint: 'Alt+S',
      keywords: 'stockdesk planes precios descuentos cup',
      onSelect: () => navigate('stockdesk', 'planes'),
    },
    {
      id: 'adm-cmd-stockdesk-descuentos',
      group: 'Apps conectadas (DB aparte)',
      label: 'Eventos de descuento StockDesk',
      keywords: 'promociones cupones ofertas eventos',
      onSelect: () => navigate('stockdesk', 'descuentos'),
    },
    {
      id: 'adm-cmd-stockdesk-datos',
      group: 'Apps conectadas (DB aparte)',
      label: 'Cargar datos POS de StockDesk (DB aparte)',
      keywords: 'sync snapshots importar respaldos',
      onSelect: () => navigate('stockdesk', 'datos'),
    },
    {
      id: 'adm-cmd-clients-resenas',
      group: 'Clientes',
      label: 'Moderar reseñas verificadas',
      onSelect: () => { setTab('clientes'); setClientsSubTab('vinculos'); },
    },
    {
      id: 'adm-cmd-refresh',
      group: 'Sistema',
      label: 'Recargar contadores en vivo',
      onSelect: () => void refreshCounts(),
    },
  ];

  return (
    <div
      className={`adm adm-shell${effectiveSidebarOpen ? ' is-sidebar-open' : ' is-sidebar-collapsed'}${hoverPc ? ' is-hover-pc' : ''}${hoverFloating ? ' is-hover-floating' : ''}`}
    >
      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        items={adminCommands}
        placeholder="Saltar a sección del panel (Ctrl+K)…"
      />
      <header className="adm-top">
        <div className="adm-top__left">
          <button
            type="button"
            className="adm-burger"
            aria-label={sidebarOpen ? 'Contraer menú lateral' : 'Expandir menú lateral'}
            aria-expanded={effectiveSidebarOpen}
            aria-controls="adm-sidebar"
            title={hoverPc ? (sidebarOpen ? 'Soltar menú (volver a automático al pasar el cursor)' : 'Fijar menú lateral abierto') : undefined}
            onClick={() => {
              setSidebarOpen((v) => !v);
              setSidebarHovered(false);
            }}
          >
            <span className="adm-burger__lines" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
          <a href="/" className="adm-brand" aria-label="Volver a la web">
            <img src={logoSquareInline} alt="" width={36} height={36} className="adm-brand__logo" />
            <span>Panel <strong>StudioLexair</strong></span>
          </a>
          <span className="adm-breadcrumb" aria-current="page">
            {TAB_LABELS[tab]}
          </span>
        </div>

        <div className="adm-session">
          <button
            type="button"
            className="btn btn--ghost btn--small cmdk-trigger"
            onClick={() => setCmdOpen(true)}
            aria-label="Buscador del panel (Ctrl+K)"
            title="Buscar sección (Ctrl+K)"
          >
            <Icon name="search" size={14} /> <span className="cmdk-trigger__kbd">Ctrl+K</span>
          </button>
          <a href="/" target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--small adm-web-link">
            <Icon name="external" size={14} /> Ver web
          </a>
          <span className="adm-user-chip" title={session.email}>{session.email}</span>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => void sb.auth.signOut()}>
            Salir
          </button>
        </div>
      </header>
      {liveAlert && (
        <div className="adm-live-banner" role="status">
          <span>{liveAlert.text}</span>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn--primary btn--small"
              onClick={() => {
                navigate(liveAlert.targetTab);
                setLiveAlert(null);
              }}
            >
              Ver ahora
            </button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setLiveAlert(null)}>
              Cerrar
            </button>
          </div>
        </div>
      )}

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
          id="adm-sidebar"
          className="adm-sidebar"
          aria-label="Menú principal del panel"
          onMouseEnter={() => { if (hoverPc) setSidebarHovered(true); }}
          onMouseLeave={() => { if (hoverPc) setSidebarHovered(false); }}
        >
          <nav className="adm-nav" aria-label="Secciones del panel">
            {NAV_GROUPS.map((group) => (
              <div key={group.title} className="adm-nav__group">
                <p className="adm-nav__title">{group.title}</p>
                <div className="adm-nav__list">
                  {group.items.map((item) => {
                    const active = tab === item.id;
                    const badgeText = item.badge?.(counts) ?? null;
                    const isAlert = item.alert?.(counts) ?? false;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`adm-nav__item${active ? ' is-active' : ''}`}
                        aria-current={active ? 'page' : undefined}
                        title={item.label}
                        onClick={() => navigate(item.id)}
                      >
                        <span className="adm-nav__icon">
                          <Icon name={item.icon} size={18} />
                        </span>
                        <span className="adm-nav__label">{item.label}</span>
                        {badgeText && (
                          <span className={`adm-nav__badge${isAlert ? ' is-alert' : ''}`}>
                            {badgeText}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <div className="adm-nav__group">
              <p className="adm-nav__title">Configuración</p>
              <div className="adm-nav__list">
                <button
                  type="button"
                  className="adm-nav__item"
                  title="Configuración y controles (Alt+M)"
                  onClick={() => {
                    setCtrlTab('controls');
                    setCtrlOpen(true);
                    if (!isDesktopViewport()) setSidebarOpen(false);
                  }}
                >
                  <span className="adm-nav__icon"><Icon name="sliders" size={18} /></span>
                  <span className="adm-nav__label">Controles ({adminControls.find((c) => c.id === 'adm.map')?.keyCombo || 'Alt+M'})</span>
                </button>
                <button
                  type="button"
                  className="adm-nav__item"
                  title="Ajustes del Panel Admin"
                  onClick={() => {
                    setCtrlTab('settings');
                    setCtrlOpen(true);
                    if (!isDesktopViewport()) setSidebarOpen(false);
                  }}
                >
                  <span className="adm-nav__icon"><Icon name="gear" size={18} /></span>
                  <span className="adm-nav__label">Ajustes del panel</span>
                </button>
              </div>
            </div>
          </nav>

          <div className="adm-sidebar__foot">
            <div className="adm-sidebar__status">
              <span className="adm-sidebar__dot" aria-hidden="true" />
              <div>
                <strong>Base conectada</strong>
                <span className="adm-small adm-muted">
                  {new URL(SUPABASE_URL).host.split('.')[0]}
                  {hoverPc ? (sidebarOpen ? ' · menú fijo' : ' · auto al pasar') : ''}
                </span>
              </div>
            </div>
          </div>
        </aside>

        <main className="adm-workspace">
          {tab === 'resumen' && (
            <OverviewAdmin
              counts={counts}
              loading={countsLoading}
              onNavigate={navigate}
              onRefresh={() => void refreshCounts()}
            />
          )}
          {tab === 'publicar' && (
            <PublishForm
              onPublished={() => void refreshCounts()}
              onCreateAd={(prefill) => {
                setAdPrefill(prefill);
                navigate('anuncios');
              }}
            />
          )}
          {tab === 'proyectos' && <ProjectsList onChanged={() => void refreshCounts()} />}
          {tab === 'anuncios' && (
            <AdsAdmin
              prefill={adPrefill}
              onPrefillConsumed={() => setAdPrefill(null)}
              onChanged={() => void refreshCounts()}
            />
          )}
          {tab === 'planes' && (
            <PlansAdmin
              onChanged={() => void refreshCounts()}
              onOpenStockDesk={(sub) => navigate('stockdesk', sub)}
            />
          )}
          {tab === 'bazar' && <BazarAdmin />}
          {tab === 'stockdesk' && <StockDeskAppAdmin initialSubTab={stockdeskSubTab} />}
          {tab === 'prospectos' && (
            <LeadsList
              onChanged={() => void refreshCounts()}
              onConvertContract={(prefill) => {
                setContractPrefill(prefill);
                navigate('contratos');
              }}
              onCreateProposal={(prefill) => {
                setProposalPrefill(prefill);
                navigate('clientes', 'propuestas');
              }}
            />
          )}
          {tab === 'clientes' && (
            <ClientsAdmin
              initialTab={clientsSubTab}
              prefillProposal={proposalPrefill}
              onPrefillConsumed={() => setProposalPrefill(null)}
            />
          )}
          {tab === 'embajadores' && (
            <AmbassadorsAdmin
              initialView={ambView}
              onChanged={() => void refreshCounts()}
            />
          )}
          {tab === 'contratos' && (
            <ContractsAdmin
              prefill={contractPrefill}
              onPrefillConsumed={() => setContractPrefill(null)}
            />
          )}
          {tab === 'infra' && <InfraAdmin />}
          {tab === 'estado' && <SiteStatus />}
        </main>
      </div>
      <ControlMapModal open={ctrlOpen} onClose={() => setCtrlOpen(false)} scopeTitle="Panel Admin" initialTab={ctrlTab} controls={adminControls} />
      <AdminToastHost />
    </div>
  );
}

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="adm">
      <header className="adm-top">
        <a href="/" className="adm-brand" aria-label="Volver a la web">
          <img src={logoSquareInline} alt="" width={36} height={36} className="adm-brand__logo" />
          <span>Panel <strong>StudioLexair</strong></span>
        </a>
      </header>
      <main className="adm-main">{children}</main>
    </div>
  );
}

function LoginForm({ error, onSignedIn }: { error: string | null; onSignedIn: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(error);
  const sb = getSupabase();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!sb) return;
    setBusy(true);
    setMsg(null);
    const { error: err } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) {
      setMsg('Correo o contraseña incorrectos.');
      return;
    }
    setPassword('');
    onSignedIn();
  };

  return (
    <form className="adm-card adm-card--narrow adm-login" onSubmit={submit}>
      <span className="adm-login__icon">
        <Icon name="shield" size={26} />
      </span>
      <h1>Acceso privado</h1>
      <p className="adm-muted">Solo para la administración de Studio Lexair.</p>
      <label className="field">
        <span>Correo</span>
        <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="field">
        <span>Contraseña</span>
        <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {msg && <p className="config__error" role="alert">{msg}</p>}
      <button type="submit" className="btn btn--primary btn--lg" disabled={busy}>
        {busy ? 'Entrando...' : 'Entrar'}
      </button>
      <p className="adm-muted adm-small">Base de datos: {new URL(SUPABASE_URL).host}</p>
    </form>
  );
}

const CURATED_PROJECT_TAGS = [
  'PWA',
  'Catálogo',
  'WhatsApp',
  'Bot IA',
  'Sistema BD',
  'Inventario',
  'Pagos CUP/USD',
  'Código QR',
  'Delivery',
  'Sin conexión',
  'Tienda Online',
  'Reservas',
];

function PublishForm({ onPublished, onCreateAd }: { onPublished?: () => void; onCreateAd?: (prefill: AdPrefill) => void }) {
  const sb = getSupabase();
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('Catálogo Avanzado');
  const [description, setDescription] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [tagSearch, setTagSearch] = useState('');
  const [availableTags, setAvailableTags] = useState<string[]>(CURATED_PROJECT_TAGS);
  const [image, setImage] = useState('');
  const [note, setNote] = useState('');
  const [embeddable, setEmbeddable] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [preview, setPreview] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [justPublished, setJustPublished] = useState<AdPrefill | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!sb) return;
    void sb.from('web_projects').select('tags').limit(100).then(({ data }) => {
      if (!Array.isArray(data)) return;
      const seen = new Set<string>(CURATED_PROJECT_TAGS);
      for (const row of data as Array<{ tags?: string[] }>) {
        for (const t of row.tags ?? []) {
          const clean = String(t || '').trim();
          if (clean) seen.add(clean);
        }
      }
      setAvailableTags(Array.from(seen));
    });
  }, [sb]);

  const toggleTag = (tag: string) => {
    setSelectedTags((cur) => (cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag]));
  };

  const createCustomTag = () => {
    const clean = tagSearch.trim().slice(0, 32);
    if (!clean) return;
    if (!availableTags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setAvailableTags((cur) => [clean, ...cur]);
    }
    if (!selectedTags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setSelectedTags((cur) => [...cur, clean]);
    }
    setTagSearch('');
    notifyAdminToast('info', `Etiqueta «${clean}» agregada.`);
  };

  const filteredTags = useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    if (!q) return availableTags;
    return availableTags.filter((t) => t.toLowerCase().includes(q));
  }, [availableTags, tagSearch]);

  const draft: RepoProject = useMemo(
    () => ({
      id: 'draft',
      slug: slugify(title),
      title: title || 'Nombre de tu negocio',
      description: description || 'Descripción breve de la solución publicada y sus ventajas principales.',
      project_url: url,
      image_url: image || null,
      category,
      tags: selectedTags,
      note: note || null,
      embeddable,
      featured,
      active: true,
      sort_order: 0,
    }),
    [title, url, category, description, selectedTags, image, note, embeddable, featured],
  );

  const validate = (): string | null => {
    if (title.trim().length < 2) return 'Escribe el nombre del proyecto.';
    if (!isValidUrl(url.trim())) return 'El enlace debe empezar por https://';
    if (image && !isValidImage(image.trim())) return 'La imagen debe ser un enlace https o una ruta que empiece por /';
    if (description.length > 400) return 'La descripción no puede pasar de 400 caracteres.';
    return null;
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!sb) return;
    const problem = validate();
    if (problem) {
      setStatus({ kind: 'err', text: problem });
      notifyAdminToast('err', problem);
      return;
    }
    setBusy(true);
    setStatus(null);
    const base = slugify(title);
    const slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
    const { error } = await sb.from('web_projects').insert({
      slug,
      title: title.trim(),
      description: description.trim(),
      project_url: url.trim(),
      image_url: image.trim() || null,
      category,
      tags: selectedTags,
      note: note.trim() || null,
      embeddable,
      featured,
      active: true,
      sort_order: 100,
    });
    setBusy(false);
    if (error) {
      setStatus({ kind: 'err', text: `No se pudo publicar: ${error.message}` });
      notifyAdminToast('err', error.message);
      return;
    }
    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    const cleanUrl = url.trim();
    const cleanImg = image.trim();
    void logAdminAction('proyectos', 'publicar_proyecto', `${cleanTitle} (${slug})`);
    const okMsg = `«${cleanTitle}» ya está en el repositorio.`;
    setStatus({ kind: 'ok', text: okMsg });
    notifyAdminToast('ok', okMsg);
    setJustPublished({
      title: cleanTitle,
      subtitle: cleanDesc || 'Nuevo proyecto publicado en Studio Lexair',
      badge: 'Nuevo proyecto',
      media_url: cleanImg,
      target_url: cleanUrl || `/portafolio?ver=${slug}`,
      project_slug: slug,
    });
    setTitle('');
    setUrl('');
    setDescription('');
    setSelectedTags([]);
    setTagSearch('');
    setImage('');
    setNote('');
    setFeatured(false);
    setEmbeddable(true);
    onPublished?.();
  };

  return (
    <section className="adm-grid">
      <form className="adm-card" onSubmit={submit}>
        <div className="adm-section-head">
          <div>
            <span className="adm-pill-live">Publicación instantánea</span>
            <h2>Publicar en el repositorio</h2>
            <p className="adm-muted">Completa los datos, elige etiquetas y comprueba la tarjeta en vivo a la derecha.</p>
          </div>
        </div>

        <label className="field">
          <span>Enlace del proyecto (https)</span>
          <input type="url" placeholder="https://cliente.vercel.app" value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <div className="adm-row">
          <label className="field">
            <span>Nombre del negocio</span>
            <input value={title} maxLength={80} placeholder="Ej. Boutique Aurora" onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="field">
            <span>Categoría</span>
            <select value={category} onChange={(e) => setCategory(e.target.value as ProjectCategory)}>
              {PROJECT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          <span>Descripción corta</span>
          <textarea rows={3} maxLength={400} placeholder="Qué hace el sitio y qué resultados ofrece..." value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>

        {/* Buscador y creador interactivo de etiquetas */}
        <div className="adm-inline-editor">
          <div className="adm-section-head">
            <strong>Etiquetas del proyecto</strong>
            <span className="adm-small adm-muted">{selectedTags.length} elegidas</span>
          </div>
          <div className="adm-input-with-btn" style={{ marginTop: 6 }}>
            <input
              type="search"
              value={tagSearch}
              placeholder="Buscar o crear etiqueta (ej. Delivery)..."
              onChange={(e) => setTagSearch(e.target.value)}
            />
            {tagSearch.trim() && (
              <button type="button" className="btn btn--primary btn--small" onClick={createCustomTag}>
                + Crear «{tagSearch.trim()}»
              </button>
            )}
          </div>
          <div className="adm-chip-row" style={{ marginTop: 8 }}>
            {filteredTags.map((tag) => {
              const on = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  className={`adm-tag-chip${on ? ' is-selected' : ''}`}
                  onClick={() => toggleTag(tag)}
                >
                  {on ? '✓ ' : '+ '}
                  {tag}
                </button>
              );
            })}
          </div>
        </div>

        <div className="adm-row">
          <label className="field">
            <span>Imagen (opcional)</span>
            <input placeholder="https://... o /portfolio/archivo.webp" value={image} onChange={(e) => setImage(e.target.value)} />
          </label>
          <label className="field">
            <span>Nota visible (opcional)</span>
            <input value={note} maxLength={300} placeholder="Ej. Incluye catálogo WhatsApp" onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>

        <div className="adm-checks">
          <label className="check">
            <input type="checkbox" checked={embeddable} onChange={(e) => setEmbeddable(e.target.checked)} />
            Se puede ver dentro de la web
          </label>
          <label className="check">
            <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
            Destacado
          </label>
        </div>

        {status && <p className={status.kind === 'ok' ? 'adm-ok' : 'config__error'} role="status">{status.text}</p>}
        {justPublished && onCreateAd && (
          <div className="adm-inline-editor" role="status">
            <strong>¿Crear anuncio para «{justPublished.title}»?</strong>
            <div className="adm-actions" style={{ marginTop: 8 }}>
              <button type="button" className="btn btn--primary btn--small" onClick={() => onCreateAd(justPublished)}>
                Sí, preparar anuncio ahora
              </button>
              <button type="button" className="btn btn--ghost btn--small" onClick={() => setJustPublished(null)}>
                Más tarde
              </button>
            </div>
          </div>
        )}

        <div className="adm-actions">
          <button type="button" className="btn btn--ghost" onClick={() => setPreview(true)} disabled={!isValidUrl(url.trim())}>
            Vista previa interactiva
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Publicando...' : 'Publicar en repositorio'}
          </button>
        </div>
      </form>

      {/* Vista previa en vivo de la tarjeta del portafolio */}
      <aside className="adm-card adm-live-card-aside">
        <div className="adm-section-head">
          <div>
            <span className="adm-pill-live">En vivo</span>
            <h3>Vista previa de la tarjeta</h3>
          </div>
        </div>
        <article className="adm-preview-card">
          <div className="adm-preview-card__media">
            {draft.image_url && isValidImage(draft.image_url) ? (
              <img src={draft.image_url} alt={draft.title} />
            ) : (
              <div className="adm-preview-card__placeholder">
                <Icon name="globe" size={28} />
                <span>{draft.category}</span>
              </div>
            )}
            {draft.featured && <span className="adm-preview-card__badge">Destacado</span>}
          </div>
          <div className="adm-preview-card__body">
            <span className="adm-small adm-muted">{draft.category}</span>
            <h4>{draft.title}</h4>
            <p className="adm-small adm-muted">{draft.description}</p>
            {draft.tags.length > 0 && (
              <div className="adm-chip-row">
                {draft.tags.slice(0, 5).map((t) => (
                  <span key={t} className="adm-tag-chip is-selected">{t}</span>
                ))}
              </div>
            )}
            {draft.note && <p className="adm-small"><strong>Nota:</strong> {draft.note}</p>}
          </div>
        </article>
        <ul className="adm-tips-list">
          <li>Comprueba que abre en HTTPS y se adapta bien al móvil.</li>
          <li>Usa etiquetas claras para ayudar a los clientes a filtrar.</li>
        </ul>
      </aside>

      {preview && isValidUrl(url.trim()) && <RepoViewer project={{ ...draft, project_url: url.trim() }} onClose={() => setPreview(false)} />}
    </section>
  );
}

function ProjectsList({ onChanged }: { onChanged?: () => void }) {
  const sb = getSupabase();
  const [rows, setRows] = useState<RepoProject[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'todos' | 'activos' | 'destacados'>('todos');
  const [editing, setEditing] = useState<RepoProject | null>(null);
  const [tagsDraft, setTagsDraft] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [referrals, setReferrals] = useState<Record<string, number>>({});
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sb) return;
    const { data, error } = await sb.from('web_projects').select('*').order('sort_order', { ascending: true });
    if (error) setMsg({ kind: 'err', text: error.message });
    else setRows((data ?? []) as RepoProject[]);
    const leads = await sb.from('web_leads').select('referred_by_slug').not('referred_by_slug', 'is', null).limit(5000);
    if (!leads.error) {
      const counts: Record<string, number> = {};
      for (const r of (leads.data ?? []) as Array<{ referred_by_slug: string | null }>) {
        if (r.referred_by_slug) counts[r.referred_by_slug] = (counts[r.referred_by_slug] ?? 0) + 1;
      }
      setReferrals(counts);
    }
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((p) => {
      if (filter === 'activos' && !p.active) return false;
      if (filter === 'destacados' && !p.featured) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.project_url.toLowerCase().includes(q)
      );
    });
  }, [rows, query, filter]);

  const patch = async (id: string, fields: Partial<RepoProject>, feedbackText?: string) => {
    if (!sb) return;
    const { error } = await sb.from('web_projects').update(fields).eq('id', id);
    if (error) {
      setMsg({ kind: 'err', text: error.message });
      notifyAdminToast('err', error.message);
    } else {
      notifyAdminToast('ok', feedbackText || 'Proyecto actualizado.');
      await load();
      onChanged?.();
    }
  };

  const openEditor = (p: RepoProject) => {
    setEditing({ ...p });
    setTagsDraft((p.tags ?? []).join(', '));
    setMsg(null);
  };

  const saveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb || !editing) return;
    if (editing.title.trim().length < 2) return setMsg({ kind: 'err', text: 'El nombre debe tener al menos 2 caracteres.' });
    if (!isValidUrl(editing.project_url.trim())) return setMsg({ kind: 'err', text: 'El enlace debe empezar por https://' });
    if (editing.image_url && !isValidImage(editing.image_url.trim())) return setMsg({ kind: 'err', text: 'La imagen debe ser https:// o empezar por /' });

    const { error } = await sb.from('web_projects').update({
      title: editing.title.trim(),
      category: editing.category,
      project_url: editing.project_url.trim(),
      image_url: editing.image_url?.trim() || null,
      description: editing.description.trim(),
      note: editing.note?.trim() || null,
      tags: tagsDraft.split(',').map((t) => t.trim()).filter(Boolean),
      sort_order: Math.max(0, Math.round(Number(editing.sort_order) || 0)),
    }).eq('id', editing.id);

    if (error) {
      setMsg({ kind: 'err', text: error.message });
      notifyAdminToast('err', error.message);
      return;
    }
    const okMsg = `«${editing.title.trim()}» actualizado.`;
    setMsg({ kind: 'ok', text: okMsg });
    notifyAdminToast('ok', okMsg);
    setEditing(null);
    await load();
    onChanged?.();
  };

  const setConsent = (p: RepoProject, on: boolean) =>
    void patch(
      p.id,
      on ? { directory_consent_at: new Date().toISOString() } : { directory_consent_at: null, listed_in_directory: false },
      `${p.title}: consentimiento ${on ? 'marcado' : 'retirado'}.`,
    );
  const setVerified = (p: RepoProject, on: boolean) =>
    void patch(
      p.id,
      on ? { verified_at: new Date().toISOString() } : { verified_at: null, listed_in_directory: false },
      `${p.title}: verificación ${on ? 'confirmada' : 'retirada'}.`,
    );

  const copySello = async (p: RepoProject) => {
    const html = selloHtml(p.slug);
    if (!html) return setMsg({ kind: 'err', text: 'El identificador del proyecto no es válido para el sello.' });
    try {
      await navigator.clipboard.writeText(html);
      setCopied(p.id);
      setMsg(null);
      notifyAdminToast('ok', `Sello de ${p.title} copiado al portapapeles.`);
    } catch {
      setMsg({ kind: 'err', text: 'No se pudo copiar automáticamente. Revisa que el navegador permita el portapapeles.' });
    }
  };

  const remove = async (p: RepoProject) => {
    if (!sb || !window.confirm(`¿Eliminar «${p.title}» del repositorio?`)) return;
    const { error } = await sb.from('web_projects').delete().eq('id', p.id);
    if (error) {
      setMsg({ kind: 'err', text: error.message });
      notifyAdminToast('err', error.message);
    } else {
      notifyAdminToast('ok', `Proyecto «${p.title}» eliminado.`);
      await load();
      onChanged?.();
    }
  };

  return (
    <section className="adm-card">
      <div className="adm-section-head">
        <div>
          <h2>Proyectos publicados</h2>
          <p className="adm-small adm-muted">Edita textos, orden o visibilidad de cualquier demo del portafolio.</p>
        </div>
        <div className="btn-row">
          <span className="adm-pill-live">{rows.filter((r) => r.active).length} activos de {rows.length}</span>
          {rows.length > 0 && (
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={() => downloadTableCsv(`proyectos-studiolexair-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((r) => ({
                orden: r.sort_order,
                titulo: r.title,
                slug: r.slug,
                categoria: r.category,
                url: r.project_url,
                activo: r.active,
                destacado: r.featured,
                referidos: referrals[r.slug] ?? 0,
              })))}
            >
              <Icon name="download" size={14} /> CSV
            </button>
          )}
        </div>
      </div>

      <div className="adm-toolbar">
        <label className="adm-search">
          <span className="sr-only">Buscar proyecto</span>
          <input type="search" value={query} placeholder="Buscar proyecto, URL o categoría..." onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="seg" role="group" aria-label="Filtrar proyectos">
          {([
            ['todos', 'Todos'],
            ['activos', 'Activos'],
            ['destacados', 'Destacados'],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" className={filter === id ? 'seg__btn is-on' : 'seg__btn'} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {msg && <p className={msg.kind === 'ok' ? 'adm-ok' : 'config__error'} role={msg.kind === 'err' ? 'alert' : 'status'}>{msg.text}</p>}

      {editing && (
        <form className="adm-inline-editor" onSubmit={saveEdit}>
          <div className="adm-section-head">
            <h3>Editando: {editing.title}</h3>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setEditing(null)}>Cerrar</button>
          </div>
          <div className="adm-row">
            <label className="field"><span>Nombre</span><input value={editing.title} maxLength={80} onChange={(e) => setEditing({ ...editing, title: e.target.value })} /></label>
            <label className="field">
              <span>Categoría</span>
              <select value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value as ProjectCategory })}>
                {PROJECT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>
          <div className="adm-row">
            <label className="field"><span>URL (https)</span><input value={editing.project_url} onChange={(e) => setEditing({ ...editing, project_url: e.target.value })} /></label>
            <label className="field"><span>Imagen</span><input value={editing.image_url ?? ''} onChange={(e) => setEditing({ ...editing, image_url: e.target.value || null })} /></label>
          </div>
          <label className="field"><span>Descripción</span><textarea rows={2} maxLength={400} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></label>
          <div className="adm-row">
            <label className="field"><span>Etiquetas (coma)</span><input value={tagsDraft} onChange={(e) => setTagsDraft(e.target.value)} /></label>
            <label className="field"><span>Orden (sort_order)</span><input type="number" min={0} max={9999} value={editing.sort_order} onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })} /></label>
          </div>
          <label className="field"><span>Nota</span><input value={editing.note ?? ''} maxLength={300} onChange={(e) => setEditing({ ...editing, note: e.target.value || null })} /></label>
          <div className="adm-actions">
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setEditing(null)}>Cancelar</button>
            <button type="submit" className="btn btn--primary btn--small">Guardar cambios</button>
          </div>
        </form>
      )}

      <div className="adm-table-wrap">
        <table className="adm-table adm-projects-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Vista y proyecto</th>
              <th>Categoría</th>
              <th>Activo</th>
              <th>Dest.</th>
              <th>Visor</th>
              <th>Consent.</th>
              <th>Verif.</th>
              <th>Direct.</th>
              <th>Prosp.</th>
              <th>Sello</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id}>
                <td className="adm-small"><strong>{p.sort_order}</strong></td>
                <td>
                  <div className="adm-proj-cell">
                    <div className="adm-proj-thumb" aria-hidden="true">
                      {p.image_url ? (
                        <img src={p.image_url} alt="" loading="lazy" />
                      ) : (
                        <Icon name="globe" size={16} />
                      )}
                    </div>
                    <div className="adm-proj-info">
                      <strong>{p.title}</strong>
                      <a className="adm-small" href={p.project_url} target="_blank" rel="noopener noreferrer">
                        {p.project_url.replace(/^https?:\/\//, '').slice(0, 32)}
                      </a>
                    </div>
                  </div>
                </td>
                <td className="adm-small">{p.category}</td>
                <td><input type="checkbox" aria-label={`Activo: ${p.title}`} checked={p.active} onChange={(e) => void patch(p.id, { active: e.target.checked }, `${p.title}: ${e.target.checked ? 'activo' : 'oculto'}.`)} /></td>
                <td><input type="checkbox" aria-label={`Destacado: ${p.title}`} checked={p.featured} onChange={(e) => void patch(p.id, { featured: e.target.checked }, `${p.title}: destacado ${e.target.checked ? 'sí' : 'no'}.`)} /></td>
                <td><input type="checkbox" aria-label={`Se puede ver dentro: ${p.title}`} checked={p.embeddable} onChange={(e) => void patch(p.id, { embeddable: e.target.checked })} /></td>
                <td><input type="checkbox" aria-label={`Consentimiento escrito: ${p.title}`} checked={!!p.directory_consent_at} onChange={(e) => setConsent(p, e.target.checked)} /></td>
                <td><input type="checkbox" aria-label={`Verificado por Studio Lexair: ${p.title}`} checked={!!p.verified_at} onChange={(e) => setVerified(p, e.target.checked)} /></td>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Listar en el directorio: ${p.title}`}
                    checked={!!p.listed_in_directory}
                    disabled={!p.directory_consent_at || !p.verified_at}
                    title={!p.directory_consent_at || !p.verified_at ? 'Requiere consentimiento escrito y verificación' : undefined}
                    onChange={(e) => void patch(p.id, { listed_in_directory: e.target.checked })}
                  />
                </td>
                <td>{referrals[p.slug] ?? 0}</td>
                <td><button type="button" className="btn btn--ghost btn--small" onClick={() => void copySello(p)} aria-label={`Copiar sello viral de ${p.title}`}>{copied === p.id ? 'Copiado' : 'Copiar'}</button></td>
                <td>
                  <div className="adm-row-actions">
                    <button type="button" className="btn btn--ghost btn--small" onClick={() => openEditor(p)}>Editar</button>
                    <button type="button" className="btn btn--ghost btn--small" onClick={() => void remove(p)}>Eliminar</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function LeadsList({
  onChanged,
  onConvertContract,
  onCreateProposal,
}: {
  onChanged?: () => void;
  onConvertContract?: (prefill: ContractPrefill) => void;
  onCreateProposal?: (prefill: ProposalPrefill) => void;
}) {
  const sb = getSupabase();
  const [rows, setRows] = useState<Lead[]>([]);
  const [quotes, setQuotes] = useState<Array<QuoteRecord & { client_name: string; client_phone: string; referred_by_slug: string | null; converted_contract_id?: string | null }>>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | (typeof LEAD_STATUS)[number]>('todos');
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sb) return;
    const { data, error } = await sb.from('web_leads').select('*').order('created_at', { ascending: false }).limit(200);
    if (error) setMsg(error.message);
    else setRows((data ?? []) as Lead[]);
    const q = await sb
      .from('web_quotes')
      .select('folio,client_name,client_phone,plan_name,payment_mode,cycle,total_cup,first_payment_cup,periodic_cup,referred_by_slug,converted_contract_id,created_at,expires_at')
      .order('created_at', { ascending: false })
      .limit(100);
    if (!q.error) setQuotes((q.data ?? []) as typeof quotes);
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (id: string, status: string) => {
    if (!sb) return;
    const { error } = await sb.from('web_leads').update({ status }).eq('id', id);
    if (error) setMsg(error.message);
    else {
      void logAdminAction('prospectos', 'estado_prospecto', `${id}: ${status}`);
      await load();
      onChanged?.();
    }
  };

  const setFollowUp = async (id: string, dateVal: string) => {
    if (!sb) return;
    const iso = dateVal ? new Date(`${dateVal}T14:00:00Z`).toISOString() : null;
    const { error } = await sb.from('web_leads').update({ follow_up_at: iso }).eq('id', id);
    if (error) setMsg(error.message);
    else {
      void logAdminAction('prospectos', 'programar_seguimiento', `${id}: ${dateVal || 'borrado'}`);
      await load();
      onChanged?.();
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((l) => {
      if (statusFilter !== 'todos' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (l.name ?? '').toLowerCase().includes(q) ||
        (l.phone ?? '').toLowerCase().includes(q) ||
        (l.business ?? '').toLowerCase().includes(q) ||
        (l.ambassador_code ?? '').toLowerCase().includes(q) ||
        (l.plan_code ?? '').toLowerCase().includes(q)
      );
    });
  }, [rows, query, statusFilter]);

  const exportCsv = () => {
    const header = ['Fecha', 'Origen', 'Embajador', 'Nombre', 'Telefono', 'Correo', 'Negocio', 'Plan', 'Estado', 'Mensaje'];
    const lines = [
      header.map(csvCell).join(','),
      ...filtered.map((l) =>
        [
          l.created_at,
          l.source,
          l.ambassador_code ?? '',
          l.name ?? '',
          l.phone ?? '',
          l.email ?? '',
          l.business ?? '',
          l.plan_code ?? '',
          l.status,
          l.message ?? '',
        ]
          .map(csvCell)
          .join(','),
      ),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prospectos-studiolexair-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const newCount = rows.filter((r) => r.status === 'nuevo').length;
  const contactedCount = rows.filter((r) => r.status === 'contactado').length;
  const closedCount = rows.filter((r) => r.status === 'cerrado').length;

  return (
    <section className="adm-card">
      <div className="adm-section-head">
        <div>
          <h2>Prospectos</h2>
          <p className="adm-small adm-muted">Filtra por estado o exporta el listado completo en CSV.</p>
        </div>
        {filtered.length > 0 && (
          <div className="btn-row">
            <button type="button" className="btn btn--ghost btn--small" onClick={exportCsv}>
              <Icon name="download" size={15} /> Exportar CSV
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={() => exportJson(`prospectos-studiolexair-${new Date().toISOString().slice(0, 10)}.json`, filtered)}
            >
              <Icon name="download" size={15} /> JSON
            </button>
          </div>
        )}
      </div>

      <div className="adm-mini-stats">
        <div className="adm-mini-stat"><span className="adm-small adm-muted">Total</span><strong>{rows.length}</strong></div>
        <div className="adm-mini-stat"><span className="adm-small adm-muted">Nuevos</span><strong>{newCount}</strong></div>
        <div className="adm-mini-stat"><span className="adm-small adm-muted">Contactados</span><strong>{contactedCount}</strong></div>
        <div className="adm-mini-stat"><span className="adm-small adm-muted">Cerrados</span><strong>{closedCount}</strong></div>
        <div className="adm-mini-stat"><span className="adm-small adm-muted">Cotizaciones</span><strong>{quotes.length}</strong></div>
      </div>

      <div className="adm-toolbar">
        <label className="adm-search">
          <span className="sr-only">Buscar prospecto</span>
          <input type="search" value={query} placeholder="Buscar por nombre, teléfono, negocio o código..." onChange={(e) => setQuery(e.target.value)} />
        </label>
        <select value={statusFilter} aria-label="Filtrar por estado" onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
          <option value="todos">Todos los estados ({rows.length})</option>
          {LEAD_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {msg && <p className="config__error" role="alert">{msg}</p>}
      {filtered.length === 0 && <p className="adm-muted">No hay prospectos en este filtro.</p>}
      {filtered.length > 0 && (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr><th>Fecha</th><th>Origen</th><th>Contacto</th><th>Interés</th><th>Mensaje / Seguimiento</th><th>Estado y acciones</th></tr>
            </thead>
            <tbody>
              {filtered.map((l) => (
                <tr key={l.id}>
                  <td className="adm-small">{new Date(l.created_at).toLocaleString('es-ES')}</td>
                  <td>
                    {l.source}
                    {l.ambassador_code && <><br /><span className="adm-small">Embajador {l.ambassador_code}</span></>}
                    {l.catalog_slug && (
                      <>
                        <br />
                        <a className="adm-small" href={`/catalogo/${encodeURIComponent(l.catalog_slug)}`} target="_blank" rel="noopener noreferrer">
                          /catalogo/{l.catalog_slug}
                        </a>
                      </>
                    )}
                  </td>
                  <td>{l.name ?? '-'}<br /><span className="adm-small">{l.phone ?? l.email ?? ''}</span></td>
                  <td className="adm-small">{[l.plan_code, l.business, ...(l.modules ?? [])].filter(Boolean).join(', ') || '-'}</td>
                  <td className="adm-small">
                    {l.message ?? ''}
                    <div style={{ marginTop: 4 }}>
                      <input
                        type="date"
                        aria-label={`Seguimiento para ${l.name ?? l.id}`}
                        value={l.follow_up_at ? l.follow_up_at.slice(0, 10) : ''}
                        onChange={(e) => void setFollowUp(l.id, e.target.value)}
                      />
                    </div>
                  </td>
                  <td>
                    <div className="adm-row-actions">
                      <select value={l.status} aria-label="Estado del prospecto" onChange={(e) => void setStatus(l.id, e.target.value)}>
                        {LEAD_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                      {onConvertContract && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={() =>
                            onConvertContract({
                              clientName: l.name || l.business || '',
                              clientPhone: l.phone || '',
                              planName: l.plan_code || l.business || 'Web Avanzada',
                              totalCup: '',
                              scope: l.message || '',
                            })
                          }
                        >
                          Contrato
                        </button>
                      )}
                      {onCreateProposal && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={() => {
                            const biz = l.business || l.name || 'proyecto';
                            onCreateProposal({
                              businessName: biz,
                              slug: l.catalog_slug || slugifyLocal(biz),
                              planCode: l.plan_code || 'avanzada',
                              message: l.message || '',
                            });
                          }}
                        >
                          /para
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="adm-subtitle">Cotizaciones con folio</h2>
      {quotes.length === 0 && <p className="adm-muted">Todavía no hay cotizaciones.</p>}
      {quotes.length > 0 && (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr><th>Creada</th><th>Folio</th><th>Cliente</th><th>Plan y modalidad</th><th>Total</th><th>Vence</th><th>Origen</th><th>Acciones</th></tr>
            </thead>
            <tbody>
              {quotes.map((c) => (
                <tr key={c.folio}>
                  <td className="adm-small">{formatQuoteDate(c.created_at ?? '')}</td>
                  <td><strong>{c.folio}</strong></td>
                  <td>{c.client_name}<br /><span className="adm-small">{c.client_phone}</span></td>
                  <td className="adm-small">{c.plan_name} · {c.payment_mode === 'unico' ? 'Pago único' : `Inicial + cuotas (${c.cycle ?? ''})`}</td>
                  <td>{formatCup(c.total_cup)}{c.periodic_cup ? <span className="adm-small"><br />Cuota {formatCup(c.periodic_cup)}</span> : null}</td>
                  <td className="adm-small">{formatQuoteDate(c.expires_at)}</td>
                  <td className="adm-small">{c.referred_by_slug ?? '-'}</td>
                  <td>
                    <div className="adm-row-actions">
                      {c.converted_contract_id ? (
                        <span className="adm-status-pill adm-status-pill--cerrado">Con contrato</span>
                      ) : (
                        onConvertContract && (
                          <button
                            type="button"
                            className="btn btn--primary btn--small"
                            onClick={() =>
                              onConvertContract({
                                clientName: c.client_name,
                                clientPhone: c.client_phone,
                                planName: c.plan_name,
                                totalCup: String(c.total_cup),
                                quoteFolio: c.folio,
                                scope: `Cotización ${c.folio}: ${c.plan_name}\nModalidad: ${c.payment_mode === 'unico' ? 'Pago único' : `Inicial + cuotas (${c.cycle ?? ''})`}`,
                              })
                            }
                          >
                            Convertir en contrato
                          </button>
                        )
                      )}
                      {onCreateProposal && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={() =>
                            onCreateProposal({
                              businessName: c.client_name,
                              slug: slugifyLocal(c.client_name),
                              planCode: c.plan_name.toLowerCase().includes('bás') ? 'basica' : c.plan_name.toLowerCase().includes('bot') ? 'bots' : c.plan_name.toLowerCase().includes('sist') ? 'sistema' : 'avanzada',
                              message: `Propuesta preparada para ${c.client_name} (folio ${c.folio}).`,
                            })
                          }
                        >
                          /para
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
