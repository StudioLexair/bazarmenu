import { useCallback, useEffect, useState } from 'react';
import { useInRouterContext, useLocation, useNavigate } from 'react-router-dom';
import { currentUser, onAuthChange, signOut, type PortalUser } from '../lib/collab';
import { AccessPanel } from './portal/Access';
import { Icon } from './Icon';
import { PortalVisual } from './PortalVisual';
import '../portal-visual.css';

const CARDS = [
  { icon: 'panel', title: 'Visitas y WhatsApp', text: 'Tráfico y clics de tu web en tiempo real.' },
  { icon: 'grid', title: 'Código QR', text: 'Listo para imprimir o compartir.' },
  { icon: 'check', title: 'Estado y fases', text: 'Fechas y aprobación de avances.' },
  { icon: 'devices', title: 'Ajustes directos', text: 'Textos, precios y productos a tu alcance.' },
];

const STEPS = [
  { title: 'Recibe tu código', text: 'Código privado LEX-XXXX-XXXX al contratar.' },
  { title: 'Crea tu cuenta', text: 'Correo y contraseña (mín. 8 caracteres).' },
  { title: 'Vincula tu web', text: 'Introduce el código una sola vez.' },
];

/** Portal de colaboradores: acceso público y guía aquí; al iniciar sesión abre /colaboradores/panel. */
export function ColaboradoresPage() {
  const inRouter = useInRouterContext();
  return inRouter ? (
    <ColaboradoresRouterBridge />
  ) : (
    <ColaboradoresInner
      onGoPanel={() => window.location.assign('/colaboradores/panel')}
      currentHash={typeof window !== 'undefined' ? window.location.hash : ''}
    />
  );
}

function ColaboradoresRouterBridge() {
  const navigate = useNavigate();
  const location = useLocation();
  const goPanel = useCallback(() => {
    navigate('/colaboradores/panel', { replace: true });
  }, [navigate]);
  return <ColaboradoresInner onGoPanel={goPanel} currentHash={location.hash} />;
}

function ColaboradoresInner({ onGoPanel, currentHash }: { onGoPanel: () => void; currentHash: string }) {
  const [user, setUser] = useState<PortalUser | null>(null);
  const [ready, setReady] = useState(false);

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

  useEffect(() => {
    if (ready && user && currentHash !== '#como-empezar') {
      onGoPanel();
    }
  }, [ready, user, currentHash, onGoPanel]);

  return (
    <>
      <section className="page-hero portal-hero">
        <div className="container portal-hero__grid">
          <div className="portal-hero__text">
            <p className="eyebrow">Portal de colaboradores</p>
            <h1>Tu web, <span className="accent">en un solo lugar</span></h1>
            <p className="lead">Analíticas, código QR y estado de tu proyecto con tu código LEX-XXXX-XXXX.</p>
          </div>
          <PortalVisual variant="colaboradores" />
        </div>
      </section>

      <section className="section portal">
        <div className="container">
          {!ready && <p className="portal-muted">Cargando…</p>}
          {ready && !user && <AccessPanel onSignedIn={onGoPanel} />}
          {ready && user && currentHash !== '#como-empezar' && (
            <p className="portal-muted">Abriendo tu panel de colaborador…</p>
          )}
          {ready && user && currentHash === '#como-empezar' && (
            <section className="card portal-card collab-session-bridge" aria-labelledby="collab-bridge-titulo">
              <div>
                <p className="portal-eyebrow">Panel activo</p>
                <h2 id="collab-bridge-titulo">Sesión iniciada como {user.email}</h2>
                <p className="portal-muted">Tu panel dedicado tiene barra lateral para analíticas, QR, estado, entrega y solicitudes.</p>
              </div>
              <div className="collab-session-bridge__actions">
                <button type="button" className="btn btn--primary" onClick={onGoPanel}>
                  Ir a mi panel de colaborador
                </button>
                <button type="button" className="btn btn--ghost btn--small" onClick={() => void signOut()}>
                  Cerrar sesión
                </button>
              </div>
            </section>
          )}
        </div>
      </section>

      <section id="como-empezar" className="section section--tight section--alt" aria-labelledby="colab-info-titulo">
        <div className="container colab-info">
          <div>
            <h2 id="colab-info-titulo" className="colab-info__title">Cómo empezar</h2>
            <ol className="colab-steps">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <span className="colab-steps__n" aria-hidden="true">{i + 1}</span>
                  <p><strong>{s.title}</strong>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
          <ul className="colab-info__cards">
            {CARDS.map((c) => (
              <li key={c.title} className="colab-info__card">
                <span className="colab-info__icon" aria-hidden="true"><Icon name={c.icon} size={20} /></span>
                <h3>{c.title}</h3>
                <p>{c.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
