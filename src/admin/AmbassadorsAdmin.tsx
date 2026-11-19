// Pestaña «Embajadores» de /admin: embajadores, rango, comisiones, escala editable y etapas de referidos.
// Solo el administrador puede aprobar comisiones (etapa 4) y registrar la transferencia (etapa 5).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSupabase } from '../lib/supabase';
import { Icon } from '../components/Icon';
import { logAdminAction } from '../lib/audit';
import { notifyAdminToast } from './AdminToast';
import { formatCup } from '../data/repo';
import {
  AMBASSADOR_GOAL_EVENT,
  AMBASSADOR_GOAL_KEY,
  useAmbassadorMonthlyGoal,
  useAmbassadorTiers,
  type AmbassadorMonthlyGoal,
} from '../data/settings';
import { shortDate } from '../components/portal/format';
import { CupMoneyIcon, RankEmblem } from '../components/RankBadge';
import { RankTiersEditor } from './RankTiersEditor';
import {
  AMBASSADOR_STAGES,
  ambassadorErrorMessage,
  commissionForNextPayment,
  copyCardForTransfer,
  deleteAmbassadorAdmin,
  listAmbassadorsAdmin,
  listReferralsAdmin,
  loadPayoutForAdmin,
  setAmbassadorStatus,
  setReferralStage,
  summarizeReferrals,
  tierFor,
  type AmbassadorAdminRow,
  type PayoutForAdmin,
  type Referral,
} from '../lib/ambassadors';
import '../embajadores.css';

type ReferralAdmin = Referral & { ambassador_id: string };
type SubView = 'gestion' | 'rangos';
type StageFilter = 'todas' | 'proceso' | 'pendiente_pago' | 'transferido';

export function AmbassadorsAdmin({ initialView = 'gestion', onChanged }: { initialView?: SubView; onChanged?: () => void }) {
  const tiers = useAmbassadorTiers();
  const liveGoal = useAmbassadorMonthlyGoal();
  const [goalDraft, setGoalDraft] = useState<AmbassadorMonthlyGoal>(liveGoal);
  const [goalSaving, setGoalSaving] = useState(false);
  const [subView, setSubView] = useState<SubView>(initialView);
  const [ambassadors, setAmbassadors] = useState<AmbassadorAdminRow[]>([]);
  const [referrals, setReferrals] = useState<ReferralAdmin[]>([]);
  const [leadCounts, setLeadCounts] = useState<Record<string, number>>({});
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<StageFilter>('todas');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [payout, setPayout] = useState<{ ambassadorId: string; data: PayoutForAdmin | null } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AmbassadorAdminRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cardMsg, setCardMsg] = useState<{ ambassadorId: string; kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setGoalDraft(liveGoal);
  }, [liveGoal]);

  useEffect(() => {
    setSubView(initialView);
  }, [initialView]);

  const saveMonthlyGoal = async () => {
    const sb = getSupabase();
    if (!sb) return;
    setGoalSaving(true);
    setMsg(null);
    const payload: AmbassadorMonthlyGoal = {
      active: Boolean(goalDraft.active),
      title: goalDraft.title.trim().slice(0, 80) || 'Reto del mes',
      target_paid: Math.max(1, Math.min(100, Math.round(Number(goalDraft.target_paid) || 3))),
      bonus_cup: Math.max(500, Math.min(200000, Math.round(Number(goalDraft.bonus_cup) || 5000))),
      ends_label: goalDraft.ends_label.trim().slice(0, 40) || 'Fin de mes',
    };
    const { error } = await sb.from('web_site_settings').upsert({ key: AMBASSADOR_GOAL_KEY, value: payload });
    setGoalSaving(false);
    if (error) return setMsg({ kind: 'err', text: error.message });
    window.dispatchEvent(new CustomEvent(AMBASSADOR_GOAL_EVENT, { detail: payload }));
    void logAdminAction('embajadores', 'guardar_reto_mensual', `${payload.active ? 'Activo' : 'Inactivo'}: ${payload.target_paid} clientes / +${payload.bonus_cup} CUP`);
    setMsg({ kind: 'ok', text: payload.active ? 'Reto mensual publicado en /embajadores.' : 'Reto mensual desactivado.' });
  };

  const load = useCallback(async () => {
    try {
      const [amb, refs] = await Promise.all([listAmbassadorsAdmin(), listReferralsAdmin()]);
      setAmbassadors(amb);
      setReferrals(refs);
      const sb = getSupabase();
      if (sb) {
        const leads = await sb.from('web_leads').select('ambassador_code').not('ambassador_code', 'is', null).limit(5000);
        const counts: Record<string, number> = {};
        for (const row of (leads.data ?? []) as Array<{ ambassador_code: string }>) {
          counts[row.ambassador_code] = (counts[row.ambassador_code] ?? 0) + 1;
        }
        setLeadCounts(counts);
      }
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? ambassadorErrorMessage(err.message) : 'No pudimos cargar los embajadores.' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const byAmbassador = useMemo(() => {
    const map = new Map<string, ReferralAdmin[]>();
    for (const r of referrals) {
      const list = map.get(r.ambassador_id) ?? [];
      list.push(r);
      map.set(r.ambassador_id, list);
    }
    return map;
  }, [referrals]);

  const globalSummary = useMemo(() => summarizeReferrals(referrals), [referrals]);
  const activeAmbassadors = useMemo(() => ambassadors.filter((a) => a.status === 'activo').length, [ambassadors]);
  const nameOf = useMemo(() => new Map(ambassadors.map((a) => [a.id, a])), [ambassadors]);
  const summaryOf = (ambassadorId: string) => summarizeReferrals(byAmbassador.get(ambassadorId) ?? []);

  const filteredAmbassadors = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ambassadors;
    return ambassadors.filter((a) => a.full_name.toLowerCase().includes(q) || a.code.toLowerCase().includes(q));
  }, [ambassadors, query]);

  const filteredReferrals = useMemo(() => {
    const q = query.trim().toLowerCase();
    return referrals.filter((r) => {
      if (stageFilter === 'proceso' && r.stage >= 4) return false;
      if (stageFilter === 'pendiente_pago' && !(r.stage === 4 && r.paid_at && !r.transfer_sent_at)) return false;
      if (stageFilter === 'transferido' && r.stage !== 5) return false;
      if (!q) return true;
      const amb = nameOf.get(r.ambassador_id);
      return (
        r.client_name.toLowerCase().includes(q) ||
        (r.client_business ?? '').toLowerCase().includes(q) ||
        (amb?.full_name.toLowerCase().includes(q) ?? false) ||
        (amb?.code.toLowerCase().includes(q) ?? false)
      );
    });
  }, [referrals, stageFilter, query, nameOf]);

  const changeStage = async (r: ReferralAdmin, stage: number) => {
    if (stage === r.stage) return;
    const ambassador = nameOf.get(r.ambassador_id);
    const who = ambassador ? `${ambassador.full_name} (${ambassador.code})` : 'este embajador';
    if (stage >= 4 && r.stage < 4) {
      const paidBefore = summarizeReferrals(byAmbassador.get(r.ambassador_id) ?? []).paid;
      const cup = formatCup(commissionForNextPayment(paidBefore, tiers));
      const ok = window.confirm(`¿Confirmas que ${r.client_name} pagó el servicio?\nSe aprueba una comisión de ${cup} para ${who}.`);
      if (!ok) return;
    }
    if (stage < 4 && r.stage >= 4) {
      const ok = window.confirm(`Esto quita la comisión aprobada de ${r.client_name} y borra la fecha de transferencia. ¿Continuar?`);
      if (!ok) return;
    }
    setBusyId(r.id);
    setMsg(null);
    try {
      await setReferralStage(r.id, stage);
      setMsg({ kind: 'ok', text: `Etapa actualizada: ${r.client_name}.` });
      await load();
      onChanged?.();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'No pudimos actualizar la etapa.' });
    } finally {
      setBusyId(null);
    }
  };

  const toggleAmbassadorStatus = async (a: AmbassadorAdminRow) => {
    const next = a.status === 'activo' ? 'pausado' : 'activo';
    setBusyId(a.id);
    setMsg(null);
    try {
      await setAmbassadorStatus(a.id, next);
      const okText = `${a.full_name} ahora está ${next}.`;
      setMsg({ kind: 'ok', text: okText });
      notifyAdminToast('ok', okText);
      await load();
      onChanged?.();
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'No pudimos actualizar el estado.';
      setMsg({ kind: 'err', text: errText });
      notifyAdminToast('err', errText);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAmbassador = async (a: AmbassadorAdminRow, deleteAccount: boolean) => {
    setBusyId(a.id);
    setMsg(null);
    try {
      await deleteAmbassadorAdmin(a.id, deleteAccount);
      void logAdminAction('embajadores', 'eliminar_embajador', `${a.code} (${a.full_name}) · cuenta=${deleteAccount}`);
      const okText = deleteAccount
        ? `Embajador ${a.full_name} y su cuenta de acceso eliminados.`
        : `Embajador ${a.full_name} (${a.code}) eliminado del programa.`;
      setMsg({ kind: 'ok', text: okText });
      notifyAdminToast('ok', okText);
      setConfirmDelete(null);
      await load();
      onChanged?.();
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'No pudimos eliminar el embajador.';
      setMsg({ kind: 'err', text: errText });
      notifyAdminToast('err', errText);
    } finally {
      setBusyId(null);
    }
  };

  const showPayout = async (ambassadorId: string) => {
    setMsg(null);
    try {
      const data = await loadPayoutForAdmin(ambassadorId);
      setPayout({ ambassadorId, data });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'No pudimos cargar los datos de cobro.' });
    }
  };

  // Copia el número completo al portapapeles. No se guarda en el estado ni se muestra en pantalla.
  const copyCard = async (ambassadorId: string) => {
    setCardMsg(null);
    let card: string;
    try {
      card = await copyCardForTransfer(ambassadorId);
    } catch (err) {
      setCardMsg({ ambassadorId, kind: 'err', text: err instanceof Error ? err.message : 'No pudimos copiar la tarjeta.' });
      return;
    }
    try {
      await navigator.clipboard.writeText(card);
      setCardMsg({ ambassadorId, kind: 'ok', text: 'Tarjeta copiada. Pégala en tu banca. Quedó registrado el acceso.' });
    } catch {
      setCardMsg({ ambassadorId, kind: 'err', text: 'El navegador no permitió copiar. Inténtalo de nuevo con un clic directo.' });
    }
  };

  return (
    <section className="adm-card">
      <div className="adm-section-head">
        <div>
          <h2>Embajadores y rangos</h2>
          <p className="adm-muted">
            La comisión se aprueba solo al marcar pago real (etapa 4) usando la escala vigente.
          </p>
        </div>
        <div className="seg" role="tablist" aria-label="Vista de embajadores">
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'gestion'}
            className={subView === 'gestion' ? 'seg__btn is-on' : 'seg__btn'}
            onClick={() => setSubView('gestion')}
          >
            Gestión ({ambassadors.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'rangos'}
            className={subView === 'rangos' ? 'seg__btn is-on' : 'seg__btn'}
            onClick={() => setSubView('rangos')}
          >
            Rangos y comisiones
          </button>
        </div>
      </div>

      <div className="adm-kpi-grid" aria-label="Totales de embajadores" style={{ marginBottom: 16 }}>
        <div className="adm-kpi adm-kpi--static">
          <div className="adm-kpi__head">
            <span className="adm-kpi__icon adm-kpi__icon--blue"><Icon name="users" size={18} /></span>
            <span className="adm-kpi__tag">Red activa</span>
          </div>
          <strong className="adm-kpi__val">{activeAmbassadors} / {ambassadors.length}</strong>
          <span className="adm-kpi__label">Embajadores registrados</span>
        </div>
        <div className="adm-kpi adm-kpi--static">
          <div className="adm-kpi__head">
            <span className="adm-kpi__icon adm-kpi__icon--ok"><Icon name="checkCircle" size={18} /></span>
            <span className="adm-kpi__tag">Confirmados</span>
          </div>
          <strong className="adm-kpi__val">{globalSummary.paid}</strong>
          <span className="adm-kpi__label">Clientes pagados</span>
        </div>
        <div className="adm-kpi adm-kpi--static">
          <div className="adm-kpi__head">
            <span className="adm-kpi__icon adm-kpi__icon--gold"><Icon name="coin" size={18} /></span>
            <span className="adm-kpi__tag">Acumulado</span>
          </div>
          <strong className="adm-kpi__val adm-cup-inline"><CupMoneyIcon size={16} /> {formatCup(globalSummary.approvedCup)}</strong>
          <span className="adm-kpi__label">Comisiones aprobadas</span>
        </div>
        <div className="adm-kpi adm-kpi--static">
          <div className="adm-kpi__head">
            <span className="adm-kpi__icon adm-kpi__icon--gold"><Icon name="clock" size={18} /></span>
            <span className="adm-kpi__tag">Por pagar</span>
          </div>
          <strong className="adm-kpi__val adm-cup-inline"><CupMoneyIcon size={16} /> {formatCup(globalSummary.pendingCup)}</strong>
          <span className="adm-kpi__label">Pendiente de transferir</span>
        </div>
      </div>

      {confirmDelete && (
        <div className="adm-inline-editor" role="alertdialog" aria-label={`Eliminar a ${confirmDelete.full_name}`}>
          <div className="adm-section-head">
            <div>
              <strong>¿Eliminar a {confirmDelete.full_name} ({confirmDelete.code})?</strong>
              <p className="adm-small adm-muted">
                Puedes retirarlo solo del programa de embajadores o eliminar por completo su cuenta de acceso. Esta acción no se puede deshacer.
              </p>
            </div>
            <div className="adm-row-actions">
              <button type="button" className="btn btn--ghost btn--small" onClick={() => setConfirmDelete(null)} disabled={busyId === confirmDelete.id}>
                Cancelar
              </button>
              <button type="button" className="btn btn--ghost btn--small" onClick={() => void handleDeleteAmbassador(confirmDelete, false)} disabled={busyId === confirmDelete.id}>
                Quitar solo de embajadores
              </button>
              <button type="button" className="btn btn--primary btn--small" onClick={() => void handleDeleteAmbassador(confirmDelete, true)} disabled={busyId === confirmDelete.id}>
                Eliminar embajador y cuenta
              </button>
            </div>
          </div>
        </div>
      )}

      {msg && <p className={msg.kind === 'ok' ? 'adm-ok' : 'config__error'} role={msg.kind === 'err' ? 'alert' : 'status'}>{msg.text}</p>}

      {subView === 'rangos' ? (
        <>
          <RankTiersEditor />
          <div className="adm-inline-editor" style={{ marginTop: 18 }}>
            <div className="adm-section-head">
              <div>
                <h3>Reto / bono mensual opcional (sin alterar los 5 rangos)</h3>
                <p className="adm-small adm-muted">Cuando está activo, aparece como barra de avance en el panel de cada embajador.</p>
              </div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={goalDraft.active}
                  onChange={(e) => setGoalDraft({ ...goalDraft, active: e.target.checked })}
                />
                Activo en /embajadores
              </label>
            </div>
            <div className="adm-form-grid">
              <label className="field"><span>Título del reto</span><input value={goalDraft.title} maxLength={80} onChange={(e) => setGoalDraft({ ...goalDraft, title: e.target.value })} /></label>
              <label className="field"><span>Meta (clientes pagados)</span><input type="number" min={1} max={100} value={goalDraft.target_paid} onChange={(e) => setGoalDraft({ ...goalDraft, target_paid: Number(e.target.value) })} /></label>
              <label className="field"><span>Bono extra (CUP)</span><input type="number" min={500} step={500} value={goalDraft.bonus_cup} onChange={(e) => setGoalDraft({ ...goalDraft, bonus_cup: Number(e.target.value) })} /></label>
              <label className="field"><span>Vigencia visible</span><input value={goalDraft.ends_label} maxLength={40} onChange={(e) => setGoalDraft({ ...goalDraft, ends_label: e.target.value })} /></label>
            </div>
            <div className="adm-actions">
              <button type="button" className="btn btn--primary btn--small" onClick={() => void saveMonthlyGoal()} disabled={goalSaving}>
                {goalSaving ? 'Guardando…' : 'Guardar reto mensual'}
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="adm-toolbar">
            <label className="adm-search">
              <span className="sr-only">Buscar embajador o referido</span>
              <input
                type="search"
                value={query}
                placeholder="Buscar por código EMB-, embajador o cliente..."
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              className="amb-admin-select"
              value={stageFilter}
              aria-label="Filtrar referidos por etapa"
              onChange={(e) => setStageFilter(e.target.value as StageFilter)}
            >
              <option value="todas">Todas las etapas ({referrals.length})</option>
              <option value="proceso">En proceso (etapas 1–3)</option>
              <option value="pendiente_pago">Pendiente de transferir (etapa 4)</option>
              <option value="transferido">Transferidos (etapa 5)</option>
            </select>
          </div>

          <h3 className="adm-subtitle">Embajadores</h3>
          {filteredAmbassadors.length === 0 && <p className="adm-muted">No hay embajadores que coincidan con la búsqueda.</p>}
          {filteredAmbassadors.length > 0 && (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr><th>Código</th><th>Nombre</th><th>Rango actual</th><th>Pagados</th><th>Aprobado</th><th>Pendiente</th><th>Prospectos</th><th>Estado</th><th>Cobro</th></tr>
                </thead>
                <tbody>
                  {filteredAmbassadors.map((a) => {
                    const rows = byAmbassador.get(a.id) ?? [];
                    const summary = summarizeReferrals(rows);
                    const tier = tierFor(summary.paid, tiers);
                    return (
                      <tr key={a.id}>
                        <td><strong>{a.code}</strong></td>
                        <td>{a.full_name}</td>
                        <td className="adm-small">
                          <span className="adm-inline-badge">
                            <RankEmblem rank={tier.rank} size={22} />
                            <span>{tier.rank}. {tier.name} · {formatCup(tier.cup)}</span>
                          </span>
                        </td>
                        <td>{summary.paid}</td>
                        <td>{formatCup(summary.approvedCup)}</td>
                        <td>{formatCup(summary.pendingCup)}</td>
                        <td>{leadCounts[a.code] ?? 0}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn--ghost btn--small"
                            disabled={busyId === a.id}
                            onClick={() => void toggleAmbassadorStatus(a)}
                          >
                            {a.status === 'activo' ? 'Pausar' : 'Activar'}
                          </button>
                          <span className="adm-small adm-muted"><br />{a.status}</span>
                        </td>
                        <td>
                          <div className="adm-row-actions">
                            <button type="button" className="btn btn--ghost btn--small" onClick={() => void showPayout(a.id)}>Cobro</button>
                            <button
                              type="button"
                              className="btn btn--ghost btn--small"
                              disabled={busyId === a.id}
                              aria-label={`Eliminar embajador ${a.full_name}`}
                              onClick={() => setConfirmDelete(a)}
                            >
                              <Icon name="trash" size={14} />
                            </button>
                          </div>
                          {payout?.ambassadorId === a.id && (
                            <div className="amb-admin-payout" role="region" aria-label={`Datos de cobro de ${a.full_name}`}>
                              {payout.data ? (
                                <>
                                  <p><strong>Titular:</strong> {payout.data.holder}</p>
                                  <p><strong>Tarjeta CUP:</strong> •••• •••• •••• {payout.data.last4}</p>
                                  <p><strong>Teléfono:</strong> {payout.data.phone}</p>
                                  {(summaryOf(a.id).pendingCup ?? 0) > 0 ? (
                                    <button type="button" className="btn btn--primary btn--small" onClick={() => void copyCard(a.id)}>Copiar tarjeta</button>
                                  ) : (
                                    <p className="amb-admin-note">La tarjeta se copia solo cuando hay una comisión aprobada pendiente de transferir.</p>
                                  )}
                                  {cardMsg?.ambassadorId === a.id && (
                                    <p className={cardMsg.kind === 'ok' ? 'adm-ok' : 'config__error'} role={cardMsg.kind === 'err' ? 'alert' : 'status'}>{cardMsg.text}</p>
                                  )}
                                  <p className="amb-admin-note">Usa estos datos solo para la transferencia y no los copies en otro lugar.</p>
                                </>
                              ) : (
                                <p className="adm-muted">Este embajador aún no tiene datos de cobro.</p>
                              )}
                              <button type="button" className="btn btn--ghost btn--small" onClick={() => setPayout(null)}>Ocultar</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <h3 className="adm-subtitle">Clientes referidos</h3>
          {filteredReferrals.length === 0 && <p className="adm-muted">No hay referidos en este filtro.</p>}
          {filteredReferrals.length > 0 && (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr><th>Registro</th><th>Embajador</th><th>Cliente</th><th>Etapa</th><th>Comisión</th><th>Transferencia</th></tr>
                </thead>
                <tbody>
                  {filteredReferrals.map((r) => {
                    const a = nameOf.get(r.ambassador_id);
                    return (
                      <tr key={r.id}>
                        <td className="adm-small">{shortDate(r.created_at)}</td>
                        <td className="adm-small">{a ? `${a.code} · ${a.full_name}` : '-'}</td>
                        <td>{r.client_name}<br /><span className="adm-small">{[r.client_business, r.note].filter(Boolean).join(' · ')}</span></td>
                        <td>
                          <select
                            className="amb-admin-select"
                            value={r.stage}
                            disabled={busyId === r.id}
                            aria-label={`Etapa de ${r.client_name}`}
                            onChange={(e) => void changeStage(r, Number(e.target.value))}
                          >
                            {AMBASSADOR_STAGES.map((s) => (
                              <option key={s.stage} value={s.stage}>{s.stage}. {s.label}</option>
                            ))}
                          </select>
                        </td>
                        <td>{r.commission_cup !== null ? formatCup(r.commission_cup) : '-'}</td>
                        <td className="adm-small">{r.transfer_sent_at ? shortDate(r.transfer_sent_at) : '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
