import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { whatsappLink } from '../content';
import { authMessage, claimCode, currentUser, normalizeInviteCode, onAuthChange, signOut, type PortalUser } from '../lib/collab';
import { fetchStockDeskAccess, fetchStockDeskSnapshotMeta, type StockDeskAccessStatus, type StockDeskSnapshotMeta } from '../lib/stockdesk';
import { getSupabase } from '../lib/supabase';
import { Icon } from './Icon';

interface CommercialPlan {
  id: string;
  name: string;
  monthlyCup: string;
  lifetimeCup: string;
  usersLabel: string;
  devicesLabel: string;
  summary: string;
}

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
    q: '¿Puedo comprar o iniciar la nueva prueba desde aquí?',
    a: 'Ahora puedes consultar disponibilidad y condiciones. El nuevo registro, la prueba y la emisión comercial permanecen en preparación hasta confirmar disponibilidad.',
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
    q: '¿Qué pasa con mi licencia actual?',
    a: 'Se conservan sus derechos e importes históricos. La base de datos y cuentas existentes de StockDesk permanecen intactas y sin migraciones forzadas.',
  },
];

export function StockDeskPage() {
  const [billingMode, setBillingMode] = useState<'mensual' | 'vitalicia'>('vitalicia');
  const [user, setUser] = useState<PortalUser | null>(null);
  const [access, setAccess] = useState<StockDeskAccessStatus | null>(null);
  const [snapshot, setSnapshot] = useState<StockDeskSnapshotMeta | null>(null);
  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Formulario de consulta comercial (no realiza cobros ni crea pedidos automáticos).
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
      setNotice({ kind: 'ok', text: `Código activado para ${linked.business_name}. Acceso web habilitado.` });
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

  return (
    <div className="section">
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">StockDesk · Inventario · Ventas · Control</p>
          <h1>Tu negocio, en orden.</h1>
          <p className="lead">
            Una forma clara de organizar productos, registrar ventas y entender tu negocio.
            Cliente nativo para Flutter Android ARM64, Windows x64 y versión web comercial integrada en Studio Lexair.
          </p>
        </div>

        <div className="grid grid--2" style={{ alignItems: 'start', marginBottom: '2.5rem' }}>
          <article className="card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
              <span className="badge">Android ARM64 y Windows x64</span>
              <span className="badge">Planes mensuales y vitalicios en CUP</span>
            </div>
            <img
              src="/portfolio/stockdesk-desktop.webp"
              alt="Ilustración del producto StockDesk mostrando inventario, ventas y reportes"
              width={960}
              height={600}
              style={{ width: '100%', height: 'auto', borderRadius: '14px', border: '1px solid var(--border)', display: 'block' }}
            />
            <p className="adm-small adm-muted" style={{ marginTop: '0.9rem' }}>
              Inventario, kardex, ventas, reportes, finanzas, proveedores, compras y copias manuales en un mismo flujo.
              Las cuentas, TOTP y base de datos propias de StockDesk se conservan intactas.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', marginTop: '1rem' }}>
              <a className="btn btn--primary btn--small" href="#planes-stockdesk">Consultar planes</a>
              <a className="btn btn--ghost btn--small" href="#consulta-stockdesk">Consultar disponibilidad</a>
            </div>
          </article>

          <article className="card" style={{ padding: '1.5rem' }} aria-label="Acceso en línea para colaboradores">
            <p className="eyebrow" style={{ marginBottom: '0.35rem' }}>Acceso web Studio Lexair</p>
            <h2 style={{ marginBottom: '0.6rem' }}>
              {access?.allowed ? 'Acceso de colaborador activo' : 'Entrar a StockDesk Online'}
            </h2>

            {loading ? (
              <p className="adm-muted">Comprobando estado de tu cuenta…</p>
            ) : access?.allowed ? (
              <div style={{ display: 'grid', gap: '0.9rem' }}>
                <div className="portal-note portal-note--ok" role="status">
                  Cuenta verificada: <strong>{access.business_name}</strong> ({access.email}).
                  {access.is_admin ? ' Acceso de administrador habilitado.' : ' Acceso web incluido para colaboradores.'}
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
                  {access?.reason === 'disabled_by_admin'
                    ? `El acceso online para ${user.email} está pausado. Consulta por WhatsApp para reactivarlo.`
                    : `Iniciaste sesión como ${user.email}, pero tu cuenta aún no tiene una compra o código LEX vinculado.`}
                </div>
                {access?.reason !== 'disabled_by_admin' && (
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
                  El acceso en línea no es gratuito: está reservado únicamente para clientes que compraron su plan o cuentan
                  con un código de colaborador <code>LEX-XXXX-XXXX</code> en Studio Lexair.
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

        <div className="section-head">
          <p className="eyebrow">El producto</p>
          <h2>Cada movimiento, en su sitio</h2>
          <p className="lead">Productos, ventas y reportes en un mismo flujo de trabajo.</p>
        </div>

        <div className="grid grid--3" style={{ marginBottom: '3rem' }}>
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

          <div className="grid grid--3">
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
          <div className="grid grid--3">
            {OFFLINE_ROADMAP.map((r) => (
              <article key={r.step} className="card" style={{ padding: '1.35rem' }}>
                <span className="badge" style={{ marginBottom: '0.65rem', display: 'inline-block' }}>{r.step}</span>
                <h3 style={{ marginBottom: '0.35rem' }}>{r.title}</h3>
                <p className="adm-small adm-muted">{r.desc}</p>
              </article>
            ))}
          </div>
        </section>

        <section style={{ marginBottom: '3rem' }} aria-label="Preguntas frecuentes de StockDesk">
          <div className="section-head">
            <p className="eyebrow">Sin letra pequeña innecesaria</p>
            <h2>Antes de elegir</h2>
          </div>
          <div className="grid grid--2">
            {STOCKDESK_FAQS.map((f) => (
              <article key={f.q} className="card" style={{ padding: '1.25rem' }}>
                <h3 style={{ fontSize: '1.05rem', marginBottom: '0.4rem' }}>{f.q}</h3>
                <p className="adm-small adm-muted" style={{ margin: 0 }}>{f.a}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="consulta-stockdesk" className="card" style={{ padding: '1.5rem' }} aria-label="Consultar un plan de StockDesk">
          <div className="grid grid--2" style={{ gap: '1.5rem', alignItems: 'start' }}>
            <div>
              <p className="eyebrow">Hablemos de tu negocio</p>
              <h2 style={{ marginBottom: '0.5rem' }}>El siguiente paso, a tu medida</h2>
              <p className="adm-small adm-muted">
                Este formulario no realiza cobros, no crea un pedido ni activa una licencia. Prepara tu consulta para enviarla
                por WhatsApp o correo electrónico cuando tú lo decidas. No incluyas contraseñas ni datos bancarios.
              </p>
              <div style={{ display: 'grid', gap: '0.5rem', marginTop: '1rem' }}>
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
      </div>
    </div>
  );
}
