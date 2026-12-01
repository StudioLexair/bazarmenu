import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BAZAR_PRIMARY_URL } from '../lib/bazarHost';
import { BazarIcon as Icon } from '../components/BazarIcon';
import {
  adminApplyBazarCredit,
  adminListBazarBusinesses,
  adminListBazarRecharges,
  adminSetBazarWallets,
  formatBaz,
  formatBazr,
  permanenceSummary,
  publicStoreUrl,
  updateBazarBusiness,
  type BazarBusiness,
  type BazarCreditEntry,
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
  const [directBazr, setDirectBazr] = useState('75000');
  const [directBaz, setDirectBaz] = useState('750000');
  const [directNote, setDirectNote] = useState('Ajuste admin Studio Lexair');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [b, r] = await Promise.all([adminListBazarBusinesses(), adminListBazarRecharges()]);
      setBusinesses(b);
      setRecharges(r);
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
    const amt = Number(creditAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    try {
      await adminApplyBazarCredit({
        businessId: creditTarget.id,
        amountCup: amt,
        cycleId: creditCycle,
        note: creditNote.trim() || `Recarga aprobada (${creditWallet.toUpperCase()} · ${creditCycle})`,
        wallet: creditWallet,
      });
      void logAdminAction('bazar', 'acreditar_saldo', `${creditTarget.slug}: +${amt} ${creditWallet.toUpperCase()}`);
      notifyAdminToast('ok', `Acreditados ${amt} ${creditWallet.toUpperCase()} a ${creditTarget.name}.`);
      setCreditTarget(null);
      setCreditNote('');
      await loadAll();
    } catch (err) {
      notifyAdminToast('err', err instanceof Error ? err.message : 'Error acreditando saldo');
    }
  };

  const handleDirectWallets = async (e: FormEvent) => {
    e.preventDefault();
    if (!setTarget) return;
    const bazr = Math.max(0, Number(directBazr || 0));
    const baz = Math.max(0, Number(directBaz || 0));
    try {
      await adminSetBazarWallets(setTarget.id, bazr, baz, directNote.trim() || 'Ajuste admin');
      void logAdminAction('bazar', 'ajustar_billeteras', `${setTarget.slug}: BAZR=${bazr}, BAZ=${baz}`);
      notifyAdminToast('ok', `Saldos de ${setTarget.name} fijados en ${bazr} BAZR y ${baz} BAZ.`);
      setSetTarget(null);
      await loadAll();
    } catch (err) {
      notifyAdminToast('err', err instanceof Error ? err.message : 'Error ajustando billeteras');
    }
  };

  return (
    <section className="adm-card">
      <div className="adm-section-head">
        <div>
          <h2>Bazar · Comercios y Tokens (BAZR / BAZ)</h2>
          <p className="adm-small adm-muted">
            Administra los negocios registrados en Bazar (bazarmenu.pages.dev), verifica tiendas, aprueba compras de tokens (1 BAZR = 10 BAZ) y ajusta saldos BAZR (100/día) y BAZ acumulativos.
          </p>
        </div>
        <div className="btn-row">
          <a href={BAZAR_PRIMARY_URL} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--small">
            <Icon name="external" size={14} /> Abrir Bazar
          </a>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => void loadAll()}>
            Recargar
          </button>
        </div>
      </div>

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
                  const targetWallet = r.wallet === 'baz' || r.cycle_id === 'baz_pack' ? 'baz' : 'bazr';
                  return (
                    <tr key={r.id}>
                      <td><strong>{r.reference}</strong></td>
                      <td>{r.business_name || r.business_id}</td>
                      <td><strong>{Number(r.amount_cup).toLocaleString('es-ES')} {targetWallet.toUpperCase()}</strong></td>
                      <td>{r.cycle_id || 'libre'}</td>
                      <td className="adm-small">{r.note || '-'}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn--primary btn--small"
                          onClick={async () => {
                            await adminApplyBazarCredit({
                              businessId: r.business_id,
                              amountCup: Number(r.amount_cup),
                              cycleId: r.cycle_id || 'libre',
                              note: `Recarga aprobada ${r.reference}`,
                              requestId: r.id,
                              wallet: targetWallet,
                            });
                            notifyAdminToast('ok', `Recarga ${r.reference} acreditada (${targetWallet.toUpperCase()}).`);
                            await loadAll();
                          }}
                        >
                          Aprobar y acreditar
                        </button>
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
                            setDirectBazr(String(Math.round(Number(b.bazr_credits ?? b.credits_cup ?? 700))));
                            setDirectBaz(String(Math.round(Number(b.baz_credits ?? 7000))));
                          }}
                        >
                          Fijar saldos
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={async () => {
                            await updateBazarBusiness(b.id, { verified: !b.verified });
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
                            await updateBazarBusiness(b.id, { status: next });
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
              <input type="number" min="1" step="1" required value={creditAmount} onChange={(e) => setCreditAmount(e.target.value)} />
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
              <button type="submit" className="btn btn--primary">Acreditar {creditWallet.toUpperCase()}</button>
              <button type="button" className="btn btn--ghost" onClick={() => setCreditTarget(null)}>Cancelar</button>
            </div>
          </form>
        </div>
      )}

      {setTarget && (
        <div className="adm-modal-backdrop" onClick={() => setSetTarget(null)}>
          <form className="adm-card adm-modal" onSubmit={handleDirectWallets} onClick={(e) => e.stopPropagation()}>
            <h3>Fijar saldos exactos · {setTarget.name}</h3>
            <label className="adm-field">
              <span>BAZR (Permanencia)</span>
              <input type="number" min="0" step="1" required value={directBazr} onChange={(e) => setDirectBazr(e.target.value)} />
            </label>
            <label className="adm-field">
              <span>BAZ (Uso y Modo Agente)</span>
              <input type="number" min="0" step="1" required value={directBaz} onChange={(e) => setDirectBaz(e.target.value)} />
            </label>
            <label className="adm-field">
              <span>Motivo en libro contable</span>
              <input type="text" value={directNote} onChange={(e) => setDirectNote(e.target.value)} />
            </label>
            <div className="btn-row" style={{ marginTop: 12 }}>
              <button type="submit" className="btn btn--primary">Guardar saldos</button>
              <button type="button" className="btn btn--ghost" onClick={() => setSetTarget(null)}>Cancelar</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
