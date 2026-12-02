import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { BAZAR_PRIMARY_URL } from '../lib/bazarHost';
import { BazarIcon as Icon } from '../components/BazarIcon';
import {
  adminApplyBazarCredit,
  adminListBazarBusinesses,
  adminListBazarRecharges,
  adminRejectBazarRecharge,
  adminSetBazarWallets,
  adminWalletReconciliation,
  formatBaz,
  formatBazr,
  newBazarOperationId,
  permanenceSummary,
  publicStoreUrl,
  setBazarBusinessFlags,
  type BazarBusiness,
  type BazarCreditEntry,
  type BazarWalletReconciliationRow,
} from '../lib/bazar';
import { logAdminAction } from '../lib/audit';
import { notifyAdminToast } from './AdminToast';

export function BazarAdmin() {
  const [businesses, setBusinesses] = useState<BazarBusiness[]>([]);
  const [recharges, setRecharges] = useState<(BazarCreditEntry & { business_name?: string; business_slug?: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [creditTarget, setCreditTarget] = useState<BazarBusiness | null>(null);
  const [creditWallet, setCreditWallet] = useState<'bazr' | 'baz'>('bazr');
  const [creditAmount, setCreditAmount] = useState('3000');
  const [creditCycle, setCreditCycle] = useState('tokens_3000');
  const [creditNote, setCreditNote] = useState('');
  const [setTarget, setSetTarget] = useState<BazarBusiness | null>(null);
  const [directBazr, setDirectBazr] = useState('');
  const [directBaz, setDirectBaz] = useState('');
  const [directNote, setDirectNote] = useState('');
  // One wallet mutation at a time; each intent keeps its operation id across retries (server replays, no double credit).
  const walletLock = useRef(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const operations = useRef(new Map<string, string>());
  const operationFor = (intent: string) => {
    const known = operations.current.get(intent);
    if (known) return known;
    const id = newBazarOperationId();
    operations.current.set(intent, id);
    return id;
  };
  const [reconciliation, setReconciliation] = useState<BazarWalletReconciliationRow[] | null>(null);

  const runWalletAction = async (key: string, action: () => Promise<void>) => {
    if (walletLock.current) return;
    walletLock.current = true;
    setBusyKey(key);
    try {
      await action();
    } catch (err) {
      notifyAdminToast('err', err instanceof Error ? err.message : 'Operación no completada.');
    } finally {
      walletLock.current = false;
      setBusyKey(null);
    }
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [b, r] = await Promise.all([adminListBazarBusinesses(), adminListBazarRecharges()]);
      setBusinesses(b);
      setRecharges(r);
    } catch (err) {
      notifyAdminToast('err', err instanceof Error ? err.message : 'No pudimos cargar las cuentas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filtered = businesses.filter((b) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${b.name} ${b.slug} ${b.province} ${b.contact_email} ${b.categories.join(' ')}`.toLowerCase().includes(q);
  });

  const pendingRecharges = recharges.filter((r) => r.status === 'pendiente');

  const handleApplyCredit = async (e: FormEvent) => {
    e.preventDefault();
    if (!creditTarget) return;
    const target = creditTarget;
    const amt = Number(creditAmount);
    const intent = `credit:${target.id}:${creditWallet}:${amt}:${creditCycle}`;
    await runWalletAction('credit', async () => {
      await adminApplyBazarCredit({
        businessId: target.id,
        amount: amt,
        wallet: creditWallet,
        operationId: operationFor(intent),
        cycleId: creditCycle,
        note: creditNote.trim() || `Recarga aprobada (${creditWallet.toUpperCase()} · ${creditCycle})`,
      });
      operations.current.delete(intent);
      void logAdminAction('bazar', 'acreditar_saldo', `${target.slug}: +${amt} ${creditWallet.toUpperCase()}`);
      notifyAdminToast('ok', `Acreditados ${amt} ${creditWallet.toUpperCase()} a ${target.name}.`);
      setCreditTarget(null);
      setCreditNote('');
      await loadAll();
    });
  };

  const handleDirectWallets = async (e: FormEvent) => {
    e.preventDefault();
    if (!setTarget) return;
    const target = setTarget;
    const bazr = Number(directBazr);
    const baz = Number(directBaz);
    const expectedBazr = Number(target.bazr_credits ?? 0);
    const expectedBaz = Number(target.baz_credits ?? 0);
    const intent = `set:${target.id}:${expectedBazr}:${expectedBaz}:${bazr}:${baz}`;
    await runWalletAction('set', async () => {
      await adminSetBazarWallets({
        businessId: target.id, bazr, baz, expectedBazr, expectedBaz, operationId: operationFor(intent), note: directNote,
      });
      operations.current.delete(intent);
      void logAdminAction('bazar', 'ajustar_billeteras', `${target.slug}: BAZR ${expectedBazr}→${bazr}, BAZ ${expectedBaz}→${baz}`);
      const delta = (next: number, prev: number) => { const d = Math.round((next - prev) * 100) / 100; return `${d >= 0 ? '+' : ''}${d}`; };
      notifyAdminToast('ok', `Saldos de ${target.name}: BAZR ${delta(bazr, expectedBazr)}, BAZ ${delta(baz, expectedBaz)} (registrados en el libro).`);
      setSetTarget(null);
      setDirectNote('');
      await loadAll();
    });
  };

  const approveRecharge = (r: BazarCreditEntry & { business_name?: string }) => runWalletAction(`approve:${r.id}`, async () => {
    const wallet = r.wallet === 'baz' ? 'baz' : 'bazr';
    await adminApplyBazarCredit({
      businessId: r.business_id,
      amount: Number(r.amount_cup),
      wallet,
      operationId: operationFor(`approve:${r.id}`),
      requestId: r.id,
      cycleId: r.cycle_id || 'libre',
      note: `Recarga aprobada ${r.reference}`,
    });
    void logAdminAction('bazar', 'aprobar_recarga', `${r.reference}: +${r.amount_cup} ${wallet.toUpperCase()}`);
    notifyAdminToast('ok', `Recarga ${r.reference} acreditada (${wallet.toUpperCase()}).`);
    await loadAll();
  });

  const rejectRecharge = (r: BazarCreditEntry) => runWalletAction(`reject:${r.id}`, async () => {
    const reason = window.prompt(`Motivo del rechazo de ${r.reference} (mínimo 5 caracteres):`)?.trim() ?? '';
    if (!reason) return;
    await adminRejectBazarRecharge(r.id, operationFor(`reject:${r.id}`), reason);
    void logAdminAction('bazar', 'rechazar_recarga', `${r.reference}: ${reason}`);
    notifyAdminToast('ok', `Solicitud ${r.reference} rechazada.`);
    await loadAll();
  });

  const runReconciliation = () => runWalletAction('reconcile', async () => {
    setReconciliation(await adminWalletReconciliation());
  });
  const driftRows = (reconciliation ?? []).filter((row) => Number(row.drift) !== 0 || Number(row.chain_breaks) !== 0);
  const businessName = (id: string) => businesses.find((b) => b.id === id)?.name ?? id;

  return (
    <section className="adm-card">
      <div className="adm-section-head">
        <div>
          <h2>Comercios y cuentas</h2>
          <p className="adm-small adm-muted">
            Cuentas, comercios y solicitudes de recarga.
          </p>
        </div>
        <div className="btn-row">
          <a href={BAZAR_PRIMARY_URL} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--small">
            <Icon name="external" size={14} /> Abrir Bazar
          </a>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => void loadAll()}>
            Recargar
          </button>
          <button type="button" className="btn btn--ghost btn--small" disabled={busyKey !== null} onClick={() => void runReconciliation()}>
            {busyKey === 'reconcile' ? 'Conciliando…' : 'Conciliar libro'}
          </button>
        </div>
      </div>

      {reconciliation && (
        <div role="status" className="adm-small" style={{ marginBottom: 16 }}>
          {driftRows.length === 0
            ? `Libro conciliado: ${reconciliation.length} billeteras sin diferencias.`
            : `${driftRows.length} billetera(s) con diferencias: ${driftRows.map((row) => `${businessName(row.business_id)} ${row.wallet.toUpperCase()} ${Number(row.drift) >= 0 ? '+' : ''}${row.drift}`).join(' · ')}`}
        </div>
      )}

      <div className="adm-mini-stats">
        <div className="adm-mini-stat">
          <span className="adm-small adm-muted">Negocios registrados</span>
          <strong>{businesses.length}</strong>
        </div>
        <div className="adm-mini-stat">
          <span className="adm-small adm-muted">Activos</span>
          <strong>{businesses.filter((b) => b.status === 'activo' || b.status === 'por_vencer').length}</strong>
        </div>
        <div className="adm-mini-stat">
          <span className="adm-small adm-muted">Pausados</span>
          <strong>{businesses.filter((b) => b.status === 'pausado').length}</strong>
        </div>
        <div className="adm-mini-stat">
          <span className="adm-small adm-muted">Recargas pendientes</span>
          <strong>{pendingRecharges.length}</strong>
        </div>
      </div>

      {pendingRecharges.length > 0 && (
        <div style={{ marginBottom: 22 }}>
          <h3 className="adm-subtitle">Solicitudes de recarga pendientes ({pendingRecharges.length})</h3>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Referencia</th>
                  <th>Negocio</th>
                  <th>Cantidad</th>
                  <th>Tipo</th>
                  <th>Nota</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {pendingRecharges.map((r) => {
                  const targetWallet = r.wallet === 'baz' ? 'baz' : 'bazr';
                  return (
                    <tr key={r.id}>
                      <td><strong>{r.reference}</strong></td>
                      <td>{r.business_name || r.business_id}</td>
                      <td><strong>{Number(r.amount_cup).toLocaleString('es-ES')} {targetWallet.toUpperCase()}</strong></td>
                      <td>{r.cycle_id || 'libre'}</td>
                      <td className="adm-small">{r.note || '-'}</td>
                      <td>
                        <div className="adm-row-actions">
                          <button
                            type="button"
                            className="btn btn--primary btn--small"
                            disabled={busyKey !== null}
                            aria-busy={busyKey === `approve:${r.id}`}
                            onClick={() => void approveRecharge(r)}
                          >
                            {busyKey === `approve:${r.id}` ? 'Acreditando…' : 'Aprobar y acreditar'}
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--small"
                            disabled={busyKey !== null}
                            onClick={() => void rejectRecharge(r)}
                          >
                            Rechazar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="adm-toolbar">
        <label className="adm-search">
          <span className="sr-only">Buscar negocio en Bazar</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar negocio por nombre, slug, correo o provincia..."
          />
        </label>
      </div>

      {loading ? (
        <p className="adm-muted">Cargando negocios del Bazar...</p>
      ) : filtered.length === 0 ? (
        <p className="adm-muted">No hay negocios registrados en este filtro todavía.</p>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Negocio</th>
                <th>Rubro / Ubicación</th>
                <th>Saldo y Permanencia</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b) => {
                const perm = permanenceSummary(b);
                return (
                  <tr key={b.id}>
                    <td>
                      <strong>{b.name}</strong>
                      <br />
                      <a href={publicStoreUrl(b)} target="_blank" rel="noopener noreferrer" className="adm-small">
                        {b.catalog_mode === 'external' ? b.external_url : publicStoreUrl(b)}
                      </a>
                      <br />
                      <span className="adm-small adm-muted">{b.contact_email} · {b.whatsapp_phone}</span>
                    </td>
                    <td className="adm-small">
                      {b.categories.join(', ')}
                      <br />
                      {[b.municipality, b.province, b.country].filter(Boolean).join(', ')}
                    </td>
                    <td>
                      <strong>{formatBazr(perm.bazrCredits)}</strong> · <strong>{formatBaz(perm.bazCredits)}</strong>
                      <br />
                      <span className="adm-small">{perm.daysLeft} días · {perm.dailyRateBazr}/día · estilo {b.store_style || 'clasico'}</span>
                    </td>
                    <td>
                      <span className={`adm-status-pill adm-status-pill--${b.status === 'activo' ? 'cerrado' : 'nuevo'}`}>
                        {b.status}
                      </span>
                      {b.verified && <><br /><span className="adm-small">✓ Verificado</span></>}
                    </td>
                    <td>
                      <div className="adm-row-actions">
                        <button
                          type="button"
                          className="btn btn--primary btn--small"
                          onClick={() => setCreditTarget(b)}
                        >
                          + Acreditar
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={() => {
                            setSetTarget(b);
                            // Start from the exact current balances (no rounding, no preset amounts).
                            setDirectBazr(String(Number(b.bazr_credits ?? 0)));
                            setDirectBaz(String(Number(b.baz_credits ?? 0)));
                            setDirectNote('');
                          }}
                        >
                          Fijar saldos
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={async () => {
                            await setBazarBusinessFlags(b.id, { verified: !b.verified });
                            await loadAll();
                          }}
                        >
                          {b.verified ? 'Quitar verif.' : 'Verificar'}
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={async () => {
                            const next = b.status === 'suspendido' ? 'activo' : 'suspendido';
                            await setBazarBusinessFlags(b.id, { status: next });
                            await loadAll();
                          }}
                        >
                          {b.status === 'suspendido' ? 'Reactivar' : 'Suspender'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {creditTarget && (
        <div className="adm-modal-backdrop" onClick={() => setCreditTarget(null)}>
          <form className="adm-card adm-modal" onSubmit={handleApplyCredit} onClick={(e) => e.stopPropagation()}>
            <h3>Acreditar saldo · {creditTarget.name}</h3>
            <label className="adm-field">
              <span>Billetera destino</span>
              <select value={creditWallet} onChange={(e) => setCreditWallet(e.target.value as 'bazr' | 'baz')}>
                <option value="bazr">BAZR (100/día + incluye 10x BAZ acumulativos)</option>
                <option value="baz">BAZ (Herramientas y Modo Agente acumulativos)</option>
              </select>
            </label>
            <label className="adm-field">
              <span>Cantidad de {creditWallet.toUpperCase()}</span>
              <input type="number" min="1" max="10000000" step="0.01" required value={creditAmount} onChange={(e) => setCreditAmount(e.target.value)} />
            </label>
            {creditWallet === 'bazr' && (
              <label className="adm-field">
                <span>Referencia de paquete acumulativo</span>
                <select value={creditCycle} onChange={(e) => setCreditCycle(e.target.value)}>
                  <option value="tokens_custom">Compra libre (+10x BAZ incluido)</option>
                  <option value="tokens_3000">3,000 BAZR (+30,000 BAZ · 30 días)</option>
                  <option value="tokens_6000">6,000 BAZR (+60,000 BAZ · 60 días)</option>
                  <option value="tokens_15000">15,000 BAZR (+150,000 BAZ · 150 días)</option>
                </select>
              </label>
            )}
            <label className="adm-field">
              <span>Nota interna</span>
              <input type="text" value={creditNote} onChange={(e) => setCreditNote(e.target.value)} placeholder="Transferencia verificada..." />
            </label>
            <div className="btn-row" style={{ marginTop: 12 }}>
              <button type="submit" className="btn btn--primary" disabled={busyKey !== null}>{busyKey === 'credit' ? 'Acreditando…' : `Acreditar ${creditWallet.toUpperCase()}`}</button>
              <button type="button" className="btn btn--ghost" onClick={() => setCreditTarget(null)}>Cancelar</button>
            </div>
          </form>
        </div>
      )}

      {setTarget && (
        <div className="adm-modal-backdrop" onClick={() => setSetTarget(null)}>
          <form className="adm-card adm-modal" onSubmit={handleDirectWallets} onClick={(e) => e.stopPropagation()}>
            <h3>Fijar saldos exactos · {setTarget.name}</h3>
            <p className="adm-small adm-muted">
              Saldo actual: {formatBazr(Number(setTarget.bazr_credits ?? 0))} · {formatBaz(Number(setTarget.baz_credits ?? 0))}.
              Se registra la diferencia de cada billetera en el libro contable; si el saldo cambió mientras editabas, se rechaza.
            </p>
            <label className="adm-field">
              <span>BAZR (Permanencia)</span>
              <input type="number" min="0" max="10000000" step="0.01" required value={directBazr} onChange={(e) => setDirectBazr(e.target.value)} />
            </label>
            <label className="adm-field">
              <span>BAZ (Uso y Modo Agente)</span>
              <input type="number" min="0" max="100000000" step="0.01" required value={directBaz} onChange={(e) => setDirectBaz(e.target.value)} />
            </label>
            <label className="adm-field">
              <span>Motivo en libro contable (obligatorio)</span>
              <input type="text" required minLength={5} maxLength={240} value={directNote} onChange={(e) => setDirectNote(e.target.value)} />
            </label>
            <div className="btn-row" style={{ marginTop: 12 }}>
              <button type="submit" className="btn btn--primary" disabled={busyKey !== null}>{busyKey === 'set' ? 'Guardando…' : 'Guardar saldos'}</button>
              <button type="button" className="btn btn--ghost" onClick={() => setSetTarget(null)}>Cancelar</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
