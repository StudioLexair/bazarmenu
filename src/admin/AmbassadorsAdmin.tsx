// Pestaña «Embajadores» de /admin: embajadores, rango, comisiones y etapas de cada cliente referido.
// Solo el administrador puede aprobar comisiones (etapa 4) y registrar la transferencia (etapa 5).
// La base fija la comisión y las fechas; esta pantalla solo cambia la etapa.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSupabase } from '../lib/supabase';
import { formatCup } from '../data/repo';
import { shortDate } from '../components/portal/format';
import {
  AMBASSADOR_STAGES,
  ambassadorErrorMessage,
  commissionForNextPayment,
  copyCardForTransfer,
  listAmbassadorsAdmin,
  listReferralsAdmin,
  loadPayoutForAdmin,
  setReferralStage,
  summarizeReferrals,
  tierFor,
  type AmbassadorAdminRow,
  type PayoutForAdmin,
  type Referral,
} from '../lib/ambassadors';
import '../embajadores.css';

type ReferralAdmin = Referral & { ambassador_id: string };

export function AmbassadorsAdmin() {
  const [ambassadors, setAmbassadors] = useState<AmbassadorAdminRow[]>([]);
  const [referrals, setReferrals] = useState<ReferralAdmin[]>([]);
  const [leadCounts, setLeadCounts] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [payout, setPayout] = useState<{ ambassadorId: string; data: PayoutForAdmin | null } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cardMsg, setCardMsg] = useState<{ ambassadorId: string; kind: 'ok' | 'err'; text: string } | null>(null);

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

  const nameOf = useMemo(() => new Map(ambassadors.map((a) => [a.id, a])), [ambassadors]);
  const summaryOf = (ambassadorId: string) => summarizeReferrals(byAmbassador.get(ambassadorId) ?? []);

  const changeStage = async (r: ReferralAdmin, stage: number) => {
    if (stage === r.stage) return;
    const ambassador = nameOf.get(r.ambassador_id);
    const who = ambassador ? `${ambassador.full_name} (${ambassador.code})` : 'este embajador';
    if (stage >= 4 && r.stage < 4) {
      const paidBefore = summarizeReferrals(byAmbassador.get(r.ambassador_id) ?? []).paid;
      const cup = formatCup(commissionForNextPayment(paidBefore));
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
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'No pudimos actualizar la etapa.' });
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
      <h2>Embajadores</h2>
      <p className="adm-muted">
        La comisión se aprueba solo cuando el cliente pagó (etapa 4). Al transferir, marca la etapa 5.
        Los datos de cobro aparecen solo al pulsar «Datos de cobro».
      </p>
      {msg && <p className={msg.kind === 'ok' ? 'adm-ok' : 'config__error'} role={msg.kind === 'err' ? 'alert' : 'status'}>{msg.text}</p>}

      <h3 className="adm-subtitle">Embajadores</h3>
      {ambassadors.length === 0 && <p className="adm-muted">Todavía no hay embajadores registrados.</p>}
      {ambassadors.length > 0 && (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr><th>Código</th><th>Nombre</th><th>Rango</th><th>Pagados</th><th>Comisión aprobada</th><th>Pendiente de transferir</th><th>Prospectos</th><th>Cobro</th></tr>
            </thead>
            <tbody>
              {ambassadors.map((a) => {
                const rows = byAmbassador.get(a.id) ?? [];
                const summary = summarizeReferrals(rows);
                const tier = tierFor(summary.paid);
                return (
                  <tr key={a.id}>
                    <td><strong>{a.code}</strong>{a.status !== 'activo' && <span className="adm-small"><br />{a.status}</span>}</td>
                    <td>{a.full_name}</td>
                    <td className="adm-small">{tier.rank}. {tier.name} · {formatCup(tier.cup)}</td>
                    <td>{summary.paid}</td>
                    <td>{formatCup(summary.approvedCup)}</td>
                    <td>{formatCup(summary.pendingCup)}</td>
                    <td>{leadCounts[a.code] ?? 0}</td>
                    <td>
                      <button type="button" className="btn btn--ghost btn--small" onClick={() => void showPayout(a.id)}>Datos de cobro</button>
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
      {referrals.length === 0 && <p className="adm-muted">Todavía no hay clientes referidos.</p>}
      {referrals.length > 0 && (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr><th>Registro</th><th>Embajador</th><th>Cliente</th><th>Etapa</th><th>Comisión</th><th>Transferencia</th></tr>
            </thead>
            <tbody>
              {referrals.map((r) => {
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
    </section>
  );
}
