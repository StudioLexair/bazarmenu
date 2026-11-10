import { useEffect, useState } from 'react';
import { currentUser, onAuthChange, type PortalUser } from '../lib/collab';
import { AccessPanel } from './portal/Access';
import { Dashboard } from './portal/Dashboard';
import { Icon } from './Icon';
import { PortalVisual } from './PortalVisual';
import '../portal-visual.css';

const CARDS = [
  { icon: 'panel', title: 'Visitas y clics a WhatsApp', text: 'Mira cuánta gente llega a tu web y cuántos te escriben desde ella.' },
  { icon: 'grid', title: 'Tu código QR', text: 'Listo para imprimir en tu local, tu tarjeta o tu empaque.' },
  { icon: 'check', title: 'Estado de tu proyecto', text: 'Cada fase, con fechas y tu aprobación antes de avanzar.' },
  { icon: 'devices', title: 'Tus ajustes', text: 'Cambia textos, precios y productos sin depender de nadie.' },
];

const STEPS = [
  { title: 'Recibes tu código', text: 'Al contratar te entregamos un código LEX-XXXX-XXXX. Es secreto: no lo compartas.' },
  { title: 'Creas tu cuenta', text: 'Con tu correo y una contraseña de al menos 8 caracteres.' },
  { title: 'Vinculas tu proyecto', text: 'Escribes el código una vez y tu web aparece en tu panel.' },
];

/** Portal de colaboradores: cada cliente ve su web, sus analíticas y su estado con un código LEX-XXXX-XXXX. */
export function ColaboradoresPage() {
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

  return (
    <>
      <section className="page-hero portal-hero">
        <div className="container portal-hero__grid">
          <div className="portal-hero__text">
            <p className="eyebrow">Portal de colaboradores</p>
            <h1>Tu web, <span className="accent">en un solo lugar</span></h1>
            <p className="lead">Visitas, clics a WhatsApp, tu código QR, el estado de tu proyecto y tus ajustes. Entra con el código que te entregamos al contratar.</p>
          </div>
          <PortalVisual />
        </div>
      </section>
      <section className="section" aria-labelledby="colab-info-titulo">
        <div className="container colab-info">
          <div>
            <h2 id="colab-info-titulo" className="colab-info__title">Qué encuentras aquí</h2>
            <p className="colab-info__lead">Un panel sencillo para ver cómo funciona tu web sin escribir a nadie. Lo que ves aquí es lo que tus clientes ven allí.</p>
            <h3 className="colab-info__title" style={{ fontSize: '1.15rem', marginTop: 'var(--space-8)' }}>Cómo empezar</h3>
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
                <span className="colab-info__icon" aria-hidden="true"><Icon name={c.icon} size={22} /></span>
                <h3>{c.title}</h3>
                <p>{c.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="section portal">
        <div className="container">
          {!ready && <p className="portal-muted">Cargando…</p>}
          {ready && (user ? <Dashboard user={user} /> : <AccessPanel />)}
        </div>
      </section>
    </>
  );
}
