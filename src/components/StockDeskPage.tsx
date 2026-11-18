import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { whatsappLink } from '../content';
import { authMessage, claimCode, currentUser, normalizeInviteCode, onAuthChange, signOut, type PortalUser } from '../lib/collab';
import {
  activateStockDeskToken,
  fetchStockDeskAccess,
  STOCKDESK_TIERS,
  type StockDeskAccessStatus,
  type StockDeskTier,
} from '../lib/stockdesk';
import { STOCKDESK_CUENTA_URL, STOCKDESK_DEVICE_BUILDS } from '../data/stockdeskReleases';
import { getSupabase } from '../lib/supabase';
import { Icon } from './Icon';
import { ControlMapButton, ControlMapModal, type ControlModalTab } from './ControlMapModal';
import { useControlBindings } from '../lib/controlMap';
import { SiteAds } from './SiteAds';

interface CommercialPlan {
  id: string;
  name: string;
  monthlyCup: string;
  lifetimeCup: string;
  usersLabel: string;
  devicesLabel: string;
  summary: string;
}

type ModuleTab = 'inventario' | 'ventas' | 'reportes';

const COMMERCIAL_PLANS: CommercialPlan[] = [
  {
    id: 'esencial',
    name: 'Esencial',
    monthlyCup: '7.500 CUP/mes',
    lifetimeCup: '12.500 CUP',
    usersLabel: '2 usuarios por equipo',
    devicesLabel: '2 equipos (1 Madre + 1 Caja)',
    summary: 'Ideal para ordenar catálogo, ventas diarias y caja.',
  },
  {
    id: 'profesional',
    name: 'Profesional',
    monthlyCup: '9.000 CUP/mes',
    lifetimeCup: '16.000 CUP',
    usersLabel: '10 usuarios por equipo',
    devicesLabel: '6 equipos (1 Madre + 5 Cajas)',
    summary: 'Para equipos con varios cajeros y control en vivo.',
  },
  {
    id: 'negocio',
    name: 'Negocio',
    monthlyCup: '11.000 CUP/mes',
    lifetimeCup: '20.000 CUP',
    usersLabel: '50 usuarios por equipo',
    devicesLabel: '11 equipos (1 Madre + 10 Cajas)',
    summary: 'Operación multi-sucursal con alto volumen y almacenes.',
  },
];

const STOCKDESK_FAQS = [
  {
    q: '¿Cómo se conectan la Máquina Madre y las cajas?',
    a: 'Desde el Dashboard Administrativo creas un Token SDK oculto por caja, atas las sogas en el árbol visual y el catálogo viaja solo en ambos sentidos.',
  },
  {
    q: '¿Quién puede usar los 3 meses gratis?',
    a: 'Todo negocio puede contratar un plan Esencial, Profesional o Negocio en CUP. Además, los colaboradores de Studio Lexair reciben 3 meses gratis con su código LEX.',
  },
  {
    q: '¿Qué incluyen los 2, 6 u 11 equipos de cada plan?',
    a: 'Un equipo principal (Semilla Madre) más 1, 5 o 10 cajas adicionales conectadas en Android, Windows o Web.',
  },
  {
    q: '¿Cómo funciona una caja sin contraseña del dueño?',
    a: 'El dueño genera un Token SDK desde su Dashboard StockDesk, lo copia con un clic y lo pega en la pestaña Token SDK (Caja) del otro equipo.',
  },
];

export function StockDeskPage() {
  const navigate = useNavigate();
  const [moduleTab, setModuleTab] = useState<ModuleTab>('inventario');
  const [billingMode, setBillingMode] = useState<'mensual' | 'vitalicia'>('vitalicia');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [ctrlOpen, setCtrlOpen] = useState(false);
  const [ctrlTab, setCtrlTab] = useState<ControlModalTab>('controls');

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  // Simulador interactivo de stock / ventas en portada
  const [demoStock, setDemoStock] = useState(42);
  const [demoSales, setDemoSales] = useState(18);
  const [demoRevenue, setDemoRevenue] = useState(14800);

  const [user, setUser] = useState<PortalUser | null>(null);
  const [access, setAccess] = useState<StockDeskAccessStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authTab, setAuthTab] = useState<'account' | 'token'>('account');
  const [inviteCode, setInviteCode] = useState('');
  const [machineToken, setMachineToken] = useState('');
  const [machineDeviceName, setMachineDeviceName] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [inqPlan, setInqPlan] = useState('Profesional · Vitalicia (16.000 CUP)');
  const [inqName, setInqName] = useState('');
  const [inqBusiness, setInqBusiness] = useState('');
  const [inqContact, setInqContact] = useState('');
  const [inqPayment, setInqPayment] = useState<'Transfermóvil' | 'Efectivo'>('Transfermóvil');
  const [inqMessage, setInqMessage] = useState('');
  const [preparedText, setPreparedText] = useState<string | null>(null);

  const refreshAccess = useCallback(async (u: PortalUser | null) => {
    setUser(u);
    setLoading(true);
    let st: StockDeskAccessStatus | null = null;
    try {
      st = (await fetchStockDeskAccess()) ?? null;
    } catch {
      st = null;
    }
    setAccess(!u && !st?.allowed ? null : st);
    setLoading(false);
  }, []);

  useEffect(() => {
    let alive = true;
    void currentUser()
      .catch(() => null)
      .then((u) => {
        if (alive) void refreshAccess(u);
      });
    const stop = onAuthChange((u) => {
      void refreshAccess(u);
    });
    return () => {
      alive = false;
      stop();
    };
  }, [refreshAccess]);

  const onLogin = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const sb = getSupabase();
    if (!sb) {
      setNotice({ kind: 'err', text: 'Servicio de acceso no disponible.' });
      return;
    }
    setBusy(true);
    const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error || !data.user) {
      setNotice({ kind: 'err', text: authMessage(error?.message ?? 'No se pudo iniciar sesión.') });
      return;
    }
    setPassword('');
    const st = await fetchStockDeskAccess().catch(() => null);
    if (st?.allowed) {
      navigate('/stockdesk/panel');
      return;
    }
    await refreshAccess({ id: data.user.id, email: data.user.email ?? email.trim() });
  };

  const onClaim = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const code = normalizeInviteCode(inviteCode);
      if (code.startsWith('SDK-')) {
        await activateStockDeskToken(code);
        setInviteCode('');
        navigate('/stockdesk/panel');
        return;
      }
      const linked = await claimCode(code);
      setInviteCode('');
      setNotice({ kind: 'ok', text: `Acceso activado para ${linked.business_name}.` });
      await refreshAccess(user);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo validar el código o token.' });
    } finally {
      setBusy(false);
    }
  };

  const onActivateMachineDirect = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const code = machineToken.trim().toUpperCase();
      const res = await activateStockDeskToken(code, machineDeviceName.trim());
      setMachineToken('');
      setMachineDeviceName('');
      setNotice({ kind: 'ok', text: `Caja desbloqueada para ${res.business_name || 'StockDesk'}.` });
      await refreshAccess(user);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo activar el token SDK.' });
    } finally {
      setBusy(false);
    }
  };

  const onPrepareInquiry = (e: FormEvent) => {
    e.preventDefault();
    const lines = [
      'Hola, consulto disponibilidad de StockDesk en Studio Lexair.',
      `Plan de interés: ${inqPlan}`,
      inqName.trim() ? `Nombre: ${inqName.trim()}` : '',
      inqBusiness.trim() ? `Negocio: ${inqBusiness.trim()}` : '',
      inqContact.trim() ? `Contacto: ${inqContact.trim()}` : '',
      `Método de pago: ${inqPayment}`,
      inqMessage.trim() ? `Consulta: ${inqMessage.trim()}` : '',
    ].filter(Boolean);
    setPreparedText(lines.join('\n'));
  };

  const mailtoUrl = preparedText
    ? `mailto:stockdesk.oficial@gmail.com?subject=${encodeURIComponent(`Consulta StockDesk · ${inqPlan}`)}&body=${encodeURIComponent(preparedText)}`
    : 'mailto:stockdesk.oficial@gmail.com';

  const stockDeskControls = useControlBindings(
    [
      { id: 'sd.map', scope: 'stockdesk', group: 'Controles StockDesk', label: 'Abrir mapa de controles', description: 'Ejecuta o edita atajos en StockDesk.', defaultKey: 'Alt+M', onRun: () => { setCtrlTab('controls'); setCtrlOpen((v) => !v); } },
      { id: 'sd.drawer', scope: 'stockdesk', group: 'Navegación', label: 'Abrir / cerrar panel de menú', description: 'Despliega u oculta el panel lateral de StockDesk.', defaultKey: 'Alt+B', onRun: () => setMobileMenuOpen((v) => !v) },
      { id: 'sd.mod.inventario', scope: 'stockdesk', group: 'Simulador', label: 'Pestaña Inventario', description: 'Muestra existencias y reposición en vivo.', defaultKey: 'Alt+1', onRun: () => setModuleTab('inventario') },
      { id: 'sd.mod.ventas', scope: 'stockdesk', group: 'Simulador', label: 'Pestaña Ventas', description: 'Simula ventas rápidas en caja.', defaultKey: 'Alt+2', onRun: () => setModuleTab('ventas') },
      { id: 'sd.mod.reportes', scope: 'stockdesk', group: 'Simulador', label: 'Pestaña Reportes', description: 'Consulta ingresos y árbol en vivo.', defaultKey: 'Alt+3', onRun: () => setModuleTab('reportes') },
      { id: 'sd.billing', scope: 'stockdesk', group: 'Planes', label: 'Alternar Mensual / Vitalicia', description: 'Cambia entre pago mensual y único.', defaultKey: 'Alt+T', onRun: () => setBillingMode((m) => (m === 'vitalicia' ? 'mensual' : 'vitalicia')) },
    ],
    { enabled: true, paused: ctrlOpen },
  );

  const previewRows =
    moduleTab === 'inventario'
      ? [
          { title: 'Café Molido 250g', meta: `${demoStock} uds en stock`, badge: demoStock < 15 ? 'Bajo mínimo' : 'En orden' },
          { title: 'Agua Mineral 1.5L', meta: 'Sincronizado Madre → Cajas', badge: 'Auto-sync' },
        ]
      : moduleTab === 'ventas'
        ? [
            { title: `Ticket #0${demoSales}`, meta: 'Descuenta inventario en la Madre', badge: 'Caja 2' },
            { title: 'Cobro ágil', meta: 'Efectivo o Transfermóvil', badge: 'Tiempo real' },
          ]
        : [
            { title: 'Ingresos del turno', meta: `${demoSales} ventas registradas`, badge: `${demoRevenue.toLocaleString('es-CU')} CUP` },
            { title: 'Árbol Madre-Hijos', meta: 'Semilla conectada con cajas activas', badge: 'Verificado' },
          ];

  return (
    <div className="sd-shell">
      <header className="sd-header">
        <div className="container sd-header__inner">
          <a href="#producto-stockdesk" className="sd-brand">
            <span className="sd-brand__mark" aria-hidden="true">
              <Icon name="panel" size={19} />
            </span>
            <span>
              StockDesk
              <small>Por Studio Lexair</small>
            </span>
          </a>
          <nav className="sd-nav" aria-label="Navegación de StockDesk">
            <a href="#producto-stockdesk">Producto</a>
            <a href="#arbol-stockdesk">Árbol Sync</a>
            <a href="#descargas-stockdesk">Descargas</a>
            <a href="#planes-stockdesk">Planes</a>
            <a href="#preguntas-stockdesk">Preguntas</a>
            <Link to="/" className="btn btn--ghost btn--small">Studio Lexair</Link>
          </nav>
          <div className="sd-header__mobile">
            {access?.allowed ? (
              <Link to="/stockdesk/panel" className="btn btn--primary btn--small" onClick={() => setMobileMenuOpen(false)}>
                Dashboard
              </Link>
            ) : (
              <a href="#acceso-stockdesk" className="btn btn--primary btn--small" onClick={() => setMobileMenuOpen(false)}>
                Entrar
              </a>
            )}
            <button
              type="button"
              className="sd-menu-btn"
              aria-expanded={mobileMenuOpen}
              aria-controls="sd-mobile-drawer"
              aria-label={mobileMenuOpen ? 'Cerrar menú de StockDesk' : 'Abrir menú de StockDesk'}
              title="Abrir panel de desplazamiento (Alt+B)"
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              <Icon name={mobileMenuOpen ? 'close' : 'menu'} size={20} />
            </button>
          </div>
        </div>
      </header>

      <div
        className={`sd-drawer-backdrop${mobileMenuOpen ? ' is-open' : ''}`}
        aria-hidden={!mobileMenuOpen}
        onClick={() => setMobileMenuOpen(false)}
      />
      <aside
        id="sd-mobile-drawer"
        className={`sd-slide-drawer${mobileMenuOpen ? ' is-open' : ''}`}
        aria-label="Panel lateral de StockDesk"
        aria-hidden={!mobileMenuOpen}
      >
        <div className="sd-slide-drawer__head">
          <div className="sd-brand">
            <span className="sd-brand__mark" aria-hidden="true">
              <Icon name="panel" size={18} />
            </span>
            <span>
              StockDesk
              <small>Panel de navegación</small>
            </span>
          </div>
          <button
            type="button"
            className="sd-menu-btn"
            aria-label="Cerrar panel de menú"
            onClick={() => setMobileMenuOpen(false)}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <nav className="sd-slide-drawer__nav" aria-label="Menú deslizante de StockDesk">
          <a className="sd-slide-drawer__item" href="#producto-stockdesk" onClick={() => setMobileMenuOpen(false)}>Producto</a>
          <a className="sd-slide-drawer__item" href="#arbol-stockdesk" onClick={() => setMobileMenuOpen(false)}>Árbol Madre-Hijos</a>
          <a className="sd-slide-drawer__item" href="#descargas-stockdesk" onClick={() => setMobileMenuOpen(false)}>Descargas</a>
          <a className="sd-slide-drawer__item" href="#planes-stockdesk" onClick={() => setMobileMenuOpen(false)}>Planes CUP</a>
          <a className="sd-slide-drawer__item" href="#acceso-stockdesk" onClick={() => setMobileMenuOpen(false)}>Acceso y Tokens</a>
          <a className="sd-slide-drawer__item" href="#preguntas-stockdesk" onClick={() => setMobileMenuOpen(false)}>Preguntas</a>
          <button
            type="button"
            className="sd-slide-drawer__item"
            onClick={() => {
              setMobileMenuOpen(false);
              setCtrlTab('controls');
              setCtrlOpen(true);
            }}
          >
            <span>Configuración y Controles StockDesk</span>
            <Icon name="sliders" size={16} />
          </button>
        </nav>
        <div className="sd-slide-drawer__foot">
          {access?.allowed && (
            <Link to="/stockdesk/panel" className="btn btn--primary btn--small" onClick={() => setMobileMenuOpen(false)}>
              Abrir Dashboard StockDesk
            </Link>
          )}
          <a href="/stockdesk/app/" target="_top" className="btn btn--ghost btn--small" onClick={() => setMobileMenuOpen(false)}>
            Abrir POS Web
          </a>
          <Link to="/" className="btn btn--ghost btn--small" onClick={() => setMobileMenuOpen(false)}>
            Studio Lexair
          </Link>
        </div>
      </aside>

      <main id="contenido" tabIndex={-1}>
        <section id="producto-stockdesk" className="sd-hero">
          <div className="container">
            <div className="sd-visual-hero">
              <div className="sd-visual-hero__copy">
                <span className="eyebrow">StockDesk · Para todo tipo de negocio</span>
                <h1>Tu negocio, en orden.</h1>
                <p>
                  Controla inventario, ventas y múltiples cajas desde un mismo árbol conectado. Planes claros en CUP y{' '}
                  <strong>3 meses gratis</strong> para colaboradores Studio Lexair.
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', marginTop: '0.5rem' }}>
                  {access?.allowed ? (
                    <>
                      <Link to="/stockdesk/panel" className="btn btn--primary">
                        <Icon name="panel" size={16} /> Abrir Dashboard StockDesk
                      </Link>
                      <a href="/stockdesk/app/" target="_top" className="btn btn--ghost">
                        Abrir Caja POS
                      </a>
                    </>
                  ) : (
                    <>
                      <a href="#acceso-stockdesk" className="btn btn--primary">
                        <Icon name="rocket" size={16} /> Entrar o activar caja
                      </a>
                      <a href="#planes-stockdesk" className="btn btn--ghost">
                        Ver planes CUP
                      </a>
                    </>
                  )}
                </div>

                <div className="sd-hero-badges">
                  <span className="badge badge--sd">Árbol Madre ↔ Cajas</span>
                  <span className="badge">Android · Windows · Web</span>
                  <span className="badge">Tokens con ojo y copia</span>
                </div>
              </div>

              <figure className="sd-hero-art">
                <img
                  src="/brand/stockdesk/hero-stockdesk.webp"
                  alt="Ilustración del ecosistema StockDesk con terminal de mostrador, inventario y cajas sincronizadas"
                  width={1200}
                  height={800}
                  loading="eager"
                />
              </figure>
            </div>

            {/* Simulador interactivo + Acceso limpio */}
            <div className="sd-hero__grid" style={{ marginTop: '1.75rem' }}>
              <article className="sd-showcase" aria-label="Simulador interactivo de StockDesk">
                <div className="sd-showcase__top">
                  <div className="sd-showcase__tabs" role="tablist" aria-label="Módulos de StockDesk">
                    {(['inventario', 'ventas', 'reportes'] as const).map((tabKey) => {
                      const shortcut = stockDeskControls.find((c) => c.id === `sd.mod.${tabKey}`)?.keyCombo;
                      const label = tabKey === 'inventario' ? 'Inventario' : tabKey === 'ventas' ? 'Ventas' : 'Reportes';
                      return (
                        <button
                          key={tabKey}
                          type="button"
                          role="tab"
                          aria-selected={moduleTab === tabKey}
                          className={`sd-showcase__tab${moduleTab === tabKey ? ' is-on' : ''}`}
                          onClick={() => setModuleTab(tabKey)}
                        >
                          <span>{label}</span>
                          {shortcut && <kbd className="kbd-hint kbd-hint--desktop" aria-hidden="true">{shortcut}</kbd>}
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn--primary btn--small"
                      onClick={() => {
                        setDemoStock((s) => Math.max(0, s - 1));
                        setDemoSales((v) => v + 1);
                        setDemoRevenue((r) => r + 350);
                      }}
                    >
                      + Simular venta
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--small"
                      onClick={() => setDemoStock((s) => s + 10)}
                    >
                      + Reponer 10
                    </button>
                  </div>
                </div>

                <div className="sd-showcase__kpis">
                  <div className="sd-showcase__kpi">
                    <span>Stock demo</span>
                    <strong>{demoStock} uds</strong>
                  </div>
                  <div className="sd-showcase__kpi">
                    <span>Ventas hoy</span>
                    <strong>{demoSales} tickets</strong>
                  </div>
                  <div className="sd-showcase__kpi">
                    <span>Caja del turno</span>
                    <strong>{demoRevenue.toLocaleString('es-CU')} CUP</strong>
                  </div>
                </div>

                <div className="sd-showcase__rows">
                  {previewRows.map((r) => (
                    <div key={r.title} className="sd-showcase__row">
                      <div>
                        <strong>{r.title}</strong>
                        <div className="adm-small adm-muted">{r.meta}</div>
                      </div>
                      <span className="badge badge--sd">{r.badge}</span>
                    </div>
                  ))}
                </div>
              </article>

              <article id="acceso-stockdesk" className="card sd-access-card" aria-label="Acceso rápido a StockDesk">
                <div>
                  <p className="eyebrow" style={{ marginBottom: '0.25rem' }}>Acceso rápido</p>
                  <h2 style={{ margin: 0 }}>
                    {access?.allowed ? 'Cuenta verificada' : 'Entrar a StockDesk'}
                  </h2>
                </div>

                {loading ? (
                  <p className="adm-muted" style={{ margin: 0 }}>Comprobando sesión…</p>
                ) : access?.allowed ? (
                  <div style={{ display: 'grid', gap: '0.85rem' }}>
                    <div className="portal-note portal-note--ok" role="status">
                      <strong>{access.business_name}</strong>
                      {access.role_scope === 'machine'
                        ? ` · Caja activada (${access.device_name || 'Equipo SDK'})`
                        : ` · ${access.email}`}
                    </div>
                    <div className="sd-dl-quota">
                      <span className="badge badge--sd">
                        {STOCKDESK_TIERS[(access.stockdesk_plan as StockDeskTier) || 'esencial']?.label ?? 'StockDesk'}
                      </span>
                      {access.days_remaining != null && (
                        <span className="badge">{access.days_remaining} días vigentes</span>
                      )}
                    </div>
                    <div className="sd-access-actions">
                      <Link className="btn btn--primary" to="/stockdesk/panel" style={{ justifyContent: 'center' }}>
                        <Icon name="panel" size={16} /> Abrir Dashboard Administrativo
                      </Link>
                      <div className="sd-access-actions__secondary">
                        <a className="btn btn--ghost btn--small" href="/stockdesk/app/" target="_top" style={{ justifyContent: 'center' }}>
                          Abrir POS Web
                        </a>
                        <button type="button" className="btn btn--ghost btn--small" onClick={() => void signOut()} style={{ justifyContent: 'center' }}>
                          Cerrar sesión
                        </button>
                      </div>
                    </div>
                  </div>
                ) : user ? (
                  <div style={{ display: 'grid', gap: '0.85rem' }}>
                    <div className="portal-note portal-note--err" role="alert">
                      {access?.reason === 'trial_expired'
                        ? `Tu periodo gratuito de 3 meses (${user.email}) ha vencido.`
                        : `Tu cuenta (${user.email}) aún no tiene plan o código activo.`}
                    </div>
                    {access?.reason !== 'disabled_by_admin' && access?.reason !== 'trial_expired' && (
                      <form onSubmit={(e) => void onClaim(e)} style={{ display: 'grid', gap: '0.65rem' }}>
                        <label className="field">
                          <span>Código LEX o Token SDK</span>
                          <input
                            value={inviteCode}
                            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                            placeholder="LEX-XXXX-XXXX o SDK-XXXX-XXXX-XXXX"
                            required
                          />
                        </label>
                        <button className="btn btn--primary" type="submit" disabled={busy}>
                          {busy ? 'Validando…' : 'Activar código LEX / token SDK'}
                        </button>
                      </form>
                    )}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                      <a className="btn btn--whatsapp btn--small" href={whatsappLink('Hola Yolexis, quiero contratar StockDesk.')} target="_blank" rel="noopener noreferrer">
                        <Icon name="whatsapp" size={16} /> WhatsApp
                      </a>
                      <button type="button" className="btn btn--ghost btn--small" onClick={() => void signOut()}>
                        Cambiar cuenta
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: '0.85rem' }}>
                    <div className="seg" role="tablist" aria-label="Modo de acceso a StockDesk">
                      <button type="button" role="tab" aria-selected={authTab === 'account'} className={`seg__btn${authTab === 'account' ? ' is-on' : ''}`} onClick={() => setAuthTab('account')}>
                        Mi cuenta
                      </button>
                      <button type="button" role="tab" aria-selected={authTab === 'token'} className={`seg__btn${authTab === 'token' ? ' is-on' : ''}`} onClick={() => setAuthTab('token')}>
                        Token SDK (Caja)
                      </button>
                    </div>
                    {authTab === 'token' ? (
                      <form onSubmit={(e) => void onActivateMachineDirect(e)} style={{ display: 'grid', gap: '0.7rem' }}>
                        <label className="field">
                          <span>Token SDK de máquina</span>
                          <input value={machineToken} onChange={(e) => setMachineToken(e.target.value.toUpperCase())} placeholder="SDK-XXXX-XXXX-XXXX" required />
                        </label>
                        <label className="field">
                          <span>Nombre de esta caja (opcional)</span>
                          <input value={machineDeviceName} onChange={(e) => setMachineDeviceName(e.target.value)} placeholder="Ej: Caja 2, Tablet Almacén" maxLength={60} />
                        </label>
                        <button className="btn btn--primary" type="submit" disabled={busy}>
                          {busy ? 'Activando caja…' : 'Desbloquear caja con Token'}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={(e) => void onLogin(e)} style={{ display: 'grid', gap: '0.7rem' }}>
                        <label className="field">
                          <span>Correo (Negocio o Colaborador)</span>
                          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tunegocio@correo.com" required />
                        </label>
                        <label className="field">
                          <span>Contraseña</span>
                          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Tu contraseña" required />
                        </label>
                        <button className="btn btn--primary" type="submit" disabled={busy}>
                          {busy ? 'Verificando…' : 'Iniciar sesión y abrir StockDesk'}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {notice && (
                  <p className={`portal-note ${notice.kind === 'ok' ? 'portal-note--ok' : 'portal-note--err'}`} role={notice.kind === 'err' ? 'alert' : 'status'}>
                    {notice.text}
                  </p>
                )}
              </article>
            </div>
          </div>
        </section>

        {/* Sección visual Árbol Semilla Madre -> Cajas */}
        <section id="arbol-stockdesk" className="section">
          <div className="container">
            <div className="sd-tree-showcase card">
              <div className="sd-tree-showcase__art">
                <img
                  src="/brand/stockdesk/tree-sync-stockdesk.webp"
                  alt="Ilustración de la Semilla Madre conectada mediante líneas luminosas hacia cajas y equipos encima"
                  width={900}
                  height={1350}
                  loading="lazy"
                />
              </div>
              <div className="sd-tree-showcase__body">
                <p className="eyebrow">Árbol de conexión y Kardex</p>
                <h2>Una semilla Madre. Todas tus cajas arriba conectadas.</h2>
                <p className="adm-muted">
                  Desde el Dashboard Administrativo visualizas la semilla raíz de tu negocio, creas tokens protegidos con ojo para tus cajas adicionales y atas con una soga cómo se conecta cada equipo.
                </p>
                <div className="sd-tree-steps">
                  <div>
                    <span className="badge badge--sd">01</span>
                    <strong>Genera Token SDK</strong>
                    <p className="adm-small adm-muted">Oculto por defecto, visible con el icono de ojo y listo para copiar.</p>
                  </div>
                  <div>
                    <span className="badge badge--sd">02</span>
                    <strong>Conecta la soga</strong>
                    <p className="adm-small adm-muted">Enlaza cada caja hija a la Semilla Madre o a otra sucursal en el árbol.</p>
                  </div>
                  <div>
                    <span className="badge badge--sd">03</span>
                    <strong>Kardex en tiempo real</strong>
                    <p className="adm-small adm-muted">Cada venta descuenta stock y sube al instante al árbol principal.</p>
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                  <Link to="/stockdesk/panel" className="btn btn--primary btn--small">
                    Ver Árbol y Dashboard
                  </Link>
                  <a href="#planes-stockdesk" className="btn btn--ghost btn--small">
                    Ver cupos por plan
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="descargas-stockdesk" className="section" style={{ paddingTop: 0 }} aria-label="Descargas por dispositivo">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Android · Windows · Web</p>
              <h2>Descargas por dispositivo</h2>
            </div>

            <div className="sd-dl-grid">
              {STOCKDESK_DEVICE_BUILDS.map((b) => (
                <article key={b.id} className="card sd-dl-card">
                  <div className="sd-dl-card__head">
                    <strong>{b.platform}</strong>
                    <span className="badge">{b.badge}</span>
                  </div>
                  <h3>{b.title}</h3>
                  <p className="adm-small adm-muted" style={{ margin: 0 }}>{b.subtitle}</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginTop: 'auto' }}>
                    {b.url && b.external ? (
                      <a className="btn btn--primary btn--small" href={b.url} target="_blank" rel="noopener noreferrer" download={b.fileName}>
                        Descargar {b.id === 'android' ? 'APK ARM64' : 'Windows x64'}
                      </a>
                    ) : b.url ? (
                      <a className="btn btn--primary btn--small" href={b.url} target="_top">
                        Abrir Web / PWA
                      </a>
                    ) : null}
                    {b.id !== 'web' && (
                      <a className="btn btn--ghost btn--small" href={STOCKDESK_CUENTA_URL} target="_blank" rel="noopener noreferrer">
                        Portal .licencia
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="planes-stockdesk" className="section" style={{ paddingTop: 0 }} aria-label="Planes comerciales de StockDesk">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Esencial · Profesional · Negocio</p>
              <h2>Planes en CUP</h2>
              <div className="seg" role="tablist" aria-label="Modalidad de pago StockDesk" style={{ marginTop: '0.85rem', display: 'inline-flex' }}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={billingMode === 'mensual'}
                  className={billingMode === 'mensual' ? 'seg__btn is-on' : 'seg__btn'}
                  onClick={() => setBillingMode('mensual')}
                >
                  Mensual
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={billingMode === 'vitalicia'}
                  className={billingMode === 'vitalicia' ? 'seg__btn is-on' : 'seg__btn'}
                  onClick={() => setBillingMode('vitalicia')}
                >
                  Vitalicia · pago único
                </button>
              </div>
            </div>

            <div className="grid grid-3">
              {COMMERCIAL_PLANS.map((p) => (
                <article key={p.id} className={`card sd-plan-card${p.id === 'profesional' ? ' sd-plan-card--featured' : ''}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0 }}>{p.name}</h3>
                    {p.id === 'profesional' && <span className="badge badge--sd">Recomendado</span>}
                  </div>
                  <p className="sd-plan-price">
                    {billingMode === 'mensual' ? p.monthlyCup : p.lifetimeCup}
                  </p>
                  <p className="adm-small adm-muted" style={{ margin: 0 }}>{p.summary}</p>
                  <ul className="adm-small" style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.3rem' }}>
                    <li>{p.usersLabel}</li>
                    <li>{p.devicesLabel}</li>
                    <li>Sincronización en árbol Madre ↔ Cajas</li>
                  </ul>
                  <a
                    href="#consulta-stockdesk"
                    className={p.id === 'profesional' ? 'btn btn--primary btn--small' : 'btn btn--ghost btn--small'}
                    onClick={() => setInqPlan(`${p.name} · ${billingMode === 'mensual' ? p.monthlyCup : `${p.lifetimeCup} vitalicia`}`)}
                  >
                    Consultar plan
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="preguntas-stockdesk" className="section" style={{ paddingTop: 0 }} aria-label="Preguntas frecuentes">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Preguntas rápidas</p>
              <h2>Lo esencial, claro</h2>
            </div>
            <div className="sd-faq-list">
              {STOCKDESK_FAQS.map((f, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <article key={f.q} className={`card sd-faq-item${isOpen ? ' is-open' : ''}`}>
                    <button
                      type="button"
                      className="sd-faq-item__btn"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                    >
                      <span>{f.q}</span>
                      <Icon name="chevron" size={18} />
                    </button>
                    {isOpen && <p className="adm-small adm-muted sd-faq-item__body">{f.a}</p>}
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="consulta-stockdesk" className="section" style={{ paddingTop: 0 }}>
          <div className="container">
            <div className="card" style={{ padding: '1.5rem' }}>
              <div className="grid grid-2" style={{ gap: '1.5rem', alignItems: 'start' }}>
                <div>
                  <p className="eyebrow">Hablemos</p>
                  <h2 style={{ marginBottom: '0.4rem' }}>Activa StockDesk en tu negocio</h2>
                  <p className="adm-small adm-muted">
                    Escríbenos directamente por WhatsApp o prepara tu consulta rápida. Pagos por Transfermóvil o efectivo previa coordinación.
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginTop: '1rem' }}>
                    <a className="btn btn--whatsapp btn--small" href={whatsappLink('Hola, quiero consultar sobre StockDesk.')} target="_blank" rel="noopener noreferrer">
                      <Icon name="whatsapp" size={16} /> WhatsApp · +53 5267 8747
                    </a>
                    <a className="btn btn--ghost btn--small" href="mailto:stockdesk.oficial@gmail.com">
                      <Icon name="mail" size={16} /> stockdesk.oficial@gmail.com
                    </a>
                  </div>
                </div>

                <form onSubmit={onPrepareInquiry} style={{ display: 'grid', gap: '0.7rem' }}>
                  <label className="field">
                    <span>Plan de interés</span>
                    <select value={inqPlan} onChange={(e) => setInqPlan(e.target.value)}>
                      <option value="Esencial · Mensual (7.500 CUP/mes)">Esencial · Mensual (7.500 CUP/mes)</option>
                      <option value="Esencial · Vitalicia (12.500 CUP)">Esencial · Vitalicia (12.500 CUP)</option>
                      <option value="Profesional · Mensual (9.000 CUP/mes)">Profesional · Mensual (9.000 CUP/mes)</option>
                      <option value="Profesional · Vitalicia (16.000 CUP)">Profesional · Vitalicia (16.000 CUP)</option>
                      <option value="Negocio · Mensual (11.000 CUP/mes)">Negocio · Mensual (11.000 CUP/mes)</option>
                      <option value="Negocio · Vitalicia (20.000 CUP)">Negocio · Vitalicia (20.000 CUP)</option>
                    </select>
                  </label>
                  <div className="adm-row">
                    <label className="field">
                      <span>Tu nombre</span>
                      <input value={inqName} onChange={(e) => setInqName(e.target.value)} placeholder="Nombre" maxLength={80} />
                    </label>
                    <label className="field">
                      <span>Negocio</span>
                      <input value={inqBusiness} onChange={(e) => setInqBusiness(e.target.value)} placeholder="Nombre del negocio" maxLength={80} />
                    </label>
                  </div>
                  <div className="adm-row">
                    <label className="field">
                      <span>Teléfono o correo</span>
                      <input value={inqContact} onChange={(e) => setInqContact(e.target.value)} placeholder="+53 …" maxLength={80} />
                    </label>
                    <label className="field">
                      <span>Método de pago</span>
                      <select value={inqPayment} onChange={(e) => setInqPayment(e.target.value as 'Transfermóvil' | 'Efectivo')}>
                        <option value="Transfermóvil">Transfermóvil</option>
                        <option value="Efectivo">Efectivo</option>
                      </select>
                    </label>
                  </div>
                  <label className="field">
                    <span>Mensaje (opcional)</span>
                    <textarea rows={2} value={inqMessage} onChange={(e) => setInqMessage(e.target.value)} placeholder="¿Cuántas cajas necesitas?" maxLength={300} />
                  </label>
                  <button className="btn btn--primary" type="submit">Preparar consulta</button>
                  {preparedText && (
                    <div className="portal-note portal-note--ok" style={{ display: 'grid', gap: '0.5rem' }}>
                      <span>Lista para enviar:</span>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <a className="btn btn--whatsapp btn--small" href={whatsappLink(preparedText)} target="_blank" rel="noopener noreferrer">
                          Enviar por WhatsApp
                        </a>
                        <a className="btn btn--ghost btn--small" href={mailtoUrl}>
                          Enviar por correo
                        </a>
                      </div>
                    </div>
                  )}
                </form>
              </div>
            </div>
            <SiteAds projectSlug="stockdesk" slot="inline" />
          </div>
        </section>
      </main>

      <SiteAds projectSlug="stockdesk" slot="floating" />

      <footer className="sd-footer">
        <div className="container sd-footer__inner">
          <span>StockDesk · Inventario, cajas y árbol en vivo · Studio Lexair</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'center' }}>
            <ControlMapButton onClick={() => setCtrlOpen(true)} shortcut={stockDeskControls.find((c) => c.id === 'sd.map')?.keyCombo || 'Alt+M'} label="Controles" />
            <Link to="/stockdesk/panel">Dashboard StockDesk</Link>
            <a href={STOCKDESK_CUENTA_URL} target="_blank" rel="noopener noreferrer">Portal .licencia</a>
            <Link to="/">Studio Lexair</Link>
          </div>
        </div>
      </footer>
      <ControlMapModal open={ctrlOpen} onClose={() => setCtrlOpen(false)} scopeTitle="StockDesk" initialTab={ctrlTab} controls={stockDeskControls} />
    </div>
  );
}
