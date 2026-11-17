// Pestañas del panel /admin para colaboradores: vínculos (códigos, fase, pagos, pixel),
// tickets de clientes y propuestas personalizadas (/para/:slug). Todo pasa por RLS con is_admin().
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BRAND } from '../content';
import { logAdminAction } from '../lib/audit';
import { PHASE_NAMES, pixelSnippet } from '../lib/collab';
import { exportCsv } from '../lib/exportData';
import { formatReviewDate, type WebReview } from '../lib/reviews';
import { getSupabase } from '../lib/supabase';
import { PanelSkeleton } from '../components/Skeleton';
import { PROJECT_CATEGORIES } from '../data/repo';

type SubTab = 'vinculos' | 'tickets' | 'propuestas' | 'resenas';

export interface ProposalPrefill {
  businessName: string;
  slug: string;
  planCode: string;
  message?: string;
}

const PAYMENTS = [
  { id: 'pendiente', label: 'Pendiente' },
  { id: 'parcial', label: 'Parcial' },
  { id: 'pagado_total', label: 'Pagado en su totalidad' },
] as const;

const PLANS = [
  { id: 'basica', label: 'Plan 1 · Web básica' },
  { id: 'avanzada', label: 'Plan 2 · Web avanzada' },
  { id: 'bots', label: 'Plan 3 · Web con bots' },
  { id: 'sistema', label: 'Plan 4 · Web + sistema' },
  { id: 'custom', label: 'Personalizado' },
] as const;

const REQUEST_STATES = ['pendiente', 'en_proceso', 'completado'] as const;
const REQUEST_LABEL: Record<string, string> = {
  ajuste: 'Ajuste',
  error: 'Error',
  upgrade_plan: 'Mejora de plan',
  mantenimiento: 'Mantenimiento',
  funcion_nueva: 'Función nueva',
};

export function slugifyLocal(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

export function copyText(text: string): Promise<boolean> {
  if (!navigator.clipboard) return Promise.resolve(false);
  return navigator.clipboard.writeText(text).then(() => true, () => false);
}

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (key: string, text: string) => {
    const ok = await copyText(text);
    setCopied(ok ? key : `${key}:fail`);
    window.setTimeout(() => setCopied(null), 2200);
  };
  const label = (key: string, idle: string) => (copied === key ? 'Copiado' : copied === `${key}:fail` ? 'No se pudo copiar' : idle);
  return { copy, label };
}

export function ClientsAdmin({
  initialTab = 'vinculos',
  prefillProposal,
  onPrefillConsumed,
}: {
  initialTab?: SubTab;
  prefillProposal?: ProposalPrefill | null;
  onPrefillConsumed?: () => void;
} = {}) {
  const [tab, setTab] = useState<SubTab>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  return (
    <section className="adm-card" aria-label="Clientes y colaboradores">
      <div className="seg" role="tablist" aria-label="Sección de clientes">
        {([
          ['vinculos', 'Vínculos y códigos'],
          ['tickets', 'Tickets'],
          ['propuestas', 'Propuestas'],
          ['resenas', 'Reseñas'],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'seg__btn is-on' : 'seg__btn'} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'vinculos' && <LinksTab />}
      {tab === 'tickets' && <TicketsTab />}
      {tab === 'propuestas' && <ProposalsTab prefill={prefillProposal} onConsumed={onPrefillConsumed} />}
      {tab === 'resenas' && <ReviewsTab />}
    </section>
  );
}

// ---------- Vínculos ----------

interface LinkRowData {
  id: string;
  invite_code: string;
  business_name: string;
  current_plan_slug: string;
  project_phase: number;
  progress_percent: number;
  payment_status: string;
  amount_paid_cup: number;
  amount_total_cup: number;
  maintenance_active: boolean;
  revisions_used: number;
  revisions_total: number;
  apk_download_url: string | null;
  deliverables_notes: string;
  views_count: number;
  whatsapp_clicks_count: number;
  stockdesk_enabled?: boolean;
  stockdesk_expires_at?: string | null;
  stockdesk_plan?: string;
  stockdesk_max_devices?: number;
  web_projects: { slug: string; title: string; active: boolean } | null;
}

const STOCKDESK_TIERS = [
  { id: 'esencial', label: 'Esencial (1 principal + 1 extra = 2)', max: 2 },
  { id: 'profesional', label: 'Profesional (1 principal + 5 extras = 6)', max: 6 },
  { id: 'negocio', label: 'Negocio (1 principal + 10 extras = 11)', max: 11 },
] as const;

interface ProjectOption {
  id: string;
  slug: string;
  title: string;
  active: boolean;
}

function LinksTab() {
  const sb = getSupabase();
  const [rows, setRows] = useState<LinkRowData[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!sb) return;
    setLoading(true);
    const [links, prj] = await Promise.all([
      sb.from('web_collaborator_links').select('*, web_projects(slug,title,active)').order('created_at', { ascending: false }),
      sb.from('web_projects').select('id,slug,title,active').order('sort_order', { ascending: true }),
    ]);
    if (links.error || prj.error) setError('No pudimos cargar los vínculos. Revisa la sesión de administrador.');
    else {
      setError(null);
      setRows((links.data ?? []) as LinkRowData[]);
      setProjects((prj.data ?? []) as ProjectOption[]);
    }
    setLoading(false);
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="clients">
      <NewLinkForm projects={projects} onCreated={load} />
      {rows.length > 0 && (
        <div className="adm-section-head">
          <span className="adm-small adm-muted">{rows.length} {rows.length === 1 ? 'cliente vinculado' : 'clientes vinculados'}</span>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => exportCsv(`clientes-studiolexair-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((r) => ({
              codigo: r.invite_code,
              negocio: r.business_name,
              proyecto: r.web_projects?.title ?? '',
              plan: r.current_plan_slug,
              fase: r.project_phase,
              estado_pago: r.payment_status,
              pagado_cup: r.amount_paid_cup,
              total_cup: r.amount_total_cup,
              visitas: r.views_count,
              clics_wa: r.whatsapp_clicks_count,
            })))}
          >
            Exportar clientes (CSV)
          </button>
        </div>
      )}
      {error && <p className="adm-small adm-err" role="alert">{error}</p>}
      {loading && rows.length === 0 && <PanelSkeleton rows={3} />}
      {!loading && rows.length === 0 && !error && <p className="adm-muted">Aún no hay vínculos. Crea el primero con el formulario de arriba.</p>}
      <div className="clients__list">
        {rows.map((r) => (
          <LinkEditor key={r.id} row={r} onSaved={load} />
        ))}
      </div>
    </div>
  );
}

function NewLinkForm({ projects, onCreated }: { projects: ProjectOption[]; onCreated: () => void }) {
  const sb = getSupabase();
  const { copy, label } = useCopy();
  const [businessName, setBusinessName] = useState('');
  const [projectId, setProjectId] = useState('');
  const [plan, setPlan] = useState<string>('basica');
  const [total, setTotal] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    setError(null);
    setCreated(null);
    if (businessName.trim().length < 2) return setError('Escribe el nombre del negocio.');
    if (!projectId) return setError('Elige el proyecto del cliente. Si no existe, créalo en Publicar y desmárcalo como activo en Proyectos para que no aparezca en la vitrina.');
    const totalCup = Number(total || 0);
    if (!Number.isInteger(totalCup) || totalCup < 0) return setError('El total en CUP debe ser un número entero mayor o igual a 0.');
    setBusy(true);
    const { data, error: err } = await sb
      .from('web_collaborator_links')
      .insert({ project_id: projectId, business_name: businessName.trim(), current_plan_slug: plan, amount_total_cup: totalCup })
      .select('invite_code')
      .single();
    setBusy(false);
    if (err || !data) return setError(err?.message ?? 'No pudimos crear el vínculo.');
    setCreated((data as { invite_code: string }).invite_code);
    setBusinessName('');
    setTotal('');
    onCreated();
  };

  return (
    <form className="adm-card clients__new" onSubmit={onSubmit} noValidate>
      <div className="adm-section-head">
        <div>
          <h3>Nuevo vínculo de cliente</h3>
          <p className="adm-small adm-muted">Genera un código de acceso privado para el seguimiento del proyecto.</p>
        </div>
      </div>
      <div className="adm-form-grid">
        <label className="field"><span>Negocio</span><input value={businessName} maxLength={80} placeholder="Ej.: Tienda El Sol" onChange={(e) => setBusinessName(e.target.value)} /></label>
        <label className="field">
          <span>Proyecto</span>
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Elige un proyecto…</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.title}{p.active ? '' : ' (no público)'}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Plan</span>
          <select value={plan} onChange={(e) => setPlan(e.target.value)}>
            {PLANS.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
        </label>
        <label className="field"><span>Total en CUP</span><input inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value.replace(/[^0-9]/g, ''))} placeholder="0" /></label>
      </div>
      <div className="adm-actions">
        <button className="btn btn--primary btn--small" type="submit" disabled={busy}>{busy ? 'Creando…' : 'Crear vínculo y código'}</button>
      </div>
      {error && <p className="adm-small adm-err" role="alert">{error}</p>}
      {created && (
        <p className="adm-ok" role="status">
          Código creado: <code>{created}</code>{' '}
          <button className="btn btn--ghost btn--small" type="button" onClick={() => void copy(`new-${created}`, created)}>{label(`new-${created}`, 'Copiar código')}</button>
        </p>
      )}
    </form>
  );
}

function LinkEditor({ row, onSaved }: { row: LinkRowData; onSaved: () => void }) {
  const sb = getSupabase();
  const { copy, label } = useCopy();
  const [phase, setPhase] = useState(row.project_phase);
  const [progress, setProgress] = useState(row.progress_percent);
  const [payment, setPayment] = useState(row.payment_status);
  const [paid, setPaid] = useState(row.amount_paid_cup);
  const [total, setTotal] = useState(row.amount_total_cup);
  const [maintenance, setMaintenance] = useState(row.maintenance_active);
  const [used, setUsed] = useState(row.revisions_used);
  const [revTotal, setRevTotal] = useState(row.revisions_total);
  const [apk, setApk] = useState(row.apk_download_url ?? '');
  const [notes, setNotes] = useState(row.deliverables_notes);
  const [plan, setPlan] = useState(row.current_plan_slug);
  const [stockdeskEnabled, setStockdeskEnabled] = useState(row.stockdesk_enabled !== false);
  const [stockdeskExpires, setStockdeskExpires] = useState(() =>
    row.stockdesk_expires_at ? row.stockdesk_expires_at.slice(0, 10) : '',
  );
  const [stockdeskPlan, setStockdeskPlan] = useState(row.stockdesk_plan || 'esencial');
  const [stockdeskMaxDevices, setStockdeskMaxDevices] = useState(row.stockdesk_max_devices ?? 2);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const slug = row.web_projects?.slug ?? '';

  const extend90Days = () => {
    const next = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    setStockdeskEnabled(true);
    setStockdeskExpires(next);
  };

  const onStockDeskPlanChange = (nextPlan: string) => {
    setStockdeskPlan(nextPlan);
    const tier = STOCKDESK_TIERS.find((t) => t.id === nextPlan);
    if (tier) setStockdeskMaxDevices(tier.max);
  };

  const save = async () => {
    if (!sb) return;
    setMsg(null);
    if (progress < 0 || progress > 100) return setMsg({ kind: 'err', text: 'El progreso va de 0 a 100.' });
    if (apk && !/^https:\/\//.test(apk)) return setMsg({ kind: 'err', text: 'El enlace del APK debe empezar por https://' });
    if (used > revTotal) return setMsg({ kind: 'err', text: 'Los ajustes usados no pueden superar el total.' });
    const finalPaid = payment === 'pagado_total' ? total : paid;
    setBusy(true);
    const { error } = await sb
      .from('web_collaborator_links')
      .update({
        project_phase: phase,
        progress_percent: progress,
        payment_status: payment,
        amount_paid_cup: finalPaid,
        amount_total_cup: total,
        maintenance_active: maintenance,
        revisions_used: used,
        revisions_total: revTotal,
        apk_download_url: apk.trim() || null,
        deliverables_notes: notes.slice(0, 2000),
        current_plan_slug: plan,
        stockdesk_enabled: stockdeskEnabled,
        stockdesk_expires_at: stockdeskExpires ? `${stockdeskExpires}T23:59:59Z` : null,
        stockdesk_plan: stockdeskPlan,
        stockdesk_max_devices: Math.max(1, Math.min(50, stockdeskMaxDevices)),
      })
      .eq('id', row.id);
    setBusy(false);
    if (error) return setMsg({ kind: 'err', text: error.message });
    setPaid(finalPaid);
    setMsg({ kind: 'ok', text: 'Guardado.' });
    onSaved();
  };

  return (
    <article className="adm-card clients__row">
      <header className="clients__head">
        <div>
          <strong>{row.business_name}</strong>
          <span className="adm-muted"> · {row.web_projects?.title ?? 'Proyecto'}{row.web_projects?.active === false ? ' (no público)' : ''}</span>
        </div>
        <div className="clients__code">
          <code>{row.invite_code}</code>
          <button className="btn btn--ghost btn--small" type="button" onClick={() => void copy(`code-${row.id}`, row.invite_code)}>{label(`code-${row.id}`, 'Copiar código')}</button>
          <button className="btn btn--ghost btn--small" type="button" disabled={!slug} onClick={() => void copy(`pixel-${row.id}`, pixelSnippet(slug))}>{label(`pixel-${row.id}`, 'Copiar Pixel de Analíticas')}</button>
        </div>
      </header>
      <p className="adm-small adm-muted">Visitas {row.views_count} · Clics a WhatsApp {row.whatsapp_clicks_count}</p>
      <div className="adm-form-grid">
        <label className="field"><span>Fase</span>
          <select value={phase} onChange={(e) => setPhase(Number(e.target.value))}>
            {PHASE_NAMES.map((n, i) => (
              <option key={n} value={i + 1}>{i + 1}. {n}</option>
            ))}
          </select>
        </label>
        <label className="field"><span>Progreso (%)</span><input type="number" min={0} max={100} value={progress} onChange={(e) => setProgress(Number(e.target.value))} /></label>
        <label className="field"><span>Pago</span>
          <select value={payment} onChange={(e) => setPayment(e.target.value)}>
            {PAYMENTS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <label className="field"><span>Pagado (CUP)</span><input type="number" min={0} value={payment === 'pagado_total' ? total : paid} disabled={payment === 'pagado_total'} onChange={(e) => setPaid(Math.max(0, Number(e.target.value)))} /></label>
        <label className="field"><span>Total (CUP)</span><input type="number" min={0} value={total} onChange={(e) => setTotal(Math.max(0, Number(e.target.value)))} /></label>
        <label className="field"><span>Plan</span>
          <select value={plan} onChange={(e) => setPlan(e.target.value)}>
            {PLANS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <label className="field"><span>Ajustes usados</span><input type="number" min={0} value={used} onChange={(e) => setUsed(Math.max(0, Number(e.target.value)))} /></label>
        <label className="field"><span>Ajustes incluidos</span><input type="number" min={0} value={revTotal} onChange={(e) => setRevTotal(Math.max(0, Number(e.target.value)))} /></label>
      </div>
      <label className="adm-checks clients__check">
        <input type="checkbox" checked={maintenance} onChange={(e) => setMaintenance(e.target.checked)} /> Mantenimiento mensual activo
      </label>
      <label className="adm-checks clients__check">
        <input type="checkbox" checked={stockdeskEnabled} onChange={(e) => setStockdeskEnabled(e.target.checked)} /> Acceso web StockDesk Online incluido (3 meses gratis)
      </label>
      <div className="adm-inline-field">
        <label className="field" style={{ flex: '1 1 200px' }}>
          <span>Vence acceso StockDesk Online</span>
          <input type="date" value={stockdeskExpires} onChange={(e) => setStockdeskExpires(e.target.value)} />
        </label>
        <label className="field" style={{ flex: '1 1 220px' }}>
          <span>Plan StockDesk</span>
          <select value={stockdeskPlan} onChange={(e) => onStockDeskPlanChange(e.target.value)}>
            {STOCKDESK_TIERS.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
        </label>
        <label className="field" style={{ flex: '0 1 130px' }}>
          <span>Cupo equipos</span>
          <input
            type="number"
            min={1}
            max={50}
            value={stockdeskMaxDevices}
            onChange={(e) => setStockdeskMaxDevices(Math.max(1, Math.min(50, Number(e.target.value) || 2)))}
          />
        </label>
        <button type="button" className="btn btn--ghost btn--small" onClick={extend90Days}>
          +90 días desde hoy
        </button>
      </div>
      <details className="clients__vault">
        <summary>Entrega (solo visible con pago total)</summary>
        <label className="field"><span>Enlace del APK (https)</span><input value={apk} onChange={(e) => setApk(e.target.value)} placeholder="https://..." /></label>
        <label className="field"><span>Notas de uso</span><textarea rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      </details>
      <div className="adm-actions">
        <button className="btn btn--primary btn--small" type="button" onClick={() => void save()} disabled={busy}>{busy ? 'Guardando…' : 'Guardar cambios'}</button>
        {msg && <span className={msg.kind === 'ok' ? 'adm-ok' : 'adm-small adm-err'} role={msg.kind === 'err' ? 'alert' : 'status'}>{msg.text}</span>}
      </div>
    </article>
  );
}

// ---------- Tickets ----------

interface TicketRow {
  id: string;
  request_type: string;
  title: string;
  description: string;
  status: string;
  created_at: string;
  web_projects: { title: string } | null;
}

function TicketsTab() {
  const sb = getSupabase();
  const [rows, setRows] = useState<TicketRow[]>([]);
  const [filter, setFilter] = useState<string>('activos');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sb) return;
    const { data, error: err } = await sb
      .from('web_client_requests')
      .select('id,request_type,title,description,status,created_at,web_projects(title)')
      .order('created_at', { ascending: false })
      .limit(200);
    if (err) setError('No pudimos cargar los tickets.');
    else {
      setError(null);
      setRows((data ?? []) as unknown as TicketRow[]);
    }
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (id: string, status: string) => {
    if (!sb) return;
    const { error: err } = await sb.from('web_client_requests').update({ status }).eq('id', id);
    if (err) setError('No pudimos cambiar el estado.');
    else void load();
  };

  const shown = rows.filter((r) => (filter === 'activos' ? r.status !== 'completado' : true));
  return (
    <div className="clients">
      <div className="adm-toolbar">
        <div>
          <h3>Tickets de soporte y ajustes</h3>
          <p className="adm-small adm-muted">Solicitudes enviadas desde el portal de clientes.</p>
        </div>
        <label className="field adm-inline-field">
          <span>Filtrar vista</span>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="activos">Pendientes y en proceso</option>
            <option value="todos">Todos ({rows.length})</option>
          </select>
        </label>
      </div>
      {error && <p className="adm-small adm-err" role="alert">{error}</p>}
      {shown.length === 0 ? (
        <div className="adm-empty-box">
          <strong>No hay tickets {filter === 'activos' ? 'abiertos en este momento' : 'registrados'}.</strong>
          <p className="adm-small adm-muted">Cuando un cliente solicite un ajuste o mejora desde /colaboradores, aparecerá aquí.</p>
        </div>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Fecha</th><th>Proyecto</th><th>Tipo</th><th>Solicitud</th><th>Estado</th></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.created_at).toLocaleDateString('es-ES')}</td>
                  <td>{r.web_projects?.title ?? '—'}</td>
                  <td>{REQUEST_LABEL[r.request_type] ?? r.request_type}</td>
                  <td><strong>{r.title}</strong>{r.description && <div className="adm-small adm-muted">{r.description}</div>}</td>
                  <td>
                    <select value={r.status} onChange={(e) => void setStatus(r.id, e.target.value)} aria-label={`Estado de ${r.title}`}>
                      {REQUEST_STATES.map((s) => <option key={s} value={s}>{s === 'en_proceso' ? 'En proceso' : s === 'completado' ? 'Completado' : 'Pendiente'}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------- Propuestas ----------

interface ProposalRow {
  id: string;
  slug: string;
  business_name: string;
  business_category: string;
  custom_message: string;
  recommended_plan_slug: string;
  demo_project_slug: string | null;
  discount_badge: string | null;
  views_count: number;
}

function ProposalsTab({ prefill, onConsumed }: { prefill?: ProposalPrefill | null; onConsumed?: () => void }) {
  const sb = getSupabase();
  const { copy, label } = useCopy();
  const [rows, setRows] = useState<ProposalRow[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [slug, setSlug] = useState('');
  const [business, setBusiness] = useState('');
  const [category, setCategory] = useState<string>(PROJECT_CATEGORIES[0]);
  const [message, setMessage] = useState('');
  const [plan, setPlan] = useState('avanzada');
  const [demo, setDemo] = useState('');
  const [badge, setBadge] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [weeklySlots, setWeeklySlots] = useState('2');
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState<string | null>(null);

  useEffect(() => {
    if (!prefill) return;
    setBusiness(prefill.businessName);
    setSlug(prefill.slug || slugifyLocal(prefill.businessName));
    if (prefill.planCode && PLANS.some((p) => p.id === prefill.planCode)) setPlan(prefill.planCode);
    if (prefill.message) setMessage(prefill.message);
    setOk(null);
    setError(null);
  }, [prefill]);

  const load = useCallback(async () => {
    if (!sb) return;
    const [p, prj] = await Promise.all([
      sb.from('web_custom_proposals').select('*').order('created_at', { ascending: false }).limit(200),
      sb.from('web_projects').select('id,slug,title,active').eq('active', true).order('sort_order', { ascending: true }),
    ]);
    if (p.error) setError('No pudimos cargar las propuestas.');
    else {
      setError(null);
      setRows((p.data ?? []) as ProposalRow[]);
      setProjects((prj.data ?? []) as ProjectOption[]);
    }
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const onBusinessChange = (v: string) => {
    setBusiness(v);
    if (!slug || slug === slugifyLocal(business)) setSlug(slugifyLocal(v));
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    setError(null);
    setOk(null);
    if (!/^[a-z0-9-]{2,60}$/.test(slug)) return setError('El enlace solo admite letras minúsculas, números y guiones (2 a 60 caracteres).');
    if (business.trim().length < 2) return setError('Escribe el nombre del negocio.');
    if (message.length > 400) return setError('El mensaje no puede pasar de 400 caracteres.');
    setBusy(true);
    const { error: err } = await sb.from('web_custom_proposals').insert({
      slug,
      business_name: business.trim(),
      business_category: category,
      custom_message: message.trim(),
      recommended_plan_slug: plan,
      demo_project_slug: demo || null,
      discount_badge: badge.trim() || null,
      valid_until: validUntil ? new Date(`${validUntil}T23:59:59Z`).toISOString() : null,
      weekly_slots: weeklySlots ? Math.max(1, Math.min(20, Number(weeklySlots) || 2)) : null,
    });
    setBusy(false);
    if (err) return setError(err.code === '23505' ? 'Ya existe una propuesta con ese enlace.' : err.message);
    void logAdminAction('propuestas', 'crear_propuesta', `/para/${slug} · ${business.trim()}`);
    onConsumed?.();
    setOk(`Propuesta creada: ${BRAND.siteUrl}/para/${slug}`);
    setBusiness('');
    setSlug('');
    setMessage('');
    setBadge('');
    void load();
  };

  const remove = async (id: string) => {
    if (!sb || !window.confirm('¿Eliminar esta propuesta? El enlace dejará de funcionar.')) return;
    const { error: err } = await sb.from('web_custom_proposals').delete().eq('id', id);
    if (err) setError('No pudimos eliminarla.');
    else void load();
  };

  return (
    <div className="clients">
      <form className="adm-card clients__new" onSubmit={create} noValidate>
        <div>
          <h3>Nueva propuesta personalizada</h3>
          <p className="adm-small adm-muted">Crea una página a medida en /para/tu-negocio con plan y demo sugeridos.</p>
        </div>
        <div className="adm-form-grid">
          <label className="field"><span>Negocio</span><input value={business} maxLength={80} placeholder="Ej.: Repostería Dulce" onChange={(e) => onBusinessChange(e.target.value)} /></label>
          <label className="field"><span>Enlace (/para/…)</span><input value={slug} maxLength={60} placeholder="reposteria-dulce" onChange={(e) => setSlug(slugifyLocal(e.target.value))} /></label>
          <label className="field"><span>Rubro</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {PROJECT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="field"><span>Plan recomendado</span>
            <select value={plan} onChange={(e) => setPlan(e.target.value)}>
              {PLANS.filter((p) => p.id !== 'custom').map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          <label className="field"><span>Demo</span>
            <select value={demo} onChange={(e) => setDemo(e.target.value)}>
              <option value="">Sin demo</option>
              {projects.map((p) => <option key={p.id} value={p.slug}>{p.title}</option>)}
            </select>
          </label>
          <label className="field"><span>Distintivo (opcional)</span><input value={badge} maxLength={40} onChange={(e) => setBadge(e.target.value)} placeholder="Ej.: 10 % de descuento" /></label>
          <label className="field"><span>Válida hasta (opcional)</span><input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></label>
          <label className="field"><span>Cupos semanales</span><input type="number" min={1} max={20} value={weeklySlots} onChange={(e) => setWeeklySlots(e.target.value)} /></label>
        </div>
        <label className="field"><span>Mensaje personal</span><textarea rows={3} maxLength={400} placeholder="Escribe una nota breve para el cliente..." value={message} onChange={(e) => setMessage(e.target.value)} /></label>
        <div className="adm-actions">
          <button className="btn btn--primary btn--small" type="submit" disabled={busy}>{busy ? 'Creando…' : 'Crear propuesta'}</button>
        </div>
        {error && <p className="adm-small adm-err" role="alert">{error}</p>}
        {ok && <p className="adm-ok" role="status">{ok}</p>}
      </form>

      {rows.length === 0 ? (
        <div className="adm-empty-box">
          <strong>Todavía no hay propuestas personalizadas.</strong>
        </div>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Negocio</th><th>Enlace</th><th>Plan</th><th>Vistas</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.business_name}</strong><div className="adm-small adm-muted">{r.business_category}</div></td>
                  <td><code>/para/{r.slug}</code></td>
                  <td>{r.recommended_plan_slug}</td>
                  <td>{r.views_count}</td>
                  <td>
                    <div className="adm-row-actions">
                      <button className="btn btn--ghost btn--small" type="button" onClick={() => void copy(`prop-${r.id}`, `${BRAND.siteUrl}/para/${r.slug}`)}>{label(`prop-${r.id}`, 'Copiar enlace')}</button>
                      <button className="btn btn--ghost btn--small" type="button" onClick={() => void remove(r.id)}>Eliminar</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------- Reseñas verificadas ----------

function ReviewsTab() {
  const sb = getSupabase();
  const [rows, setRows] = useState<WebReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sb) return;
    setLoading(true);
    const { data, error: err } = await sb
      .from('web_reviews')
      .select('id, user_id, author_name, business_name, author_role, ambassador_rank, ambassador_tier_name, verified_account, rating, comment, visible, featured, created_at, updated_at')
      .order('featured', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(100);
    if (err) setError('No pudimos cargar las reseñas.');
    else {
      setError(null);
      setRows((data ?? []) as WebReview[]);
    }
    setLoading(false);
  }, [sb]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (row: WebReview, field: 'visible' | 'featured') => {
    if (!sb) return;
    setBusyId(row.id);
    const next = !row[field];
    const { error: err } = await sb.from('web_reviews').update({ [field]: next }).eq('id', row.id);
    setBusyId(null);
    if (err) setError(err.message);
    else {
      void logAdminAction('resenas', `${field}:${next ? 'on' : 'off'}`, `${row.author_name} (${row.rating}★)`);
      setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, [field]: next } : r)));
    }
  };

  const remove = async (row: WebReview) => {
    if (!sb || !window.confirm(`¿Eliminar la reseña de ${row.author_name}?`)) return;
    setBusyId(row.id);
    const { error: err } = await sb.from('web_reviews').delete().eq('id', row.id);
    setBusyId(null);
    if (err) setError(err.message);
    else {
      void logAdminAction('resenas', 'eliminar', `${row.author_name} (${row.rating}★)`);
      setRows((prev) => prev.filter((r) => r.id !== row.id));
    }
  };

  return (
    <div className="clients">
      <div className="adm-section-head">
        <div>
          <h3>Reseñas de cuentas verificadas</h3>
          <p className="adm-small adm-muted">
            Las reseñas publicadas por clientes y embajadores aparecen en la portada. Aquí puedes ocultarlas, destacarlas o eliminarlas.
          </p>
        </div>
        <button className="btn btn--ghost btn--small" type="button" onClick={() => void load()}>
          Actualizar
        </button>
      </div>

      {error && <p className="adm-small adm-err" role="alert">{error}</p>}
      {loading && rows.length === 0 && <p className="adm-muted">Cargando reseñas…</p>}

      {!loading && rows.length === 0 && !error && (
        <div className="adm-empty-box">
          <strong>Todavía no hay reseñas de usuarios registrados.</strong>
          <p className="adm-small adm-muted">Cuando un cliente o embajador envíe su valoración en /#resenas aparecerá aquí.</p>
        </div>
      )}

      {rows.length > 0 && (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Autor</th>
                <th>Valoración</th>
                <th>Comentario</th>
                <th>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.author_name}</strong>
                    {r.business_name && <div className="adm-small adm-muted">{r.business_name}</div>}
                    <div className="adm-small adm-muted">
                      {r.author_role}
                      {r.ambassador_rank && r.ambassador_rank >= 1 ? ` · Rango ${r.ambassador_rank} (${r.ambassador_tier_name || ''})` : ''}
                      {` · ${formatReviewDate(r.created_at)}`}
                    </div>
                  </td>
                  <td><strong>{r.rating} / 5</strong></td>
                  <td style={{ maxWidth: 360 }}>{r.comment}</td>
                  <td>
                    <span className={`adm-status-pill ${r.visible ? 'is-ok' : 'is-muted'}`}>
                      {r.visible ? 'Visible' : 'Oculta'}
                    </span>
                    {r.featured && (
                      <span className="adm-status-pill is-ready" style={{ marginLeft: 6 }}>
                        Destacada
                      </span>
                    )}
                  </td>
                  <td>
                    <div className="adm-row-actions">
                      <button
                        className="btn btn--ghost btn--small"
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void toggle(r, 'visible')}
                      >
                        {r.visible ? 'Ocultar' : 'Mostrar'}
                      </button>
                      <button
                        className="btn btn--ghost btn--small"
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void toggle(r, 'featured')}
                      >
                        {r.featured ? 'Quitar destaque' : 'Destacar'}
                      </button>
                      <button
                        className="btn btn--ghost btn--small"
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void remove(r)}
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
