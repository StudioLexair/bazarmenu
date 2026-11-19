// Monitor de estado visual multiplataforma para /admin + historial real de disponibilidad.
import { useCallback, useEffect, useState } from 'react';
import { Icon, type IconName } from './Icon';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../lib/supabase';
import { STOCKDESK_DB_URL, STOCKDESK_PUBLISHABLE_KEY } from '../lib/stockdeskCatalog';
import { indicadores, medirBase, type Indicador, type Nivel } from '../lib/status';
import { loadPublicHealthHistory, type PublicHealthSummary } from '../lib/health';

const ETIQUETA: Record<Nivel, string> = { ok: 'Correcto', aviso: 'Revisar', error: 'Error' };
const COLOR: Record<Nivel, string> = { ok: '#22c55e', aviso: '#f59e0b', error: '#ef4444' };
const ICONO_ID: Record<string, IconName> = {
  db: 'database',
  https: 'shield',
  manifest: 'phone',
  offline: 'zap',
};

export function SiteStatus() {
  const [items, setItems] = useState<Indicador[] | null>(null);
  const [stockdeskMs, setStockdeskMs] = useState<number | null>(null);
  const [stockdeskChecked, setStockdeskChecked] = useState(false);
  const [at, setAt] = useState<Date | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<PublicHealthSummary | null>(null);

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
    const [baseMs, sdMs] = await Promise.all([
      medirBase(`${SUPABASE_URL}/rest/v1/`, SUPABASE_PUBLISHABLE_KEY),
      medirBase(`${STOCKDESK_DB_URL}/rest/v1/`, STOCKDESK_PUBLISHABLE_KEY),
    ]);
    setItems(indicadores({ https, manifest, swRegistrado, cacheListas, baseMs }));
    setStockdeskMs(sdMs);
    setStockdeskChecked(true);
    setAt(new Date());
    setBusy(false);
  }, []);

  useEffect(() => {
    void comprobar();
    void loadPublicHealthHistory(30).then(setHistory);
  }, [comprobar]);

  const okCount = (items?.filter((i) => i.nivel === 'ok').length ?? 0) + (stockdeskMs !== null ? 1 : 0);
  const totalCount = (items?.length ?? 4) + 1;
  const pctHealth = items ? Math.round((okCount / Math.max(1, totalCount)) * 100) : 100;
  const dashOffset = 188.5 - (188.5 * pctHealth) / 100;

  return (
    <section className="adm-card adm-status-hub" aria-labelledby="estado-admin-title">
      <div className="adm-section-head">
        <div>
          <span className="adm-pill-live">Diagnóstico en tiempo real</span>
          <h2 id="estado-admin-title">Estado del sitio</h2>
          <p className="muted small">
            {history && history.checks.length > 0
              ? `Medido ahora desde tu navegador junto con los últimos ${history.checks.length} chequeos automáticos.`
              : 'Medido ahora desde tu navegador. No es un historial de disponibilidad.'}
          </p>
        </div>
        <div className="adm-status-donut-wrap">
          <svg viewBox="0 0 72 72" className="adm-donut-svg" aria-hidden="true">
            <circle cx="36" cy="36" r="30" className="adm-donut-track" />
            <circle cx="36" cy="36" r="30" className="adm-donut-fill" style={{ strokeDashoffset: dashOffset }} />
          </svg>
          <div>
            <strong>{items ? `${pctHealth}%` : '…'}</strong>
            <span className="adm-small adm-muted">Salud</span>
          </div>
        </div>
      </div>

      {/* Tarjetas resumen por plataforma */}
      <div className="adm-kpi-grid" style={{ marginTop: 12, marginBottom: 14 }}>
        <div className="adm-kpi adm-kpi--static">
          <div className="adm-kpi__head">
            <span className="adm-kpi__icon adm-kpi__icon--ok"><Icon name="globe" size={18} /></span>
            <span className="adm-kpi__tag">{window.location.protocol === 'https:' ? 'Segura HTTPS' : 'Local'}</span>
          </div>
          <strong className="adm-kpi__val">Studio Lexair</strong>
          <span className="adm-kpi__label">Web y portales</span>
        </div>

        <div className="adm-kpi adm-kpi--static">
          <div className="adm-kpi__head">
            <span className="adm-kpi__icon adm-kpi__icon--blue"><Icon name="database" size={18} /></span>
            <span className="adm-kpi__tag">{items?.find((x) => x.id === 'db')?.nivel === 'ok' ? 'En línea' : 'Revisar'}</span>
          </div>
          <strong className="adm-kpi__val">{items?.find((x) => x.id === 'db')?.valor || 'Midiendo…'}</strong>
          <span className="adm-kpi__label">BD · Studio Lexair</span>
        </div>

        <div className="adm-kpi adm-kpi--static">
          <div className="adm-kpi__head">
            <span className="adm-kpi__icon adm-kpi__icon--gold"><Icon name="layers" size={18} /></span>
            <span className="adm-kpi__tag">{stockdeskMs !== null ? 'En línea' : stockdeskChecked ? 'Sin respuesta' : 'Midiendo'}</span>
          </div>
          <strong className="adm-kpi__val">{stockdeskMs !== null ? `${stockdeskMs} ms` : stockdeskChecked ? 'Revisar' : '…'}</strong>
          <span className="adm-kpi__label">BD · StockDesk POS</span>
        </div>
      </div>

      {items === null && <p role="status">Comprobando…</p>}
      {items && (
        <ul className="status-list">
          {items.map((i) => (
            <li key={i.id} className="status-list__item">
              <span className="status-list__icon" style={{ color: COLOR[i.nivel] }} aria-hidden="true">
                <Icon name={ICONO_ID[i.id] ?? 'pulse'} size={18} />
              </span>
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
      {history && history.checks.length > 0 && (
        <div className="health-history">
          <div className="health-history__head">
            <strong>Disponibilidad últimos {history.checks.length} días: {history.uptimePct}%</strong>
            <span className="muted small">Latencia media: {history.avgLatencyMs} ms</span>
          </div>
          <div className="health-ticks" role="img" aria-label={`Disponibilidad ${history.uptimePct}% en las últimas ${history.checks.length} revisiones`}>
            {history.checks.map((c) => (
              <span
                key={c.id}
                className={`health-tick ${c.ok ? 'is-ok' : 'is-down'}`}
                title={`${new Date(c.checked_at).toLocaleDateString('es-ES')} · ${c.ok ? 'En línea' : 'Incidencia'} · ${c.avg_latency_ms} ms`}
              />
            ))}
          </div>
        </div>
      )}
      <div className="btn-row">
        <button type="button" className="btn btn--primary btn--small" onClick={() => void comprobar()} disabled={busy}>
          <Icon name="refresh" size={14} /> {busy ? 'Comprobando…' : 'Volver a comprobar'}
        </button>
        {at && <span className="muted small">Última comprobación: {at.toLocaleTimeString('es-ES')}</span>}
      </div>
    </section>
  );
}
