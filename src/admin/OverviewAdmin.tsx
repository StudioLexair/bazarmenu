// Resumen ejecutivo del panel /admin: métricas en tiempo real, últimos prospectos,
// escala activa de rangos y accesos rápidos hacia cada sección.
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { CupMoneyIcon, RankEmblem } from '../components/RankBadge';
import { formatCup } from '../data/repo';
import { useAmbassadorTiers } from '../data/settings';
import { tiersCupRange } from '../lib/ambassadors';
import { getSupabase } from '../lib/supabase';

export type AdminTab =
  | 'resumen'
  | 'publicar'
  | 'proyectos'
  | 'anuncios'
  | 'planes'
  | 'prospectos'
  | 'clientes'
  | 'embajadores'
  | 'contratos'
  | 'infra'
  | 'estado';

interface RecentLead {
  id: string;
  created_at: string;
  name: string | null;
  source: string;
  status: string;
  plan_code: string | null;
  ambassador_code: string | null;
}

export interface AdminCounts {
  projectsActive: number;
  projectsTotal: number;
  projectsFeatured: number;
  plansActive: number;
  leadsTotal: number;
  leadsNew: number;
  quotesTotal: number;
  ambassadorsActive: number;
  ambassadorsTotal: number;
  referralsPaid: number;
  pendingTransferCup: number;
  pendingTransferCount: number;
  contractsTotal: number;
  contractsSigned: number;
  linksTotal: number;
}

interface OverviewProps {
  counts: AdminCounts;
  loading: boolean;
  onNavigate: (tab: AdminTab, subOption?: string) => void;
  onRefresh: () => void;
}

export function OverviewAdmin({ counts, loading, onNavigate, onRefresh }: OverviewProps) {
  const sb = getSupabase();
  const tiers = useAmbassadorTiers();
  const rangeCup = tiersCupRange(tiers);
  const [recentLeads, setRecentLeads] = useState<RecentLead[]>([]);

  const loadRecent = useCallback(async () => {
    if (!sb) return;
    const { data } = await sb
      .from('web_leads')
      .select('id, created_at, name, source, status, plan_code, ambassador_code')
      .order('created_at', { ascending: false })
      .limit(6);
    if (data) setRecentLeads(data as RecentLead[]);
  }, [sb]);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent]);

  return (
    <div className="adm-overview">
      <section className="adm-card adm-hero-strip">
        <div className="adm-hero-strip__copy">
          <span className="adm-pill-live">Operación en vivo</span>
          <h1>Centro de control StudioLexair</h1>
          <p className="adm-muted">
            Supervisa prospectos, catálogo, contratos y pagos de embajadores en un solo lugar.
          </p>
        </div>
        <div className="adm-hero-strip__actions">
          <button type="button" className="btn btn--primary btn--small" onClick={() => onNavigate('publicar')}>
            <Icon name="plus" size={16} /> Publicar proyecto
          </button>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('embajadores', 'rangos')}>
            <Icon name="star" size={16} /> Ajustar rangos ({formatCup(rangeCup.max)})
          </button>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('contratos')}>
            <Icon name="doc" size={16} /> Nuevo contrato
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => {
              onRefresh();
              void loadRecent();
            }}
            disabled={loading}
          >
            <Icon name="refresh" size={16} /> {loading ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
      </section>

      <div className="adm-kpi-grid" aria-label="Indicadores principales">
        <button type="button" className="adm-kpi" onClick={() => onNavigate('prospectos')}>
          <div className="adm-kpi__head">
            <span className="adm-kpi__icon adm-kpi__icon--blue"><Icon name="users" size={19} /></span>
            <span className={`adm-kpi__tag${counts.leadsNew > 0 ? ' is-alert' : ''}`}>
              {counts.leadsNew > 0 ? `${counts.leadsNew} nuevos` : 'Al día'}
            </span>
          </div>
          <strong className="adm-kpi__val">{counts.leadsTotal}</strong>
          <span className="adm-kpi__label">Prospectos totales</span>
          <span className="adm-kpi__sub">{counts.quotesTotal} cotizaciones con folio</span>
        </button>

        <button type="button" className="adm-kpi" onClick={() => onNavigate('proyectos')}>
          <div className="adm-kpi__head">
            <span className="adm-kpi__icon adm-kpi__icon--sky"><Icon name="grid" size={19} /></span>
            <span className="adm-kpi__tag">{counts.projectsFeatured} destacados</span>
          </div>
          <strong className="adm-kpi__val">{counts.projectsActive} / {counts.projectsTotal}</strong>
          <span className="adm-kpi__label">Proyectos activos</span>
          <span className="adm-kpi__sub">Visibles en portafolio y resumen</span>
        </button>

        <button type="button" className="adm-kpi" onClick={() => onNavigate('embajadores')}>
          <div className="adm-kpi__head">
            <span className="adm-kpi__icon adm-kpi__icon--gold"><CupMoneyIcon size={20} /></span>
            <span className={`adm-kpi__tag${counts.pendingTransferCount > 0 ? ' is-alert' : ''}`}>
              {counts.pendingTransferCount > 0 ? `${counts.pendingTransferCount} por transferir` : 'Sin pendientes'}
            </span>
          </div>
          <strong className="adm-kpi__val">{formatCup(counts.pendingTransferCup)}</strong>
          <span className="adm-kpi__label">Pendiente de transferir</span>
          <span className="adm-kpi__sub">{counts.ambassadorsActive} embajadores activos · {counts.referralsPaid} pagos</span>
        </button>

        <button type="button" className="adm-kpi" onClick={() => onNavigate('contratos')}>
          <div className="adm-kpi__head">
            <span className="adm-kpi__icon adm-kpi__icon--ok"><Icon name="doc" size={19} /></span>
            <span className="adm-kpi__tag">{counts.linksTotal} portales cliente</span>
          </div>
          <strong className="adm-kpi__val">{counts.contractsSigned} / {counts.contractsTotal}</strong>
          <span className="adm-kpi__label">Contratos firmados</span>
          <span className="adm-kpi__sub">{counts.plansActive} planes activos en catálogo</span>
        </button>
      </div>

      <div className="adm-overview-grid">
        <section className="adm-card">
          <div className="adm-section-head">
            <div>
              <h2>Últimos prospectos</h2>
              <p className="adm-small adm-muted">Entradas recientes desde la web y enlaces de embajadores.</p>
            </div>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('prospectos')}>
              Ver todos
            </button>
          </div>
          {recentLeads.length === 0 ? (
            <p className="adm-muted">Todavía no hay prospectos registrados.</p>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr><th>Contacto</th><th>Origen</th><th>Plan</th><th>Estado</th></tr>
                </thead>
                <tbody>
                  {recentLeads.map((l) => (
                    <tr key={l.id}>
                      <td>
                        <strong>{l.name ?? 'Sin nombre'}</strong>
                        <br />
                        <span className="adm-small adm-muted">{new Date(l.created_at).toLocaleDateString('es-ES')}</span>
                      </td>
                      <td className="adm-small">
                        {l.source}
                        {l.ambassador_code && <><br /><strong>{l.ambassador_code}</strong></>}
                      </td>
                      <td className="adm-small">{l.plan_code ?? '-'}</td>
                      <td>
                        <span className={`adm-status-pill adm-status-pill--${l.status}`}>{l.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="adm-card">
          <div className="adm-section-head">
            <div>
              <h2>Escala vigente de embajadores</h2>
              <p className="adm-small adm-muted">Comisiones de {formatCup(rangeCup.min).replace(' CUP', '')} a {formatCup(rangeCup.max)} por cliente.</p>
            </div>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('embajadores', 'rangos')}>
              Editar rangos
            </button>
          </div>
          <ul className="adm-tier-summary">
            {tiers.map((t, i) => {
              const next = tiers[i + 1];
              const span = next ? `${t.minPaid}–${next.minPaid - 1} clientes` : `${t.minPaid}+ clientes`;
              return (
                <li key={t.rank} className="adm-tier-summary__item">
                  <RankEmblem rank={t.rank} size={32} />
                  <div className="adm-tier-summary__meta">
                    <strong>{t.rank}. {t.name}</strong>
                    <span className="adm-small adm-muted">{span}</span>
                  </div>
                  <strong className="adm-tier-summary__cup">{formatCup(t.cup)}</strong>
                </li>
              );
            })}
          </ul>
          <div className="adm-quick-links">
            <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('anuncios')}>
              <Icon name="megaphone" size={15} /> Crear anuncio
            </button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('planes')}>
              <Icon name="cart" size={15} /> Editar planes y tasas
            </button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('clientes')}>
              <Icon name="key" size={15} /> Códigos de clientes
            </button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('infra')}>
              <Icon name="database" size={15} /> Bases y límites
            </button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('estado')}>
              <Icon name="pulse" size={15} /> Diagnóstico PWA y DB
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
