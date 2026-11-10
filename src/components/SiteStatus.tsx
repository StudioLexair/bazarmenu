// Monitor de estado para el panel privado. Mide en el momento, desde este navegador.
import { useCallback, useEffect, useState } from 'react';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../lib/supabase';
import { indicadores, medirBase, type Indicador, type Nivel } from '../lib/status';

const ETIQUETA: Record<Nivel, string> = { ok: 'Correcto', aviso: 'Revisar', error: 'Error' };
const COLOR: Record<Nivel, string> = { ok: '#22c55e', aviso: '#f59e0b', error: '#ef4444' };

export function SiteStatus() {
  const [items, setItems] = useState<Indicador[] | null>(null);
  const [at, setAt] = useState<Date | null>(null);
  const [busy, setBusy] = useState(false);

  const comprobar = useCallback(async () => {
    setBusy(true);
    const https = window.location.protocol === 'https:';
    const manifest = Boolean(document.querySelector('link[rel="manifest"]'));
    let swRegistrado = false;
    let cacheListas = false;
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        swRegistrado = Boolean(reg?.active);
      }
    } catch {
      swRegistrado = false;
    }
    try {
      if ('caches' in window) cacheListas = (await caches.keys()).length > 0;
    } catch {
      cacheListas = false;
    }
    const baseMs = await medirBase(`${SUPABASE_URL}/rest/v1/`, SUPABASE_PUBLISHABLE_KEY);
    setItems(indicadores({ https, manifest, swRegistrado, cacheListas, baseMs }));
    setAt(new Date());
    setBusy(false);
  }, []);

  useEffect(() => {
    void comprobar();
  }, [comprobar]);

  return (
    <section className="adm-card" aria-labelledby="estado-admin-title">
      <h2 id="estado-admin-title">Estado del sitio</h2>
      <p className="muted small">Medido ahora desde tu navegador. No es un historial de disponibilidad.</p>
      {items === null && <p role="status">Comprobando…</p>}
      {items && (
        <ul className="status-list">
          {items.map((i) => (
            <li key={i.id} className="status-list__item">
              <span className="status-list__dot" style={{ background: COLOR[i.nivel] }} aria-hidden="true" />
              <div>
                <strong>{i.label}</strong>
                <p className="muted small">{i.valor}</p>
              </div>
              <span className="status-list__badge">{ETIQUETA[i.nivel]}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="btn-row">
        <button type="button" className="btn btn--ghost btn--small" onClick={() => void comprobar()} disabled={busy}>
          {busy ? 'Comprobando…' : 'Volver a comprobar'}
        </button>
        {at && <span className="muted small">Última comprobación: {at.toLocaleTimeString('es-ES')}</span>}
      </div>
    </section>
  );
}
