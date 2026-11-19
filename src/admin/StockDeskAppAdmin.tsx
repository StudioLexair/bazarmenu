// Consola aislada dentro de /admin para gestionar planes CUP/USD, eventos de descuento,
// pedidos, licencias .licencia, sincronización POS y carga de datos de StockDesk en su
// propia base de datos (bfuywgwaabzigghhonyq · stockdesk-licencias), sin unirla con Studio Lexair.
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { formatCup } from '../data/repo';
import { useUsdRate } from '../data/settings';
import { logAdminAction } from '../lib/audit';
import { notifyAdminToast } from './AdminToast';
import {
  batchSetStockDeskCatalogState,
  deleteStockDeskDiscountEvent,
  emitStockDeskLicense,
  fetchStockDeskAdminOverview,
  importStockDeskAppPayload,
  inspectStockDeskPosSnapshot,
  saveStockDeskDiscountEvent,
  toggleStockDeskDiscountEvent,
  toggleStockDeskNativeDevice,
  updateStockDeskCupPlan,
  updateStockDeskLicenseStatus,
  updateStockDeskOrderStatus,
  updateStockDeskUsdPlan,
  type StockDeskAdminOverview,
  type StockDeskCatalogRowAdmin,
  type StockDeskDiscountRowAdmin,
  type StockDeskUsdPlanAdmin,
} from '../lib/stockdeskAdmin';
import {
  DEFAULT_STOCKDESK_USD_CUP,
  formatUsdAmount,
  modalityMeta,
  STOCKDESK_MODALITIES,
  type DiscountBannerTheme,
  type StockDeskModality,
} from '../lib/stockdeskCatalog';

export type StockDeskAdminSubTab = 'planes' | 'descuentos' | 'licencias' | 'datos' | 'auditoria';

const BANNER_THEMES: Array<{ id: DiscountBannerTheme; label: string }> = [
  { id: 'naranja', label: 'Naranja StockDesk' },
  { id: 'esmeralda', label: 'Esmeralda Oferta' },
  { id: 'dorado', label: 'Dorado VIP' },
  { id: 'carmesi', label: 'Carmesí Flash' },
  { id: 'oscuro', label: 'Oscuro Nocturno' },
];

function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60_000);
  return local.toISOString().slice(0, 16);
}

function fromDatetimeLocal(val: string): string | null {
  if (!val.trim()) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function StockDeskAppAdmin({
  initialSubTab = 'planes',
}: {
  initialSubTab?: StockDeskAdminSubTab;
} = {}) {
  const usdRate = useUsdRate(DEFAULT_STOCKDESK_USD_CUP);
  const [subTab, setSubTab] = useState<StockDeskAdminSubTab>(initialSubTab);
  const [modalityFilter, setModalityFilter] = useState<'all' | StockDeskModality>('all');
  const [data, setData] = useState<StockDeskAdminOverview | null>(null);
  const [cupDrafts, setCupDrafts] = useState<StockDeskCatalogRowAdmin[]>([]);
  const [usdDrafts, setUsdDrafts] = useState<StockDeskUsdPlanAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Estado del creador/editor de eventos de descuento
  const [editingEvId, setEditingEvId] = useState<string | null>(null);
  const [evTitulo, setEvTitulo] = useState('');
  const [evSubtitulo, setEvSubtitulo] = useState('');
  const [evBadge, setEvBadge] = useState('-20% HOY');
  const [evTema, setEvTema] = useState<DiscountBannerTheme>('naranja');
  const [evTipo, setEvTipo] = useState<'porcentaje' | 'monto_cup'>('porcentaje');
  const [evValor, setEvValor] = useState('20');
  const [evFamilias, setEvFamilias] = useState<string[]>(['esencial', 'profesional', 'negocio']);
  const [evModalidades, setEvModalidades] = useState<string[]>(['mensual', 'trimestral', 'semestral', 'anual', 'vitalicia']);
  const [evCupon, setEvCupon] = useState('');
  const [evStarts, setEvStarts] = useState('');
  const [evEnds, setEvEnds] = useState('');
  const [evLimite, setEvLimite] = useState('');
  const [evPrioridad, setEvPrioridad] = useState('10');
  const [evContador, setEvContador] = useState(true);
  const [evActivo, setEvActivo] = useState(true);

  // Estado de emisión rápida de licencias
  const [emitPlan, setEmitPlan] = useState('profesional-v');
  const [emitCupos, setEmitCupos] = useState('');
  const [lastEmittedCode, setLastEmittedCode] = useState<string | null>(null);

  // Estado de carga / inspección de datos POS aislados
  const [inspectedSnap, setInspectedSnap] = useState<{
    user_id: string;
    business_name: string;
    updated_at: string;
    data_json: Record<string, unknown>;
  } | null>(null);
  const [importKind, setImportKind] = useState<'pos_snapshot' | 'external_order'>('pos_snapshot');
  const [importUserId, setImportUserId] = useState('');
  const [importBizName, setImportBizName] = useState('');
  const [importJsonText, setImportJsonText] = useState('');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const applyOverview = useCallback((ov: StockDeskAdminOverview) => {
    setData(ov);
    setCupDrafts(ov.catalogo ?? []);
    setUsdDrafts(ov.planesUsd ?? []);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const ov = await fetchStockDeskAdminOverview();
      applyOverview(ov);
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo cargar StockDesk.' });
    } finally {
      setLoading(false);
    }
  }, [applyOverview]);

  useEffect(() => {
    void load();
  }, [load]);

  const patchCupDraft = (code: string, patch: Partial<StockDeskCatalogRowAdmin>) => {
    setCupDrafts((cur) => cur.map((r) => (r.code === code ? { ...r, ...patch } : r)));
  };

  const patchUsdDraft = (code: string, patch: Partial<StockDeskUsdPlanAdmin>) => {
    setUsdDrafts((cur) => cur.map((r) => (r.code === code ? { ...r, ...patch } : r)));
  };

  const onSaveCupPlan = async (plan: StockDeskCatalogRowAdmin) => {
    setBusyKey(`cup:${plan.code}`);
    setMsg(null);
    try {
      const res = await updateStockDeskCupPlan(plan);
      applyOverview(res.overview);
      void logAdminAction('stockdesk', 'editar_plan_cup', `${plan.code}: ${plan.precio_cup} CUP (${plan.estado})`);
      const okMsg = `Plan «${plan.nombre} (${plan.modalidad})» guardado en StockDesk DB: ${formatCup(plan.precio_cup)}.`;
      setMsg({ kind: 'ok', text: okMsg });
      notifyAdminToast('ok', okMsg);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Error guardando plan CUP.';
      setMsg({ kind: 'err', text: errMsg });
      notifyAdminToast('err', errMsg);
    } finally {
      setBusyKey(null);
    }
  };

  const onBatchState = async (estado: 'disponible' | 'en_preparacion') => {
    setBusyKey(`batch:${estado}`);
    setMsg(null);
    try {
      const res = await batchSetStockDeskCatalogState(estado);
      applyOverview(res.overview);
      void logAdminAction('stockdesk', 'estado_catalogo_lote', estado);
      const okMsg = estado === 'disponible'
        ? 'Todos los planes CUP marcados como DISPONIBLES para compra directa.'
        : 'Todos los planes CUP marcados como EN PREPARACIÓN.';
      setMsg({ kind: 'ok', text: okMsg });
      notifyAdminToast('ok', okMsg);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'No se pudo actualizar el lote.';
      setMsg({ kind: 'err', text: errMsg });
      notifyAdminToast('err', errMsg);
    } finally {
      setBusyKey(null);
    }
  };

  const onSaveUsdPlan = async (plan: StockDeskUsdPlanAdmin) => {
    setBusyKey(`usd:${plan.code}`);
    setMsg(null);
    try {
      const res = await updateStockDeskUsdPlan(plan);
      applyOverview(res.overview);
      void logAdminAction('stockdesk', 'editar_plan_usd', `${plan.code}: $${plan.precio_usd}`);
      const okMsg = `Plan USD «${plan.nombre}» actualizado ($${plan.precio_usd} USD).`;
      setMsg({ kind: 'ok', text: okMsg });
      notifyAdminToast('ok', okMsg);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Error guardando plan USD.';
      setMsg({ kind: 'err', text: errMsg });
      notifyAdminToast('err', errMsg);
    } finally {
      setBusyKey(null);
    }
  };

  const resetEventForm = () => {
    setEditingEvId(null);
    setEvTitulo('');
    setEvSubtitulo('');
    setEvBadge('-20% HOY');
    setEvTema('naranja');
    setEvTipo('porcentaje');
    setEvValor('20');
    setEvFamilias(['esencial', 'profesional', 'negocio']);
    setEvModalidades(['mensual', 'trimestral', 'semestral', 'anual', 'vitalicia']);
    setEvCupon('');
    setEvStarts('');
    setEvEnds('');
    setEvLimite('');
    setEvPrioridad('10');
    setEvContador(true);
    setEvActivo(true);
  };

  const editEvent = (ev: StockDeskDiscountRowAdmin) => {
    setEditingEvId(ev.id);
    setEvTitulo(ev.titulo);
    setEvSubtitulo(ev.subtitulo || '');
    setEvBadge(ev.badge_texto || 'OFERTA');
    setEvTema(ev.banner_tema || 'naranja');
    setEvTipo(ev.tipo_descuento);
    setEvValor(String(ev.valor_descuento));
    setEvFamilias(ev.aplica_familias?.length ? ev.aplica_familias : ['esencial', 'profesional', 'negocio']);
    setEvModalidades(
      ev.aplica_modalidades?.length
        ? ev.aplica_modalidades
        : ['mensual', 'trimestral', 'semestral', 'anual', 'vitalicia'],
    );
    setEvCupon(ev.codigo_cupon || '');
    setEvStarts(toDatetimeLocal(ev.starts_at));
    setEvEnds(toDatetimeLocal(ev.ends_at));
    setEvLimite(ev.limite_usos ? String(ev.limite_usos) : '');
    setEvPrioridad(String(ev.prioridad ?? 100));
    setEvContador(ev.mostrar_contador);
    setEvActivo(ev.activo);
    setSubTab('descuentos');
  };

  const onSubmitDiscountEvent = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('save_event');
    setMsg(null);
    try {
      const res = await saveStockDeskDiscountEvent({
        ...(editingEvId ? { id: editingEvId } : {}),
        titulo: evTitulo,
        subtitulo: evSubtitulo,
        badge_texto: evBadge,
        banner_tema: evTema,
        tipo_descuento: evTipo,
        valor_descuento: Number(evValor),
        aplica_familias: evFamilias,
        aplica_modalidades: evModalidades,
        codigo_cupon: evCupon.trim() ? evCupon.trim().toUpperCase() : null,
        starts_at: fromDatetimeLocal(evStarts),
        ends_at: fromDatetimeLocal(evEnds),
        limite_usos: evLimite.trim() ? Number(evLimite) : null,
        prioridad: Number(evPrioridad) || 100,
        mostrar_contador: evContador,
        activo: evActivo,
      });
      applyOverview(res.overview);
      void logAdminAction('stockdesk', editingEvId ? 'editar_evento_descuento' : 'crear_evento_descuento', evTitulo);
      const okMsg = editingEvId
        ? `Evento «${evTitulo}» actualizado.`
        : `Evento «${evTitulo}» publicado en StockDesk.`;
      setMsg({ kind: 'ok', text: okMsg });
      notifyAdminToast('ok', okMsg);
      resetEventForm();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'No se pudo guardar el evento.';
      setMsg({ kind: 'err', text: errMsg });
      notifyAdminToast('err', errMsg);
    } finally {
      setBusyKey(null);
    }
  };

  const previewDiscountRows = useMemo(() => {
    const val = Number(evValor) || 0;
    return cupDrafts.map((p) => {
      const applies =
        val > 0 &&
        evFamilias.includes(p.familia) &&
        evModalidades.includes(p.modalidad);
      const base = Math.round(Number(p.precio_cup));
      const finalPrice = !applies
        ? base
        : evTipo === 'porcentaje'
          ? Math.max(0, Math.round((base * (100 - Math.min(95, val))) / 100))
          : Math.max(0, Math.round(base - val));
      return {
        code: p.code,
        label: `${p.nombre} · ${p.modalidad}`,
        applies,
        base,
        finalPrice,
        saving: Math.max(0, base - finalPrice),
      };
    });
  }, [cupDrafts, evFamilias, evModalidades, evTipo, evValor]);

  const onEmitLicense = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('emit_lic');
    setMsg(null);
    try {
      const res = await emitStockDeskLicense({
        plan_code: emitPlan,
        cupos: emitCupos.trim() ? Number(emitCupos) : null,
      });
      applyOverview(res.overview);
      setLastEmittedCode(res.codigo);
      void logAdminAction('stockdesk', 'emitir_licencia', `${emitPlan} -> ${res.codigo}`);
      setMsg({ kind: 'ok', text: `Licencia emitida en StockDesk DB: ${res.codigo}` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Error al emitir licencia.' });
    } finally {
      setBusyKey(null);
    }
  };

  const onEmitFromOrder = async (orderId: string, planCode: string) => {
    setBusyKey(`ord_emit:${orderId}`);
    setMsg(null);
    try {
      const res = await emitStockDeskLicense({ plan_code: planCode, pedido_id: orderId });
      applyOverview(res.overview);
      setLastEmittedCode(res.codigo);
      void logAdminAction('stockdesk', 'emitir_licencia_pedido', `${orderId}: ${res.codigo}`);
      setMsg({ kind: 'ok', text: `Pedido pagado y licencia emitida: ${res.codigo}` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo emitir la licencia del pedido.' });
    } finally {
      setBusyKey(null);
    }
  };

  const onInspectSnapshot = async (uid: string) => {
    setBusyKey(`snap:${uid}`);
    setMsg(null);
    try {
      const res = await inspectStockDeskPosSnapshot(uid);
      setInspectedSnap(res.snapshot);
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'No se pudo inspeccionar el snapshot.' });
    } finally {
      setBusyKey(null);
    }
  };

  const downloadSnapshotJson = (snap: { business_name: string; user_id: string; data_json: Record<string, unknown> }) => {
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stockdesk-backup-${snap.business_name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || snap.user_id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const onImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImportJsonText(reader.result);
    };
    reader.readAsText(file);
  };

  const onSubmitImport = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('import_payload');
    setMsg(null);
    try {
      const parsed = JSON.parse(importJsonText) as Record<string, unknown>;
      const res = await importStockDeskAppPayload({
        kind: importKind,
        user_id: importUserId.trim() || undefined,
        business_name: importBizName.trim() || undefined,
        payload: parsed,
      });
      applyOverview(res.overview);
      void logAdminAction('stockdesk', `importar_${importKind}`, importBizName || importUserId || 'json');
      setMsg({ kind: 'ok', text: res.message });
      setImportJsonText('');
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'JSON inválido o error de importación.' });
    } finally {
      setBusyKey(null);
    }
  };

  const activeDiscountsCount = (data?.descuentos ?? []).filter((d) => d.activo).length;
  const availableCupCount = cupDrafts.filter((c) => c.estado === 'disponible').length;

  return (
    <div className="sd-admin">
      {/* Banner limpio de app conectada */}
      <section className="adm-card sd-admin__banner">
        <div className="sd-admin__banner-top">
          <div>
            <span className="adm-pill-live">App conectada · Activa</span>
            <h2 style={{ margin: '0.2rem 0 0.25rem' }}>App StockDesk ({data?.database.name || 'stockdesk-licencias'})</h2>
            <p className="adm-muted adm-small">
              Administra planes CUP/USD, eventos promocionales con contador, licencias y sincronización POS ·{' '}
              <code>{data?.database.ref || 'bfuywgwaabzigghhonyq'}</code>.
            </p>
          </div>
          <div className="adm-row-actions">
            <a className="btn btn--ghost btn--small" href="/stockdesk" target="_blank" rel="noopener noreferrer">
              <Icon name="external" size={14} /> Ver /stockdesk
            </a>
            <a className="btn btn--ghost btn--small" href="https://stockdesk-cuenta-lexair.vercel.app/cuenta" target="_blank" rel="noopener noreferrer">
              <Icon name="key" size={14} /> Portal .licencia
            </a>
            <button type="button" className="btn btn--primary btn--small" onClick={() => void load()} disabled={loading}>
              <Icon name="refresh" size={14} /> {loading ? 'Cargando...' : 'Recargar DB StockDesk'}
            </button>
          </div>
        </div>

        <div className="sd-admin__kpis">
          <div className="sd-admin__kpi">
            <span>Planes CUP</span>
            <strong>{cupDrafts.length}</strong>
            <small>{availableCupCount} disponibles · {cupDrafts.length - availableCupCount} en prep.</small>
          </div>
          <div className="sd-admin__kpi">
            <span>Eventos descuento</span>
            <strong>{activeDiscountsCount}</strong>
            <small>{data?.descuentos.length ?? 0} registrados</small>
          </div>
          <div className="sd-admin__kpi">
            <span>Pedidos / Licencias</span>
            <strong>{data?.pedidos.length ?? 0} / {data?.licencias.length ?? 0}</strong>
            <small>{(data?.pedidos ?? []).filter((p) => p.estado === 'pendiente').length} pedidos pendientes</small>
          </div>
          <div className="sd-admin__kpi">
            <span>Negocios POS nube</span>
            <strong>{data?.pos.snapshots.length ?? 0}</strong>
            <small>{data?.pos.devices.filter((d) => d.active).length ?? 0} equipos sincronizados</small>
          </div>
        </div>

        <div className="seg" role="tablist" aria-label="Secciones de App StockDesk">
          {([
            ['planes', 'Editar planes de app StockDesk'],
            ['descuentos', `Eventos de descuento (${activeDiscountsCount})`],
            ['licencias', `Pedidos y licencias (${data?.licencias.length ?? 0})`],
            ['datos', `Datos POS / Cargar app (${data?.pos.snapshots.length ?? 0})`],
            ['auditoria', 'Aislamiento y eventos'],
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
      </section>

      {msg && (
        <p className={msg.kind === 'ok' ? 'adm-ok' : 'config__error'} role={msg.kind === 'err' ? 'alert' : 'status'}>
          {msg.text}
        </p>
      )}

      {/* SUB-TAB 1: EDITAR PLANES DE APP STOCKDESK (CUP & USD) */}
      {subTab === 'planes' && (
        <section className="sd-admin__stack">
          <article className="adm-card">
            <div className="adm-section-head">
              <div>
                <h3>Catálogo comercial CUP / USD (/stockdesk y StockDesk Online)</h3>
                <p className="adm-muted adm-small">
                  Los cambios se guardan en <code>catalogo_stockdesk</code> de la base de StockDesk y usan la tasa de Studio Lexair (<strong>1 USD = {usdRate} CUP</strong>).
                </p>
              </div>
              <div className="adm-row-actions">
                <button
                  type="button"
                  className="btn btn--primary btn--small"
                  disabled={busyKey === 'batch:disponible'}
                  onClick={() => void onBatchState('disponible')}
                >
                  Habilitar todos (Disponible)
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  disabled={busyKey === 'batch:en_preparacion'}
                  onClick={() => void onBatchState('en_preparacion')}
                >
                  Poner en preparación
                </button>
              </div>
            </div>
            <div className="seg seg--wrap" role="tablist" aria-label="Filtrar planes por modalidad" style={{ marginTop: '0.75rem' }}>
              <button
                type="button"
                role="tab"
                aria-selected={modalityFilter === 'all'}
                className={modalityFilter === 'all' ? 'seg__btn is-on' : 'seg__btn'}
                onClick={() => setModalityFilter('all')}
              >
                Todos ({cupDrafts.length})
              </button>
              {STOCKDESK_MODALITIES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={modalityFilter === m.id}
                  className={modalityFilter === m.id ? 'seg__btn is-on' : 'seg__btn'}
                  onClick={() => setModalityFilter(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </article>

          <div className="sd-admin__plans-grid">
            {cupDrafts
              .filter((plan) => modalityFilter === 'all' || plan.modalidad === modalityFilter)
              .map((plan) => {
                const modInfo = modalityMeta(plan.modalidad);
                const isUsdBase = plan.moneda_base === 'USD';
                const eqUsd = isUsdBase
                  ? Number(plan.precio_usd || 0)
                  : Math.round((Number(plan.precio_cup || 0) / usdRate) * 100) / 100;

                return (
                  <article key={plan.code} className={`adm-card sd-admin__plan-card${plan.destacado ? ' is-featured' : ''}`}>
                    <div className="adm-section-head">
                      <div>
                        <span className="adm-small adm-muted">
                          <code>{plan.code}</code> · {modInfo.label.toUpperCase()} · Base {isUsdBase ? 'USD' : 'CUP'}
                        </span>
                        <h3 style={{ margin: '0.15rem 0 0' }}>{plan.nombre} · {modInfo.label}</h3>
                      </div>
                      <span className={`adm-status-pill ${plan.estado === 'disponible' ? 'adm-status-pill--cerrado' : 'adm-status-pill--nuevo'}`}>
                        {plan.estado === 'disponible' ? 'Disponible' : 'En preparación'}
                      </span>
                    </div>

                    <div className="adm-row">
                      <label className="field">
                        <span>Nombre comercial</span>
                        <input value={plan.nombre} onChange={(e) => patchCupDraft(plan.code, { nombre: e.target.value })} />
                      </label>
                      <label className="field">
                        <span>Moneda base</span>
                        <select
                          value={plan.moneda_base === 'USD' ? 'USD' : 'CUP'}
                          onChange={(e) => {
                            const nextBase = e.target.value === 'USD' ? 'USD' : 'CUP';
                            patchCupDraft(plan.code, {
                              moneda_base: nextBase,
                              precio_usd:
                                nextBase === 'USD'
                                  ? plan.precio_usd ?? Math.round((Number(plan.precio_cup || 0) / usdRate) * 100) / 100
                                  : null,
                            });
                          }}
                        >
                          <option value="CUP">CUP (convierte a USD)</option>
                          <option value="USD">USD oficial (convierte a CUP)</option>
                        </select>
                      </label>
                    </div>

                    <div className="adm-row">
                      {isUsdBase && (
                        <label className="field">
                          <span>Precio oficial (USD)</span>
                          <input
                            type="number"
                            min={1}
                            step="0.01"
                            value={plan.precio_usd ?? ''}
                            onChange={(e) => {
                              const usdVal = Number(e.target.value) || 0;
                              patchCupDraft(plan.code, {
                                precio_usd: usdVal,
                                precio_cup: Math.round(usdVal * usdRate),
                              });
                            }}
                          />
                        </label>
                      )}
                      <label className="field">
                        <span>Precio (CUP)</span>
                        <input
                          type="number"
                          min={500}
                          step={50}
                          value={plan.precio_cup}
                          onChange={(e) => patchCupDraft(plan.code, { precio_cup: Number(e.target.value) })}
                        />
                        <small className="adm-muted">Equivalente: {formatUsdAmount(eqUsd)} (@ {usdRate})</small>
                      </label>
                      <label className="field">
                        <span>Precio anterior tachado (CUP)</span>
                        <input
                          type="number"
                          min={0}
                          step={50}
                          placeholder="Opcional"
                          value={plan.precio_anterior_cup ?? ''}
                          onChange={(e) =>
                            patchCupDraft(plan.code, {
                              precio_anterior_cup: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                        />
                      </label>
                    </div>

                    <div className="adm-row">
                      <label className="field">
                        <span>Usuarios / equipo</span>
                        <input
                          type="number"
                          min={1}
                          max={500}
                          value={plan.usuarios_por_equipo}
                          onChange={(e) => patchCupDraft(plan.code, { usuarios_por_equipo: Number(e.target.value) })}
                        />
                      </label>
                      <label className="field">
                        <span>Cajas extra (+1 Madre)</span>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={plan.dispositivos_por_licencia}
                          onChange={(e) => patchCupDraft(plan.code, { dispositivos_por_licencia: Number(e.target.value) })}
                        />
                      </label>
                      <label className="field">
                        <span>Rebaja base (%)</span>
                        <input
                          type="number"
                          min={0}
                          max={95}
                          value={plan.descuento_base_pct ?? 0}
                          onChange={(e) => patchCupDraft(plan.code, { descuento_base_pct: Number(e.target.value) || 0 })}
                        />
                      </label>
                    </div>

                    <div className="adm-row">
                      <label className="field">
                        <span>Estado de venta</span>
                        <select
                          value={plan.estado}
                          onChange={(e) => patchCupDraft(plan.code, { estado: e.target.value as StockDeskCatalogRowAdmin['estado'] })}
                        >
                          <option value="disponible">Disponible (compra directa activa)</option>
                          <option value="en_preparacion">En preparación (solo consulta)</option>
                        </select>
                      </label>
                      <label className="field">
                        <span>Etiqueta / Badge</span>
                        <input
                          value={plan.badge ?? ''}
                          placeholder="Más popular"
                          onChange={(e) => patchCupDraft(plan.code, { badge: e.target.value })}
                        />
                      </label>
                    </div>

                    <label className="field">
                      <span>Descripción corta</span>
                      <input value={plan.subtitulo ?? ''} onChange={(e) => patchCupDraft(plan.code, { subtitulo: e.target.value })} />
                    </label>

                    <label className="field">
                      <span>Beneficios (uno por línea, máx 4)</span>
                      <textarea
                        rows={3}
                        value={(plan.beneficios ?? []).join('\n')}
                        onChange={(e) =>
                          patchCupDraft(plan.code, {
                            beneficios: e.target.value.split('\n').slice(0, 6),
                          })
                        }
                      />
                    </label>

                    <div className="adm-row">
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={plan.incluye_bd_privada !== false}
                          onChange={(e) => patchCupDraft(plan.code, { incluye_bd_privada: e.target.checked })}
                        />
                        BD privada aparte
                      </label>
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={plan.destacado}
                          onChange={(e) => patchCupDraft(plan.code, { destacado: e.target.checked })}
                        />
                        Destacar tarjeta
                      </label>
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={plan.actualizaciones_vitalicias_incluidas}
                          onChange={(e) => patchCupDraft(plan.code, { actualizaciones_vitalicias_incluidas: e.target.checked })}
                        />
                        Actualizaciones incluidas
                      </label>
                    </div>

                    <div className="adm-actions">
                      <button
                        type="button"
                        className="btn btn--primary btn--small"
                        disabled={busyKey === `cup:${plan.code}`}
                        onClick={() => void onSaveCupPlan(plan)}
                      >
                        {busyKey === `cup:${plan.code}` ? 'Guardando...' : 'Guardar en StockDesk DB'}
                      </button>
                    </div>
                  </article>
                );
              })}
          </div>

          <article className="adm-card">
            <h3>Planes base para emisión de .licencia (tabla <code>planes</code> · USD)</h3>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr><th>Código</th><th>Nombre</th><th>Modalidad</th><th>Precio USD</th><th>Cupos (-1 = ilim.)</th><th>Días</th><th>Activo</th><th>Guardar</th></tr>
                </thead>
                <tbody>
                  {usdDrafts.map((u) => (
                    <tr key={u.code}>
                      <td><code>{u.code}</code></td>
                      <td><input value={u.nombre} onChange={(e) => patchUsdDraft(u.code, { nombre: e.target.value })} /></td>
                      <td>{u.modalidad}</td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          style={{ width: 90 }}
                          value={u.precio_usd}
                          onChange={(e) => patchUsdDraft(u.code, { precio_usd: Number(e.target.value) })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={-1}
                          style={{ width: 80 }}
                          value={u.cupos_dispositivos}
                          onChange={(e) => patchUsdDraft(u.code, { cupos_dispositivos: Number(e.target.value) })}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          placeholder="∞"
                          style={{ width: 80 }}
                          value={u.dias_licencia ?? ''}
                          onChange={(e) => patchUsdDraft(u.code, { dias_licencia: e.target.value ? Number(e.target.value) : null })}
                        />
                      </td>
                      <td>
                        <input type="checkbox" checked={u.activo} onChange={(e) => patchUsdDraft(u.code, { activo: e.target.checked })} />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          disabled={busyKey === `usd:${u.code}`}
                          onClick={() => void onSaveUsdPlan(u)}
                        >
                          Guardar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </section>
      )}

      {/* SUB-TAB 2: EVENTOS DE DESCUENTO Y CUPONES */}
      {subTab === 'descuentos' && (
        <section className="adm-grid">
          <form className="adm-card" onSubmit={onSubmitDiscountEvent}>
            <div className="adm-section-head">
              <h3>{editingEvId ? 'Editando evento de descuento' : 'Crear evento de descuento de planes'}</h3>
              {editingEvId && (
                <button type="button" className="btn btn--ghost btn--small" onClick={resetEventForm}>
                  Nuevo evento
                </button>
              )}
            </div>
            <p className="adm-muted adm-small">
              Sin código de cupón se publica como campaña automática con banner y contador regresivo en <code>/stockdesk</code>. Con código de cupón funciona como descuento privado canjeable.
            </p>

            <label className="field">
              <span>Título de la campaña</span>
              <input required placeholder="Ej: Semana de Lanzamiento StockDesk" value={evTitulo} onChange={(e) => setEvTitulo(e.target.value)} />
            </label>
            <label className="field">
              <span>Subtítulo / mensaje</span>
              <input placeholder="Ej: Ahorra hasta fin de mes en tu licencia vitalicia" value={evSubtitulo} onChange={(e) => setEvSubtitulo(e.target.value)} />
            </label>

            <div className="adm-row">
              <label className="field">
                <span>Texto del badge</span>
                <input placeholder="-25% FLASH" value={evBadge} onChange={(e) => setEvBadge(e.target.value)} />
              </label>
              <label className="field">
                <span>Tema visual del banner</span>
                <select value={evTema} onChange={(e) => setEvTema(e.target.value as DiscountBannerTheme)}>
                  {BANNER_THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                </select>
              </label>
            </div>

            <div className="adm-row">
              <label className="field">
                <span>Tipo de descuento</span>
                <select value={evTipo} onChange={(e) => setEvTipo(e.target.value as 'porcentaje' | 'monto_cup')}>
                  <option value="porcentaje">Porcentaje (%)</option>
                  <option value="monto_cup">Monto fijo (CUP)</option>
                </select>
              </label>
              <label className="field">
                <span>{evTipo === 'porcentaje' ? 'Porcentaje (1 - 95%)' : 'Rebaja en CUP'}</span>
                <input
                  type="number"
                  min={1}
                  max={evTipo === 'porcentaje' ? 95 : 500000}
                  step={evTipo === 'porcentaje' ? 1 : 500}
                  required
                  value={evValor}
                  onChange={(e) => setEvValor(e.target.value)}
                />
              </label>
            </div>

            <div className="adm-row">
              <fieldset className="sd-admin__fieldset">
                <legend>Aplica a planes</legend>
                {(['esencial', 'profesional', 'negocio'] as const).map((fam) => (
                  <label key={fam} className="check">
                    <input
                      type="checkbox"
                      checked={evFamilias.includes(fam)}
                      onChange={(e) =>
                        setEvFamilias((cur) =>
                          e.target.checked ? [...new Set([...cur, fam])] : cur.filter((x) => x !== fam),
                        )
                      }
                    />
                    {fam}
                  </label>
                ))}
              </fieldset>

              <fieldset className="sd-admin__fieldset">
                <legend>Modalidad</legend>
                {STOCKDESK_MODALITIES.map((mod) => (
                  <label key={mod.id} className="check">
                    <input
                      type="checkbox"
                      checked={evModalidades.includes(mod.id)}
                      onChange={(e) =>
                        setEvModalidades((cur) =>
                          e.target.checked ? [...new Set([...cur, mod.id])] : cur.filter((x) => x !== mod.id),
                        )
                      }
                    />
                    {mod.shortLabel}
                  </label>
                ))}
              </fieldset>
            </div>

            <div className="adm-row">
              <label className="field">
                <span>Cupón opcional (vacío = automático)</span>
                <input
                  placeholder="Ej: VERANO25"
                  value={evCupon}
                  onChange={(e) => setEvCupon(e.target.value.toUpperCase())}
                />
              </label>
              <label className="field">
                <span>Límite de usos (opcional)</span>
                <input type="number" min={1} placeholder="Ilimitado" value={evLimite} onChange={(e) => setEvLimite(e.target.value)} />
              </label>
            </div>

            <div className="adm-row">
              <label className="field">
                <span>Inicio (opcional)</span>
                <input type="datetime-local" value={evStarts} onChange={(e) => setEvStarts(e.target.value)} />
              </label>
              <label className="field">
                <span>Fin / expiración (para contador)</span>
                <input type="datetime-local" value={evEnds} onChange={(e) => setEvEnds(e.target.value)} />
              </label>
            </div>

            <div className="adm-row">
              <label className="field">
                <span>Prioridad (menor = gana primero)</span>
                <input type="number" min={1} max={999} value={evPrioridad} onChange={(e) => setEvPrioridad(e.target.value)} />
              </label>
              <div style={{ display: 'grid', gap: '0.35rem', alignContent: 'end' }}>
                <label className="check">
                  <input type="checkbox" checked={evContador} onChange={(e) => setEvContador(e.target.checked)} />
                  Mostrar reloj contador
                </label>
                <label className="check">
                  <input type="checkbox" checked={evActivo} onChange={(e) => setEvActivo(e.target.checked)} />
                  Evento activo ahora
                </label>
              </div>
            </div>

            <div className="adm-actions">
              <button type="submit" className="btn btn--primary" disabled={busyKey === 'save_event'}>
                {busyKey === 'save_event' ? 'Guardando...' : editingEvId ? 'Actualizar evento' : 'Publicar evento de descuento'}
              </button>
            </div>
          </form>

          <div className="sd-admin__stack">
            <article className="adm-card">
              <h3>Simulador en vivo de precios finales</h3>
              <p className="adm-muted adm-small">Vista previa exacta de cómo quedarán los 6 planes con la configuración actual del formulario.</p>
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr><th>Plan</th><th>Base CUP</th><th>Ahorro</th><th>Precio final</th></tr>
                  </thead>
                  <tbody>
                    {previewDiscountRows.map((row) => (
                      <tr key={row.code}>
                        <td>{row.label}</td>
                        <td className="adm-small">{formatCup(row.base)}</td>
                        <td className="adm-small">{row.applies ? `-${formatCup(row.saving)}` : 'Sin cambio'}</td>
                        <td><strong>{formatCup(row.finalPrice)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="adm-card">
              <h3>Eventos guardados en StockDesk DB ({data?.descuentos.length ?? 0})</h3>
              {(data?.descuentos ?? []).length === 0 ? (
                <p className="adm-muted">No hay eventos de descuento todavía. Crea uno a la izquierda para destacar ofertas en /stockdesk.</p>
              ) : (
                <div className="sd-admin__events-list">
                  {(data?.descuentos ?? []).map((ev) => (
                    <div key={ev.id} className="sd-admin__event-item">
                      <div>
                        <div className="adm-row-actions">
                          <span className={`adm-status-pill ${ev.activo ? 'adm-status-pill--cerrado' : 'adm-status-pill--nuevo'}`}>
                            {ev.activo ? 'Activo' : 'Pausado'}
                          </span>
                          <strong>{ev.titulo}</strong>
                          <span className="sd-admin__chip">{ev.badge_texto}</span>
                          {ev.codigo_cupon && <code className="sd-admin__chip">Cupón: {ev.codigo_cupon}</code>}
                        </div>
                        <p className="adm-small adm-muted" style={{ margin: '0.35rem 0 0' }}>
                          {ev.tipo_descuento === 'porcentaje' ? `${ev.valor_descuento}% OFF` : `-${formatCup(ev.valor_descuento)}`}
                          {' · '}Familias: {ev.aplica_familias.join(', ')}
                          {' · '}Modalidad: {ev.aplica_modalidades.join(', ')}
                          {ev.ends_at ? ` · Vence: ${new Date(ev.ends_at).toLocaleString('es-ES')}` : ''}
                          {ev.limite_usos ? ` · Usos: ${ev.usos_actuales}/${ev.limite_usos}` : ''}
                        </p>
                      </div>
                      <div className="adm-row-actions">
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={async () => {
                            const res = await toggleStockDeskDiscountEvent(ev.id, !ev.activo);
                            applyOverview(res.overview);
                          }}
                        >
                          {ev.activo ? 'Pausar' : 'Activar'}
                        </button>
                        <button type="button" className="btn btn--ghost btn--small" onClick={() => editEvent(ev)}>
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          onClick={async () => {
                            const res = await deleteStockDeskDiscountEvent(ev.id);
                            applyOverview(res.overview);
                          }}
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </div>
        </section>
      )}

      {/* SUB-TAB 3: PEDIDOS Y LICENCIAS (.licencia) */}
      {subTab === 'licencias' && (
        <section className="sd-admin__stack">
          <form className="adm-card" onSubmit={onEmitLicense}>
            <h3>Emitir nueva licencia <code>SD2-XXXX</code> en StockDesk DB</h3>
            <div className="adm-row">
              <label className="field">
                <span>Plan</span>
                <select value={emitPlan} onChange={(e) => setEmitPlan(e.target.value)}>
                  {usdDrafts.map((u) => (
                    <option key={u.code} value={u.code}>{u.nombre} ({u.code})</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Cupos personalizados (opcional, -1 = ilimitado)</span>
                <input type="number" min={-1} placeholder="Por defecto del plan" value={emitCupos} onChange={(e) => setEmitCupos(e.target.value)} />
              </label>
            </div>
            <div className="adm-actions">
              <button type="submit" className="btn btn--primary btn--small" disabled={busyKey === 'emit_lic'}>
                {busyKey === 'emit_lic' ? 'Emitiendo...' : 'Emitir código SD2'}
              </button>
              {lastEmittedCode && (
                <code style={{ fontWeight: 800, fontSize: '0.95rem' }}>{lastEmittedCode}</code>
              )}
            </div>
          </form>

          <article className="adm-card">
            <h3>Pedidos recibidos en StockDesk ({data?.pedidos.length ?? 0})</h3>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr><th>Fecha</th><th>Cliente / Negocio</th><th>Plan</th><th>Monto</th><th>Pago / Cupón</th><th>Estado</th><th>Licencia</th></tr>
                </thead>
                <tbody>
                  {(data?.pedidos ?? []).map((ped) => (
                    <tr key={ped.id}>
                      <td className="adm-small">{new Date(ped.creado_en).toLocaleDateString('es-ES')}</td>
                      <td><strong>{ped.nombre}</strong>{ped.negocio ? ` · ${ped.negocio}` : ''}<br /><span className="adm-small">{ped.contacto}</span></td>
                      <td><code>{ped.plan_code}</code></td>
                      <td className="adm-small">
                        {ped.monto_cup ? formatCup(ped.monto_cup) : ped.monto_usd ? `$${ped.monto_usd} USD` : '-'}
                        {ped.descuento_cup ? <><br />Ahorro: {formatCup(ped.descuento_cup)}</> : null}
                      </td>
                      <td className="adm-small">{ped.metodo_pago}{ped.codigo_cupon ? ` · ${ped.codigo_cupon}` : ''}</td>
                      <td>
                        <select
                          value={ped.estado}
                          aria-label={`Estado pedido ${ped.id}`}
                          onChange={async (e) => {
                            const res = await updateStockDeskOrderStatus(ped.id, e.target.value as typeof ped.estado);
                            applyOverview(res.overview);
                          }}
                        >
                          <option value="pendiente">pendiente</option>
                          <option value="pagado">pagado</option>
                          <option value="cancelado">cancelado</option>
                          <option value="reembolsado">reembolsado</option>
                        </select>
                      </td>
                      <td>
                        {ped.licencia_id ? (
                          <span className="adm-status-pill adm-status-pill--cerrado">Emitida</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn--primary btn--small"
                            disabled={busyKey === `ord_emit:${ped.id}`}
                            onClick={() => void onEmitFromOrder(ped.id, ped.plan_code)}
                          >
                            Emitir SD2
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          <article className="adm-card">
            <h3>Licencias emitidas ({data?.licencias.length ?? 0}) y dispositivos nativos ({data?.dispositivos.length ?? 0})</h3>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr><th>Código</th><th>Plan</th><th>Cupos</th><th>Estado</th><th>Emitida</th><th>Activada</th></tr>
                </thead>
                <tbody>
                  {(data?.licencias ?? []).map((lic) => (
                    <tr key={lic.id}>
                      <td><code>{lic.codigo}</code></td>
                      <td><code>{lic.plan_code}</code></td>
                      <td>{lic.cupos < 0 ? 'Ilimitado' : lic.cupos}</td>
                      <td>
                        <select
                          value={lic.estado}
                          aria-label={`Estado licencia ${lic.codigo}`}
                          onChange={async (e) => {
                            const res = await updateStockDeskLicenseStatus(lic.id, e.target.value as typeof lic.estado);
                            applyOverview(res.overview);
                          }}
                        >
                          <option value="emitida">emitida</option>
                          <option value="activada">activada</option>
                          <option value="revocada">revocada</option>
                          <option value="expirada">expirada</option>
                        </select>
                      </td>
                      <td className="adm-small">{new Date(lic.emitida_en).toLocaleDateString('es-ES')}</td>
                      <td className="adm-small">{lic.activada_en ? new Date(lic.activada_en).toLocaleDateString('es-ES') : 'Pendiente'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {(data?.dispositivos ?? []).length > 0 && (
              <div className="adm-table-wrap" style={{ marginTop: '1rem' }}>
                <table className="adm-table">
                  <thead>
                    <tr><th>Equipo nativo</th><th>Rol</th><th>Estado</th><th>Último visto</th></tr>
                  </thead>
                  <tbody>
                    {(data?.dispositivos ?? []).map((d) => (
                      <tr key={d.id}>
                        <td><strong>{d.nombre}</strong></td>
                        <td>{d.rol}</td>
                        <td>
                          <select
                            value={d.estado}
                            onChange={async (e) => {
                              const res = await toggleStockDeskNativeDevice(d.id, e.target.value as typeof d.estado);
                              applyOverview(res.overview);
                            }}
                          >
                            <option value="aprobado">aprobado</option>
                            <option value="pendiente">pendiente</option>
                            <option value="revocado">revocado</option>
                            <option value="rechazado">rechazado</option>
                          </select>
                        </td>
                        <td className="adm-small">{d.ultimo_visto ? new Date(d.ultimo_visto).toLocaleString('es-ES') : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        </section>
      )}

      {/* SUB-TAB 4: RECEPCIÓN Y CARGA DE DATOS DE APP POS (SIN MEZCLAR CON STUDIO LEXAIR DB) */}
      {subTab === 'datos' && (
        <section className="sd-admin__stack">
          <article className="adm-card">
            <h3>Negocios sincronizando en StockDesk POS (base <code>pos_snapshots</code> aislada)</h3>
            <p className="adm-muted adm-small">
              Estos datos residen únicamente en <code>stockdesk-licencias</code>. Desde aquí puedes inspeccionar su estado, exportar respaldos o inyectar datos externos directamente en la base de StockDesk.
            </p>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr><th>Negocio</th><th>UID Titular</th><th>Productos</th><th>Ventas</th><th>Kardex</th><th>Último equipo</th><th>Actualizado</th><th>Acciones</th></tr>
                </thead>
                <tbody>
                  {(data?.pos.snapshots ?? []).map((s) => (
                    <tr key={s.user_id}>
                      <td><strong>{s.business_name}</strong></td>
                      <td className="adm-small"><code>{s.user_id.slice(0, 8)}…</code></td>
                      <td>{s.counts.products}</td>
                      <td>{s.counts.sales}</td>
                      <td>{s.counts.kardex}</td>
                      <td className="adm-small">{s.last_actor_device || '-'}</td>
                      <td className="adm-small">{new Date(s.updated_at).toLocaleString('es-ES')}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn--ghost btn--small"
                          disabled={busyKey === `snap:${s.user_id}`}
                          onClick={() => void onInspectSnapshot(s.user_id)}
                        >
                          {busyKey === `snap:${s.user_id}` ? 'Leyendo...' : 'Inspeccionar / Exportar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          {inspectedSnap && (
            <article className="adm-card">
              <div className="adm-section-head">
                <div>
                  <h3>Snapshot aislado: {inspectedSnap.business_name}</h3>
                  <p className="adm-small adm-muted">UID: <code>{inspectedSnap.user_id}</code> · {new Date(inspectedSnap.updated_at).toLocaleString('es-ES')}</p>
                </div>
                <div className="adm-row-actions">
                  <button type="button" className="btn btn--primary btn--small" onClick={() => downloadSnapshotJson(inspectedSnap)}>
                    <Icon name="download" size={14} /> Descargar JSON
                  </button>
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => setInspectedSnap(null)}>Cerrar</button>
                </div>
              </div>
              <pre className="sd-admin__json-preview">{JSON.stringify(inspectedSnap.data_json, null, 2).slice(0, 4000)}</pre>
            </article>
          )}

          <div className="adm-grid">
            <article className="adm-card">
              <h3>Cajas y tokens SDK en DB StockDesk ({data?.pos.devices.length ?? 0} equipos)</h3>
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr><th>Equipo</th><th>Plataforma</th><th>Estado</th><th>Último visto</th></tr>
                  </thead>
                  <tbody>
                    {(data?.pos.devices ?? []).map((d) => (
                      <tr key={d.id}>
                        <td><strong>{d.device_name}</strong>{d.rope_label ? <><br /><span className="adm-small">Soga: {d.rope_label}</span></> : null}</td>
                        <td>{d.platform}</td>
                        <td><span className={`adm-status-pill ${d.active ? 'adm-status-pill--cerrado' : 'adm-status-pill--nuevo'}`}>{d.active ? 'Activo' : 'Revocado'}</span></td>
                        <td className="adm-small">{new Date(d.last_seen_at).toLocaleString('es-ES')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>

            <form className="adm-card" onSubmit={onSubmitImport}>
              <h3>Recibir / cargar datos hacia App StockDesk (DB aparte)</h3>
              <p className="adm-muted adm-small">
                Sube un respaldo <code>.json</code> o pega datos de StockDesk; se cargarán directamente en <code>bfuywgwaabzigghhonyq</code> sin tocar Studio Lexair.
              </p>
              <label className="field">
                <span>Tipo de carga</span>
                <select value={importKind} onChange={(e) => setImportKind(e.target.value as 'pos_snapshot' | 'external_order')}>
                  <option value="pos_snapshot">Snapshot POS (productos, ventas, kardex)</option>
                  <option value="external_order">Pedido externo hacia StockDesk</option>
                </select>
              </label>
              {importKind === 'pos_snapshot' && (
                <div className="adm-row">
                  <label className="field">
                    <span>UID del titular</span>
                    <input placeholder="UUID del usuario" value={importUserId} onChange={(e) => setImportUserId(e.target.value)} />
                  </label>
                  <label className="field">
                    <span>Nombre del negocio</span>
                    <input placeholder="Ej: Mi Tienda" value={importBizName} onChange={(e) => setImportBizName(e.target.value)} />
                  </label>
                </div>
              )}
              <label className="field">
                <span>Archivo .json opcional</span>
                <input type="file" accept=".json,application/json" onChange={onImportFile} />
              </label>
              <label className="field">
                <span>Contenido JSON</span>
                <textarea rows={5} required placeholder='{"stockdesk_products": [...]}' value={importJsonText} onChange={(e) => setImportJsonText(e.target.value)} />
              </label>
              <div className="adm-actions">
                <button type="submit" className="btn btn--primary btn--small" disabled={busyKey === 'import_payload'}>
                  {busyKey === 'import_payload' ? 'Cargando en StockDesk DB...' : 'Cargar datos en StockDesk DB'}
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {/* SUB-TAB 5: AUDITORÍA Y SEPARACIÓN */}
      {subTab === 'auditoria' && (
        <section className="sd-admin__stack">
          <article className="adm-card">
            <h3>Arquitectura de separación de bases de datos</h3>
            <ul className="sd-admin__arch-list">
              <li>
                <strong>Base Studio Lexair (<code>{data?.database.studioLexairHost || 'ywrspyrplgwxkwdboaiz.supabase.co'}</code>):</strong>
                <span> Portafolio web, anuncios, contratos, embajadores, prospectos y autenticación de colaboradores.</span>
              </li>
              <li>
                <strong>Base propia de StockDesk (<code>{data?.database.host || 'bfuywgwaabzigghhonyq.supabase.co'}</code>):</strong>
                <span> Planes CUP/USD (<code>catalogo_stockdesk</code>, <code>planes</code>), eventos de descuento (<code>descuentos_eventos</code>), pedidos (<code>pedidos</code>), licencias <code>SD2</code> (<code>licencias</code>), dispositivos nativos (<code>dispositivos</code>) y sincronización POS Madre ↔ Cajas (<code>pos_snapshots</code>, <code>pos_devices</code>, <code>pos_machine_tokens</code>, <code>pos_sync_logs</code>).</span>
              </li>
            </ul>
          </article>

          <div className="adm-grid">
            <article className="adm-card">
              <h3>Últimos eventos en StockDesk DB</h3>
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead><tr><th>Fecha</th><th>Tipo</th><th>Detalle</th></tr></thead>
                  <tbody>
                    {(data?.eventos ?? []).map((ev) => (
                      <tr key={ev.id}>
                        <td className="adm-small">{new Date(ev.creado_en).toLocaleString('es-ES')}</td>
                        <td><code>{ev.tipo}</code></td>
                        <td className="adm-small"><code>{JSON.stringify(ev.detalle).slice(0, 120)}</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="adm-card">
              <h3>Últimas sincronizaciones POS</h3>
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead><tr><th>Fecha</th><th>Equipo</th><th>Acción</th></tr></thead>
                  <tbody>
                    {(data?.pos.logs ?? []).map((lg) => (
                      <tr key={lg.id}>
                        <td className="adm-small">{new Date(lg.created_at).toLocaleString('es-ES')}</td>
                        <td>{lg.device_name} <span className="adm-small adm-muted">({lg.actor_scope})</span></td>
                        <td><code>{lg.action}</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          </div>
        </section>
      )}
    </div>
  );
}
