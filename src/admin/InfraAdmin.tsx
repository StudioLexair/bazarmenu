// Consola unificada de bases de datos, almacenamiento, requests y límites reales de Supabase y Cloudflare.
// Consulta en vivo la Edge Function autenticada `admin-infra-metrics` (solo accesible para rol ADMIN).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { getSupabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../lib/supabase';

type InfraSubTab = 'todo' | 'supabase' | 'cloudflare' | 'limites';
type PgSchemaFilter = 'todos' | 'public' | 'auth' | 'storage';

export interface PgTableStat {
  schema: string;
  name: string;
  totalBytes: number;
  dataBytes: number;
  indexBytes: number;
  rows: number;
}

export interface D1DbStat {
  uuid: string;
  name: string;
  version: string;
  region: string;
  numTables: number;
  fileSizeBytes: number;
  createdAt: string;
  stats24h: { readQueries: number; writeQueries: number; rowsRead: number; rowsWritten: number };
  stats30d: { readQueries: number; writeQueries: number; rowsRead: number; rowsWritten: number };
}

export interface InfraSummary {
  generatedAt: string;
  supabase: {
    ok: boolean;
    error: string | null;
    plan: string;
    project: { ref: string; name: string; region: string; status: string; postgresVersion: string };
    database: {
      usedBytes: number;
      limitBytes: number;
      connections: number;
      cacheHitPct: number;
      tables: PgTableStat[];
    };
    storage: {
      usedBytes: number;
      limitBytes: number;
      objectsCount: number;
      buckets: Array<{ id: string; name: string; public: boolean; objects: number; bytes: number }>;
    };
    auth: { users: number; activeSessions: number; mauLimit: number };
    requests: {
      totalWindow: number | null;
      last24h: { rest: number; auth: number; realtime: number; storage: number };
      last24hTotal: number;
    };
    functions: Array<{ slug: string; status: string; version: number; updatedAt: number }>;
    limits: {
      plan: string;
      databaseMb: number;
      storageGb: number;
      egressGb: number;
      cachedEgressGb: number;
      authMau: number;
      edgeFunctionInvocationsMonth: number;
      realtimeConcurrent: number;
      inactivityPauseDays: number;
    };
  };
  stockdeskDb?: InfraSummary['supabase'] | null;
  cloudflare: {
    ok: boolean;
    error: string | null;
    account: { id: string; name: string; plan: string };
    d1: {
      databases: D1DbStat[];
      count: number;
      limitCount: number;
      totalBytes: number;
      accountLimitBytes: number;
      perDbLimitBytes: number;
      rowsRead24h: number;
      rowsReadDailyLimit: number;
      rowsWritten24h: number;
      rowsWrittenDailyLimit: number;
      queries30d: number;
    };
    pages: {
      projectName: string;
      subdomain: string;
      domains: Array<{ name: string; status: string; ssl: string; ca: string }>;
      buildsThisMonth: number;
      buildsMonthlyLimit: number;
      functionsRequests24h: number;
      functionsErrors24h: number;
      functionsDailyLimit: number;
      recentDeployments: Array<{
        shortId: string;
        url: string;
        createdOn: string;
        status: string;
        branch: string;
        commitHash: string;
        commitMessage: string;
      }>;
    };
    limits: {
      plan: string;
      pagesBandwidth: string;
      pagesStaticRequests: string;
      pagesBuildsMonth: number;
      pagesFilesLimit: number;
      pagesMaxFileMb: number;
      pagesFunctionsReqDay: number;
      d1DatabasesLimit: number;
      d1StorageTotalGb: number;
      d1MaxDbMb: number;
      d1RowsReadDay: number;
      d1RowsWrittenDay: number;
    };
  };
}

type DetailPayload =
  | {
      kind: 'pg';
      schema_name: string;
      table_name: string;
      total_bytes: number;
      data_bytes: number;
      index_bytes: number;
      exact_rows: number;
      columns: Array<{ column_name: string; data_type: string; is_nullable: string }>;
      indexes: Array<{ indexname: string; indexdef: string }>;
      policies: Array<{ policyname: string; cmd: string }>;
    }
  | {
      kind: 'd1';
      uuid: string;
      name: string;
      version: string;
      num_tables: number;
      file_size: number;
      region: string;
      created_at: string | null;
      tables: Array<{ name: string; rows: number; expired: number | null }>;
      objects: Array<{ name: string; type: string; sql: string | null }>;
    };

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v >= 100 || i === 0 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`;
}

function formatNum(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('es-ES').format(Math.round(n));
}

function pct(used: number, limit: number): number {
  if (!limit || limit <= 0) return 0;
  return Math.min(100, Math.max(0, (used / limit) * 100));
}

function Meter({ used, limit, label, rightText }: { used: number; limit: number; label: string; rightText: string }) {
  const ratio = pct(used, limit);
  const tone = ratio >= 85 ? 'is-danger' : ratio >= 60 ? 'is-warn' : '';
  return (
    <div className="adm-meter">
      <div className="adm-meter__head">
        <span>{label}</span>
        <strong>{rightText}</strong>
      </div>
      <div className="adm-meter__track" role="progressbar" aria-valuenow={Math.round(ratio)} aria-valuemin={0} aria-valuemax={100}>
        <span className={`adm-meter__fill ${tone}`} style={{ width: `${Math.max(ratio > 0 ? 2 : 0, ratio)}%` }} />
      </div>
    </div>
  );
}

export function InfraAdmin() {
  const sb = getSupabase();
  const [subTab, setSubTab] = useState<InfraSubTab>('todo');
  const [managedDb, setManagedDb] = useState<null | 'studiolexair' | 'stockdesk'>(null);
  const [data, setData] = useState<InfraSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [schemaFilter, setSchemaFilter] = useState<PgSchemaFilter>('public');
  const [tableQuery, setTableQuery] = useState('');
  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const authFetch = useCallback(async <T,>(query = ''): Promise<T> => {
    if (!sb) throw new Error('Cliente Supabase no disponible.');
    const { data: sess } = await sb.auth.getSession();
    const token = sess.session?.access_token;
    if (!token) throw new Error('Sesión expirada. Vuelve a iniciar sesión.');
    const endpoint = `${SUPABASE_URL}/functions/v1/admin-infra-metrics${query}`;
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: SUPABASE_PUBLISHABLE_KEY,
      },
    });
    const body = (await res.json()) as T & { error?: string };
    if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
    return body;
  }, [sb]);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await authFetch<InfraSummary>();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos consultar las métricas de infraestructura.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const openDetail = async (target: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const payload = await authFetch<DetailPayload>(`?detail=${encodeURIComponent(target)}`);
      setDetail(payload);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'No se pudo cargar el detalle.');
    } finally {
      setDetailLoading(false);
    }
  };

  const activeDbSection = useMemo(() => {
    if (!data) return null;
    if (managedDb === 'stockdesk' && data.stockdeskDb) return { db: data.stockdeskDb, prefix: 'sd:', title: 'BD · StockDesk' };
    return { db: data.supabase, prefix: 'pg:', title: 'BD · Studio Lexair' };
  }, [data, managedDb]);

  const pgTablesFiltered = useMemo(() => {
    if (!activeDbSection) return [];
    const q = tableQuery.trim().toLowerCase();
    return activeDbSection.db.database.tables.filter((t) => {
      if (schemaFilter !== 'todos' && t.schema !== schemaFilter) return false;
      if (!q) return true;
      return `${t.schema}.${t.name}`.toLowerCase().includes(q);
    });
  }, [activeDbSection, schemaFilter, tableQuery]);

  const showSb = subTab === 'supabase' || managedDb !== null;
  const showCf = subTab === 'cloudflare';
  const showLimits = subTab === 'todo' || subTab === 'limites';

  const sdUsed = data?.stockdeskDb?.database.usedBytes ?? 0;
  const lexUsed = data?.supabase.database.usedBytes ?? 0;
  const d1Used = data?.cloudflare.d1.totalBytes ?? 0;
  const totalUsedVisual = Math.max(1, lexUsed + sdUsed + d1Used);
  const lexShare = Math.round((lexUsed / totalUsedVisual) * 100);
  const sdShare = Math.round((sdUsed / totalUsedVisual) * 100);
  const d1Share = Math.max(0, 100 - lexShare - sdShare);

  return (
    <div className="adm-infra">
      <section className="adm-card adm-hero-strip">
        <div className="adm-hero-strip__copy">
          <span className="adm-pill-live">Supabase + Cloudflare en vivo</span>
          <h2>Bases de datos, almacenamiento y límites reales</h2>
          <p className="adm-muted">
            Supervisa el tamaño de PostgreSQL, todas las tablas, los 10 shards Cloudflare D1, peticiones y topes reales de cada plan.
          </p>
        </div>
        <div className="adm-hero-strip__actions">
          <div className="seg" role="tablist" aria-label="Vista de plataforma">
            {([
              ['todo', 'Todo'],
              ['supabase', 'Supabase'],
              ['cloudflare', 'Cloudflare D1 / Pages'],
              ['limites', 'Límites reales'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={subTab === id}
                className={subTab === id ? 'seg__btn is-on' : 'seg__btn'}
                onClick={() => setSubTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn--primary btn--small" onClick={() => void loadSummary()} disabled={loading}>
            <Icon name="refresh" size={15} /> {loading ? 'Consultando…' : 'Actualizar datos'}
          </button>
        </div>
      </section>

      {error && (
        <div className="adm-card" role="alert">
          <p className="adm-err">{error}</p>
        </div>
      )}

      {loading && !data && (
        <div className="adm-card">
          <p className="adm-muted">Consultando PostgreSQL, Analytics de Supabase, Cloudflare D1 y Pages en vivo…</p>
        </div>
      )}

      {data && (
        <>
          {/* 4 KPIs globales de plataforma */}
          <div className="adm-kpi-grid">
            <div className="adm-kpi adm-kpi--static">
              <div className="adm-kpi__head">
                <span className="adm-kpi__icon adm-kpi__icon--ok"><Icon name="database" size={19} /></span>
                <span className="adm-kpi__tag">Plan {data.supabase.plan.toUpperCase()}</span>
              </div>
              <strong className="adm-kpi__val">
                {formatBytes(data.supabase.database.usedBytes)} / 500 MB
              </strong>
              <span className="adm-kpi__label">Supabase PostgreSQL</span>
              <span className="adm-kpi__sub">
                {pct(data.supabase.database.usedBytes, data.supabase.database.limitBytes).toFixed(1)} % usado · Caché {data.supabase.database.cacheHitPct}% · {data.supabase.database.connections} conex.
              </span>
            </div>

            <div className="adm-kpi adm-kpi--static">
              <div className="adm-kpi__head">
                <span className="adm-kpi__icon adm-kpi__icon--gold"><Icon name="cloud" size={19} /></span>
                <span className="adm-kpi__tag">{data.cloudflare.d1.count} / {data.cloudflare.d1.limitCount} bases</span>
              </div>
              <strong className="adm-kpi__val">
                {formatBytes(data.cloudflare.d1.totalBytes)} / 5 GB
              </strong>
              <span className="adm-kpi__label">Cloudflare D1 (Shards)</span>
              <span className="adm-kpi__sub">
                {formatNum(data.cloudflare.d1.queries30d)} consultas (30 días) · {formatNum(data.cloudflare.d1.rowsRead24h)} filas/24h
              </span>
            </div>

            <div className="adm-kpi adm-kpi--static">
              <div className="adm-kpi__head">
                <span className="adm-kpi__icon adm-kpi__icon--blue"><Icon name="pulse" size={19} /></span>
                <span className="adm-kpi__tag">API Supabase</span>
              </div>
              <strong className="adm-kpi__val">{formatNum(data.supabase.requests.totalWindow)}</strong>
              <span className="adm-kpi__label">Requests totales registrados</span>
              <span className="adm-kpi__sub">
                Últ. 24h: {formatNum(data.supabase.requests.last24hTotal)} (REST {formatNum(data.supabase.requests.last24h.rest)} · Auth {formatNum(data.supabase.requests.last24h.auth)})
              </span>
            </div>

            <div className="adm-kpi adm-kpi--static">
              <div className="adm-kpi__head">
                <span className="adm-kpi__icon adm-kpi__icon--sky"><Icon name="layers" size={19} /></span>
                <span className="adm-kpi__tag">{data.stockdeskDb ? 'StockDesk POS' : 'Cloudflare Pages'}</span>
              </div>
              <strong className="adm-kpi__val">
                {data.stockdeskDb
                  ? `${formatBytes(data.stockdeskDb.database.usedBytes)} / 500 MB`
                  : `${data.cloudflare.pages.buildsThisMonth} / ${data.cloudflare.pages.buildsMonthlyLimit}`}
              </strong>
              <span className="adm-kpi__label">{data.stockdeskDb ? 'BD · StockDesk' : 'Despliegues del mes'}</span>
              <span className="adm-kpi__sub">
                {data.stockdeskDb
                  ? `${data.stockdeskDb.auth.users} usuarios · Caché ${data.stockdeskDb.database.cacheHitPct}%`
                  : `Tráfico estático ilimitado · ${data.cloudflare.pages.domains[0]?.name ?? data.cloudflare.pages.subdomain}`}
              </span>
            </div>
          </div>

          {/* Gráficas visuales Kardex + Pastel + Selector limpio de BD a administrar */}
          {subTab === 'todo' && (
            <>
              <div className="adm-overview-grid">
                <section className="adm-card">
                  <div className="adm-section-head">
                    <div>
                      <h3>Consumo visual por base (Kardex)</h3>
                      <p className="adm-small adm-muted">Comparativa rápida del espacio usado frente al tope disponible.</p>
                    </div>
                  </div>
                  <svg viewBox="0 0 380 120" className="adm-svg-chart" role="img" aria-label="Gráfica Kardex de bases de datos">
                    {[
                      { label: 'BD Studio Lexair', used: lexUsed, limit: data.supabase.database.limitBytes, color: '#e65a2b' },
                      { label: 'BD StockDesk POS', used: sdUsed, limit: data.stockdeskDb?.database.limitBytes || 524288000, color: '#f59e0b' },
                      { label: 'Red D1 (10 bases)', used: d1Used, limit: data.cloudflare.d1.accountLimitBytes, color: '#38bdf8' },
                    ].map((row, idx) => {
                      const ratio = Math.max(0.03, Math.min(1, row.used / Math.max(1, row.limit)));
                      const y = 14 + idx * 36;
                      return (
                        <g key={row.label}>
                          <text x="2" y={y + 13} className="adm-svg-label">{row.label}</text>
                          <rect x="132" y={y + 2} width="180" height="14" rx="7" className="adm-svg-track" />
                          <rect x="132" y={y + 2} width={Math.round(ratio * 180)} height="14" rx="7" style={{ fill: row.color }} />
                          <text x="320" y={y + 13} className="adm-svg-val">{formatBytes(row.used)}</text>
                        </g>
                      );
                    })}
                  </svg>
                </section>

                <section className="adm-card">
                  <div className="adm-section-head">
                    <div>
                      <h3>Distribución de datos (Pastel)</h3>
                      <p className="adm-small adm-muted">Proporción del almacenamiento total entre plataformas.</p>
                    </div>
                  </div>
                  <div className="adm-pie-row">
                    <svg viewBox="0 0 100 100" className="adm-pie-svg" role="img" aria-label="Gráfica circular de almacenamiento">
                      <circle r="32" cx="50" cy="50" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="18" />
                      <circle
                        r="32"
                        cx="50"
                        cy="50"
                        fill="none"
                        stroke="#e65a2b"
                        strokeWidth="18"
                        strokeDasharray={`${(lexShare / 100) * 201} 201`}
                        transform="rotate(-90 50 50)"
                      />
                      {sdShare > 0 && (
                        <circle
                          r="32"
                          cx="50"
                          cy="50"
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth="18"
                          strokeDasharray={`${(sdShare / 100) * 201} 201`}
                          strokeDashoffset={-((lexShare / 100) * 201)}
                          transform="rotate(-90 50 50)"
                        />
                      )}
                      {d1Share > 0 && (
                        <circle
                          r="32"
                          cx="50"
                          cy="50"
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth="18"
                          strokeDasharray={`${(d1Share / 100) * 201} 201`}
                          strokeDashoffset={-(((lexShare + sdShare) / 100) * 201)}
                          transform="rotate(-90 50 50)"
                        />
                      )}
                    </svg>
                    <ul className="adm-pie-legend">
                      <li><span className="adm-dot" style={{ background: '#e65a2b' }} /> Studio Lexair <strong>{lexShare}%</strong></li>
                      <li><span className="adm-dot" style={{ background: '#f59e0b' }} /> StockDesk POS <strong>{sdShare}%</strong></li>
                      <li><span className="adm-dot" style={{ background: '#38bdf8' }} /> Cloudflare D1 <strong>{d1Share}%</strong></li>
                    </ul>
                  </div>
                </section>
              </div>

              <div className="adm-platform-cards">
                <article className={`adm-card adm-platform-card${managedDb === 'studiolexair' ? ' is-selected' : ''}`}>
                  <div className="adm-platform-card__head">
                    <span className="adm-platform-icon adm-platform-icon--lex"><Icon name="database" size={22} /></span>
                    <div>
                      <span className="adm-pill-live">Principal · Activa</span>
                      <h3>BD · Studio Lexair</h3>
                    </div>
                  </div>
                  <p className="adm-small adm-muted">
                    {formatBytes(lexUsed)} usados · {data.supabase.database.tables.length} colecciones de la web, contratos y clientes.
                  </p>
                  <div className="adm-actions">
                    <button
                      type="button"
                      className="btn btn--primary btn--small"
                      onClick={() => setManagedDb(managedDb === 'studiolexair' ? null : 'studiolexair')}
                    >
                      <Icon name="sliders" size={14} /> {managedDb === 'studiolexair' ? 'Ocultar detalle' : 'Administrar'}
                    </button>
                  </div>
                </article>

                <article className={`adm-card adm-platform-card${managedDb === 'stockdesk' ? ' is-selected' : ''}`}>
                  <div className="adm-platform-card__head">
                    <span className="adm-platform-icon adm-platform-icon--sd"><Icon name="layers" size={22} /></span>
                    <div>
                      <span className="adm-pill-live">Aislada · Activa</span>
                      <h3>BD · StockDesk</h3>
                    </div>
                  </div>
                  <p className="adm-small adm-muted">
                    {data.stockdeskDb
                      ? `${formatBytes(sdUsed)} usados · ${data.stockdeskDb.database.tables.length} colecciones POS, licencias y pedidos.`
                      : 'Base independiente conectada para ventas, inventario y licencias StockDesk.'}
                  </p>
                  <div className="adm-actions">
                    <button
                      type="button"
                      className="btn btn--primary btn--small"
                      disabled={!data.stockdeskDb}
                      onClick={() => setManagedDb(managedDb === 'stockdesk' ? null : 'stockdesk')}
                    >
                      <Icon name="sliders" size={14} /> {managedDb === 'stockdesk' ? 'Ocultar detalle' : 'Administrar'}
                    </button>
                  </div>
                </article>

                <article className="adm-card adm-platform-card">
                  <div className="adm-platform-card__head">
                    <span className="adm-platform-icon adm-platform-icon--tok"><Icon name="cloud" size={22} /></span>
                    <div>
                      <span className="adm-pill-live">Red rápida</span>
                      <h3>Cloudflare D1 / Pages</h3>
                    </div>
                  </div>
                  <p className="adm-small adm-muted">
                    {data.cloudflare.d1.count} nodos rápidos y {data.cloudflare.pages.buildsThisMonth} despliegues web este mes.
                  </p>
                  <div className="adm-actions">
                    <button type="button" className="btn btn--ghost btn--small" onClick={() => setSubTab('cloudflare')}>
                      <Icon name="sliders" size={14} /> Administrar
                    </button>
                  </div>
                </article>
              </div>
            </>
          )}

          {/* Detalle interactivo al pulsar "Ver detalle" sobre cualquier tabla Postgres o shard D1 */}
          {(detailLoading || detailError || detail) && (
            <section className="adm-card adm-infra-detail" aria-live="polite">
              <div className="adm-section-head">
                <div>
                  <span className="adm-pill-live">
                    {detail?.kind === 'd1' ? 'Detalle Cloudflare D1' : 'Detalle tabla PostgreSQL'}
                  </span>
                  <h3>
                    {detailLoading
                      ? 'Cargando inspección detallada…'
                      : detail?.kind === 'd1'
                        ? `${detail.name} (${detail.region})`
                        : detail?.kind === 'pg'
                          ? `${detail.schema_name}.${detail.table_name}`
                          : 'Error al inspeccionar'}
                  </h3>
                </div>
                <button type="button" className="btn btn--ghost btn--small" onClick={() => { setDetail(null); setDetailError(null); }}>
                  Cerrar detalle
                </button>
              </div>

              {detailError && <p className="adm-err">{detailError}</p>}

              {!detailLoading && detail?.kind === 'd1' && (
                <>
                  <div className="adm-mini-stats">
                    <div className="adm-mini-stat"><span className="adm-small adm-muted">UUID</span><strong className="adm-small">{detail.uuid}</strong></div>
                    <div className="adm-mini-stat"><span className="adm-small adm-muted">Espacio usado</span><strong>{formatBytes(detail.file_size)} / 500 MB</strong></div>
                    <div className="adm-mini-stat"><span className="adm-small adm-muted">Tablas SQLite</span><strong>{detail.num_tables}</strong></div>
                    <div className="adm-mini-stat"><span className="adm-small adm-muted">Región</span><strong>{detail.region}</strong></div>
                  </div>
                  {detail.tables.length === 0 ? (
                    <p className="adm-muted">Este shard D1 todavía no tiene tablas de usuario creadas.</p>
                  ) : (
                    <div className="adm-table-wrap">
                      <table className="adm-table">
                        <thead><tr><th>Tabla</th><th>Filas actuales</th><th>Vencidas (por purgar)</th></tr></thead>
                        <tbody>
                          {detail.tables.map((t) => (
                            <tr key={t.name}>
                              <td><code>{t.name}</code></td>
                              <td><strong>{formatNum(t.rows)}</strong></td>
                              <td>{t.expired === null ? '—' : formatNum(t.expired)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {detail.objects.length > 0 && (
                    <details className="clients__vault">
                      <summary>Esquema e índices ({detail.objects.length})</summary>
                      <ul className="adm-schema-list">
                        {detail.objects.map((o) => (
                          <li key={`${o.type}-${o.name}`}>
                            <strong>[{o.type}] {o.name}</strong>
                            {o.sql && <pre className="adm-sql-pre">{o.sql}</pre>}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </>
              )}

              {!detailLoading && detail?.kind === 'pg' && (
                <>
                  <div className="adm-mini-stats">
                    <div className="adm-mini-stat"><span className="adm-small adm-muted">Filas exactas</span><strong>{formatNum(detail.exact_rows)}</strong></div>
                    <div className="adm-mini-stat"><span className="adm-small adm-muted">Tamaño total</span><strong>{formatBytes(detail.total_bytes)}</strong></div>
                    <div className="adm-mini-stat"><span className="adm-small adm-muted">Solo datos</span><strong>{formatBytes(detail.data_bytes)}</strong></div>
                    <div className="adm-mini-stat"><span className="adm-small adm-muted">Índices</span><strong>{formatBytes(detail.index_bytes)}</strong></div>
                    <div className="adm-mini-stat"><span className="adm-small adm-muted">Políticas RLS</span><strong>{detail.policies.length}</strong></div>
                  </div>
                  <div className="adm-overview-grid">
                    <div className="adm-table-wrap">
                      <table className="adm-table">
                        <thead><tr><th>Columna</th><th>Tipo</th><th>Nulable</th></tr></thead>
                        <tbody>
                          {detail.columns.map((c) => (
                            <tr key={c.column_name}>
                              <td><code>{c.column_name}</code></td>
                              <td className="adm-small">{c.data_type}</td>
                              <td className="adm-small">{c.is_nullable}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div>
                      <h4>Políticas RLS e Índices</h4>
                      <ul className="adm-schema-list">
                        {detail.policies.map((p) => (
                          <li key={p.policyname}>
                            <span className="adm-kpi__tag">{p.cmd}</span> <strong>{p.policyname}</strong>
                          </li>
                        ))}
                        {detail.indexes.map((ix) => (
                          <li key={ix.indexname}>
                            <code>{ix.indexname}</code>
                            <div className="adm-small adm-muted">{ix.indexdef}</div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </>
              )}
            </section>
          )}

          {/* SECCIÓN CLOUDFLARE D1 */}
          {showCf && (
            <section className="adm-card">
              <div className="adm-section-head">
                <div>
                  <h2>Todas las bases Cloudflare D1 ({data.cloudflare.d1.count})</h2>
                  <p className="adm-small adm-muted">
                    Cada shard almacena catálogos efímeros de 24 h. Haz clic en «Ver detalle» para consultar tablas y filas reales dentro del shard.
                  </p>
                </div>
                <span className="adm-pill-live">
                  {formatBytes(data.cloudflare.d1.totalBytes)} / 5 GB totales
                </span>
              </div>

              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Base de datos</th>
                      <th>Región</th>
                      <th>Tablas</th>
                      <th>Almacenamiento (límite 500 MB)</th>
                      <th>Lecturas (30d / 24h)</th>
                      <th>Escrituras (30d / 24h)</th>
                      <th>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.cloudflare.d1.databases.map((db) => (
                      <tr key={db.uuid}>
                        <td>
                          <strong>{db.name}</strong>
                          <div className="adm-small adm-muted">{db.uuid.slice(0, 8)}…</div>
                        </td>
                        <td className="adm-small">{db.region}</td>
                        <td><strong>{db.numTables}</strong></td>
                        <td>
                          <strong>{formatBytes(db.fileSizeBytes)}</strong>
                          <span className="adm-small adm-muted"> ({pct(db.fileSizeBytes, data.cloudflare.d1.perDbLimitBytes).toFixed(3)} %)</span>
                          <div className="adm-bar-mini"><span style={{ width: `${Math.max(2, pct(db.fileSizeBytes, data.cloudflare.d1.perDbLimitBytes))}%` }} /></div>
                        </td>
                        <td className="adm-small">
                          <strong>{formatNum(db.stats30d.readQueries)}</strong> cons. ({formatNum(db.stats30d.rowsRead)} filas)
                          <div className="adm-muted">24h: {formatNum(db.stats24h.readQueries)} ({formatNum(db.stats24h.rowsRead)} filas)</div>
                        </td>
                        <td className="adm-small">
                          <strong>{formatNum(db.stats30d.writeQueries)}</strong> cons. ({formatNum(db.stats30d.rowsWritten)} filas)
                          <div className="adm-muted">24h: {formatNum(db.stats24h.writeQueries)} ({formatNum(db.stats24h.rowsWritten)} filas)</div>
                        </td>
                        <td>
                          <button type="button" className="btn btn--ghost btn--small" onClick={() => void openDetail(`d1:${db.uuid}`)}>
                            Ver detalle
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="adm-overview-grid">
                <div>
                  <h3>Dominios y SSL en Cloudflare Pages</h3>
                  <ul className="adm-schema-list">
                    {data.cloudflare.pages.domains.map((dom) => (
                      <li key={dom.name}>
                        <strong>{dom.name}</strong> · <span className="adm-status-pill adm-status-pill--cerrado">{dom.status}</span>
                        <span className="adm-small adm-muted"> SSL {dom.ssl} ({dom.ca})</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3>Últimos despliegues ({data.cloudflare.pages.buildsThisMonth} este mes)</h3>
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead><tr><th>Deploy</th><th>Commit</th><th>Estado</th></tr></thead>
                      <tbody>
                        {data.cloudflare.pages.recentDeployments.slice(0, 5).map((dep) => (
                          <tr key={dep.shortId}>
                            <td className="adm-small">
                              <strong>{dep.shortId}</strong>
                              <div className="adm-muted">{new Date(dep.createdOn).toLocaleDateString('es-ES')}</div>
                            </td>
                            <td className="adm-small">
                              <code>{dep.commitHash || 'ad-hoc'}</code> {dep.commitMessage.slice(0, 42)}
                            </td>
                            <td>
                              <span className={`adm-status-pill ${dep.status === 'success' ? 'adm-status-pill--cerrado' : 'adm-status-pill--contactado'}`}>
                                {dep.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* SECCIÓN SUPABASE POSTGRES + STORAGE + FUNCTIONS */}
          {showSb && activeDbSection && (
            <section className="adm-card">
              <div className="adm-section-head">
                <div>
                  <h2>{activeDbSection.title} ({activeDbSection.db.project.name} · v{activeDbSection.db.project.postgresVersion})</h2>
                  <p className="adm-small adm-muted">
                    Región {activeDbSection.db.project.region} · Estado {activeDbSection.db.project.status} · Tamaño total BD: {formatBytes(activeDbSection.db.database.usedBytes)}
                  </p>
                </div>
                <div className="btn-row">
                  <span className="adm-pill-live">
                    {activeDbSection.db.database.tables.length} colecciones
                  </span>
                  {managedDb && (
                    <button type="button" className="btn btn--ghost btn--small" onClick={() => setManagedDb(null)}>
                      Cerrar vista
                    </button>
                  )}
                </div>
              </div>

              <div className="adm-overview-grid">
                <div>
                  <h3>Buckets de Storage ({formatBytes(activeDbSection.db.storage.usedBytes)} / 1 GB)</h3>
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead><tr><th>Bucket</th><th>Acceso</th><th>Objetos</th><th>Espacio</th></tr></thead>
                      <tbody>
                        {activeDbSection.db.storage.buckets.map((b) => (
                          <tr key={b.id}>
                            <td><strong>{b.name}</strong></td>
                            <td className="adm-small">{b.public ? 'Público' : 'Privado'}</td>
                            <td>{formatNum(b.objects)}</td>
                            <td>{formatBytes(b.bytes)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h3>Funciones y Auth ({activeDbSection.db.auth.users} usuarios · {activeDbSection.db.auth.activeSessions} sesiones)</h3>
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead><tr><th>Función</th><th>Versión</th><th>Estado</th></tr></thead>
                      <tbody>
                        {activeDbSection.db.functions.map((f) => (
                          <tr key={f.slug}>
                            <td><code>{f.slug}</code></td>
                            <td>v{f.version}</td>
                            <td><span className="adm-status-pill adm-status-pill--cerrado">{f.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="adm-toolbar">
                <label className="adm-search">
                  <span className="sr-only">Buscar tabla PostgreSQL</span>
                  <input
                    type="search"
                    value={tableQuery}
                    placeholder="Buscar colección por nombre..."
                    onChange={(e) => setTableQuery(e.target.value)}
                  />
                </label>
                <div className="seg" role="group" aria-label="Filtrar por esquema">
                  {([
                    ['public', 'public'],
                    ['auth', 'auth'],
                    ['storage', 'storage'],
                    ['todos', 'Todos'],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={schemaFilter === id ? 'seg__btn is-on' : 'seg__btn'}
                      onClick={() => setSchemaFilter(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Esquema · Colección</th>
                      <th>Registros</th>
                      <th>Datos</th>
                      <th>Índices</th>
                      <th>Espacio total</th>
                      <th>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pgTablesFiltered.map((t) => (
                      <tr key={`${t.schema}.${t.name}`}>
                        <td>
                          <span className="adm-small adm-muted">{t.schema}.</span>
                          <strong>{t.name}</strong>
                        </td>
                        <td>{formatNum(t.rows)}</td>
                        <td className="adm-small">{formatBytes(t.dataBytes)}</td>
                        <td className="adm-small">{formatBytes(t.indexBytes)}</td>
                        <td>
                          <strong>{formatBytes(t.totalBytes)}</strong>
                          <div className="adm-bar-mini"><span style={{ width: `${Math.max(2, pct(t.totalBytes, activeDbSection.db.database.usedBytes))}%` }} /></div>
                        </td>
                        <td>
                          <button type="button" className="btn btn--ghost btn--small" onClick={() => void openDetail(`${activeDbSection.prefix}${t.schema}.${t.name}`)}>
                            Ver detalle
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* SECCIÓN LÍMITES REALES SUPABASE VS CLOUDFLARE */}
          {showLimits && (
            <div className="adm-overview-grid">
              <section className="adm-card">
                <div className="adm-section-head">
                  <div>
                    <h2>Límites reales de Supabase</h2>
                    <p className="adm-small adm-muted">Plan activo: {data.supabase.limits.plan}</p>
                  </div>
                  <span className="adm-kpi__tag">{data.supabase.project.ref}</span>
                </div>

                <Meter
                  used={data.supabase.database.usedBytes}
                  limit={data.supabase.database.limitBytes}
                  label="Base de datos PostgreSQL"
                  rightText={`${formatBytes(data.supabase.database.usedBytes)} / ${data.supabase.limits.databaseMb} MB`}
                />
                <Meter
                  used={data.supabase.storage.usedBytes}
                  limit={data.supabase.storage.limitBytes}
                  label="File Storage (archivos)"
                  rightText={`${formatBytes(data.supabase.storage.usedBytes)} / ${data.supabase.limits.storageGb} GB`}
                />
                <Meter
                  used={data.supabase.auth.users}
                  limit={data.supabase.limits.authMau}
                  label="Auth (usuarios activos mensuales)"
                  rightText={`${formatNum(data.supabase.auth.users)} / ${formatNum(data.supabase.limits.authMau)} MAU`}
                />

                <dl className="adm-limit-list">
                  <div><dt>Requests API registrados</dt><dd>{formatNum(data.supabase.requests.totalWindow)} (ilimitados en Free; sujetos a egress)</dd></div>
                  <div><dt>Egress mensual incluido</dt><dd>{data.supabase.limits.egressGb} GB + {data.supabase.limits.cachedEgressGb} GB caché</dd></div>
                  <div><dt>Edge Functions</dt><dd>{formatNum(data.supabase.limits.edgeFunctionInvocationsMonth)} invocaciones/mes ({data.supabase.functions.length} activas)</dd></div>
                  <div><dt>Realtime simultáneo</dt><dd>Hasta {data.supabase.limits.realtimeConcurrent} conexiones concurrentes</dd></div>
                  <div><dt>Pausa por inactividad</dt><dd>Tras {data.supabase.limits.inactivityPauseDays} días sin tráfico en Plan Free</dd></div>
                </dl>
              </section>

              <section className="adm-card">
                <div className="adm-section-head">
                  <div>
                    <h2>Límites reales de Cloudflare</h2>
                    <p className="adm-small adm-muted">Plan activo: {data.cloudflare.limits.plan}</p>
                  </div>
                  <span className="adm-kpi__tag">{data.cloudflare.pages.projectName}</span>
                </div>

                <Meter
                  used={data.cloudflare.d1.totalBytes}
                  limit={data.cloudflare.d1.accountLimitBytes}
                  label="Almacenamiento total D1 (10 bases)"
                  rightText={`${formatBytes(data.cloudflare.d1.totalBytes)} / ${data.cloudflare.limits.d1StorageTotalGb} GB (${data.cloudflare.limits.d1MaxDbMb} MB/DB)`}
                />
                <Meter
                  used={data.cloudflare.d1.rowsRead24h}
                  limit={data.cloudflare.d1.rowsReadDailyLimit}
                  label="Filas leídas en D1 (últ. 24 h)"
                  rightText={`${formatNum(data.cloudflare.d1.rowsRead24h)} / ${formatNum(data.cloudflare.limits.d1RowsReadDay)} / día`}
                />
                <Meter
                  used={data.cloudflare.d1.rowsWritten24h}
                  limit={data.cloudflare.d1.rowsWrittenDailyLimit}
                  label="Filas escritas en D1 (últ. 24 h)"
                  rightText={`${formatNum(data.cloudflare.d1.rowsWritten24h)} / ${formatNum(data.cloudflare.limits.d1RowsWrittenDay)} / día`}
                />
                <Meter
                  used={data.cloudflare.pages.buildsThisMonth}
                  limit={data.cloudflare.limits.pagesBuildsMonth}
                  label="Builds de Cloudflare Pages este mes"
                  rightText={`${data.cloudflare.pages.buildsThisMonth} / ${data.cloudflare.limits.pagesBuildsMonth} / mes`}
                />

                <dl className="adm-limit-list">
                  <div><dt>Ancho de banda y requests estáticos</dt><dd>{data.cloudflare.limits.pagesBandwidth} · {data.cloudflare.limits.pagesStaticRequests}</dd></div>
                  <div><dt>Bases D1 permitidas en Free</dt><dd>{data.cloudflare.d1.count} / {data.cloudflare.limits.d1DatabasesLimit} utilizadas</dd></div>
                  <div><dt>Pages Functions (últ. 24 h)</dt><dd>{formatNum(data.cloudflare.pages.functionsRequests24h)} / {formatNum(data.cloudflare.limits.pagesFunctionsReqDay)} req/día</dd></div>
                  <div><dt>Tamaño máximo de archivo estático</dt><dd>{data.cloudflare.limits.pagesMaxFileMb} MiB · máx {formatNum(data.cloudflare.limits.pagesFilesLimit)} archivos/sitio</dd></div>
                </dl>
              </section>
            </div>
          )}

          <p className="adm-small adm-muted">
            Última lectura: {new Date(data.generatedAt).toLocaleString('es-ES')}. Todas las credenciales permanecen aisladas en Edge Function Secrets.
          </p>
        </>
      )}
    </div>
  );
}
