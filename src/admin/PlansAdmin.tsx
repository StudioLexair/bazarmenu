// Consola ejecutiva "Planes y tasas": ingresos mensuales/anuales con gráficas SVG,
// tasas globales CUP/USD/MLC, selector limpio por plataforma (Studio Lexair / StockDesk)
// y gestor completo de planes, descuentos con vigencia y tokens personalizables.
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { formatCup, effectivePlanPriceCup, type RepoPlan } from '../data/repo';
import { logAdminAction } from '../lib/audit';
import { writeCache } from '../lib/cache';
import { getSupabase } from '../lib/supabase';
import { notifyAdminToast } from './AdminToast';
import { RateEditor } from './RateEditor';
import type { StockDeskAdminSubTab } from './StockDeskAppAdmin';

interface ContractRevRow {
  total_cup: number;
  status: string;
  signed_at: string | null;
  created_at: string;
}

export interface DiscountTokenRow {
  id: string;
  code: string;
  title: string;
  platform: 'studiolexair' | 'stockdesk' | 'all';
  discount_type: 'porcentaje' | 'monto_fijo';
  discount_value: number;
  usage_mode: 'single' | 'multi' | 'unlimited';
  max_uses: number | null;
  uses_count: number;
  expires_at: string | null;
  applies_to_plans: string[];
  active: boolean;
  created_at: string;
}

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60_000).toISOString().slice(0, 16);
}

function fromLocalInput(val: string): string | null {
  if (!val.trim()) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function randomTokenCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'LEX-';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export function PlansAdmin({
  onChanged,
  onOpenStockDesk,
}: {
  onChanged?: () => void;
  onOpenStockDesk?: (sub: StockDeskAdminSubTab) => void;
}) {
  const sb = getSupabase();
  const [plans, setPlans] = useState<RepoPlan[]>([]);
  const [tokens, setTokens] = useState<DiscountTokenRow[]>([]);
  const [contracts, setContracts] = useState<ContractRevRow[]>([]);
  const [activePlatform, setActivePlatform] = useState<null | 'studiolexair' | 'tokens'>(null);
  const [editingPlanCode, setEditingPlanCode] = useState<string | null>(null);
  const [creatingPlan, setCreatingPlan] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Nuevo plan Studio Lexair
  const [newPlan, setNewPlan] = useState({
    code: '',
    name: '',
    subtitle: '',
    price_cup: '45000',
    price_usd: '',
    badge: '',
    point1: '',
    point2: '',
    point3: '',
  });

  // Nuevo token de descuento
  const [tokCode, setTokCode] = useState(() => randomTokenCode());
  const [tokTitle, setTokTitle] = useState('Descuento especial');
  const [tokPlatform, setTokPlatform] = useState<'studiolexair' | 'stockdesk' | 'all'>('all');
  const [tokType, setTokType] = useState<'porcentaje' | 'monto_fijo'>('porcentaje');
  const [tokValue, setTokValue] = useState('15');
  const [tokUsageMode, setTokUsageMode] = useState<'single' | 'multi' | 'unlimited'>('single');
  const [tokMaxUses, setTokMaxUses] = useState('5');
  const [tokExpires, setTokExpires] = useState('');
  const [tokPlans, setTokPlans] = useState<string[]>([]);

  const loadAll = useCallback(async () => {
    if (!sb) return;
    const [plRes, tkRes, ctRes] = await Promise.allSettled([
      sb.from('web_plans').select('*').order('position'),
      sb.from('web_discount_tokens').select('*').order('created_at', { ascending: false }),
      sb.from('web_contracts').select('total_cup, status, signed_at, created_at').order('created_at', { ascending: false }).limit(200),
    ]);
    if (plRes.status === 'fulfilled' && !plRes.value.error) {
      setPlans((plRes.value.data ?? []) as RepoPlan[]);
    }
    if (tkRes.status === 'fulfilled' && !tkRes.value.error) {
      setTokens((tkRes.value.data ?? []) as DiscountTokenRow[]);
    }
    if (ctRes.status === 'fulfilled' && !ctRes.value.error) {
      setContracts((ctRes.value.data ?? []) as ContractRevRow[]);
    }
  }, [sb]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const revenueStats = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const yearStart = new Date(now.getFullYear(), 0, 1).getTime();
    let monthCup = 0;
    let yearCup = 0;
    let signedCount = 0;
    let pendingCup = 0;
    const byMonth = [0, 0, 0, 0, 0, 0];

    for (const c of contracts) {
      const amt = Number(c.total_cup) || 0;
      const dt = new Date(c.signed_at || c.created_at).getTime();
      if (c.status === 'firmado') {
        signedCount += 1;
        if (dt >= monthStart) monthCup += amt;
        if (dt >= yearStart) yearCup += amt;
        const dObj = new Date(dt);
        const diffMonths = (now.getFullYear() - dObj.getFullYear()) * 12 + (now.getMonth() - dObj.getMonth());
        if (diffMonths >= 0 && diffMonths < 6) {
          byMonth[5 - diffMonths] += amt;
        }
      } else {
        pendingCup += amt;
      }
    }

    const avgPlanCup =
      plans.length > 0 ? Math.round(plans.reduce((s, p) => s + Number(p.price_cup || 0), 0) / plans.length) : 0;

    return { monthCup, yearCup, signedCount, pendingCup, byMonth, avgPlanCup };
  }, [contracts, plans]);

  const updatePlanLocal = (code: string, fields: Partial<RepoPlan>) => {
    setPlans((cur) => cur.map((p) => (p.code === code ? { ...p, ...fields } : p)));
  };

  const savePlan = async (p: RepoPlan) => {
    if (!sb) return;
    const price = Math.round(Number(p.price_cup));
    if (!Number.isFinite(price) || price < 0) {
      setMsg({ kind: 'err', text: 'El precio debe ser un número positivo.' });
      return;
    }
    setSavingKey(`plan:${p.code}`);
    setMsg(null);
    const cleanBadge = p.badge?.trim() || null;
    const payload = {
      name: p.name.trim(),
      subtitle: p.subtitle.trim(),
      price_cup: price,
      price_usd: p.price_usd ? Number(p.price_usd) : null,
      discount_percent: Math.max(0, Math.min(95, Number(p.discount_percent || 0))),
      discount_cup: Math.max(0, Math.round(Number(p.discount_cup || 0))),
      discount_starts_at: p.discount_starts_at || null,
      discount_ends_at: p.discount_ends_at || null,
      discount_label: p.discount_label?.trim() || null,
      badge: cleanBadge,
      points: p.points.filter(Boolean).slice(0, 4),
      active: p.active,
    };
    const { error } = await sb.from('web_plans').update(payload).eq('code', p.code);
    setSavingKey(null);
    if (error) {
      setMsg({ kind: 'err', text: error.message });
      notifyAdminToast('err', `No se guardó ${p.name}: ${error.message}`);
      return;
    }
    const nextPlans = plans.map((item) => (item.code === p.code ? { ...p, ...payload } : item));
    writeCache('web_plans', nextPlans.filter((item) => item.active));
    void logAdminAction('planes', 'actualizar_plan', `${p.name}: ${price} CUP`);
    const okMsg = `${p.name} guardado (${formatCup(price)}).`;
    setMsg({ kind: 'ok', text: okMsg });
    notifyAdminToast('ok', okMsg);
    onChanged?.();
  };

  const handleCreatePlan = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    const cleanCode = newPlan.code.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || `plan-${Date.now().toString(36)}`;
    const price = Math.round(Number(newPlan.price_cup) || 0);
    if (newPlan.name.trim().length < 2 || price <= 0) {
      setMsg({ kind: 'err', text: 'Escribe un nombre y un precio mayor a 0 CUP.' });
      return;
    }
    setSavingKey('new-plan');
    const row = {
      code: cleanCode,
      position: plans.length + 1,
      name: newPlan.name.trim(),
      subtitle: newPlan.subtitle.trim() || 'Solución digital personalizada',
      price_cup: price,
      price_usd: newPlan.price_usd ? Number(newPlan.price_usd) : null,
      badge: newPlan.badge.trim() || null,
      points: [newPlan.point1, newPlan.point2, newPlan.point3].map((s) => s.trim()).filter(Boolean),
      active: true,
    };
    const { error } = await sb.from('web_plans').insert(row);
    setSavingKey(null);
    if (error) {
      setMsg({ kind: 'err', text: error.message });
      notifyAdminToast('err', error.message);
      return;
    }
    notifyAdminToast('ok', `Plan «${row.name}» creado.`);
    setCreatingPlan(false);
    setNewPlan({ code: '', name: '', subtitle: '', price_cup: '45000', price_usd: '', badge: '', point1: '', point2: '', point3: '' });
    await loadAll();
    onChanged?.();
  };

  const handleCreateToken = async (e: FormEvent) => {
    e.preventDefault();
    if (!sb) return;
    const code = tokCode.trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, '');
    const val = Math.max(1, Number(tokValue) || 0);
    if (code.length < 3 || val <= 0) {
      setMsg({ kind: 'err', text: 'Indica un código válido y un descuento mayor a 0.' });
      return;
    }
    setSavingKey('new-token');
    const row = {
      code,
      title: tokTitle.trim() || 'Token promocional',
      platform: tokPlatform,
      discount_type: tokType,
      discount_value: val,
      usage_mode: tokUsageMode,
      max_uses: tokUsageMode === 'single' ? 1 : tokUsageMode === 'multi' ? Math.max(2, Number(tokMaxUses) || 5) : null,
      expires_at: fromLocalInput(tokExpires),
      applies_to_plans: tokPlans,
      active: true,
    };
    const { error } = await sb.from('web_discount_tokens').insert(row);
    setSavingKey(null);
    if (error) {
      setMsg({ kind: 'err', text: error.message });
      notifyAdminToast('err', error.message);
      return;
    }
    notifyAdminToast('ok', `Token ${code} generado.`);
    void logAdminAction('planes', 'crear_token_descuento', `${code} (${tokPlatform})`);
    setTokCode(randomTokenCode());
    setTokPlans([]);
    await loadAll();
  };

  const toggleToken = async (t: DiscountTokenRow) => {
    if (!sb) return;
    const { error } = await sb.from('web_discount_tokens').update({ active: !t.active }).eq('id', t.id);
    if (error) return notifyAdminToast('err', error.message);
    notifyAdminToast('ok', `${t.code} ${!t.active ? 'activado' : 'pausado'}.`);
    await loadAll();
  };

  const deleteToken = async (t: DiscountTokenRow) => {
    if (!sb || !window.confirm(`¿Eliminar el token ${t.code}?`)) return;
    const { error } = await sb.from('web_discount_tokens').delete().eq('id', t.id);
    if (error) return notifyAdminToast('err', error.message);
    notifyAdminToast('ok', `Token ${t.code} eliminado.`);
    await loadAll();
  };

  const maxChartBar = Math.max(1, ...revenueStats.byMonth, ...plans.map((p) => Number(p.price_cup || 0)));
  const activeDiscountsCount = plans.filter((p) => effectivePlanPriceCup(p).hasDiscount).length;
  const activeTokensCount = tokens.filter((t) => t.active).length;

  return (
    <section className="adm-plans-hub">
      {/* 1. Cabecera + KPIs de ingresos + Gráfica visual */}
      <div className="adm-card adm-plans-kpis">
        <div className="adm-section-head">
          <div>
            <span className="adm-pill-live">Control comercial</span>
            <h2>Planes, ingresos y tasas</h2>
            <p className="adm-muted adm-small">
              Controla tus ingresos, tasas de cambio y entra a administrar los planes de cada plataforma por separado.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => setActivePlatform(activePlatform === 'tokens' ? null : 'tokens')}
          >
            <Icon name="key" size={15} /> Tokens de descuento ({activeTokensCount})
          </button>
        </div>

        <div className="adm-kpi-grid" style={{ marginTop: 12 }}>
          <div className="adm-kpi adm-kpi--static">
            <div className="adm-kpi__head">
              <span className="adm-kpi__icon adm-kpi__icon--ok"><Icon name="coin" size={19} /></span>
              <span className="adm-kpi__tag">Este mes</span>
            </div>
            <strong className="adm-kpi__val">{formatCup(revenueStats.monthCup)}</strong>
            <span className="adm-kpi__label">Ingresos mensuales firmados</span>
            <span className="adm-kpi__sub">Contratos firmados del mes en curso</span>
          </div>

          <div className="adm-kpi adm-kpi--static">
            <div className="adm-kpi__head">
              <span className="adm-kpi__icon adm-kpi__icon--gold"><Icon name="chart" size={19} /></span>
              <span className="adm-kpi__tag">Año actual</span>
            </div>
            <strong className="adm-kpi__val">{formatCup(revenueStats.yearCup)}</strong>
            <span className="adm-kpi__label">Ingresos anuales acumulados</span>
            <span className="adm-kpi__sub">{revenueStats.signedCount} contratos firmados</span>
          </div>

          <div className="adm-kpi adm-kpi--static">
            <div className="adm-kpi__head">
              <span className="adm-kpi__icon adm-kpi__icon--blue"><Icon name="clock" size={19} /></span>
              <span className="adm-kpi__tag">Por cerrar</span>
            </div>
            <strong className="adm-kpi__val">{formatCup(revenueStats.pendingCup)}</strong>
            <span className="adm-kpi__label">En contratos por firmar</span>
            <span className="adm-kpi__sub">Promedio por plan: {formatCup(revenueStats.avgPlanCup)}</span>
          </div>
        </div>

        {/* Gráfica visual SVG de precios e ingresos */}
        <div className="adm-plans-chart-row">
          <div className="adm-chart-box">
            <div className="adm-chart-box__head">
              <strong>Comparativa de precios por plan (CUP)</strong>
              <span className="adm-small adm-muted">{plans.filter((p) => p.active).length} activos</span>
            </div>
            <svg viewBox="0 0 360 110" className="adm-svg-chart" role="img" aria-label="Gráfica de precios de planes">
              {plans.map((p, idx) => {
                const eff = effectivePlanPriceCup(p);
                const w = Math.max(12, Math.round((eff.finalCup / maxChartBar) * 210));
                const y = 10 + idx * 24;
                return (
                  <g key={p.code}>
                    <text x="2" y={y + 13} className="adm-svg-label">{p.name.slice(0, 14)}</text>
                    <rect x="108" y={y + 2} width="210" height="14" rx="7" className="adm-svg-track" />
                    <rect x="108" y={y + 2} width={w} height="14" rx="7" className="adm-svg-bar" />
                    <text x="324" y={y + 13} className="adm-svg-val">{Math.round(eff.finalCup / 1000)}k</text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="adm-chart-box">
            <div className="adm-chart-box__head">
              <strong>Evolución últimos 6 meses</strong>
              <span className="adm-small adm-muted">Contratos firmados</span>
            </div>
            <svg viewBox="0 0 280 110" className="adm-svg-chart" role="img" aria-label="Gráfica de ingresos últimos 6 meses">
              {revenueStats.byMonth.map((val, i) => {
                const maxM = Math.max(1, ...revenueStats.byMonth);
                const h = Math.max(6, Math.round((val / maxM) * 70));
                const x = 18 + i * 42;
                return (
                  <g key={i}>
                    <rect x={x} y={82 - h} width="24" height={h} rx="6" className={val > 0 ? 'adm-svg-bar' : 'adm-svg-track'} />
                    <text x={x + 12} y="99" textAnchor="middle" className="adm-svg-label">M-{5 - i}</text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* 2. Tasas de cambio globales */}
      <RateEditor />

      {/* 3. Tarjetas limpias para elegir qué plataforma administrar */}
      <div className="adm-platform-cards">
        <article className={`adm-card adm-platform-card${activePlatform === 'studiolexair' ? ' is-selected' : ''}`}>
          <div className="adm-platform-card__head">
            <span className="adm-platform-icon adm-platform-icon--lex">
              <Icon name="globe" size={22} />
            </span>
            <div>
              <span className="adm-pill-live">Web y sistemas</span>
              <h3>Planes · Studio Lexair</h3>
            </div>
          </div>
          <p className="adm-muted adm-small">
            {plans.filter((p) => p.active).length} planes activos · {activeDiscountsCount} con descuento vigente. Crea, edita o programa rebajas por fechas.
          </p>
          <div className="adm-actions">
            <button
              type="button"
              className="btn btn--primary btn--small"
              onClick={() => setActivePlatform(activePlatform === 'studiolexair' ? null : 'studiolexair')}
            >
              <Icon name="sliders" size={15} /> {activePlatform === 'studiolexair' ? 'Ocultar planes' : 'Administrar'}
            </button>
          </div>
        </article>

        {onOpenStockDesk && (
          <article className="adm-card adm-platform-card">
            <div className="adm-platform-card__head">
              <span className="adm-platform-icon adm-platform-icon--sd">
                <Icon name="layers" size={22} />
              </span>
              <div>
                <span className="adm-pill-live">POS · App comercial</span>
                <h3>Planes · StockDesk</h3>
              </div>
            </div>
            <p className="adm-muted adm-small">
              Precios CUP/USD de licencias, eventos promocionales con contador y cupones exclusivos de StockDesk.
            </p>
            <div className="adm-actions">
              <button type="button" className="btn btn--primary btn--small" onClick={() => onOpenStockDesk('planes')}>
                <Icon name="sliders" size={15} /> Administrar
              </button>
              <button type="button" className="btn btn--ghost btn--small" onClick={() => onOpenStockDesk('descuentos')}>
                Eventos
              </button>
            </div>
          </article>
        )}

        <article className={`adm-card adm-platform-card${activePlatform === 'tokens' ? ' is-selected' : ''}`}>
          <div className="adm-platform-card__head">
            <span className="adm-platform-icon adm-platform-icon--tok">
              <Icon name="key" size={22} />
            </span>
            <div>
              <span className="adm-pill-live">Cupones y promociones</span>
              <h3>Tokens de descuento</h3>
            </div>
          </div>
          <p className="adm-muted adm-small">
            {activeTokensCount} tokens activos. Configura un solo uso, N usos o ilimitados, caducidad y en qué planes aplican.
          </p>
          <div className="adm-actions">
            <button
              type="button"
              className="btn btn--primary btn--small"
              onClick={() => setActivePlatform(activePlatform === 'tokens' ? null : 'tokens')}
            >
              <Icon name="plus" size={15} /> {activePlatform === 'tokens' ? 'Cerrar gestor' : 'Administrar'}
            </button>
          </div>
        </article>
      </div>

      {msg && (
        <p className={msg.kind === 'ok' ? 'adm-ok' : 'config__error'} role={msg.kind === 'err' ? 'alert' : 'status'}>
          {msg.text}
        </p>
      )}

      {/* 4. Panel expandible: Planes de Studio Lexair */}
      {activePlatform === 'studiolexair' && (
        <div className="adm-card">
          <div className="adm-section-head">
            <div>
              <h3>Planes de Studio Lexair</h3>
              <p className="adm-small adm-muted">Edita un plan haciendo clic en él o crea un plan nuevo para el catálogo.</p>
            </div>
            <button type="button" className="btn btn--primary btn--small" onClick={() => setCreatingPlan((v) => !v)}>
              <Icon name="plus" size={15} /> {creatingPlan ? 'Cancelar' : 'Crear nuevo plan'}
            </button>
          </div>

          {creatingPlan && (
            <form className="adm-inline-editor" onSubmit={(e) => void handleCreatePlan(e)}>
              <h4>Nuevo plan Studio Lexair</h4>
              <div className="adm-row">
                <label className="field"><span>Código único</span><input placeholder="tienda-pro" value={newPlan.code} onChange={(e) => setNewPlan({ ...newPlan, code: e.target.value })} /></label>
                <label className="field"><span>Nombre visible</span><input placeholder="Web Tienda Pro" required value={newPlan.name} onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })} /></label>
                <label className="field"><span>Etiqueta</span><input placeholder="Nuevo" value={newPlan.badge} onChange={(e) => setNewPlan({ ...newPlan, badge: e.target.value })} /></label>
              </div>
              <div className="adm-row">
                <label className="field"><span>Precio (CUP)</span><input type="number" min={0} step={500} required value={newPlan.price_cup} onChange={(e) => setNewPlan({ ...newPlan, price_cup: e.target.value })} /></label>
                <label className="field"><span>Precio ref. (USD)</span><input type="number" min={0} step={1} placeholder="Opcional" value={newPlan.price_usd} onChange={(e) => setNewPlan({ ...newPlan, price_usd: e.target.value })} /></label>
                <label className="field"><span>Frase corta</span><input value={newPlan.subtitle} onChange={(e) => setNewPlan({ ...newPlan, subtitle: e.target.value })} /></label>
              </div>
              <div className="adm-row">
                <label className="field"><span>Beneficio 1</span><input value={newPlan.point1} onChange={(e) => setNewPlan({ ...newPlan, point1: e.target.value })} /></label>
                <label className="field"><span>Beneficio 2</span><input value={newPlan.point2} onChange={(e) => setNewPlan({ ...newPlan, point2: e.target.value })} /></label>
                <label className="field"><span>Beneficio 3</span><input value={newPlan.point3} onChange={(e) => setNewPlan({ ...newPlan, point3: e.target.value })} /></label>
              </div>
              <div className="adm-actions">
                <button type="submit" className="btn btn--primary btn--small" disabled={savingKey === 'new-plan'}>
                  {savingKey === 'new-plan' ? 'Creando…' : 'Guardar nuevo plan'}
                </button>
              </div>
            </form>
          )}

          <div className="adm-plan-accordion">
            {plans.map((p) => {
              const isOpen = editingPlanCode === p.code;
              const eff = effectivePlanPriceCup(p);
              return (
                <article key={p.code} className={`adm-plan-row-card${isOpen ? ' is-open' : ''}`}>
                  <div className="adm-plan-row-card__summary">
                    <div>
                      <strong>{p.name}</strong>{' '}
                      {p.badge && <span className="adm-status-pill adm-status-pill--cerrado">{p.badge}</span>}
                      {eff.hasDiscount && <span className="adm-status-pill adm-status-pill--nuevo">-{eff.discountPct}% promo</span>}
                      <p className="adm-small adm-muted">{p.subtitle}</p>
                    </div>
                    <div className="adm-plan-row-card__right">
                      <div className="adm-plan-row-card__price">
                        {eff.hasDiscount && <s className="adm-small adm-muted">{formatCup(eff.baseCup)}</s>}
                        <strong>{formatCup(eff.finalCup)}</strong>
                        {p.price_usd ? <span className="adm-small adm-muted">~${p.price_usd} USD</span> : null}
                      </div>
                      <button
                        type="button"
                        className="btn btn--ghost btn--small"
                        onClick={() => setEditingPlanCode(isOpen ? null : p.code)}
                      >
                        {isOpen ? 'Cerrar' : 'Editar'}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="adm-plan-row-card__body">
                      <div className="adm-row">
                        <label className="field"><span>Nombre</span><input value={p.name} onChange={(e) => updatePlanLocal(p.code, { name: e.target.value })} /></label>
                        <label className="field"><span>Frase corta</span><input value={p.subtitle} onChange={(e) => updatePlanLocal(p.code, { subtitle: e.target.value })} /></label>
                        <label className="field"><span>Etiqueta</span><input value={p.badge ?? ''} placeholder="Más popular" onChange={(e) => updatePlanLocal(p.code, { badge: e.target.value })} /></label>
                      </div>
                      <div className="adm-row">
                        <label className="field"><span>Precio base (CUP)</span><input type="number" min={0} step={500} value={p.price_cup} onChange={(e) => updatePlanLocal(p.code, { price_cup: Number(e.target.value) })} /></label>
                        <label className="field"><span>Precio ref. (USD)</span><input type="number" min={0} step={1} value={p.price_usd ?? ''} placeholder="Auto" onChange={(e) => updatePlanLocal(p.code, { price_usd: e.target.value ? Number(e.target.value) : null })} /></label>
                        <label className="field"><span>Descuento (%)</span><input type="number" min={0} max={95} value={p.discount_percent ?? 0} onChange={(e) => updatePlanLocal(p.code, { discount_percent: Number(e.target.value) })} /></label>
                        <label className="field"><span>Descuento fijo (CUP)</span><input type="number" min={0} step={500} value={p.discount_cup ?? 0} onChange={(e) => updatePlanLocal(p.code, { discount_cup: Number(e.target.value) })} /></label>
                      </div>
                      <div className="adm-row">
                        <label className="field"><span>Etiqueta del evento/oferta</span><input value={p.discount_label ?? ''} placeholder="Ej. Oferta Black Friday" onChange={(e) => updatePlanLocal(p.code, { discount_label: e.target.value })} /></label>
                        <label className="field"><span>Inicio vigencia</span><input type="datetime-local" value={toLocalInput(p.discount_starts_at)} onChange={(e) => updatePlanLocal(p.code, { discount_starts_at: fromLocalInput(e.target.value) })} /></label>
                        <label className="field"><span>Fin vigencia</span><input type="datetime-local" value={toLocalInput(p.discount_ends_at)} onChange={(e) => updatePlanLocal(p.code, { discount_ends_at: fromLocalInput(e.target.value) })} /></label>
                      </div>
                      <div className="adm-row">
                        {[0, 1, 2].map((i) => (
                          <label key={i} className="field">
                            <span>Punto {i + 1}</span>
                            <input
                              value={p.points[i] ?? ''}
                              onChange={(e) => {
                                const next = [...p.points];
                                next[i] = e.target.value;
                                updatePlanLocal(p.code, { points: next });
                              }}
                            />
                          </label>
                        ))}
                      </div>
                      <div className="adm-section-head">
                        <label className="check">
                          <input type="checkbox" checked={p.active} onChange={(e) => updatePlanLocal(p.code, { active: e.target.checked })} />
                          Visible en la web
                        </label>
                        <button
                          type="button"
                          className="btn btn--primary btn--small"
                          disabled={savingKey === `plan:${p.code}`}
                          onClick={() => void savePlan(p)}
                        >
                          {savingKey === `plan:${p.code}` ? 'Guardando…' : 'Guardar cambios'}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. Panel expandible: Tokens de descuento personalizables */}
      {activePlatform === 'tokens' && (
        <div className="adm-card">
          <div className="adm-section-head">
            <div>
              <h3>Tokens de descuento personalizables</h3>
              <p className="adm-small adm-muted">
                Úsalos en contratos digitales, cotizaciones o en la web. Puedes limitar usos, vigencia y planes compatibles.
              </p>
            </div>
          </div>

          <form className="adm-inline-editor" onSubmit={(e) => void handleCreateToken(e)}>
            <div className="adm-row">
              <label className="field">
                <span>Código del token</span>
                <div className="adm-input-with-btn">
                  <input value={tokCode} onChange={(e) => setTokCode(e.target.value.toUpperCase())} required />
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => setTokCode(randomTokenCode())}>
                    Azar
                  </button>
                </div>
              </label>
              <label className="field"><span>Motivo o campaña</span><input value={tokTitle} onChange={(e) => setTokTitle(e.target.value)} /></label>
              <label className="field">
                <span>Plataforma</span>
                <select value={tokPlatform} onChange={(e) => setTokPlatform(e.target.value as typeof tokPlatform)}>
                  <option value="all">Todas las plataformas</option>
                  <option value="studiolexair">Solo Studio Lexair</option>
                  <option value="stockdesk">Solo StockDesk</option>
                </select>
              </label>
            </div>
            <div className="adm-row">
              <label className="field">
                <span>Tipo de rebaja</span>
                <select value={tokType} onChange={(e) => setTokType(e.target.value as typeof tokType)}>
                  <option value="porcentaje">Porcentaje (%)</option>
                  <option value="monto_fijo">Monto fijo (CUP)</option>
                </select>
              </label>
              <label className="field">
                <span>Valor ({tokType === 'porcentaje' ? '%' : 'CUP'})</span>
                <input type="number" min={1} max={tokType === 'porcentaje' ? 95 : 500000} value={tokValue} onChange={(e) => setTokValue(e.target.value)} required />
              </label>
              <label className="field">
                <span>Límite de usos</span>
                <select value={tokUsageMode} onChange={(e) => setTokUsageMode(e.target.value as typeof tokUsageMode)}>
                  <option value="single">1 único uso</option>
                  <option value="multi">Número exacto de usos</option>
                  <option value="unlimited">Usos ilimitados</option>
                </select>
              </label>
              {tokUsageMode === 'multi' && (
                <label className="field">
                  <span>Máximo de usos</span>
                  <input type="number" min={2} max={10000} value={tokMaxUses} onChange={(e) => setTokMaxUses(e.target.value)} />
                </label>
              )}
              <label className="field">
                <span>Caduca (opcional)</span>
                <input type="datetime-local" value={tokExpires} onChange={(e) => setTokExpires(e.target.value)} />
              </label>
            </div>

            {plans.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <span className="adm-small adm-muted">Planes permitidos (deja vacío para aplicar a todos):</span>
                <div className="adm-chip-row" style={{ marginTop: 6 }}>
                  {plans.map((p) => {
                    const checked = tokPlans.includes(p.code);
                    return (
                      <button
                        key={p.code}
                        type="button"
                        className={`adm-tag-chip${checked ? ' is-selected' : ''}`}
                        onClick={() =>
                          setTokPlans((cur) => (cur.includes(p.code) ? cur.filter((c) => c !== p.code) : [...cur, p.code]))
                        }
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="adm-actions" style={{ marginTop: 12 }}>
              <button type="submit" className="btn btn--primary btn--small" disabled={savingKey === 'new-token'}>
                <Icon name="plus" size={15} /> {savingKey === 'new-token' ? 'Generando…' : 'Crear token'}
              </button>
            </div>
          </form>

          {tokens.length === 0 ? (
            <p className="adm-muted">Todavía no has creado tokens de descuento.</p>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr><th>Token</th><th>Descuento</th><th>Plataforma</th><th>Usos</th><th>Caducidad</th><th>Estado</th><th>Acciones</th></tr>
                </thead>
                <tbody>
                  {tokens.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <strong>{t.code}</strong>
                        <br />
                        <span className="adm-small adm-muted">{t.title}</span>
                      </td>
                      <td><strong>{t.discount_type === 'porcentaje' ? `-${t.discount_value}%` : `-${formatCup(t.discount_value)}`}</strong></td>
                      <td className="adm-small">{t.platform === 'all' ? 'Todas' : t.platform === 'studiolexair' ? 'Studio Lexair' : 'StockDesk'}</td>
                      <td className="adm-small">
                        {t.usage_mode === 'unlimited' ? `${t.uses_count} / ∞` : `${t.uses_count} / ${t.max_uses ?? 1}`}
                      </td>
                      <td className="adm-small">{t.expires_at ? new Date(t.expires_at).toLocaleDateString('es-ES') : 'Sin vencimiento'}</td>
                      <td>
                        <span className={`adm-status-pill ${t.active ? 'adm-status-pill--cerrado' : 'adm-status-pill--nuevo'}`}>
                          {t.active ? 'Activo' : 'Pausado'}
                        </span>
                      </td>
                      <td>
                        <div className="adm-row-actions">
                          <button
                            type="button"
                            className="btn btn--ghost btn--small"
                            onClick={() => {
                              void navigator.clipboard?.writeText(t.code);
                              notifyAdminToast('ok', `Token ${t.code} copiado.`);
                            }}
                          >
                            Copiar
                          </button>
                          <button type="button" className="btn btn--ghost btn--small" onClick={() => void toggleToken(t)}>
                            {t.active ? 'Pausar' : 'Activar'}
                          </button>
                          <button type="button" className="btn btn--ghost btn--small" onClick={() => void deleteToken(t)}>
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
      )}
    </section>
  );
}
