import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { whatsappLink } from '../content';
import { formatCup } from '../data/repo';
import { useUsdRate } from '../data/settings';
import {
  authMessage,
  claimCode,
  currentUser,
  currentUserIsAdmin,
  normalizeInviteCode,
  onAuthChange,
  signOut,
  type PortalUser,
} from '../lib/collab';
import {
  activateStockDeskToken,
  fetchStockDeskAccess,
  STOCKDESK_TIERS,
  type StockDeskAccessStatus,
  type StockDeskTier,
} from '../lib/stockdesk';
import {
  DEFAULT_STOCKDESK_USD_CUP,
  fallbackCatalogResponse,
  fetchStockDeskCatalog,
  formatDiscountCountdown,
  formatPlanOptionLabel,
  formatUsdAmount,
  groupStockDeskPlans,
  modalityMeta,
  PRIVATE_DB_LABEL,
  readCachedStockDeskCatalog,
  resolveStockDeskPlanPricing,
  STOCKDESK_MODALITIES,
  submitStockDeskOrder,
  type StockDeskBillingCurrency,
  type StockDeskCatalogResponse,
  type StockDeskModality,
} from '../lib/stockdeskCatalog';
import {
  STOCKDESK_CUENTA_URL,
  STOCKDESK_DEVICE_BUILDS,
  STOCKDESK_DOWNLOAD_VARIANTS,
  detectClientPlatform,
  type StockDeskDownloadVariant,
} from '../data/stockdeskReleases';
import { getSupabase } from '../lib/supabase';
import stockdeskIconInline from '../assets/stockdesk-icon.webp?inline';
import { openInstallModal } from '../pwa';
import { Icon } from './Icon';
import { ControlMapButton, ControlMapModal, type ControlModalTab } from './ControlMapModal';
import { useControlBindings } from '../lib/controlMap';
import { SiteAds } from './SiteAds';

type ModuleTab = 'inventario' | 'ventas' | 'reportes';

const STOCKDESK_FAQS = [
  {
    q: '¿Cada plan incluye su propia base de datos privada aparte?',
    a: 'Sí. Todos los planes (Mensual, Cada 3 meses, Cada 6 meses, Al año y Pago único) incluyen configuración propia de base de datos privada aparte, completamente aislada para tu negocio y tus cajas.',
  },
  {
    q: '¿Cómo se calculan los precios en USD y CUP?',
    a: 'Los precios se actualizan automáticamente con la tasa USD/CUP configurada en Studio Lexair. El pago mensual tiene rebaja del 50% en todos los planes y los ciclos de 3 meses (-10%), 6 meses (-15%) y 1 año (-20%) añaden ahorro progresivo.',
  },
  {
    q: '¿Quién puede usar los 3 meses gratis?',
    a: 'Todo negocio puede contratar un plan Esencial, Profesional o Negocio en USD o CUP. Además, los colaboradores de Studio Lexair reciben 3 meses gratis con su código LEX.',
  },
  {
    q: '¿Cómo se conectan la Máquina Madre y las cajas?',
    a: 'Desde el Dashboard Administrativo creas un Token SDK oculto por caja, atas las sogas en el árbol visual y el catálogo viaja solo en ambos sentidos sin compartir la contraseña del dueño.',
  },
];

export function StockDeskPage() {
  const navigate = useNavigate();
  const usdRate = useUsdRate(DEFAULT_STOCKDESK_USD_CUP);
  const [moduleTab, setModuleTab] = useState<ModuleTab>('inventario');
  const [billingMode, setBillingMode] = useState<StockDeskModality>('vitalicia');
  const [billingCurrency, setBillingCurrency] = useState<StockDeskBillingCurrency>('USD');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [ctrlOpen, setCtrlOpen] = useState(false);
  const [ctrlTab, setCtrlTab] = useState<ControlModalTab>('controls');
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [downloadingLabel, setDownloadingLabel] = useState<string | null>(null);
  const [simExpanded, setSimExpanded] = useState(true);
  const detectedDevice = useMemo(() => detectClientPlatform(), []);

  useEffect(() => {
    document.title = 'StockDesk · Inventario, Ventas y Control';
  }, []);

  useEffect(() => {
    if (!versionsOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        setVersionsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [versionsOpen]);

  const notifyDownloadStart = (label: string) => {
    setDownloadingLabel(label);
  };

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

  const [inqPlanCode, setInqPlanCode] = useState('profesional-v-cup-1');
  const [inqPlan, setInqPlan] = useState('Profesional · Pago único ($145 USD · 137.750 CUP)');
  const [inqName, setInqName] = useState('');
  const [inqBusiness, setInqBusiness] = useState('');
  const [inqContact, setInqContact] = useState('');
  const [inqPayment, setInqPayment] = useState<'Transfermóvil' | 'Efectivo'>('Transfermóvil');
  const [inqMessage, setInqMessage] = useState('');
  const [preparedText, setPreparedText] = useState<string | null>(null);
  const [orderNotice, setOrderNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [orderBusy, setOrderBusy] = useState(false);

  // Catálogo en vivo desde la base separada de StockDesk (bfuywgwaabzigghhonyq) + cupones + calculadora
  const [catalog, setCatalog] = useState<StockDeskCatalogResponse>(() => readCachedStockDeskCatalog() ?? fallbackCatalogResponse());
  const [couponDraft, setCouponDraft] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [calcDevices, setCalcDevices] = useState(4);
  const [calcUsers, setCalcUsers] = useState(6);

  const loadCatalog = useCallback(async (coupon?: string | null) => {
    try {
      const live = await fetchStockDeskCatalog(coupon);
      setCatalog(live);
    } catch {
      /* mantiene caché local o respaldo de catálogo sin interrumpir la vista */
    }
  }, []);

  useEffect(() => {
    void loadCatalog(appliedCoupon);
  }, [loadCatalog, appliedCoupon]);

  const selectedCatalogPlan = useMemo(
    () => catalog.planes.find((p) => p.code === inqPlanCode) ?? catalog.planes[0],
    [catalog.planes, inqPlanCode],
  );

  useEffect(() => {
    if (selectedCatalogPlan) {
      setInqPlan(formatPlanOptionLabel(selectedCatalogPlan, billingCurrency, usdRate));
    }
  }, [selectedCatalogPlan, billingCurrency, usdRate]);

  const groupedPlans = useMemo(() => groupStockDeskPlans(catalog.planes), [catalog.planes]);

  const activeBanner = catalog.evento_destacado;
  const bannerCountdown = useMemo(
    () => (activeBanner?.mostrar_contador ? formatDiscountCountdown(activeBanner.ends_at, nowMs) : null),
    [activeBanner, nowMs],
  );

  useEffect(() => {
    if (!activeBanner?.ends_at || !activeBanner.mostrar_contador) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [activeBanner]);

  const recommendedPlan = useMemo(() => {
    return (
      groupedPlans.find((p) => p.totalDevices >= calcDevices && p.usersPerTeam >= calcUsers) ??
      groupedPlans[groupedPlans.length - 1]
    );
  }, [groupedPlans, calcDevices, calcUsers]);

  const onApplyCoupon = async (e: FormEvent) => {
    e.preventDefault();
    const clean = couponDraft.trim().toUpperCase();
    if (!clean) {
      setAppliedCoupon(null);
      return;
    }
    setCouponLoading(true);
    try {
      const live = await fetchStockDeskCatalog(clean);
      setCatalog(live);
      if (live.cupon.valido) setAppliedCoupon(clean);
    } catch {
      /* conserva catálogo actual */
    } finally {
      setCouponLoading(false);
    }
  };

  const onSubmitDirectOrder = async () => {
    if (!selectedCatalogPlan) return;
    setOrderNotice(null);
    if (inqName.trim().length < 2 || inqContact.trim().length < 5) {
      setOrderNotice({ kind: 'err', text: 'Completa tu nombre y teléfono/correo para registrar el pedido.' });
      return;
    }
    setOrderBusy(true);
    try {
      const res = await submitStockDeskOrder({
        plan_code: selectedCatalogPlan.code,
        nombre: inqName.trim(),
        negocio: inqBusiness.trim() || undefined,
        contacto: inqContact.trim(),
        metodo_pago: inqPayment === 'Transfermóvil' ? 'transfermovil' : 'otro',
        cupon: appliedCoupon,
        tasa_usd_cup: usdRate,
        referencia: inqMessage.trim() || undefined,
      });
      const usdPart = typeof res.monto_usd === 'number' ? ` (${formatUsdAmount(res.monto_usd)})` : '';
      setOrderNotice({
        kind: 'ok',
        text: `Pedido registrado (${res.folio}) en StockDesk DB por ${formatCup(res.monto_cup)}${usdPart}. Escríbenos por WhatsApp indicando el folio para emitir tu licencia.`,
      });
    } catch (err) {
      setOrderNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'No se pudo registrar el pedido.',
      });
    } finally {
      setOrderBusy(false);
    }
  };

  const refreshAccess = useCallback(async (u: PortalUser | null) => {
    setUser(u);
    setLoading(true);
    let st: StockDeskAccessStatus | null = null;
    try {
      st = (await fetchStockDeskAccess()) ?? null;
    } catch {
      st = null;
    }
    if (u && (!st || !st.allowed)) {
      const isAdm = await currentUserIsAdmin().catch(() => false);
      if (isAdm) {
        st = {
          allowed: true,
          is_admin: true,
          is_trial: false,
          reason: 'admin',
          role_scope: 'admin',
          user_id: u.id,
          owner_user_id: u.id,
          email: u.email,
          business_name: 'Studio Lexair Admin',
          plan_slug: 'sistema',
          stockdesk_plan: 'negocio',
          max_devices: 999,
          active_devices: st?.active_devices ?? 1,
          expires_at: null,
          days_remaining: null,
        };
      }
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
      `Incluye: ${PRIVATE_DB_LABEL}`,
      `Tasa aplicada en Studio Lexair: 1 USD = ${usdRate} CUP`,
      appliedCoupon && catalog.cupon.valido ? `Cupón promocional: ${appliedCoupon}` : '',
      activeBanner ? `Evento vigente: ${activeBanner.titulo} (${activeBanner.badge_texto})` : '',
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
      {
        id: 'sd.billing',
        scope: 'stockdesk',
        group: 'Planes',
        label: 'Cambiar ciclo de pago',
        description: 'Alterna entre Mensual, 3 meses, 6 meses, Anual y Pago único.',
        defaultKey: 'Alt+T',
        onRun: () =>
          setBillingMode((m) => {
            const idx = STOCKDESK_MODALITIES.findIndex((item) => item.id === m);
            return STOCKDESK_MODALITIES[(idx + 1) % STOCKDESK_MODALITIES.length].id;
          }),
      },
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
            <img
              src={stockdeskIconInline}
              alt="Logo oficial de StockDesk"
              width={38}
              height={38}
              className="sd-brand__logo"
            />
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
            <img
              src={stockdeskIconInline}
              alt=""
              width={36}
              height={36}
              className="sd-brand__logo"
            />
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
          <a className="sd-slide-drawer__item" href="#planes-stockdesk" onClick={() => setMobileMenuOpen(false)}>Planes y precios</a>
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
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => {
              setMobileMenuOpen(false);
              openInstallModal('/stockdesk');
            }}
          >
            Instalar app
          </button>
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
                  Controla inventario, ventas y múltiples cajas desde un árbol conectado con BD privada aparte.
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', marginTop: '0.4rem' }}>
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
                        Ver planes y precios
                      </a>
                    </>
                  )}
                </div>

                <div className="sd-hero-badges">
                  <span className="badge badge--sd">Árbol Madre ↔ Cajas</span>
                  <span className="badge">Android · Windows · Web</span>
                  <span className="badge">3 meses gratis colaboradores</span>
                </div>

                <details className="sd-more-details">
                  <summary>Ver cómo funciona tu base privada y prueba</summary>
                  <p className="adm-small adm-muted" style={{ margin: '0.5rem 0 0' }}>
                    Cada plan incluye <strong>configuración propia de BD privada aparte</strong>, precios en USD o CUP según la tasa del sitio y <strong>3 meses gratis</strong> para colaboradores Studio Lexair.
                  </p>
                </details>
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
          </div>
        </section>

        {/* Simulador interactivo + Acceso limpio en su propia sección espaciada */}
        <section id="simulador-stockdesk" className="section sd-showcase-section" aria-label="Simulador interactivo y acceso rápido">
          <div className="container">
            <div className="sd-hero__grid">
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
                    <button
                      type="button"
                      className="btn btn--ghost btn--small"
                      aria-expanded={simExpanded}
                      onClick={() => setSimExpanded((v) => !v)}
                    >
                      {simExpanded ? 'Reducir' : 'Expandir'}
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

                {simExpanded && (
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
                )}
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

        <section id="descargas-stockdesk" className="section" aria-label="Descargas por dispositivo">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Android · Windows · Navegador</p>
              <h2>Descarga StockDesk en tu dispositivo</h2>
            </div>

            <div className="card sd-dl-smart" role="region" aria-label="Descarga recomendada para tu equipo">
              <div className="sd-dl-smart__info">
                <span className="badge badge--sd">
                  Equipo detectado · {detectedDevice.deviceLabel}
                </span>
                <h3>
                  {detectedDevice.platform === 'windows'
                    ? 'App oficial para tu PC Windows'
                    : detectedDevice.platform === 'android'
                      ? 'App móvil oficial para tu Android'
                      : 'StockDesk Online listo para abrir'}
                </h3>
                <p className="adm-small adm-muted" style={{ margin: 0 }}>
                  {detectedDevice.recommendedBuild.subtitle}
                </p>
              </div>
              <div className="sd-dl-smart__actions">
                {detectedDevice.recommendedBuild.url && detectedDevice.recommendedBuild.fileName ? (
                  <a
                    className="btn btn--primary"
                    href={detectedDevice.recommendedBuild.url}
                    download={detectedDevice.recommendedBuild.fileName}
                    onClick={() =>
                      notifyDownloadStart(
                        detectedDevice.recommendedBuild.fileName || detectedDevice.recommendedBuild.title,
                      )
                    }
                  >
                    <Icon name="rocket" size={16} />
                    <span>
                      {detectedDevice.recommendedBuild.actionLabel} para {detectedDevice.deviceLabel}
                    </span>
                  </a>
                ) : detectedDevice.recommendedBuild.url ? (
                  <a className="btn btn--primary" href={detectedDevice.recommendedBuild.url} target="_top">
                    <Icon name="rocket" size={16} />
                    <span>{detectedDevice.recommendedBuild.actionLabel}</span>
                  </a>
                ) : null}
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setVersionsOpen(true)}
                >
                  Otras versiones
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => openInstallModal('/stockdesk')}
                >
                  <Icon name="download" size={16} />
                  <span>Instalar app</span>
                </button>
              </div>
            </div>

            {downloadingLabel && (
              <p className="portal-note portal-note--ok sd-dl-status" role="status">
                Descargando {downloadingLabel}… Revisa las descargas de tu navegador para abrirlo al finalizar.
              </p>
            )}

            <div className="sd-dl-grid">
              {STOCKDESK_DEVICE_BUILDS.map((b) => {
                const isRecommended = b.id === detectedDevice.platform;
                return (
                  <article key={b.id} className={`card sd-dl-card${isRecommended ? ' is-recommended' : ''}`}>
                    <div className="sd-dl-card__head">
                      <strong>{b.platform}</strong>
                      <span className="badge">{isRecommended ? `Recomendado · ${b.badge}` : b.badge}</span>
                    </div>
                    <h3>{b.title}</h3>
                    <p className="adm-small adm-muted" style={{ margin: 0 }}>{b.subtitle}</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginTop: 'auto' }}>
                      {b.url && b.fileName ? (
                        <a
                          className={`btn btn--small ${isRecommended ? 'btn--primary' : 'btn--ghost'}`}
                          href={b.url}
                          download={b.fileName}
                          onClick={() => notifyDownloadStart(b.fileName || b.title)}
                        >
                          {b.actionLabel}
                        </a>
                      ) : b.url ? (
                        <a
                          className={`btn btn--small ${isRecommended ? 'btn--primary' : 'btn--ghost'}`}
                          href={b.url}
                          target="_top"
                        >
                          {b.actionLabel}
                        </a>
                      ) : null}
                      {b.id !== 'web' && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={() => setVersionsOpen(true)}
                        >
                          Otras versiones
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {versionsOpen && (
          <div
            className="sd-versions-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setVersionsOpen(false);
            }}
          >
            <section
              className="sd-versions-modal card"
              role="dialog"
              aria-modal="true"
              aria-label="Otras versiones disponibles"
            >
              <div className="sd-versions-modal__head">
                <div>
                  <p className="eyebrow" style={{ marginBottom: '0.2rem' }}>StockDesk {STOCKDESK_DEVICE_BUILDS[0].badge.split(' ')[0]}</p>
                  <h3 style={{ margin: 0 }}>Otras versiones disponibles</h3>
                </div>
                <button
                  type="button"
                  className="sd-icon-btn"
                  aria-label="Cerrar otras versiones"
                  onClick={() => setVersionsOpen(false)}
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
              <p className="adm-small adm-muted" style={{ margin: 0 }}>
                Elige la versión que prefieras; la descarga comenzará de inmediato.
              </p>
              <ul className="sd-versions-list">
                {STOCKDESK_DOWNLOAD_VARIANTS.map((v: StockDeskDownloadVariant) => {
                  const isCompatible = v.platform === detectedDevice.platform;
                  return (
                    <li key={v.id} className={`sd-versions-item${isCompatible ? ' is-compatible' : ''}`}>
                      <div className="sd-versions-item__info">
                        <div className="sd-versions-item__top">
                          <strong>{v.name}</strong>
                          <span className="badge">{v.sizeLabel}</span>
                          {isCompatible && <span className="badge badge--sd">Tu equipo</span>}
                        </div>
                        <span className="adm-small adm-muted">{v.description}</span>
                      </div>
                      {v.fileName ? (
                        <a
                          className="btn btn--primary btn--small"
                          href={v.url}
                          download={v.fileName}
                          onClick={() => notifyDownloadStart(v.fileName || v.name)}
                        >
                          {v.actionLabel}
                        </a>
                      ) : (
                        <a className="btn btn--ghost btn--small" href={v.url} target="_top">
                          {v.actionLabel}
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', paddingTop: '0.25rem' }}>
                <span className="adm-small adm-muted">¿Prefieres usarla directo como app web?</span>
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  onClick={() => {
                    setVersionsOpen(false);
                    openInstallModal();
                  }}
                >
                  <Icon name="download" size={14} /> Instalar app en inicio
                </button>
              </div>
              {downloadingLabel && (
                <p className="portal-note portal-note--ok" role="status" style={{ margin: 0 }}>
                  Descargando {downloadingLabel}…
                </p>
              )}
            </section>
          </div>
        )}

        <section id="planes-stockdesk" className="section" aria-label="Planes comerciales de StockDesk">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Esencial · Profesional · Negocio</p>
              <h2>Planes con BD privada aparte</h2>
              <div className="sd-plans-controls">
                <div className="sd-plans-topbar">
                  <div className="sd-currency-bar">
                    <div className="seg" role="radiogroup" aria-label="Moneda de visualización StockDesk">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={billingCurrency === 'USD'}
                        className={billingCurrency === 'USD' ? 'seg__btn is-on' : 'seg__btn'}
                        onClick={() => setBillingCurrency('USD')}
                      >
                        USD
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={billingCurrency === 'CUP'}
                        className={billingCurrency === 'CUP' ? 'seg__btn is-on' : 'seg__btn'}
                        onClick={() => setBillingCurrency('CUP')}
                      >
                        CUP
                      </button>
                    </div>
                    <span className="sd-rate-pill" aria-label="Tasa de cambio activa">
                      Tasa Studio Lexair: 1 USD = {usdRate} CUP
                    </span>
                  </div>

                  <form className="sd-coupon-bar" onSubmit={(e) => void onApplyCoupon(e)}>
                    <input
                      type="text"
                      value={couponDraft}
                      onChange={(e) => setCouponDraft(e.target.value.toUpperCase())}
                      placeholder="Código de cupón (opcional)"
                      aria-label="Código promocional de StockDesk"
                      maxLength={24}
                    />
                    <button type="submit" className="btn btn--ghost btn--small" disabled={couponLoading}>
                      {couponLoading ? 'Validando…' : 'Aplicar'}
                    </button>
                    {appliedCoupon && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--small"
                        onClick={() => {
                          setCouponDraft('');
                          setAppliedCoupon(null);
                        }}
                      >
                        Quitar
                      </button>
                    )}
                  </form>
                </div>

                <div className="seg sd-mod-tabs" role="tablist" aria-label="Modalidad de pago StockDesk">
                  {STOCKDESK_MODALITIES.map((mod) => (
                    <button
                      key={mod.id}
                      type="button"
                      role="tab"
                      aria-selected={billingMode === mod.id}
                      className={`seg__btn sd-mod-tab${billingMode === mod.id ? ' is-on' : ''}`}
                      onClick={() => setBillingMode(mod.id)}
                    >
                      <span>{mod.label}</span>
                      {mod.badgeHint && <span className="sd-tab-hint">{mod.badgeHint}</span>}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sd-private-db-banner" role="note">
                <Icon name="shield" size={17} />
                <span>
                  <strong>{PRIVATE_DB_LABEL}:</strong> cada cliente cuenta con su propia configuración y base de datos aislada para su negocio y sus cajas.
                </span>
              </div>

              {catalog.cupon.mensaje && (
                <p
                  className={`adm-small ${catalog.cupon.valido ? 'sd-coupon-msg is-ok' : 'sd-coupon-msg is-err'}`}
                  role="status"
                >
                  {catalog.cupon.mensaje}
                </p>
              )}
            </div>

            {activeBanner && (
              <div className={`sd-promo-banner sd-promo-banner--${activeBanner.banner_tema || 'naranja'}`} role="region" aria-label="Evento de descuento StockDesk">
                <div className="sd-promo-banner__copy">
                  <span className="sd-promo-banner__badge">{activeBanner.badge_texto}</span>
                  <div>
                    <strong>{activeBanner.titulo}</strong>
                    {activeBanner.subtitulo && <p>{activeBanner.subtitulo}</p>}
                  </div>
                </div>
                {bannerCountdown && (
                  <div className="sd-promo-banner__timer" aria-label="Tiempo restante de la oferta">
                    <span>Termina en</span>
                    <strong>{bannerCountdown}</strong>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-3">
              {groupedPlans.map((p) => {
                const activePlan = p.byModality[billingMode];
                const resolved = resolveStockDeskPlanPricing(activePlan, usdRate);
                const modMeta = modalityMeta(billingMode);
                const suffix = modMeta.cycleSuffix;

                const mainPrice =
                  billingCurrency === 'USD'
                    ? `${formatUsdAmount(resolved.finalUsd)}${suffix}`
                    : `${formatCup(resolved.finalCup)}${suffix}`;
                const oldPrice =
                  billingCurrency === 'USD'
                    ? resolved.oldUsd !== null && resolved.oldUsd > resolved.finalUsd
                      ? `${formatUsdAmount(resolved.oldUsd)}${suffix}`
                      : null
                    : resolved.oldCup !== null && resolved.oldCup > resolved.finalCup
                      ? `${formatCup(resolved.oldCup)}${suffix}`
                      : null;
                const altPrice =
                  billingCurrency === 'USD'
                    ? `Equivalente: ${formatCup(resolved.finalCup)}${suffix}`
                    : `Equivalente: ${formatUsdAmount(resolved.finalUsd)}${suffix}`;
                const monthlyEqHint =
                  resolved.monthlyEquivalentCup !== null && resolved.monthlyEquivalentUsd !== null
                    ? billingCurrency === 'USD'
                      ? ` · ${formatUsdAmount(resolved.monthlyEquivalentUsd)}/mes`
                      : ` · ${formatCup(resolved.monthlyEquivalentCup)}/mes`
                    : '';

                const savingsText =
                  resolved.savingsCup > 0
                    ? `Ahorras ${billingCurrency === 'USD' ? formatUsdAmount(resolved.savingsUsd) : formatCup(resolved.savingsCup)}${
                        activePlan.evento_aplicado
                          ? ` · ${activePlan.evento_aplicado.titulo}`
                          : billingMode === 'mensual'
                            ? ' · Rebaja 50% aplicada'
                            : ' · Ahorro por ciclo'
                      }`
                    : billingMode === 'vitalicia'
                      ? 'Pago único · sin cuotas ni renovaciones'
                      : null;

                return (
                  <article key={p.id} className={`card sd-plan-card${p.featured ? ' sd-plan-card--featured' : ''}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <h3 style={{ margin: 0 }}>{p.name}</h3>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {resolved.effectiveDiscountPct > 0 && (
                          <span className="badge sd-badge-discount">-{resolved.effectiveDiscountPct}%</span>
                        )}
                        {p.featured && <span className="badge badge--sd">{p.badge || 'Recomendado'}</span>}
                        {!p.featured && p.badge && <span className="badge">{p.badge}</span>}
                      </div>
                    </div>

                    <div className="sd-private-db-pill">
                      <Icon name="lock" size={13} />
                      <span>{PRIVATE_DB_LABEL}</span>
                    </div>

                    <div className="sd-plan-price-wrap">
                      {oldPrice && <s className="sd-plan-price-old">{oldPrice}</s>}
                      <p className="sd-plan-price">{mainPrice}</p>
                      <span className="sd-plan-price-alt">
                        {altPrice}
                        {monthlyEqHint}
                      </span>
                      {savingsText && <span className="adm-small sd-plan-saving">{savingsText}</span>}
                    </div>

                    <p className="adm-small adm-muted" style={{ margin: 0 }}>{p.subtitle}</p>
                    <ul className="adm-small" style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.3rem' }}>
                      <li>{PRIVATE_DB_LABEL}</li>
                      <li>{p.usersLabel}</li>
                      <li>{p.devicesLabel}</li>
                      {p.benefits
                        .filter((b) => !/BD privada|usuarios por equipo|Máquina Madre/i.test(b))
                        .slice(0, 2)
                        .map((b) => (
                          <li key={b}>{b}</li>
                        ))}
                    </ul>
                    <a
                      href="#consulta-stockdesk"
                      className={p.featured ? 'btn btn--primary btn--small' : 'btn btn--ghost btn--small'}
                      onClick={() => {
                        setInqPlanCode(activePlan.code);
                        setInqPlan(formatPlanOptionLabel(activePlan, billingCurrency, usdRate));
                      }}
                    >
                      {activePlan.estado === 'disponible' ? 'Adquirir plan' : 'Consultar plan'}
                    </a>
                  </article>
                );
              })}
            </div>

            {recommendedPlan && (() => {
              const recLife = resolveStockDeskPlanPricing(recommendedPlan.lifetime, usdRate);
              const recAnnual = resolveStockDeskPlanPricing(recommendedPlan.annual, usdRate);
              const recMonthly = resolveStockDeskPlanPricing(recommendedPlan.monthly, usdRate);
              const annualVsMonthlySavingsCup = Math.max(0, recMonthly.finalCup * 12 - recAnnual.finalCup);
              const annualVsMonthlySavingsUsd = Math.max(0, Math.round((recMonthly.finalUsd * 12 - recAnnual.finalUsd) * 100) / 100);

              return (
                <div id="calculador-stockdesk" className="card sd-roi-calc">
                  <div className="sd-roi-calc__inputs">
                    <p className="eyebrow" style={{ marginBottom: '0.2rem' }}>Calculador inteligente</p>
                    <h3 style={{ margin: '0 0 0.35rem' }}>Calcula qué plan y modalidad te conviene más</h3>
                    <div className="sd-roi-sliders">
                      <label className="field">
                        <span>Equipos / cajas a conectar: <strong>{calcDevices}</strong></span>
                        <input type="range" min={1} max={11} value={calcDevices} onChange={(e) => setCalcDevices(Number(e.target.value))} />
                      </label>
                      <label className="field">
                        <span>Cajeros / usuarios en tienda: <strong>{calcUsers}</strong></span>
                        <input type="range" min={1} max={50} value={calcUsers} onChange={(e) => setCalcUsers(Number(e.target.value))} />
                      </label>
                    </div>
                  </div>
                  <div className="sd-roi-calc__result">
                    <span className="badge badge--sd">Recomendado: {recommendedPlan.name} · BD privada aparte</span>
                    <strong>
                      {billingCurrency === 'USD'
                        ? `${formatUsdAmount(recLife.finalUsd)} pago único · ${formatUsdAmount(recAnnual.finalUsd)} / año · ${formatUsdAmount(recMonthly.finalUsd)}/mes`
                        : `${formatCup(recLife.finalCup)} pago único · ${formatCup(recAnnual.finalCup)} / año · ${formatCup(recMonthly.finalCup)}/mes`}
                    </strong>
                    <p className="adm-small adm-muted" style={{ margin: 0 }}>
                      Con el plan anual (-20%) ahorras{' '}
                      <strong>
                        {billingCurrency === 'USD'
                          ? formatUsdAmount(annualVsMonthlySavingsUsd)
                          : formatCup(annualVsMonthlySavingsCup)}
                      </strong>{' '}
                      frente al pago mensual, o elige Pago único ({formatUsdAmount(recLife.finalUsd)} / {formatCup(recLife.finalCup)}) sin renovaciones.
                    </p>
                    <a
                      href="#consulta-stockdesk"
                      className="btn btn--primary btn--small"
                      onClick={() => {
                        const target = recommendedPlan.byModality[billingMode];
                        setInqPlanCode(target.code);
                        setInqPlan(formatPlanOptionLabel(target, billingCurrency, usdRate));
                      }}
                    >
                      Elegir {recommendedPlan.name} ({modalityMeta(billingMode).label})
                    </a>
                  </div>
                </div>
              );
            })()}
          </div>
        </section>

        <section id="preguntas-stockdesk" className="section" aria-label="Preguntas frecuentes">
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

        <section id="consulta-stockdesk" className="section">
          <div className="container">
            <div className="card" style={{ padding: '1.5rem' }}>
              <div className="grid grid-2" style={{ gap: '1.5rem', alignItems: 'start' }}>
                <div>
                  <p className="eyebrow">Hablemos</p>
                  <h2 style={{ marginBottom: '0.4rem' }}>Activa StockDesk en tu negocio</h2>
                  <p className="adm-small adm-muted">
                    Escríbenos directamente por WhatsApp o prepara tu consulta rápida. Pagos en USD o CUP (tasa actual {usdRate} CUP/USD) por Transfermóvil o efectivo previa coordinación.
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
                    <select
                      value={inqPlanCode}
                      onChange={(e) => {
                        const code = e.target.value;
                        setInqPlanCode(code);
                        const match = catalog.planes.find((pl) => pl.code === code);
                        if (match) setInqPlan(formatPlanOptionLabel(match, billingCurrency, usdRate));
                      }}
                    >
                      {catalog.planes.map((pl) => {
                        const res = resolveStockDeskPlanPricing(pl, usdRate);
                        return (
                          <option key={pl.code} value={pl.code}>
                            {formatPlanOptionLabel(pl, billingCurrency, usdRate)}
                            {res.effectiveDiscountPct > 0 ? ` · -${res.effectiveDiscountPct}%` : ''}
                          </option>
                        );
                      })}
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
                  <div className="adm-row-actions">
                    <button className="btn btn--primary" type="submit">Preparar consulta</button>
                    {selectedCatalogPlan?.estado === 'disponible' && (
                      <button
                        type="button"
                        className="btn btn--ghost"
                        disabled={orderBusy}
                        onClick={() => void onSubmitDirectOrder()}
                      >
                        {orderBusy ? 'Registrando…' : 'Registrar pedido directo'}
                      </button>
                    )}
                  </div>
                  {orderNotice && (
                    <p className={`portal-note ${orderNotice.kind === 'ok' ? 'portal-note--ok' : 'portal-note--err'}`} role={orderNotice.kind === 'err' ? 'alert' : 'status'}>
                      {orderNotice.text}
                    </p>
                  )}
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
            <Link to={STOCKDESK_CUENTA_URL}>Panel de licencias</Link>
            <Link to="/">Studio Lexair</Link>
          </div>
        </div>
      </footer>
      <ControlMapModal open={ctrlOpen} onClose={() => setCtrlOpen(false)} scopeTitle="StockDesk" initialTab={ctrlTab} controls={stockDeskControls} />
    </div>
  );
}
