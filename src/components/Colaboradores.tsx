import { useEffect, useState } from 'react';
import { currentUser, onAuthChange, type PortalUser } from '../lib/collab';
import { AccessPanel } from './portal/Access';
import { Dashboard } from './portal/Dashboard';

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
        <div className="container">
          <p className="eyebrow">Portal de colaboradores</p>
          <h1>Tu web, <span className="accent">en un solo lugar</span></h1>
          <p className="lead">Visitas, clics a WhatsApp, tu código QR, el estado de tu proyecto y tus ajustes. Entra con el código que te entregamos al contratar.</p>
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
