import { useEffect, useState, type FormEvent } from 'react';
import { formatCup } from '../../data/repo';
import { repoProjectFromSummary, useAnalytics, useCollabProjects, useRequests } from '../../data/useCollab';
import { RepoViewer } from '../RepoViewer';
import { claimCode, normalizeInviteCode, isInviteCode, signOut, takePendingClaim, type CollabProject, type PortalUser } from '../../lib/collab';
import { DeviceRing, PhaseTimeline, RevisionPips, TrendChart } from './Charts';
import { paidPercent, paymentLabel, shortDate } from './format';
import { QrKit } from './QrKit';
import { RequestForm, RequestList, UpsellCards } from './Support';
import { CODE_MAX_FAILS, CODE_WINDOW_MS, checkRate, formatWait, registerAttempt } from '../../lib/guard';

export function Dashboard({ user }: { user: PortalUser }) {
  const { data: projects, status, reload } = useCollabProjects(user.id);
  const [active, setActive] = useState(0);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const claim = async (code: string) => {
    setNotice(null);
    const limit = checkRate('codigos', CODE_MAX_FAILS, CODE_WINDOW_MS);
    if (!limit.allowed) {
      setNotice({ kind: 'err', text: `Hay demasiados intentos con códigos. Vuelve a intentarlo en ${formatWait(limit.retryInMs)}.` });
      return false;
    }
    try {
      const linked = await claimCode(code);
      setNotice({ kind: 'ok', text: `Proyecto vinculado: ${linked.business_name}.` });
      reload();
      return true;
    } catch (err) {
      registerAttempt('codigos', CODE_WINDOW_MS);
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'No pudimos vincular el código.' });
      return false;
    }
  };

  // Canje automático del código guardado durante el registro o el inicio de sesión.
  useEffect(() => {
    const pending = takePendingClaim();
    if (pending) void claim(pending);
    // Solo al montar: el código pendiente se consume una vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const project: CollabProject | undefined = projects[Math.min(active, Math.max(projects.length - 1, 0))];
  const loading = status === 'loading' && projects.length === 0;

  return (
    <section className="portal-dash" aria-label="Tu portal">
      <div className="portal-top">
        <p className="portal-muted">Sesión: <strong>{user.email}</strong></p>
        <button className="btn btn--ghost btn--small" type="button" onClick={() => void signOut()}>Salir</button>
      </div>

      {status === 'cached' && <p className="portal-note" role="status">Sin conexión: mostramos los últimos datos guardados.</p>}
      {status === 'error' && projects.length === 0 && <p className="portal-note portal-note--err" role="alert">No pudimos cargar tus proyectos. Revisa tu conexión y recarga la página.</p>}
      {notice && <p className={notice.kind === 'ok' ? 'portal-note portal-note--ok' : 'portal-note portal-note--err'} role={notice.kind === 'ok' ? 'status' : 'alert'}>{notice.text}</p>}

      {loading && <p className="portal-muted">Cargando tu proyecto…</p>}

      {!loading && projects.length === 0 && status !== 'error' && (
        <section className="card portal-card portal-empty">
          <h2>Aún no tienes proyectos vinculados</h2>
          <p className="portal-muted">Escribe el código LEX-XXXX-XXXX que te entregamos al contratar para ver tu web, tus analíticas y tu estado de pago.</p>
          <LinkForm onClaim={claim} />
        </section>
      )}

      {project && (
        <>
          {projects.length > 1 && (
            <div className="seg" role="tablist" aria-label="Tus proyectos">
              {projects.map((p, i) => (
                <button key={p.link_id} type="button" role="tab" aria-selected={i === active} className={i === active ? 'seg__btn is-on' : 'seg__btn'} onClick={() => setActive(i)}>
                  {p.business_name}
                </button>
              ))}
            </div>
          )}
          <ProjectView key={project.link_id} project={project} user={user} />
        </>
      )}

      {projects.length > 0 && (
        <details className="portal-details">
          <summary>Vincular otro proyecto</summary>
          <LinkForm onClaim={claim} />
        </details>
      )}
    </section>
  );
}

export function LinkForm({ onClaim }: { onClaim: (code: string) => Promise<boolean> }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeInviteCode(code);
    if (!isInviteCode(clean)) return setError('El código tiene la forma LEX-XXXX-XXXX.');
    setError(null);
    setBusy(true);
    const ok = await onClaim(clean);
    setBusy(false);
    if (ok) setCode('');
    else setError('No pudimos vincular el código. Verifícalo o escribe a Yolexis por WhatsApp.');
  };
  return (
    <form className="portal-form portal-form--inline" onSubmit={onSubmit} noValidate>
      <label>
        Código de vinculación
        <input value={code} onChange={(e) => setCode(normalizeInviteCode(e.target.value))} placeholder="LEX-XXXX-XXXX" maxLength={14} spellCheck={false} autoComplete="off" />
      </label>
      <button className="btn btn--primary" type="submit" disabled={busy}>{busy ? 'Vinculando…' : 'Vincular'}</button>
      {error && <p className="portal-note portal-note--err" role="alert">{error}</p>}
    </form>
  );
}

function ProjectView({ project, user }: { project: CollabProject; user: PortalUser }) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const analytics = useAnalytics(project.link_id, 14);
  const requests = useRequests(user.id);
  const data = analytics.data;
  const views = data?.views ?? project.counters.views;
  const waClicks = data?.whatsapp_clicks ?? project.counters.whatsapp_clicks;
  const repoOpens = data?.repo_opens ?? 0;
  const mobileShare = data && data.devices.mobile + data.devices.tablet + data.devices.desktop > 0
    ? Math.round((data.devices.mobile / (data.devices.mobile + data.devices.tablet + data.devices.desktop)) * 100)
    : 0;
  const paid = paidPercent(project.payment.paid_cup, project.payment.total_cup);
  const repoProject = repoProjectFromSummary(project.project);
  const planCode = project.plan.code;

  return (
    <div className="portal-project">
      <section className="card portal-card portal-head" aria-labelledby={`head-${project.link_id}`}>
        <div>
          <p className="portal-eyebrow">{project.plan.name}</p>
          <h2 id={`head-${project.link_id}`}>{project.business_name}</h2>
          <p className="portal-muted">{project.project.title} · actualizado {shortDate(project.updated_at)}</p>
        </div>
        <div className="portal-head__actions">
          <button className="btn btn--primary" type="button" onClick={() => setViewerOpen(true)}>Ver mi web en el repositorio</button>
        </div>
      </section>

      <div className="kpis" role="list">
        <Kpi label="Visitas" value={views} />
        <Kpi label="Clics a WhatsApp" value={waClicks} />
        <Kpi label="Aperturas del repositorio" value={repoOpens} />
        <Kpi label="Visitas desde móvil" value={`${mobileShare} %`} />
      </div>

      <section className="card portal-card" aria-labelledby={`an-${project.link_id}`}>
        <div className="portal-card__head">
          <h3 id={`an-${project.link_id}`}>Analíticas de los últimos 14 días</h3>
          {analytics.status === 'cached' && <span className="pbadge">Guardado</span>}
        </div>
        {analytics.status === 'loading' && !data && <p className="portal-muted">Cargando analíticas…</p>}
        {analytics.status === 'error' && !data && <p className="portal-note portal-note--err" role="alert">No pudimos cargar las analíticas ahora.</p>}
        {data && (
          <div className="analytics-grid">
            <TrendChart daily={data.daily} />
            <DeviceRing devices={data.devices} />
          </div>
        )}
      </section>

      <section className="card portal-card" aria-labelledby={`qr-${project.link_id}`}>
        <h3 id={`qr-${project.link_id}`}>Kit digital: código QR</h3>
        <QrKit url={project.project.project_url} businessName={project.business_name} />
      </section>

      <section className="card portal-card" aria-labelledby={`pay-${project.link_id}`}>
        <h3 id={`pay-${project.link_id}`}>Estado del proyecto</h3>
        <PhaseTimeline phase={project.phase} progress={project.progress_percent} />
        <div className="paybox">
          <div className="paybox__head">
            <span>Pago: <strong>{paymentLabel(project.payment.status)}</strong></span>
            <span className="portal-muted">
              {formatCup(project.payment.paid_cup)} de {formatCup(project.payment.total_cup)}
            </span>
          </div>
          <div className="paybox__track" role="progressbar" aria-label="Porcentaje pagado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={paid}>
            <span style={{ width: `${paid}%` }} />
          </div>
          <p className="portal-muted">Montos en pesos cubanos (CUP). Para pagos desde el extranjero hay una referencia en USD en la página de planes.</p>
        </div>
      </section>

      <section className="card portal-card" aria-labelledby={`vault-${project.link_id}`}>
        <h3 id={`vault-${project.link_id}`}>Entrega</h3>
        {project.deliverables.unlocked ? (
          <div className="vault">
            {project.deliverables.apk_download_url && (
              <a className="btn btn--primary" href={project.deliverables.apk_download_url} download>Descargar APK</a>
            )}
            {project.deliverables.notes && <p>{project.deliverables.notes}</p>}
            {!project.deliverables.apk_download_url && !project.deliverables.notes && <p className="portal-muted">Tu entrega está lista. Escribe a Yolexis si necesitas el archivo.</p>}
          </div>
        ) : (
          <div className="vault vault--locked">
            <p><strong>Se desbloquea al completar el pago total.</strong></p>
            <p className="portal-muted">Aquí aparecerán el archivo de entrega y las notas de uso cuando el pago esté completo.</p>
          </div>
        )}
      </section>

      <section className="card portal-card" aria-labelledby={`req-${project.link_id}`}>
        <h3 id={`req-${project.link_id}`}>Ajustes y solicitudes</h3>
        <div className="revisions">
          <RevisionPips used={project.revisions.used} total={project.revisions.total} />
          <p>
            Te quedan <strong>{Math.max(0, project.revisions.total - project.revisions.used)}</strong> de {project.revisions.total} ajustes incluidos.
          </p>
        </div>
        <RequestForm linkId={project.link_id} businessName={project.business_name} onSent={() => requests.reload()} />
        <h4>Tus solicitudes</h4>
        {requests.status === 'loading' && requests.data.length === 0 ? <p className="portal-muted">Cargando…</p> : <RequestList rows={requests.data} />}
      </section>

      <section className="card portal-card" aria-labelledby={`up-${project.link_id}`}>
        <h3 id={`up-${project.link_id}`}>Mejora tu web</h3>
        <UpsellCards planCode={planCode} maintenanceActive={project.maintenance_active} linkId={project.link_id} businessName={project.business_name} />
      </section>

      {viewerOpen && <RepoViewer project={repoProject} onClose={() => setViewerOpen(false)} />}
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="kpi" role="listitem">
      <span className="kpi__value">{value}</span>
      <span className="kpi__label">{label}</span>
    </div>
  );
}

