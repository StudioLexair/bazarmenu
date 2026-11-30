import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import {
  adminApplyBazarCredit,
  adminListBazarBusinesses,
  adminListBazarRecharges,
  formatMoneyCup,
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
  const [creditAmount, setCreditAmount] = useState('2500');
  const [creditCycle, setCreditCycle] = useState('mensual');
  const [creditNote, setCreditNote] = useState('');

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
        note: creditNote.trim() || `Recarga aprobada (${creditCycle})`,
      });
      void logAdminAction('bazar', 'acreditar_permanencia', `${creditTarget.slug}: +${amt} CUP`);
      notifyAdminToast('ok', `Acreditados ${amt} CUP a ${creditTarget.name}.`);
      setCreditTarget(null);
      setCreditNote('');
      await loadAll();
    } catch (err) {
      notifyAdminToast('err', err instanceof Error ? err.message : 'Error acreditando saldo');
    }
  };

  return (
    <section className="adm-card">
      <div className="adm-section-head">
        <div>
          <h2>Bazar Studio Lexair · Comercios y Permanencia</h2>
          <p className="adm-small adm-muted">
            Administra los negocios registrados en /bazar, verifica tiendas y aprueba recargas de créditos en CUP.
          </p>
        </div>
        <div className="btn-row">
          <a href="/bazar" target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--small">
            <Icon name="external" size={14} /> Abrir /bazar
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
                  <th>Monto</th>
                  <th>Ciclo</th>
                  <th>Nota</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {pendingRecharges.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.reference}</strong></td>
                    <td>{r.business_name || r.business_id}</td>
                    <td><strong>{Number(r.amount_cup).toLocaleString('es-ES')} CUP</strong></td>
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
                          });
                          notifyAdminToast('ok', `Recarga ${r.reference} acreditada.`);
                          await loadAll();
                        }}
                      >
                        Aprobar y acreditar
                      </button>
                    </td>
                  </tr>
                ))}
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
                        {b.catalog_mode === 'external' ? b.external_url : `/bazar/tienda/${b.slug}`}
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
                      <strong>{formatMoneyCup(perm.creditsCup)}</strong>
                      <br />
                      <span className="adm-small">{perm.daysLeft} días · {perm.dailyRateCup.toFixed(2)}/día</span>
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
                          + Acreditar CUP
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
            <h3>Acreditar permanencia · {creditTarget.name}</h3>
            <label className="adm-field">
              <span>Monto en CUP</span>
              <input type="number" min="50" step="1" required value={creditAmount} onChange={(e) => setCreditAmount(e.target.value)} />
            </label>
            <label className="adm-field">
              <span>Ciclo / Tarifa diaria</span>
              <select value={creditCycle} onChange={(e) => setCreditCycle(e.target.value)}>
                <option value="libre">Recarga libre (mantiene tarifa actual)</option>
                <option value="mensual">Mensual (83,33 CUP/día)</option>
                <option value="trimestral">Trimestral -10% (75,00 CUP/día)</option>
                <option value="semestral">Semestral -17% (69,44 CUP/día)</option>
                <option value="anual">Anual -25% (61,64 CUP/día)</option>
              </select>
            </label>
            <label className="adm-field">
              <span>Nota interna</span>
              <input type="text" value={creditNote} onChange={(e) => setCreditNote(e.target.value)} placeholder="Transferencia verificada..." />
            </label>
            <div className="btn-row" style={{ marginTop: 12 }}>
              <button type="submit" className="btn btn--primary">Acreditar saldo</button>
              <button type="button" className="btn btn--ghost" onClick={() => setCreditTarget(null)}>Cancelar</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
