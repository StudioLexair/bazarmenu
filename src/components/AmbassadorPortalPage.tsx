import logoSquareInline from '../assets/logo-square-256.webp?inline';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { currentUser, currentUserIsAdmin, onAuthChange, signOut, type PortalUser } from '../lib/collab';
import {
  AMBASSADOR_PITCH_TEMPLATES,
  ambassadorLink,
  ambassadorShareCardLink,
  listMyReferrals,
  loadMyAmbassador,
  loadTopAmbassadorsMonth,
  summarizeReferrals,
  tierFor,
  type MyAmbassador,
  type Referral,
  type TopAmbassadorEntry,
} from '../lib/ambassadors';
import { PanelSkeleton } from './Skeleton';
import { useAmbassadorMonthlyGoal, useAmbassadorTiers } from '../data/settings';
import { formatCup } from '../data/repo';
import { drawAmbassadorStory, STORY_THEMES, type StoryThemeId } from '../lib/ambassadorKit';
import { CupMoneyIcon, RankEmblem } from './RankBadge';
import { Icon } from './Icon';
import { CommandPalette, type CommandItem } from './CommandPalette';
import { ControlMapModal, type ControlModalTab } from './ControlMapModal';
import { useControlBindings } from '../lib/controlMap';
import {
  AddReferralForm,
  AmbassadorAccess,
  PayoutCard,
  ProgressBar,
  RankScaleAndSimulator,
  ReferralItem,
  RegisterForm,
} from './Embajadores';
import '../embajadores.css';

export type PortalTab = 'resumen' | 'kit' | 'referidos' | 'rangos' | 'cobro';

const TAB_LABELS: Record<PortalTab, string> = {
  resumen: 'Resumen',
  kit: 'Enlace y Kit 9:16',
  referidos: 'Clientes referidos',
  rangos: 'Rangos y simulador',
  cobro: 'Datos de cobro',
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

export function AmbassadorPortalPage() {
  const [user, setUser] = useState<PortalUser | null>(null);
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<MyAmbassador | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<PortalTab>('resumen');
  const [hoverPc, setHoverPc] = useState<boolean>(() => isHoverPcDevice());
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => !isHoverPcDevice() && isDesktopViewport());
  const [sidebarHovered, setSidebarHovered] = useState(false);

  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [leaderboard, setLeaderboard] = useState<TopAmbassadorEntry[]>([]);
  const [refError, setRefError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);
  const [copiedTemplateId, setCopiedTemplateId] = useState<string | null>(null);
  const [copiedPitch, setCopiedPitch] = useState(false);
  const [storyTheme, setStoryTheme] = useState<StoryThemeId>('negocios');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [ctrlOpen, setCtrlOpen] = useState(false);
  const [ctrlTab, setCtrlTab] = useState<ControlModalTab>('controls');
  const storyCanvasRef = useRef<HTMLCanvasElement>(null);

  const tiers = useAmbassadorTiers();
  const monthlyGoal = useAmbassadorMonthlyGoal();

  useEffect(() => {
    document.title = 'Panel de Embajador | StudioLexair';
    let meta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow';
  }, []);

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
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k' && Boolean(user && profile)) {
        ev.preventDefault();
        setCmdOpen((v) => !v);
        return;
      }
      if (ev.key === 'Escape' && !isDesktopViewport()) setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [user, profile]);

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

  const userId = user?.id ?? null;

  const reloadProfile = useCallback(async (targetId: string | null = userId) => {
    if (!targetId) {
      setProfile(null);
      setIsAdminUser(false);
      setLoadedUserId(null);
      return;
    }
    setLoadingProfile(true);
    setLoadError(null);
    try {
      const [amb, adm] = await Promise.all([loadMyAmbassador(), currentUserIsAdmin().catch(() => false)]);
      setIsAdminUser(adm);
      setProfile(amb);
    } catch (err) {
      const adm = await currentUserIsAdmin().catch(() => false);
      setIsAdminUser(adm);
      setProfile(null);
      if (!adm) setLoadError(err instanceof Error ? err.message : 'No pudimos cargar tu perfil.');
    } finally {
      setLoadedUserId(targetId);
      setLoadingProfile(false);
    }
  }, [userId]);

  const loadReferrals = useCallback(async () => {
    try {
      setReferrals(await listMyReferrals());
      setRefError(null);
    } catch (err) {
      setRefError(err instanceof Error ? err.message : 'No pudimos cargar tus clientes.');
    }
  }, []);

  useEffect(() => {
    void reloadProfile(userId);
  }, [userId, reloadProfile]);

  const waitingProfile = loadingProfile || (Boolean(userId) && loadedUserId !== userId);

  useEffect(() => {
    if (profile) {
      void loadReferrals();
      void loadTopAmbassadorsMonth().then(setLeaderboard);
    } else {
      setReferrals([]);
      setLeaderboard([]);
    }
  }, [profile, loadReferrals]);

  const adminMasterProfile: MyAmbassador | null = useMemo(() => {
    if (profile || !isAdminUser || !user) return null;
    return {
      code: 'EMB-ADMIN1',
      full_name: user.email || 'Admin Studio Lexair',
      status: 'activo',
      phone: '+53 52678747',
      holder: 'Studio Lexair Admin',
      last4: '8747',
      referrals: 15,
      leads: 15,
      visits: 120,
      visitors: 85,
    };
  }, [profile, isAdminUser, user]);

  const effectiveProfile = profile ?? adminMasterProfile;
  const summary = useMemo(() => summarizeReferrals(referrals), [referrals]);
  const effectivePaid = profile ? summary.paid : isAdminUser ? 15 : 0;
  const tier = tierFor(effectivePaid, tiers);
  const link = effectiveProfile ? ambassadorLink(effectiveProfile.code) : '';
  const cardLink = effectiveProfile ? ambassadorShareCardLink(effectiveProfile.code) : '';

  useEffect(() => {
    if (tab !== 'kit' || !effectiveProfile) return;
    const canvas = storyCanvasRef.current;
    if (!canvas) return;
    try {
      drawAmbassadorStory(canvas, { code: effectiveProfile.code, link, themeId: storyTheme, minCupLabel: '36 000 CUP' });
    } catch {
      /* en navegadores sin 2D canvas se omite vista previa */
    }
  }, [tab, effectiveProfile, link, storyTheme]);

  const navigateTab = (next: PortalTab) => {
    setTab(next);
    setSidebarHovered(false);
    if (!isDesktopViewport()) setSidebarOpen(false);
  };

  const copyLink = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const copyPitch = async () => {
    if (!link) return;
    const text = `Te recomiendo Studio Lexair para hacer la página web o catálogo de tu negocio con pedidos por WhatsApp. Entra con mi enlace personal: ${link}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPitch(true);
      setTimeout(() => setCopiedPitch(false), 2000);
    } catch {
      setCopiedPitch(false);
    }
  };

  const downloadStory = () => {
    if (!effectiveProfile) return;
    const canvas = storyCanvasRef.current;
    if (!canvas) return;
    drawAmbassadorStory(canvas, { code: effectiveProfile.code, link, themeId: storyTheme, minCupLabel: '36 000 CUP' });
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `historia-studiolexair-${effectiveProfile.code}-${storyTheme}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    }, 'image/png');
  };

  const ambControls = useControlBindings(
    [
      { id: 'amb.map', scope: 'embajador', group: 'Controles del panel', label: 'Abrir mapa funcional de controles', description: 'Ejecuta o personaliza los atajos de tu panel de embajador.', defaultKey: 'Alt+M', onRun: () => setCtrlOpen((v) => !v) },
      { id: 'amb.search', scope: 'embajador', group: 'Controles del panel', label: 'Buscador rápido de secciones', description: 'Salta a cualquier módulo o acción del panel.', defaultKey: 'Alt+K', onRun: () => setCmdOpen((v) => !v) },
      { id: 'amb.sidebar', scope: 'embajador', group: 'Acciones rápidas', label: 'Expandir / contraer menú lateral', description: 'Alterna el estado del menú izquierdo.', defaultKey: 'Alt+B', onRun: () => { setSidebarHovered(false); setSidebarOpen((v) => !v); } },
      { id: 'amb.copy_link', scope: 'embajador', group: 'Acciones rápidas', label: 'Copiar enlace de referido', description: 'Copia tu enlace personal listo para compartir.', defaultKey: 'Alt+C', onRun: () => { void copyLink(); } },
      { id: 'amb.copy_pitch', scope: 'embajador', group: 'Acciones rápidas', label: 'Copiar mensaje recomendado', description: 'Copia el texto persuasivo con tu enlace personal.', defaultKey: 'Alt+P', onRun: () => { void copyPitch(); } },
      { id: 'amb.refresh', scope: 'embajador', group: 'Acciones rápidas', label: 'Actualizar referidos y saldo', description: 'Recarga el listado de clientes y el rango actual.', defaultKey: 'Alt+R', onRun: () => { void reloadProfile(); void loadReferrals(); } },
      { id: 'amb.tab.resumen', scope: 'embajador', group: 'Secciones de embajador', label: 'Ir a Resumen', description: 'Progreso mensual, enlace, rango y tabla de líderes.', defaultKey: 'Alt+1', onRun: () => navigateTab('resumen') },
      { id: 'amb.tab.kit', scope: 'embajador', group: 'Secciones de embajador', label: 'Ir a Kit promocional', description: 'Plantillas de WhatsApp, tarjeta social e historia PNG.', defaultKey: 'Alt+2', onRun: () => navigateTab('kit') },
      { id: 'amb.tab.referidos', scope: 'embajador', group: 'Secciones de embajador', label: 'Ir a Mis clientes referidos', description: 'Registra referidos y revisa comisiones pagadas.', defaultKey: 'Alt+3', onRun: () => navigateTab('referidos') },
      { id: 'amb.tab.rangos', scope: 'embajador', group: 'Secciones de embajador', label: 'Ir a Rangos y simulador', description: 'Los 5 niveles de embajador y calculadora de ingresos.', defaultKey: 'Alt+4', onRun: () => navigateTab('rangos') },
      { id: 'amb.tab.cobro', scope: 'embajador', group: 'Secciones de embajador', label: 'Ir a Datos de cobro', description: 'Tarjeta CUP, Transfermóvil y teléfono de confirmación.', defaultKey: 'Alt+5', onRun: () => navigateTab('cobro') },
    ],
    { enabled: Boolean(user && effectiveProfile), paused: cmdOpen || ctrlOpen },
  );

  const ambCommands: CommandItem[] = [
    { id: 'amb-cmd-map', group: 'Controles', label: 'Abrir mapa funcional de controles', hint: 'Alt+M', keywords: 'atajos teclas', onSelect: () => setCtrlOpen(true) },
    { id: 'amb-cmd-resumen', group: 'Secciones', label: 'Resumen', hint: 'Alt+1', onSelect: () => navigateTab('resumen') },
    { id: 'amb-cmd-kit', group: 'Secciones', label: 'Kit promocional', hint: 'Alt+2', onSelect: () => navigateTab('kit') },
    { id: 'amb-cmd-referidos', group: 'Secciones', label: 'Mis clientes referidos', hint: 'Alt+3', onSelect: () => navigateTab('referidos') },
    { id: 'amb-cmd-rangos', group: 'Secciones', label: 'Rangos y simulador', hint: 'Alt+4', onSelect: () => navigateTab('rangos') },
    { id: 'amb-cmd-cobro', group: 'Secciones', label: 'Datos de cobro', hint: 'Alt+5', onSelect: () => navigateTab('cobro') },
    { id: 'amb-cmd-copy', group: 'Acciones', label: 'Copiar enlace de referido', hint: 'Alt+C', onSelect: () => { void copyLink(); } },
    { id: 'amb-cmd-pitch', group: 'Acciones', label: 'Copiar mensaje recomendado', hint: 'Alt+P', onSelect: () => { void copyPitch(); } },
    { id: 'amb-cmd-refresh', group: 'Acciones', label: 'Actualizar referidos y perfil', hint: 'Alt+R', onSelect: () => { void reloadProfile(); void loadReferrals(); } },
  ];

  if (!ready || waitingProfile) {
    return (
      <PortalGateShell email={user?.email}>
        <PanelSkeleton rows={4} />
      </PortalGateShell>
    );
  }

  if (!user) {
    return (
      <PortalGateShell>
        <div className="amb-portal-stack">
          <AmbassadorAccess onSignedIn={() => void reloadProfile()} />
          <p className="adm-small adm-muted">
            ¿Quieres revisar las reglas y comisiones? <a href="/embajadores#guia-programa">Ver guía del programa</a>
          </p>
        </div>
      </PortalGateShell>
    );
  }

  if (loadError) {
    return (
      <PortalGateShell email={user.email} onSignOut={() => void signOut()}>
        <div className="adm-card adm-card--narrow">
          <p className="portal-note portal-note--err" role="alert">{loadError}</p>
          <div className="adm-actions">
            <button type="button" className="btn btn--primary btn--small" onClick={() => void reloadProfile()}>
              Reintentar
            </button>
          </div>
        </div>
      </PortalGateShell>
    );
  }

  if (!effectiveProfile) {
    return (
      <PortalGateShell email={user.email} onSignOut={() => void signOut()}>
        <RegisterForm onDone={() => void reloadProfile()} />
      </PortalGateShell>
    );
  }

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

  const goalPct = monthlyGoal.active && monthlyGoal.target_paid > 0
    ? Math.min(100, Math.round((summary.paid / monthlyGoal.target_paid) * 100))
    : 0;

  return (
    <div className={shellClass}>
      <header className="adm-top">
        <div className="adm-top__left">
          <button
            type="button"
            className="adm-burger"
            aria-label={sidebarOpen ? 'Contraer menú lateral' : 'Expandir menú lateral'}
            aria-expanded={effectiveSidebarOpen}
            aria-controls="amb-sidebar"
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
            <span>Embajador <strong>StudioLexair</strong></span>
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
          <a href="/embajadores#guia-programa" className="btn btn--ghost btn--small adm-web-link">
            <Icon name="doc" size={14} /> Reglas
          </a>
          <a href="/" target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--small adm-web-link">
            <Icon name="external" size={14} /> Ver web
          </a>
          <span className="adm-user-chip" title={user.email}>{effectiveProfile.code}</span>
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
          id="amb-sidebar"
          className="adm-sidebar"
          aria-label="Navegación del panel de embajador"
          onMouseEnter={() => { if (hoverPc) setSidebarHovered(true); }}
          onMouseLeave={() => { if (hoverPc) setSidebarHovered(false); }}
        >
          <nav className="adm-nav" aria-label="Secciones de embajador">
            <div className="adm-nav__group">
              <p className="adm-nav__title">Mi panel</p>
              <div className="adm-nav__list">
                <button
                  type="button"
                  className={`adm-nav__item${tab === 'resumen' ? ' is-active' : ''}`}
                  aria-current={tab === 'resumen' ? 'page' : undefined}
                  title="Resumen"
                  onClick={() => navigateTab('resumen')}
                >
                  <span className="adm-nav__icon"><Icon name="chart" size={18} /></span>
                  <span className="adm-nav__label">Resumen</span>
                </button>
                <button
                  type="button"
                  className={`adm-nav__item${tab === 'kit' ? ' is-active' : ''}`}
                  aria-current={tab === 'kit' ? 'page' : undefined}
                  title="Enlace y Kit 9:16"
                  onClick={() => navigateTab('kit')}
                >
                  <span className="adm-nav__icon"><Icon name="qr" size={18} /></span>
                  <span className="adm-nav__label">Enlace y Kit 9:16</span>
                </button>
                <button
                  type="button"
                  className={`adm-nav__item${tab === 'referidos' ? ' is-active' : ''}`}
                  aria-current={tab === 'referidos' ? 'page' : undefined}
                  title="Referidos"
                  onClick={() => navigateTab('referidos')}
                >
                  <span className="adm-nav__icon"><Icon name="users" size={18} /></span>
                  <span className="adm-nav__label">Referidos</span>
                  {referrals.length > 0 && <span className="adm-nav__badge">{referrals.length}</span>}
                </button>
              </div>
            </div>

            <div className="adm-nav__group">
              <p className="adm-nav__title">Programa y cobros</p>
              <div className="adm-nav__list">
                <button
                  type="button"
                  className={`adm-nav__item${tab === 'rangos' ? ' is-active' : ''}`}
                  aria-current={tab === 'rangos' ? 'page' : undefined}
                  title="Rangos y simulador"
                  onClick={() => navigateTab('rangos')}
                >
                  <span className="adm-nav__icon"><Icon name="star" size={18} /></span>
                  <span className="adm-nav__label">Rangos y simulador</span>
                </button>
                <button
                  type="button"
                  className={`adm-nav__item${tab === 'cobro' ? ' is-active' : ''}`}
                  aria-current={tab === 'cobro' ? 'page' : undefined}
                  title="Datos de cobro"
                  onClick={() => navigateTab('cobro')}
                >
                  <span className="adm-nav__icon"><Icon name="coin" size={18} /></span>
                  <span className="adm-nav__label">Datos de cobro</span>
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
                  <span className="adm-nav__label">Controles ({ambControls.find((c) => c.id === 'amb.map')?.keyCombo || 'Alt+M'})</span>
                </button>
                <button
                  type="button"
                  className="adm-nav__item"
                  title="Ajustes del Panel Embajador"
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
                <strong>{effectiveProfile.status === 'activo' ? 'Cuenta activa' : effectiveProfile.status}</strong>
                <span className="adm-small adm-muted">{effectiveProfile.code}</span>
              </div>
            </div>
          </div>
        </aside>

        <main className="adm-workspace">
          {tab === 'resumen' && (
            <div className="adm-overview">
              <div className="adm-hero-strip adm-card">
                <div className="adm-hero-strip__copy">
                  <span className="adm-pill-live">
                    {!profile && isAdminUser ? 'Modo Admin Maestro · Desbloqueado' : `Embajador verificado · ${effectiveProfile.code}`}
                  </span>
                  <h1>{effectiveProfile.full_name}</h1>
                  <p className="adm-muted">
                    Rango {tier.rank} · {tier.name} — ganas {formatCup(tier.cup)} por cada cliente con pago confirmado.
                  </p>
                </div>
                <div className="adm-hero-strip__actions">
                  <button type="button" className="btn btn--primary btn--small" onClick={() => void copyLink()}>
                    <Icon name="copy" size={15} /> {copied ? 'Enlace copiado' : 'Copiar enlace'}
                  </button>
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => navigateTab('kit')}>
                    <Icon name="qr" size={15} /> Kit 9:16
                  </button>
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => navigateTab('referidos')}>
                    <Icon name="plus" size={15} /> Registrar cliente
                  </button>
                  <a href="/#resenas" className="btn btn--ghost btn--small">
                    <Icon name="star" size={15} /> Dejar reseña
                  </a>
                </div>
              </div>

              {monthlyGoal.active && (
                <section className="card amb-card amb-goal-banner" aria-labelledby="amb-goal-titulo">
                  <div className="amb-card__head-row">
                    <div>
                      <span className="amb-badge amb-badge--ok">Bono activo</span>
                      <h2 id="amb-goal-titulo" className="amb-card__title">{monthlyGoal.title}</h2>
                      <p className="portal-muted">
                        Completa {monthlyGoal.target_paid} clientes pagados antes de {monthlyGoal.ends_label} y suma +{formatCup(monthlyGoal.bonus_cup)} extra.
                      </p>
                    </div>
                    <strong>{summary.paid} / {monthlyGoal.target_paid}</strong>
                  </div>
                  <ProgressBar percent={goalPct} label="Avance del reto del mes" />
                </section>
              )}

              <section className="card amb-card amb-rank" aria-labelledby="amb-rango-titulo">
                <h2 id="amb-rango-titulo" className="amb-card__title">Tu rango</h2>
                <div className="amb-rank__hero">
                  <RankEmblem rank={tier.rank} size={52} />
                  <div>
                    <p className="amb-rank__name">Rango {tier.rank} · {tier.name}</p>
                    <p className="amb-rank__cup amb-cup-inline">
                      <CupMoneyIcon size={17} />
                      <span>{formatCup(tier.cup)} por cliente con pago real</span>
                    </p>
                  </div>
                </div>
                <ProgressBar percent={tier.percent} label={tier.next ? `Progreso hacia ${tier.next.name}` : 'Rango máximo alcanzado'} />
                <p className="portal-muted">
                  {tier.next
                    ? `Clientes con pago real: ${tier.paid}. Te faltan ${tier.remaining} para ${tier.next.name} (${formatCup(tier.next.cup)} por cliente).`
                    : `Clientes con pago real: ${tier.paid}. Tienes la comisión máxima.`}
                </p>
              </section>

              <section className="card amb-card amb-stats" aria-labelledby="amb-stats-titulo">
                <h2 id="amb-stats-titulo" className="amb-card__title">Resumen</h2>
                <dl className="amb-stats__grid">
                  <div><dt>Clientes pagados</dt><dd>{effectivePaid}</dd></div>
                  <div><dt>En proceso</dt><dd>{summary.inProgress}</dd></div>
                  <div><dt>Visitas al enlace</dt><dd>{effectiveProfile.visits}</dd></div>
                  <div><dt>Personas distintas</dt><dd>{effectiveProfile.visitors}</dd></div>
                  <div><dt>Prospectos con tu enlace</dt><dd>{effectiveProfile.leads}</dd></div>
                  <div><dt>Comisión aprobada</dt><dd className="amb-cup-inline"><CupMoneyIcon size={16} />{formatCup(summary.approvedCup)}</dd></div>
                  <div><dt>Transferido</dt><dd className="amb-cup-inline"><CupMoneyIcon size={16} />{formatCup(summary.transferredCup)}</dd></div>
                  <div><dt>Pendiente de transferir</dt><dd className="amb-cup-inline"><CupMoneyIcon size={16} />{formatCup(summary.pendingCup)}</dd></div>
                </dl>
              </section>

              {leaderboard.length > 0 && (
                <section className="card amb-card" aria-labelledby="amb-top-titulo">
                  <div className="amb-card__head-row">
                    <h2 id="amb-top-titulo" className="amb-card__title">Top embajadores activos</h2>
                    <span className="adm-small adm-muted">Ranking anónimo</span>
                  </div>
                  <ol className="amb-top-list">
                    {leaderboard.map((row) => (
                      <li key={row.rank_pos} className="amb-top-row">
                        <span className="amb-top-pos">#{row.rank_pos}</span>
                        <strong>{row.initials}</strong>
                        <span className="adm-small adm-muted">{row.code_hint}</span>
                        <span className="amb-top-count">{row.paid_count} {row.paid_count === 1 ? 'cliente' : 'clientes'}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </div>
          )}

          {tab === 'kit' && (
            <div className="amb-portal-stack">
              <section className="card amb-card" aria-labelledby="amb-enlace-titulo">
                <h1 id="amb-enlace-titulo" className="amb-card__title">Tu enlace y kit 9:16</h1>
                <div className="amb-portal-kit-grid">
                  <div className="amb-portal-stack">
                    <div>
                      <p className="adm-small adm-muted" style={{ marginBottom: 4 }}>Enlace directo</p>
                      <div className="amb-link">
                        <input readOnly value={link} aria-label="Tu enlace de referido" onFocus={(e) => e.currentTarget.select()} />
                        <button type="button" className="btn btn--primary btn--small" onClick={() => void copyLink()}>
                          {copied ? 'Copiado' : 'Copiar'}
                        </button>
                      </div>
                    </div>

                    <div>
                      <p className="adm-small adm-muted" style={{ marginBottom: 4 }}>Enlace corto con tarjeta social (WhatsApp / Facebook)</p>
                      <div className="amb-link">
                        <input readOnly value={cardLink} aria-label="Tu enlace corto con vista previa" onFocus={(e) => e.currentTarget.select()} />
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={() => {
                            void navigator.clipboard?.writeText(cardLink).then(() => {
                              setCopiedCard(true);
                              window.setTimeout(() => setCopiedCard(false), 2000);
                            }).catch(() => {});
                          }}
                        >
                          {copiedCard ? 'Copiado' : 'Copiar'}
                        </button>
                      </div>
                      <p className="portal-muted" style={{ marginTop: 8 }}>
                        Quien entre con cualquiera de los dos enlaces queda vinculado a ti durante 30 días.
                      </p>
                    </div>

                    <div>
                      <p className="adm-small adm-muted" style={{ marginBottom: 6 }}>Textos listos para copiar y enviar:</p>
                      <div className="amb-pitch-list">
                        {AMBASSADOR_PITCH_TEMPLATES.map((tpl) => {
                          const txt = tpl.build(cardLink || link);
                          const isCopied = copiedTemplateId === tpl.id;
                          return (
                            <div key={tpl.id} className="amb-pitch-item">
                              <div>
                                <strong>{tpl.label}</strong>
                                <p className="adm-small adm-muted">{txt}</p>
                              </div>
                              <button
                                type="button"
                                className="btn btn--ghost btn--small"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(txt).then(() => {
                                    setCopiedTemplateId(tpl.id);
                                    window.setTimeout(() => setCopiedTemplateId(null), 2000);
                                  }).catch(() => {});
                                }}
                              >
                                {isCopied ? 'Copiado' : 'Copiar'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <p className="adm-small adm-muted" style={{ marginBottom: 6 }}>Tema visual para historia WhatsApp / Instagram:</p>
                      <div className="amb-kit__themes" role="group" aria-label="Estilo de historia 9:16">
                        {STORY_THEMES.map((th) => (
                          <button
                            key={th.id}
                            type="button"
                            className={`btn btn--small ${storyTheme === th.id ? 'btn--primary' : 'btn--ghost'}`}
                            onClick={() => setStoryTheme(th.id)}
                          >
                            {th.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="amb-kit__actions">
                      <button type="button" className="btn btn--primary" onClick={downloadStory}>
                        <Icon name="download" size={16} /> Descargar historia 9:16 (PNG)
                      </button>
                      <button type="button" className="btn btn--ghost" onClick={() => void copyPitch()}>
                        <Icon name="whatsapp" size={16} /> {copiedPitch ? 'Mensaje copiado' : 'Copiar mensaje WhatsApp'}
                      </button>
                    </div>
                  </div>

                  <div className="amb-portal-kit-preview">
                    <canvas
                      ref={storyCanvasRef}
                      className="amb-portal-kit-canvas"
                      aria-label="Vista previa de historia 9:16 con código QR"
                    />
                    <span className="adm-small adm-muted">Historia PNG 1080 × 1920 con tu QR</span>
                  </div>
                </div>
              </section>
            </div>
          )}

          {tab === 'referidos' && (
            <div className="amb-portal-stack">
              <AddReferralForm onAdded={() => void loadReferrals()} />
              <section className="card amb-card amb-list-card" aria-labelledby="amb-clientes-titulo">
                <h2 id="amb-clientes-titulo" className="amb-card__title">Tus clientes referidos</h2>
                {refError && <p className="portal-note portal-note--err" role="alert">{refError}</p>}
                {!refError && referrals.length === 0 && (
                  <p className="portal-muted">Todavía no tienes clientes registrados. Agrega uno arriba o espera a que alguien entre con tu enlace.</p>
                )}
                <ul className="amb-list">
                  {referrals.map((r) => (
                    <ReferralItem key={r.id} referral={r} />
                  ))}
                </ul>
              </section>
            </div>
          )}

          {tab === 'rangos' && (
            <div className="amb-portal-stack">
              <RankScaleAndSimulator showBannerImg={false} />
            </div>
          )}

          {tab === 'cobro' && (
            <div className="amb-portal-stack">
              {profile ? (
                <PayoutCard profile={profile} onSaved={() => void reloadProfile()} />
              ) : (
                <RegisterForm onDone={() => void reloadProfile()} />
              )}
            </div>
          )}
        </main>
      </div>
      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        items={ambCommands}
        placeholder="Ir a sección o acción del panel…"
      />
      <ControlMapModal open={ctrlOpen} onClose={() => setCtrlOpen(false)} scopeTitle="Panel Embajador" initialTab={ctrlTab} controls={ambControls} />
    </div>
  );
}

function PortalGateShell({
  email,
  onSignOut,
  children,
}: {
  email?: string;
  onSignOut?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="adm">
      <header className="adm-top">
        <a href="/embajadores" className="adm-brand" aria-label="Volver al programa de embajadores">
          <img src={logoSquareInline} alt="" width={36} height={36} className="adm-brand__logo" />
          <span>Panel <strong>Embajador</strong></span>
        </a>
        <div className="adm-session">
          <a href="/embajadores#guia-programa" className="btn btn--ghost btn--small adm-web-link">
            <Icon name="doc" size={14} /> Reglas
          </a>
          {email && <span className="adm-user-chip">{email}</span>}
          {onSignOut && (
            <button type="button" className="btn btn--ghost btn--small" onClick={onSignOut}>
              Cerrar sesión
            </button>
          )}
        </div>
      </header>
      <main className="adm-main">{children}</main>
    </div>
  );
}
