import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { whatsappLink } from '../content';
import { authMessage, claimCode, currentUser, normalizeInviteCode, onAuthChange, signOut, type PortalUser } from '../lib/collab';
import { fetchStockDeskAccess, fetchStockDeskSnapshotMeta, type StockDeskAccessStatus, type StockDeskSnapshotMeta } from '../lib/stockdesk';
import { getSupabase } from '../lib/supabase';
import { Icon } from './Icon';
import { ControlMapButton, ControlMapModal } from './ControlMapModal';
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

const MODULE_PREVIEW: Record<
  ModuleTab,
  {
    label: string;
    kpis: Array<{ label: string; value: string }>;
    rows: Array<{ title: string; meta: string; badge: string }>;
  }
> = {
  inventario: {
    label: 'Inventario',
    kpis: [
      { label: 'Productos activos', value: '248 SKUs' },
      { label: 'Almacenes y kardex', value: 'En orden' },
      { label: 'Alertas de mínimo', value: '4 artículos' },
    ],
    rows: [
      { title: 'Kardex por movimiento', meta: 'Entradas, salidas y mermas con historial por usuario', badge: 'Trazable' },
      { title: 'Catálogo multi-moneda', meta: 'Costos, margen neto y control de lotes', badge: 'Listo' },
      { title: 'Copia manual segura', meta: 'Respaldo local exportable y respaldo en nube', badge: 'Offline' },
    ],
  },
  ventas: {
    label: 'Ventas',
    kpis: [
      { label: 'Caja del turno', value: '18 pedidos' },
      { label: 'Cajeros activos', value: 'Por usuario' },
      { label: 'Devoluciones', value: 'Controladas' },
    ],
    rows: [
      { title: 'Registro ágil de venta', meta: 'Descuento automático de existencias al confirmar', badge: 'Tiempo real' },
      { title: 'Impresión y recibos', meta: 'Resumen por ticket, cliente y método de cobro', badge: 'Ticket' },
      { title: 'Permisos por rol', meta: 'Cada operador registra dentro de su alcance', badge: 'Seguro' },
    ],
  },
  reportes: {
    label: 'Reportes',
    kpis: [
      { label: 'Balance diario', value: 'CUP / USD' },
      { label: 'Proveedores', value: 'Compras al día' },
      { label: 'Cierre de caja', value: 'Verificado' },
    ],
    rows: [
      { title: 'Resumen financiero', meta: 'Ingresos, costos de reposición y utilidad estimada', badge: 'Finanzas' },
      { title: 'Proveedores y compras', meta: 'Órdenes recibidas e historial de precios', badge: 'Compras' },
      { title: 'Auditoría interna', meta: 'Registro claro de cambios y exportaciones', badge: 'Control' },
    ],
  },
};

const COMMERCIAL_PLANS: CommercialPlan[] = [
  {
    id: 'esencial',
    name: 'Esencial',
    monthlyCup: '7.500 CUP/mes',
    lifetimeCup: '12.500 CUP',
    usersLabel: '2 usuarios por equipo',
    devicesLabel: '1 equipo principal y 1 adicional (2 equipos)',
    summary: 'Para negocios pequeños que ordenan catálogo, ventas diarias y caja.',
  },
  {
    id: 'profesional',
    name: 'Profesional',
    monthlyCup: '9.000 CUP/mes',
    lifetimeCup: '16.000 CUP',
    usersLabel: '10 usuarios por equipo',
    devicesLabel: '1 equipo principal y 5 adicionales (6 equipos)',
    summary: 'Para equipos con cajeros, inventario en movimiento y seguimiento de reportes.',
  },
  {
    id: 'negocio',
    name: 'Negocio',
    monthlyCup: '11.000 CUP/mes',
    lifetimeCup: '20.000 CUP',
    usersLabel: '50 usuarios por equipo',
    devicesLabel: '1 equipo principal y 10 adicionales (11 equipos)',
    summary: 'Para operaciones con mayor volumen de usuarios, almacenes y control interno.',
  },
];

const WORKFLOW_STEPS = [
  {
    num: '01',
    icon: 'panel' as const,
    title: 'Inventario',
    desc: 'Organiza productos, categorías, kardex y existencias en una sola vista.',
  },
  {
    num: '02',
    icon: 'cart' as const,
    title: 'Ventas',
    desc: 'Registra ventas rápido, aplica control por usuario y consulta tu historial.',
  },
  {
    num: '03',
    icon: 'chart' as const,
    title: 'Reportes',
    desc: 'Revisa movimientos, finanzas, proveedores, compras y copias manuales.',
  },
];

const OFFLINE_ROADMAP = [
  {
    step: '01 / PREPARAR',
    title: 'Guardar en el equipo',
    desc: 'Conservar el trabajo pendiente incluso tras reiniciar el dispositivo.',
  },
  {
    step: '02 / VALIDAR',
    title: 'Enviar y comprobar',
    desc: 'Verificar cambios y evitar duplicados antes de distribuirlos.',
  },
  {
    step: '03 / CONFIRMAR',
    title: 'Actualizar cada destino',
    desc: 'Distinguir lo enviado de lo realmente aplicado en cada equipo vinculado.',
  },
];

const STOCKDESK_FAQS = [
  {
    q: '¿Una instalación significa un solo equipo?',
    a: 'No. Significa un negocio o instalación lógica. La oferta contempla un equipo principal más 1, 5 o 10 adicionales según el plan: 2, 6 u 11 equipos totales.',
  },
  {
    q: '¿Cómo se cuentan los usuarios?',
    a: 'Por equipo, incluido el administrador: 2 en Esencial, 10 en Profesional y 50 en Negocio. No se confunden usuarios con dispositivos ni con sesiones simultáneas.',
  },
  {
    q: '¿Cómo funciona el acceso gratis de 3 meses para colaboradores?',
    a: 'Quienes colaboran con Studio Lexair y activan su código LEX-XXXX-XXXX reciben 90 días de acceso web limitado a StockDesk Online. Al vencer ese plazo, pueden continuar contratando un plan de StockDesk.',
  },
  {
    q: '¿Está disponible la sincronización automática?',
    a: 'Todavía no como servicio publicado. Es parte de la evolución del cliente; antes de habilitarla se comprueban seguridad, recuperación y límites del servicio.',
  },
  {
    q: '¿El servidor privado está incluido en Negocio?',
    a: 'No. Requiere evaluación y acuerdo aparte con el desarrollador; no se incluye automáticamente en los 20.000 CUP de Negocio vitalicio.',
  },
  {
    q: '¿Qué pasa con mi licencia nativa actual?',
    a: 'Se conservan sus derechos e importes históricos. La base de datos, firmas y cuentas propias de StockDesk permanecen intactas en su infraestructura dedicada.',
  },
];

export function StockDeskPage() {
  const [moduleTab, setModuleTab] = useState<ModuleTab>('inventario');
  const [billingMode, setBillingMode] = useState<'mensual' | 'vitalicia'>('vitalicia');
  const [ctrlOpen, setCtrlOpen] = useState(false);
  const [user, setUser] = useState<PortalUser | null>(null);
  const [access, setAccess] = useState<StockDeskAccessStatus | null>(null);
  const [snapshot, setSnapshot] = useState<StockDeskSnapshotMeta | null>(null);
  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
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
    if (!u) {
      setAccess(null);
      setSnapshot(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const st = await fetchStockDeskAccess();
    setAccess(st);
    if (st?.allowed && st.user_id) {
      const meta = await fetchStockDeskSnapshotMeta(st.user_id);
      setSnapshot(meta);
    } else {
      setSnapshot(null);
    }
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
      setNotice({ kind: 'err', text: 'El servicio de acceso no está disponible en este momento.' });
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
    await refreshAccess({ id: data.user.id, email: data.user.email ?? email.trim() });
  };

  const onClaim = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const linked = await claimCode(normalizeInviteCode(inviteCode));
      setInviteCode('');
      setNotice({ kind: 'ok', text: `Código activado para ${linked.business_name}. Se habilitó tu acceso de 3 meses gratis.` });
      await refreshAccess(user);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo validar el código.' });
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
      `Método de pago de interés: ${inqPayment}`,
      inqMessage.trim() ? `Consulta: ${inqMessage.trim()}` : '',
    ].filter(Boolean);
    setPreparedText(lines.join('\n'));
  };

  const mailtoUrl = preparedText
    ? `mailto:stockdesk.oficial@gmail.com?subject=${encodeURIComponent(`Consulta StockDesk · ${inqPlan}`)}&body=${encodeURIComponent(preparedText)}`
    : 'mailto:stockdesk.oficial@gmail.com';

  const activePreview = MODULE_PREVIEW[moduleTab];

  const stockDeskControls = useControlBindings(
    [
      { id: 'sd.map', scope: 'stockdesk', group: 'Controles StockDesk', label: 'Abrir mapa funcional de controles', description: 'Ejecuta o personaliza atajos dentro de StockDesk.', defaultKey: 'Alt+M', onRun: () => setCtrlOpen((v) => !v) },
      { id: 'sd.mod.inventario', scope: 'stockdesk', group: 'Módulos StockDesk', label: 'Mostrar módulo Inventario', description: 'Kardex, existencias y catálogo multi-moneda.', defaultKey: 'Alt+1', onRun: () => setModuleTab('inventario') },
      { id: 'sd.mod.ventas', scope: 'stockdesk', group: 'Módulos StockDesk', label: 'Mostrar módulo Ventas', description: 'Caja del turno, cajeros y control por rol.', defaultKey: 'Alt+2', onRun: () => setModuleTab('ventas') },
      { id: 'sd.mod.reportes', scope: 'stockdesk', group: 'Módulos StockDesk', label: 'Mostrar módulo Reportes', description: 'Balance diario, proveedores y cierre de caja.', defaultKey: 'Alt+3', onRun: () => setModuleTab('reportes') },
      { id: 'sd.billing', scope: 'stockdesk', group: 'Planes y acceso', label: 'Alternar planes Mensual / Vitalicia', description: 'Cambia la modalidad mostrada en la tabla de planes CUP.', defaultKey: 'Alt+T', onRun: () => setBillingMode((m) => (m === 'vitalicia' ? 'mensual' : 'vitalicia')) },
      { id: 'sd.plans', scope: 'stockdesk', group: 'Planes y acceso', label: 'Ir a Planes en preparación', description: 'Desplaza hacia Esencial, Profesional y Negocio.', defaultKey: 'Alt+P', onRun: () => document.getElementById('planes-stockdesk')?.scrollIntoView({ behavior: 'smooth' }) },
      { id: 'sd.access', scope: 'stockdesk', group: 'Planes y acceso', label: 'Ir a Acceso 3 meses gratis', description: 'Abre el bloque de activación para colaboradores LEX.', defaultKey: 'Alt+A', onRun: () => document.getElementById('acceso-stockdesk')?.scrollIntoView({ behavior: 'smooth' }) },
      { id: 'sd.inquiry', scope: 'stockdesk', group: 'Planes y acceso', label: 'Ir a Consulta de disponibilidad', description: 'Prepara mensaje de consulta por WhatsApp o correo.', defaultKey: 'Alt+Q', onRun: () => document.getElementById('consulta-stockdesk')?.scrollIntoView({ behavior: 'smooth' }) },
    ],
    { enabled: true, paused: ctrlOpen },
  );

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
              <small>Producto de Studio Lexair</small>
            </span>
          </a>
          <nav className="sd-nav" aria-label="Navegación de StockDesk">
            <a href="#producto-stockdesk">Producto</a>
            <a href="#planes-stockdesk">Planes</a>
            <a href="#acceso-stockdesk">3 meses gratis</a>
            <a href="#preguntas-stockdesk">Preguntas</a>
            <a href="#consulta-stockdesk">Contacto</a>
            <ControlMapButton
              onClick={() => setCtrlOpen(true)}
              shortcut={stockDeskControls.find((c) => c.id === 'sd.map')?.keyCombo || 'Alt+M'}
            />
            <Link to="/" className="btn btn--ghost btn--small">Studio Lexair</Link>
            <a href="#acceso-stockdesk" className="btn btn--primary btn--small">Entrar</a>
          </nav>
        </div>
      </header>

      <main id="contenido" tabIndex={-1}>
        <section id="producto-stockdesk" className="sd-hero">
          <div className="container">
            <div className="sd-hero__head">
              <span className="eyebrow">StockDesk · Inventario · Ventas · Reportes</span>
              <h1>Tu negocio, en orden.</h1>
              <p>
                Software de gestión comercial desarrollado por Studio Lexair para Android ARM64, Windows x64 y edición web.
                Organiza existencias, ventas por usuario, caja y reportes sin depender de hojas sueltas.
              </p>
            </div>

            <div className="grid grid-2" style={{ alignItems: 'start' }}>
              <article className="sd-showcase" aria-label="Vista funcional de StockDesk">
                <div className="sd-showcase__top">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                    <span className="badge">Android ARM64 y Windows x64</span>
                    <span className="badge">Planes mensuales y vitalicios en CUP</span>
                  </div>
                  <div className="sd-showcase__tabs" role="tablist" aria-label="Módulos de StockDesk">
                    {(['inventario', 'ventas', 'reportes'] as const).map((tabKey) => {
                      const shortcut = stockDeskControls.find((c) => c.id === `sd.mod.${tabKey}`)?.keyCombo;
                      return (
                        <button
                          key={tabKey}
                          type="button"
                          role="tab"
                          aria-selected={moduleTab === tabKey}
                          className={`sd-showcase__tab${moduleTab === tabKey ? ' is-on' : ''}`}
                          onClick={() => setModuleTab(tabKey)}
                        >
                          <span>{MODULE_PREVIEW[tabKey].label}</span>
                          {shortcut && <kbd className="kbd-hint kbd-hint--desktop" aria-hidden="true">{shortcut}</kbd>}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sd-showcase__kpis">
                  {activePreview.kpis.map((k) => (
                    <div key={k.label} className="sd-showcase__kpi">
                      <span>{k.label}</span>
                      <strong>{k.value}</strong>
                    </div>
                  ))}
                </div>

                <div className="sd-showcase__rows">
                  {activePreview.rows.map((r) => (
                    <div key={r.title} className="sd-showcase__row">
                      <div>
                        <strong>{r.title}</strong>
                        <div className="adm-small adm-muted">{r.meta}</div>
                      </div>
                      <span className="badge">{r.badge}</span>
                    </div>
                  ))}
                </div>

                <p className="adm-small adm-muted" style={{ margin: 0 }}>
                  Las cuentas, firmas y base de datos propias de la aplicación nativa de StockDesk se mantienen independientes e intactas.
                </p>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                  <a className="btn btn--primary btn--small" href="#planes-stockdesk">Consultar planes</a>
                  <a className="btn btn--ghost btn--small" href="#consulta-stockdesk">Consultar disponibilidad</a>
                </div>
              </article>

              <article id="acceso-stockdesk" className="card" style={{ padding: '1.5rem' }} aria-label="Acceso en línea para colaboradores">
                <p className="eyebrow" style={{ marginBottom: '0.35rem' }}>Acceso web limitado · 3 meses gratis</p>
                <h2 style={{ marginBottom: '0.6rem' }}>
                  {access?.allowed ? 'Acceso de colaborador activo' : 'Entrar a StockDesk Online'}
                </h2>

                {loading ? (
                  <p className="adm-muted">Comprobando estado de tu cuenta…</p>
                ) : access?.allowed ? (
                  <div style={{ display: 'grid', gap: '0.9rem' }}>
                    <div className="portal-note portal-note--ok" role="status">
                      Cuenta verificada: <strong>{access.business_name}</strong> ({access.email}).{' '}
                      {access.is_admin
                        ? 'Acceso de administrador habilitado sin vencimiento.'
                        : access.days_remaining != null
                          ? `Acceso gratuito para colaboradores activo: ${access.days_remaining} días restantes${access.expires_at ? ` (hasta ${new Date(access.expires_at).toLocaleDateString('es-CU')})` : ''}.`
                          : 'Acceso web incluido por 3 meses para colaboradores.'}
                    </div>
                    {snapshot && (
                      <p className="adm-small adm-muted">
                        Último respaldo web guardado: {new Date(snapshot.updated_at).toLocaleString('es-CU')} ({snapshot.business_name || 'Sin nombre'}).
                      </p>
                    )}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                      <a className="btn btn--primary" href="/stockdesk/app/" target="_top">
                        <Icon name="rocket" size={16} /> Abrir StockDesk Online
                      </a>
                      <Link className="btn btn--ghost" to="/colaboradores/panel">
                        Mi panel de colaborador
                      </Link>
                    </div>
                    <div>
                      <button type="button" className="btn btn--ghost btn--small" onClick={() => void signOut()}>
                        Cerrar sesión
                      </button>
                    </div>
                  </div>
                ) : user ? (
                  <div style={{ display: 'grid', gap: '0.9rem' }}>
                    <div className="portal-note portal-note--err" role="alert">
                      {access?.reason === 'trial_expired'
                        ? `Tu periodo gratuito de 3 meses para ${user.email} ha vencido. Escríbenos por WhatsApp para renovar o contratar un plan de StockDesk.`
                        : access?.reason === 'disabled_by_admin'
                          ? `El acceso online para ${user.email} está pausado. Consulta por WhatsApp para reactivarlo.`
                          : `Iniciaste sesión como ${user.email}, pero tu cuenta aún no tiene una compra o código LEX vinculado.`}
                    </div>
                    {access?.reason !== 'disabled_by_admin' && access?.reason !== 'trial_expired' && (
                      <form onSubmit={(e) => void onClaim(e)} style={{ display: 'grid', gap: '0.7rem' }}>
                        <label className="field">
                          <span>¿Tienes un código de colaborador?</span>
                          <input
                            value={inviteCode}
                            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                            placeholder="LEX-XXXX-XXXX"
                            required
                          />
                        </label>
                        <button className="btn btn--primary" type="submit" disabled={busy}>
                          {busy ? 'Validando…' : 'Activar código LEX'}
                        </button>
                      </form>
                    )}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                      <a className="btn btn--whatsapp" href={whatsappLink('Hola Yolexis, quiero consultar disponibilidad y compra de StockDesk.')} target="_blank" rel="noopener noreferrer">
                        <Icon name="whatsapp" size={16} /> Consultar por WhatsApp
                      </a>
                      <button type="button" className="btn btn--ghost btn--small" onClick={() => void signOut()}>
                        Cambiar de cuenta
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: '0.9rem' }}>
                    <p className="adm-small adm-muted">
                      El acceso en línea no es gratuito para público general: Studio Lexair otorga <strong>3 meses gratis limitados</strong> únicamente a colaboradores con código{' '}
                      <code>LEX-XXXX-XXXX</code> o clientes que adquirieron su plan.
                    </p>
                    <form onSubmit={(e) => void onLogin(e)} style={{ display: 'grid', gap: '0.75rem' }}>
                      <label className="field">
                        <span>Correo de colaborador</span>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="tunegocio@correo.com"
                          required
                        />
                      </label>
                      <label className="field">
                        <span>Contraseña</span>
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Tu contraseña de Studio Lexair"
                          required
                        />
                      </label>
                      <button className="btn btn--primary" type="submit" disabled={busy}>
                        {busy ? 'Verificando…' : 'Iniciar sesión y abrir StockDesk'}
                      </button>
                    </form>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                      <a className="btn btn--whatsapp" href={whatsappLink('Hola Yolexis, quiero consultar disponibilidad y planes de StockDesk.')} target="_blank" rel="noopener noreferrer">
                        <Icon name="whatsapp" size={16} /> Consultar por WhatsApp
                      </a>
                      <Link className="btn btn--ghost btn--small" to="/colaboradores">
                        Tengo código LEX
                      </Link>
                    </div>
                  </div>
                )}

                {notice && (
                  <p className={notice.kind === 'ok' ? 'adm-ok' : 'adm-small adm-err'} role={notice.kind === 'err' ? 'alert' : 'status'} style={{ marginTop: '0.75rem' }}>
                    {notice.text}
                  </p>
                )}
              </article>
            </div>
          </div>
        </section>

        <section className="section">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">El producto</p>
              <h2>Cada movimiento, en su sitio</h2>
              <p className="lead">Productos, ventas y reportes en un mismo flujo de trabajo.</p>
            </div>

            <div className="grid grid-3" style={{ marginBottom: '3rem' }}>
              {WORKFLOW_STEPS.map((s) => (
                <article key={s.num} className="card" style={{ padding: '1.35rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <span className="badge">{s.num}</span>
                    <Icon name={s.icon} size={20} />
                  </div>
                  <h3 style={{ marginBottom: '0.4rem' }}>{s.title}</h3>
                  <p className="adm-small adm-muted">{s.desc}</p>
                </article>
              ))}
            </div>

            <section id="planes-stockdesk" style={{ marginBottom: '3rem' }} aria-label="Planes comerciales de StockDesk">
              <div className="section-head">
                <p className="eyebrow">Esencial · Profesional · Negocio</p>
                <h2>Tres planes. Las mismas funciones locales.</h2>
                <p className="lead">
                  Planes en preparación: estos son los precios y cupos aprobados. Todavía no se aceptan pagos ni se emiten nuevas
                  licencias sin confirmación previa de disponibilidad.
                </p>
                <div className="seg" role="tablist" aria-label="Modalidad de pago StockDesk" style={{ marginTop: '1rem', display: 'inline-flex' }}>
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
                  <article key={p.id} className="card" style={{ padding: '1.5rem', display: 'grid', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h3>{p.name}</h3>
                      <span className="badge">En preparación</span>
                    </div>
                    <p style={{ fontSize: '1.55rem', fontWeight: 700, margin: 0 }}>
                      {billingMode === 'mensual' ? p.monthlyCup : p.lifetimeCup}
                    </p>
                    <p className="adm-small adm-muted">{p.summary}</p>
                    <ul className="adm-small" style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.35rem' }}>
                      <li>{p.usersLabel} (incluido administrador)</li>
                      <li>{p.devicesLabel}</li>
                      <li>{billingMode === 'mensual' ? 'Permiso offline de hasta 30 días' : 'Actualizaciones incluidas y permiso offline hasta 365 días'}</li>
                      <li>Una instalación lógica y copias manuales</li>
                    </ul>
                    <a
                      href="#consulta-stockdesk"
                      className="btn btn--ghost btn--small"
                      onClick={() => setInqPlan(`${p.name} · ${billingMode === 'mensual' ? p.monthlyCup : `${p.lifetimeCup} vitalicia`}`)}
                    >
                      Consultar disponibilidad
                    </a>
                  </article>
                ))}
              </div>
              <p className="adm-small adm-muted" style={{ marginTop: '1rem' }}>
                Precios fijos en CUP (Transfermóvil o efectivo previa confirmación del administrador). Los nuevos cupos no modifican
                automáticamente licencias históricas ni habilitan cobro automático. ¿Necesitas servidor privado? Servicio aparte previa evaluación.
              </p>
            </section>

            <section style={{ marginBottom: '3rem' }} aria-label="Evolución offline en desarrollo">
              <div className="section-head">
                <p className="eyebrow">En desarrollo · todavía no disponible como servicio</p>
                <h2>Trabajar ahora. Sincronizar cuando se pueda.</h2>
                <p className="lead">
                  La sincronización automática y la vinculación del cliente nuevo están en desarrollo; no se anuncian como servicio
                  activo ni como descargas listas.
                </p>
              </div>
              <div className="grid grid-3">
                {OFFLINE_ROADMAP.map((r) => (
                  <article key={r.step} className="card" style={{ padding: '1.35rem' }}>
                    <span className="badge" style={{ marginBottom: '0.65rem' }}>{r.step}</span>
                    <h3 style={{ marginBottom: '0.35rem' }}>{r.title}</h3>
                    <p className="adm-small adm-muted">{r.desc}</p>
                  </article>
                ))}
              </div>
            </section>

            <section id="preguntas-stockdesk" style={{ marginBottom: '3rem' }} aria-label="Preguntas frecuentes de StockDesk">
              <div className="section-head">
                <p className="eyebrow">Sin letra pequeña innecesaria</p>
                <h2>Antes de elegir</h2>
              </div>
              <div className="grid grid-2">
                {STOCKDESK_FAQS.map((f) => (
                  <article key={f.q} className="card" style={{ padding: '1.25rem' }}>
                    <h3 style={{ fontSize: '1.05rem', marginBottom: '0.4rem' }}>{f.q}</h3>
                    <p className="adm-small adm-muted" style={{ margin: 0 }}>{f.a}</p>
                  </article>
                ))}
              </div>
            </section>

            <section id="consulta-stockdesk" className="card" style={{ padding: '1.5rem' }} aria-label="Consultar un plan de StockDesk">
              <div className="grid grid-2" style={{ gap: '1.5rem', alignItems: 'start' }}>
                <div>
                  <p className="eyebrow">Hablemos de tu negocio</p>
                  <h2 style={{ marginBottom: '0.5rem' }}>El siguiente paso, a tu medida</h2>
                  <p className="adm-small adm-muted">
                    Este formulario no realiza cobros, no crea un pedido ni activa una licencia. Prepara tu consulta para enviarla
                    por WhatsApp o correo electrónico cuando tú lo decidas. No incluyas contraseñas ni datos bancarios.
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

                <form onSubmit={onPrepareInquiry} style={{ display: 'grid', gap: '0.75rem' }}>
                  <label className="field">
                    <span>Plan y modalidad</span>
                    <select value={inqPlan} onChange={(e) => setInqPlan(e.target.value)}>
                      <option value="Esencial · Mensual (7.500 CUP/mes)">Esencial · Mensual (7.500 CUP/mes)</option>
                      <option value="Esencial · Vitalicia (12.500 CUP)">Esencial · Vitalicia (12.500 CUP)</option>
                      <option value="Profesional · Mensual (9.000 CUP/mes)">Profesional · Mensual (9.000 CUP/mes)</option>
                      <option value="Profesional · Vitalicia (16.000 CUP)">Profesional · Vitalicia (16.000 CUP)</option>
                      <option value="Negocio · Mensual (11.000 CUP/mes)">Negocio · Mensual (11.000 CUP/mes)</option>
                      <option value="Negocio · Vitalicia (20.000 CUP)">Negocio · Vitalicia (20.000 CUP)</option>
                      <option value="Evaluación de servidor privado">Evaluación de servidor privado</option>
                    </select>
                  </label>
                  <div className="adm-row">
                    <label className="field">
                      <span>Tu nombre</span>
                      <input value={inqName} onChange={(e) => setInqName(e.target.value)} placeholder="Nombre" maxLength={80} />
                    </label>
                    <label className="field">
                      <span>Negocio (opcional)</span>
                      <input value={inqBusiness} onChange={(e) => setInqBusiness(e.target.value)} placeholder="Nombre del negocio" maxLength={80} />
                    </label>
                  </div>
                  <div className="adm-row">
                    <label className="field">
                      <span>Correo o teléfono</span>
                      <input value={inqContact} onChange={(e) => setInqContact(e.target.value)} placeholder="+53 … o correo" maxLength={80} />
                    </label>
                    <label className="field">
                      <span>Método de pago de interés</span>
                      <select value={inqPayment} onChange={(e) => setInqPayment(e.target.value as 'Transfermóvil' | 'Efectivo')}>
                        <option value="Transfermóvil">Transfermóvil</option>
                        <option value="Efectivo">Efectivo</option>
                      </select>
                    </label>
                  </div>
                  <label className="field">
                    <span>Tu consulta (opcional)</span>
                    <textarea rows={2} value={inqMessage} onChange={(e) => setInqMessage(e.target.value)} placeholder="Cuéntanos qué equipos o usuarios necesitas" maxLength={300} />
                  </label>
                  <button className="btn btn--primary" type="submit">Preparar consulta</button>
                  {preparedText && (
                    <div className="portal-note portal-note--ok" style={{ display: 'grid', gap: '0.5rem' }}>
                      <span>Consulta preparada. Elige dónde enviarla:</span>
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
            </section>

            <SiteAds projectSlug="stockdesk" slot="inline" />
          </div>
        </section>
      </main>

      <SiteAds projectSlug="stockdesk" slot="floating" />

      <footer className="sd-footer">
        <div className="container sd-footer__inner">
          <span>StockDesk · Inventario, ventas y control · Un producto de Studio Lexair</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
            <Link to="/colaboradores">Portal colaboradores</Link>
            <Link to="/">Volver a Studio Lexair</Link>
          </div>
        </div>
      </footer>
      <ControlMapModal open={ctrlOpen} onClose={() => setCtrlOpen(false)} scopeTitle="StockDesk" controls={stockDeskControls} />
    </div>
  );
}
