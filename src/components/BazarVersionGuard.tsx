import { useEffect, useState } from 'react';
import { checkBazarApiContract } from '../lib/apiContract';
import { clearServiceWorkerCachesAndReload } from '../lib/lazyRetry';

const CHECK_EVERY_MS = 5 * 60 * 1000;

/** Blocks the screen when the server no longer serves this build's API contract and asks for a reload. */
export function BazarVersionGuard() {
  const [mustReload, setMustReload] = useState(false);

  useEffect(() => {
    let active = true;
    const check = async () => {
      if (!active || document.visibilityState === 'hidden') return;
      if ((await checkBazarApiContract()) === 'reload' && active) setMustReload(true);
    };
    void check();
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  if (!mustReload) return null;
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="bazar-version-title" className="bazar-version-guard"
      style={{ position: 'fixed', inset: 0, zIndex: 10000, display: 'grid', placeItems: 'center', background: 'rgba(15,23,42,.72)', padding: 24 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 24, maxWidth: 420, textAlign: 'center' }}>
        <h2 id="bazar-version-title" style={{ marginTop: 0 }}>Hay una nueva versión de Bazar</h2>
        <p>Esta pestaña usa una versión anterior. Recarga para continuar; tu sesión y tus datos se conservan.</p>
        <button type="button" className="btn" onClick={() => { void clearServiceWorkerCachesAndReload(); }}>Recargar ahora</button>
      </div>
    </div>
  );
}
