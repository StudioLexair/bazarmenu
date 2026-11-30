// Resumen ejecutivo del panel /admin: métricas en tiempo real, últimos prospectos,
// escala activa de rangos y accesos rápidos hacia cada sección.
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { CupMoneyIcon, RankEmblem } from '../components/RankBadge';
import { whatsappLink } from '../content';
import { formatCup } from '../data/repo';
import { useAmbassadorTiers } from '../data/settings';
import { tiersCupRange } from '../lib/ambassadors';
import { logAdminAction, type AdminAuditRow } from '../lib/audit';
import { getSupabase } from '../lib/supabase';
import { notifyAdminToast } from './AdminToast';

export type AdminTab =
  | 'resumen'
  | 'publicar'
  | 'proyectos'
  | 'anuncios'
  | 'planes'
  | 'bazar'
  | 'stockdesk'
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
  phone: string | null;
  source: string;
  status: string;
  plan_code: string | null;
  ambassador_code: string | null;
  follow_up_at: string | null;
  follow_up_note: string | null;
}

interface AppReleaseRow {
  id: string;
  app_slug: string;
  app_name: string;
  platform: string;
  version: string;
  status_label: string;
  download_url: string | null;
  sha256: string | null;
  file_size_label: string;
  changelog: string[] | string;
  downloads_count: number;
  interest_count: number;
}

interface ExpiringItem {
  kind: 'cotización' | 'contrato';
  ref: string;
  who: string;
  when: string;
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
  const [followUps, setFollowUps] = useState<RecentLead[]>([]);
  const [releases, setReleases] = useState<AppReleaseRow[]>([]);
  const [editingRelease, setEditingRelease] = useState<AppReleaseRow | null>(null);
  const [auditRows, setAuditRows] = useState<AdminAuditRow[]>([]);
  const [expiring, setExpiring] = useState<ExpiringItem[]>([]);
  const [relMsg, setRelMsg] = useState<string | null>(null);

  const loadRecent = useCallback(async () => {
    if (!sb) return;
    const nowIso = new Date().toISOString();
    const soonIso = new Date(Date.now() + 72 * 3600_000).toISOString();
    const [lds, rels, aud, qts, ctrs] = await Promise.allSettled([
      sb
        .from('web_leads')
        .select('id, created_at, name, phone, source, status, plan_code, ambassador_code, follow_up_at, follow_up_note')
        .order('created_at', { ascending: false })
        .limit(30),
      sb.from('web_app_releases').select('*').order('app_slug', { ascending: true }),
      sb.from('web_admin_audit').select('id, actor_email, section, action, detail, created_at').order('created_at', { ascending: false }).limit(8),
      sb.from('web_quotes').select('folio, client_name, expires_at, converted_contract_id').order('created_at', { ascending: false }).limit(40),
      sb.from('web_contracts').select('contract_number, client_name, status, created_at').order('created_at', { ascending: false }).limit(20),
    ]);

    if (lds.status === 'fulfilled' && !lds.value.error && Array.isArray(lds.value.data)) {
      const list = lds.value.data as RecentLead[];
      setRecentLeads(list.slice(0, 6));
      setFollowUps(
        list.filter(
          (l) => l.status !== 'cerrado' && l.follow_up_at && l.follow_up_at <= nowIso,
        ),
      );
    }
    if (rels.status === 'fulfilled' && !rels.value.error && Array.isArray(rels.value.data)) {
      setReleases(rels.value.data as AppReleaseRow[]);
    }
    if (aud.status === 'fulfilled' && !aud.value.error && Array.isArray(aud.value.data)) {
      setAuditRows(aud.value.data as AdminAuditRow[]);
    }

    const alerts: ExpiringItem[] = [];
    if (qts.status === 'fulfilled' && !qts.value.error && Array.isArray(qts.value.data)) {
      for (const q of qts.value.data as Array<{ folio: string; client_name: string; expires_at: string; converted_contract_id: string | null }>) {
        if (!q.converted_contract_id && q.expires_at && q.expires_at <= soonIso && q.expires_at >= nowIso) {
          alerts.push({ kind: 'cotización', ref: q.folio, who: q.client_name, when: new Date(q.expires_at).toLocaleDateString('es-ES') });
        }
      }
    }
    if (ctrs.status === 'fulfilled' && !ctrs.value.error && Array.isArray(ctrs.value.data)) {
      const oldThreshold = new Date(Date.now() - 3 * 86400_000).toISOString();
      for (const c of ctrs.value.data as Array<{ contract_number: string; client_name: string; status: string; created_at: string }>) {
        if (c.status !== 'firmado' && c.created_at <= oldThreshold) {
          alerts.push({ kind: 'contrato', ref: c.contract_number, who: c.client_name, when: 'Pendiente >3 d' });
        }
      }
    }
    setExpiring(alerts.slice(0, 6));
  }, [sb]);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent]);

  const markFollowUpDone = async (id: string) => {
    if (!sb) return;
    await sb.from('web_leads').update({ follow_up_at: null, status: 'contactado' }).eq('id', id);
    void logAdminAction('prospectos', 'seguimiento_completado', id);
    notifyAdminToast('ok', 'Seguimiento marcado como completado.');
    await loadRecent();
    onRefresh();
  };

  const saveRelease = async () => {
    if (!sb || !editingRelease) return;
    setRelMsg(null);
    const notes = Array.isArray(editingRelease.changelog)
      ? editingRelease.changelog
      : String(editingRelease.changelog || '')
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean);
    const { error } = await sb
      .from('web_app_releases')
      .update({
        version: editingRelease.version.trim(),
        status_label: editingRelease.status_label,
        download_url: editingRelease.download_url?.trim() || null,
        sha256: editingRelease.sha256?.trim() || null,
        file_size_label: editingRelease.file_size_label.trim(),
        changelog: notes,
      })
      .eq('id', editingRelease.id);
    if (error) {
      notifyAdminToast('err', error.message);
      return setRelMsg(error.message);
    }
    void logAdminAction('apps', 'actualizar_release', `${editingRelease.app_slug} v${editingRelease.version.trim()}`);
    const okMsg = `${editingRelease.app_name} actualizado en vivo (JSON feed + landing).`;
    setRelMsg(okMsg);
    notifyAdminToast('ok', okMsg);
    setEditingRelease(null);
    await loadRecent();
  };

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

      {/* Pulso comercial visual + accesos por plataforma */}
      <section className="adm-card adm-overview-funnel">
        <div className="adm-section-head">
          <div>
            <h2>Pulso del ecosistema Studio Lexair</h2>
            <p className="adm-small adm-muted">Embudo comercial y acceso directo a tus plataformas activas.</p>
          </div>
          <span className="adm-pill-live">4 plataformas sincronizadas</span>
        </div>
        <div className="adm-funnel-grid">
          <div className="adm-funnel-bars">
            {[
              { label: 'Prospectos', val: counts.leadsTotal, max: Math.max(1, counts.leadsTotal), color: '#38bdf8' },
              { label: 'Cotizaciones', val: counts.quotesTotal, max: Math.max(1, counts.leadsTotal), color: '#f59e0b' },
              { label: 'Contratos', val: counts.contractsTotal, max: Math.max(1, counts.leadsTotal), color: '#e65a2b' },
              { label: 'Firmados', val: counts.contractsSigned, max: Math.max(1, counts.leadsTotal), color: '#22c55e' },
            ].map((row) => {
              const wPct = Math.min(100, Math.max(6, Math.round((row.val / row.max) * 100)));
              return (
                <div key={row.label} className="adm-funnel-row">
                  <span className="adm-small">{row.label}</span>
                  <div className="adm-funnel-track">
                    <span className="adm-funnel-fill" style={{ width: `${wPct}%`, background: row.color }} />
                  </div>
                  <strong>{row.val}</strong>
                </div>
              );
            })}
          </div>
          <div className="adm-ecosystem-shortcuts">
            <button type="button" className="adm-eco-btn" onClick={() => onNavigate('stockdesk', 'planes')}>
              <Icon name="layers" size={18} />
              <span><strong>StockDesk POS</strong><small>Planes, eventos y licencias</small></span>
            </button>
            <button type="button" className="adm-eco-btn" onClick={() => onNavigate('planes')}>
              <Icon name="cart" size={18} />
              <span><strong>Planes y tasas</strong><small>Ingresos, CUP/USD y tokens</small></span>
            </button>
            <button type="button" className="adm-eco-btn" onClick={() => onNavigate('infra')}>
              <Icon name="database" size={18} />
              <span><strong>Bases y límites</strong><small>Kardex visual de tus DB</small></span>
            </button>
            <button type="button" className="adm-eco-btn" onClick={() => onNavigate('estado')}>
              <Icon name="pulse" size={18} />
              <span><strong>Estado del sitio</strong><small>Diagnóstico multiplataforma</small></span>
            </button>
          </div>
        </div>
      </section>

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
            <button type="button" className="btn btn--primary btn--small" onClick={() => onNavigate('stockdesk', 'planes')}>
              <Icon name="layers" size={15} /> Editar planes de app StockDesk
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

      <div className="adm-overview-grid">
        <section className="adm-card">
          <div className="adm-section-head">
            <div>
              <h2>A quién escribir hoy y vencimientos</h2>
              <p className="adm-small adm-muted">Seguimientos vencidos y cotizaciones/contratos por cerrar.</p>
            </div>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => onNavigate('prospectos')}>
              Abrir prospectos
            </button>
          </div>
          {followUps.length === 0 && expiring.length === 0 ? (
            <p className="adm-muted">Sin seguimientos urgentes ni vencimientos próximos.</p>
          ) : (
            <ul className="adm-tier-summary">
              {followUps.map((f) => (
                <li key={f.id} className="adm-tier-summary__item">
                  <div className="adm-tier-summary__meta">
                    <strong>{f.name ?? 'Contacto sin nombre'}</strong>
                    <span className="adm-small adm-muted">{f.follow_up_note || f.plan_code || f.source}</span>
                  </div>
                  <div className="adm-row-actions">
                    {f.phone && (
                      <a
                        className="btn btn--ghost btn--small"
                        href={whatsappLink(`Hola ${f.name || ''}, te escribimos de Studio Lexair para dar seguimiento a tu proyecto.`.trim())}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        WhatsApp
                      </a>
                    )}
                    <button type="button" className="btn btn--ghost btn--small" onClick={() => void markFollowUpDone(f.id)}>
                      Hecho
                    </button>
                  </div>
                </li>
              ))}
              {expiring.map((ex) => (
                <li key={`${ex.kind}-${ex.ref}`} className="adm-tier-summary__item">
                  <div className="adm-tier-summary__meta">
                    <strong>{ex.kind === 'cotización' ? 'Cotización por vencer' : 'Contrato sin firma'} · {ex.ref}</strong>
                    <span className="adm-small adm-muted">{ex.who} · {ex.when}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--ghost btn--small"
                    onClick={() => onNavigate(ex.kind === 'cotización' ? 'prospectos' : 'contratos')}
                  >
                    Ver
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="adm-card">
          <div className="adm-section-head">
            <div>
              <h2>Apps nativas y feed público</h2>
              <p className="adm-small adm-muted">Descargas de AVS, interés en Lexair Download y versiones en vivo.</p>
            </div>
          </div>
          {relMsg && <p className="adm-ok" role="status">{relMsg}</p>}
          {releases.length === 0 ? (
            <p className="adm-muted">Sin aplicaciones registradas.</p>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr><th>App</th><th>Versión</th><th>Métrica</th><th /></tr>
                </thead>
                <tbody>
                  {releases.map((r) => (
                    <tr key={r.id || r.app_slug}>
                      <td>
                        <strong>{r.app_name}</strong>
                        <br />
                        <span className="adm-small adm-muted">{r.platform} · {r.status_label}</span>
                      </td>
                      <td className="adm-small"><code>v{r.version}</code><br />{r.file_size_label || '-'}</td>
                      <td className="adm-small">
                        <strong>{r.downloads_count}</strong> desc.<br />
                        <span>{r.interest_count} interés</span>
                      </td>
                      <td>
                        <button type="button" className="btn btn--ghost btn--small" onClick={() => setEditingRelease({ ...r })}>
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {editingRelease && (
            <div className="adm-inline-editor" style={{ marginTop: 12 }}>
              <div className="adm-form-grid">
                <label className="field"><span>Versión</span><input value={editingRelease.version} onChange={(e) => setEditingRelease({ ...editingRelease, version: e.target.value })} /></label>
                <label className="field"><span>Estado</span>
                  <select value={editingRelease.status_label} onChange={(e) => setEditingRelease({ ...editingRelease, status_label: e.target.value })}>
                    <option value="disponible">disponible</option>
                    <option value="en_desarrollo">en_desarrollo</option>
                    <option value="pausado">pausado</option>
                  </select>
                </label>
                <label className="field"><span>Tamaño</span><input value={editingRelease.file_size_label} onChange={(e) => setEditingRelease({ ...editingRelease, file_size_label: e.target.value })} /></label>
                <label className="field"><span>URL descarga (https)</span><input value={editingRelease.download_url ?? ''} onChange={(e) => setEditingRelease({ ...editingRelease, download_url: e.target.value || null })} /></label>
              </div>
              <label className="field"><span>SHA-256</span><input value={editingRelease.sha256 ?? ''} onChange={(e) => setEditingRelease({ ...editingRelease, sha256: e.target.value || null })} /></label>
              <label className="field">
                <span>Notas de versión (una por línea)</span>
                <textarea
                  rows={3}
                  value={Array.isArray(editingRelease.changelog) ? editingRelease.changelog.join('\n') : editingRelease.changelog}
                  onChange={(e) => setEditingRelease({ ...editingRelease, changelog: e.target.value })}
                />
              </label>
              <div className="adm-actions">
                <button type="button" className="btn btn--primary btn--small" onClick={() => void saveRelease()}>Guardar versión</button>
                <button type="button" className="btn btn--ghost btn--small" onClick={() => setEditingRelease(null)}>Cancelar</button>
              </div>
            </div>
          )}
        </section>
      </div>

      {auditRows.length > 0 && (
        <section className="adm-card" style={{ marginTop: 16 }}>
          <div className="adm-section-head">
            <div>
              <h2>Auditoría de cambios recientes</h2>
              <p className="adm-small adm-muted">Últimas acciones administrativas en precios, rangos, proyectos, contratos y anuncios.</p>
            </div>
          </div>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr><th>Fecha</th><th>Sección</th><th>Acción</th><th>Detalle</th></tr>
              </thead>
              <tbody>
                {auditRows.map((a) => (
                  <tr key={a.id}>
                    <td className="adm-small">{new Date(a.created_at).toLocaleString('es-ES')}</td>
                    <td className="adm-small"><strong>{a.section}</strong></td>
                    <td className="adm-small">{a.action}</td>
                    <td className="adm-small">{a.detail || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
