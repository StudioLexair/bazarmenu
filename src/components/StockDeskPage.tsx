import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { whatsappLink } from '../content';
import { formatCup } from '../data/repo';
import { usePlans } from '../data/useRepoData';
import { authMessage, claimCode, currentUser, normalizeInviteCode, onAuthChange, signOut, type PortalUser } from '../lib/collab';
import { fetchStockDeskAccess, fetchStockDeskSnapshotMeta, type StockDeskAccessStatus, type StockDeskSnapshotMeta } from '../lib/stockdesk';
import { getSupabase } from '../lib/supabase';
import { Icon } from './Icon';

const STOCKDESK_MODULES = [
  {
    icon: 'cart' as const,
    title: 'Punto de Venta ágil',
    desc: 'Cobro rápido, descuentos controlados, impresión de tickets y control por turnos y cajas.',
  },
  {
    icon: 'panel' as const,
    title: 'Inventario y Kardex real',
    desc: 'Existencias exactas por producto, alertas de stock mínimo, ajustes auditados y kits o combos.',
  },
  {
    icon: 'globe' as const,
    title: 'Múltiples almacenes',
    desc: 'Traslados entre sucursales, conteos físicos y trazabilidad completa de cada movimiento.',
  },
  {
    icon: 'chart' as const,
    title: 'Finanzas y reportes',
    desc: 'Flujo de caja, gastos, presupuestos, nómina básica y análisis de rentabilidad diaria.',
  },
  {
    icon: 'shield' as const,
    title: 'Roles y auditoría',
    desc: 'Permisos separados para administrador, gerente y cajero con registro de seguridad.',
  },
  {
    icon: 'rocket' as const,
    title: 'Respaldo en nube Studio Lexair',
    desc: 'Continuidad offline en tu navegador y copia privada en tu cuenta de colaborador.',
  },
];

export function StockDeskPage() {
  const plans = usePlans();
  const sistemaPlan = plans.find((p) => p.code === 'sistema');
  const [user, setUser] = useState<PortalUser | null>(null);
  const [access, setAccess] = useState<StockDeskAccessStatus | null>(null);
  const [snapshot, setSnapshot] = useState<StockDeskSnapshotMeta | null>(null);
  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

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
      setNotice({ kind: 'ok', text: `Código activado para ${linked.business_name}. Ya tienes acceso a Stock Desk Online.` });
      await refreshAccess(user);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo validar el código.' });
    } finally {
      setBusy(false);
    }
  };

  const buyMessage = sistemaPlan
    ? `Hola Yolexis, me interesa adquirir acceso a Stock Desk Online (${sistemaPlan.name} · ${formatCup(sistemaPlan.price_cup)} pago único).`
    : 'Hola Yolexis, quiero adquirir acceso a Stock Desk Online para mi negocio.';

  return (
    <div className="section">
      <div className="container">
        <div className="section-head">
          <p className="eyebrow">Sistema de Gestión · Studio Lexair</p>
          <h1>Stock Desk 2 · Inventario y punto de venta</h1>
          <p className="lead">
            20 pantallas y 32 módulos integrados en la plataforma de Studio Lexair. Acceso en línea incluido
            exclusivamente para clientes que adquirieron un plan o código de colaborador.
          </p>
        </div>

        <div className="grid grid--2" style={{ alignItems: 'start', marginBottom: '2.5rem' }}>
          <article className="card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
              <span className="badge">Vista previa del sistema</span>
              {sistemaPlan && (
                <span className="badge">
                  Plan Sistema: {formatCup(sistemaPlan.price_cup)} (pago único)
                </span>
              )}
            </div>
            <img
              src="/portfolio/stockdesk-desktop.webp"
              alt="Captura de Stock Desk 2 mostrando inventario, punto de venta y reportes"
              width={960}
              height={600}
              style={{ width: '100%', height: 'auto', borderRadius: '14px', border: '1px solid var(--border)', display: 'block' }}
            />
            <p className="adm-small adm-muted" style={{ marginTop: '0.9rem' }}>
              Incluye inventario multi-almacén, Kardex, ventas rápidas, caja, finanzas, roles y respaldo en la nube.
              Pagos aceptados en Cuba por Transfermóvil o Tarjeta CUP.
            </p>
          </article>

          <article className="card" style={{ padding: '1.5rem' }} aria-label="Acceso en línea para colaboradores">
            <p className="eyebrow" style={{ marginBottom: '0.35rem' }}>Uso en línea · Acceso restringido</p>
            <h2 style={{ marginBottom: '0.6rem' }}>
              {access?.allowed ? 'Acceso de colaborador activo' : 'Entrar a Stock Desk Online'}
            </h2>

            {loading ? (
              <p className="adm-muted">Comprobando estado de tu cuenta…</p>
            ) : access?.allowed ? (
              <div style={{ display: 'grid', gap: '0.9rem' }}>
                <div className="portal-note portal-note--ok" role="status">
                  Cuenta verificada: <strong>{access.business_name}</strong> ({access.email}).
                  {access.is_admin ? ' Acceso de administrador habilitado.' : ' Acceso en línea incluido sin costo adicional.'}
                </div>
                {snapshot && (
                  <p className="adm-small adm-muted">
                    Último respaldo en la nube: {new Date(snapshot.updated_at).toLocaleString('es-CU')} ({snapshot.business_name || 'Sin nombre'}).
                  </p>
                )}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <a className="btn btn--primary" href="/stockdesk/app/" target="_top">
                    <Icon name="rocket" size={16} /> Abrir Stock Desk Online
                  </a>
                  <Link className="btn btn--ghost" to="/colaboradores/panel">
                    Ir a mi panel de colaborador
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
                    ? `El acceso online para ${user.email} está pausado. Contáctanos por WhatsApp para reactivarlo.`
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
                  <a className="btn btn--whatsapp" href={whatsappLink(buyMessage)} target="_blank" rel="noopener noreferrer">
                    <Icon name="whatsapp" size={16} /> Comprar plan / acceso
                  </a>
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => void signOut()}>
                    Cambiar de cuenta
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '0.9rem' }}>
                <p className="adm-small adm-muted">
                  La herramienta en línea no es gratuita: se desbloquea únicamente para clientes que compraron su plan o
                  recibieron un código de colaborador <code>LEX-XXXX-XXXX</code>.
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
                    {busy ? 'Verificando…' : 'Iniciar sesión y abrir Stock Desk'}
                  </button>
                </form>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                  <a className="btn btn--whatsapp" href={whatsappLink(buyMessage)} target="_blank" rel="noopener noreferrer">
                    <Icon name="whatsapp" size={16} /> Adquirir acceso por WhatsApp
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
          <p className="eyebrow">Qué incluye Stock Desk 2</p>
          <h2>Módulos listos para tu operación diaria</h2>
        </div>

        <div className="grid grid--3" style={{ marginBottom: '2.5rem' }}>
          {STOCKDESK_MODULES.map((m) => (
            <article key={m.title} className="card" style={{ padding: '1.35rem' }}>
              <div style={{ display: 'inline-flex', padding: '0.55rem', borderRadius: '10px', background: 'var(--bg-soft)', marginBottom: '0.75rem' }}>
                <Icon name={m.icon} size={20} />
              </div>
              <h3 style={{ marginBottom: '0.4rem' }}>{m.title}</h3>
              <p className="adm-small adm-muted">{m.desc}</p>
            </article>
          ))}
        </div>

        <article className="card" style={{ padding: '1.5rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          <div>
            <h3>¿Quieres Stock Desk instalado o adaptado a tu negocio?</h3>
            <p className="adm-small adm-muted">
              Al contratar tu sistema en Studio Lexair recibes tu código de colaborador, capacitación y acceso online incluido.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Link className="btn btn--ghost" to="/planes">Ver planes</Link>
            <a className="btn btn--whatsapp" href={whatsappLink(buyMessage)} target="_blank" rel="noopener noreferrer">
              <Icon name="whatsapp" size={16} /> Hablar por WhatsApp
            </a>
          </div>
        </article>
      </div>
    </div>
  );
}
