// Gestor de contratos para Yolexis: selector de planes reales, proyecto, descuentos/tokens inline y WhatsApp.
import { useEffect, useState, type FormEvent } from 'react';
import '../contracts.css';
import { Icon } from '../components/Icon';
import { formatCup, effectivePlanPriceCup, type RepoPlan } from '../data/repo';
import { logAdminAction } from '../lib/audit';
import { groupThousands } from '../lib/currency';
import { getSupabase } from '../lib/supabase';
import {
  DEFAULT_TIMELINE,
  advanceFor,
  contractError,
  contractLink,
  contractShareUrl,
  createContract,
  defaultWarranty,
  listContracts,
  normalizePhone,
  parsePhases,
  parseScope,
  redeemDiscountToken,
  setContractMeta,
  validateDiscountToken,
  type ContractRowSummary,
  type DiscountTokenValidation,
} from '../lib/contracts';
import { notifyAdminToast } from './AdminToast';

interface Created { id: string; contractNumber: string; link: string; shareUrl: string | null; clientName: string }

export interface ContractPrefill {
  clientName: string;
  clientPhone: string;
  planName: string;
  totalCup: string;
  scope?: string;
  quoteFolio?: string;
}

const EMPTY = {
  clientName: '',
  clientPhone: '',
  projectName: '',
  planCode: '',
  planName: '',
  totalCup: '',
  advanceCup: '',
  scope: '',
  phases: '',
  timeline: DEFAULT_TIMELINE,
  warranty: defaultWarranty(),
};

export function ContractsAdmin({ prefill, onPrefillConsumed }: { prefill?: ContractPrefill | null; onPrefillConsumed?: () => void } = {}) {
  const [form, setForm] = useState(EMPTY);
  const [plans, setPlans] = useState<RepoPlan[]>([]);
  const [advanceEdited, setAdvanceEdited] = useState(false);
  const [quoteFolio, setQuoteFolio] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState(false);
  const [rows, setRows] = useState<ContractRowSummary[] | null>(null);

  // Tokens y descuentos inline
  const [tokenInput, setTokenInput] = useState('');
  const [tokenCheck, setTokenCheck] = useState<DiscountTokenValidation | null>(null);
  const [checkingToken, setCheckingToken] = useState(false);
  const [baseBeforeDiscount, setBaseBeforeDiscount] = useState<number | null>(null);
  const [discountCup, setDiscountCup] = useState(0);
  const [quickDiscountOpen, setQuickDiscountOpen] = useState(false);
  const [quickPct, setQuickPct] = useState('15');
  const [quickLabel, setQuickLabel] = useState('Descuento directo');

  const refresh = () => {
    listContracts().then(setRows).catch(() => setRows([]));
  };

  useEffect(() => {
    refresh();
    const sb = getSupabase();
    if (!sb) return;
    void sb.from('web_plans').select('*').eq('active', true).order('position').then(({ data }) => {
      if (Array.isArray(data)) setPlans(data as RepoPlan[]);
    });
  }, []);

  useEffect(() => {
    if (!prefill) return;
    const digits = prefill.totalCup.replace(/[^0-9]/g, '');
    setForm({
      ...EMPTY,
      clientName: prefill.clientName,
      clientPhone: prefill.clientPhone,
      projectName: prefill.planName,
      planName: prefill.planName,
      totalCup: digits,
      advanceCup: digits ? String(advanceFor(Number(digits))) : '',
      scope: prefill.scope || 'Diseño y desarrollo de sitio web a medida\nPanel administrador y catálogo en línea\nPublicación en hosting y certificado HTTPS',
      phases: 'Análisis y diseño | 4\nDesarrollo | 7\nEntrega | 2',
    });
    setAdvanceEdited(false);
    setBaseBeforeDiscount(digits ? Number(digits) : null);
    setDiscountCup(0);
    setTokenInput('');
    setTokenCheck(null);
    setQuoteFolio(prefill.quoteFolio ?? null);
    setCreated(null);
    setError(null);
  }, [prefill]);

  const set = <K extends keyof typeof EMPTY>(key: K, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const onTotal = (value: string) => {
    const digits = value.replace(/[^0-9]/g, '');
    setBaseBeforeDiscount(digits ? Number(digits) : null);
    setDiscountCup(0);
    setTokenCheck(null);
    setForm((f) => ({ ...f, totalCup: digits, advanceCup: advanceEdited ? f.advanceCup : (digits ? String(advanceFor(Number(digits))) : '') }));
  };

  const onSelectRealPlan = (code: string) => {
    const chosen = plans.find((p) => p.code === code);
    if (!chosen) {
      setForm((f) => ({ ...f, planCode: '' }));
      return;
    }
    const eff = effectivePlanPriceCup(chosen);
    const totalStr = String(eff.finalCup);
    setBaseBeforeDiscount(eff.baseCup);
    setDiscountCup(eff.savingCup);
    setTokenCheck(null);
    setForm((f) => ({
      ...f,
      planCode: chosen.code,
      planName: f.projectName.trim() ? `${f.projectName.trim()} · ${chosen.name}` : chosen.name,
      totalCup: totalStr,
      advanceCup: advanceEdited ? f.advanceCup : String(advanceFor(eff.finalCup)),
      scope:
        f.scope.trim() ||
        (chosen.points.length > 0 ? chosen.points.join('\n') : 'Diseño y desarrollo web completo\nPublicación y certificado HTTPS'),
      phases: f.phases.trim() || 'Análisis y diseño | 4\nDesarrollo | 8\nEntrega y puesta en marcha | 2',
    }));
    notifyAdminToast('info', `Plan «${chosen.name}» cargado (${formatCup(eff.finalCup)}).`);
  };

  const applyTokenDiscount = async () => {
    const clean = tokenInput.trim().toUpperCase();
    const currentTotal = baseBeforeDiscount ?? (Number(form.totalCup) || 0);
    if (!clean) return;
    if (currentTotal <= 0) {
      setError('Indica primero el total o elige un plan antes de aplicar un token.');
      return;
    }
    setCheckingToken(true);
    setError(null);
    try {
      const res = await validateDiscountToken(clean, 'studiolexair', form.planCode || null);
      setTokenCheck(res);
      if (!res.valid) {
        notifyAdminToast('err', res.message || 'Token no válido.');
        return;
      }
      const off =
        res.discount_type === 'porcentaje'
          ? Math.round((currentTotal * Number(res.discount_value || 0)) / 100)
          : Math.round(Number(res.discount_value || 0));
      const clampedOff = Math.min(currentTotal - 100, Math.max(0, off));
      const nextTotal = Math.max(100, currentTotal - clampedOff);
      setBaseBeforeDiscount(currentTotal);
      setDiscountCup(clampedOff);
      setForm((f) => ({
        ...f,
        totalCup: String(nextTotal),
        advanceCup: advanceEdited ? f.advanceCup : String(advanceFor(nextTotal)),
      }));
      notifyAdminToast('ok', `Token ${clean} aplicado: -${formatCup(clampedOff)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos verificar el token.');
    } finally {
      setCheckingToken(false);
    }
  };

  const applyQuickInlineDiscount = async () => {
    const currentTotal = baseBeforeDiscount ?? (Number(form.totalCup) || 0);
    const pct = Math.max(1, Math.min(90, Number(quickPct) || 0));
    if (currentTotal <= 0) {
      setError('Elige un plan o escribe el total en CUP antes de descontar.');
      return;
    }
    const off = Math.round((currentTotal * pct) / 100);
    const nextTotal = Math.max(100, currentTotal - off);
    const sb = getSupabase();
    const generatedCode = `CTR-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    if (sb) {
      await Promise.resolve(
        sb.from('web_discount_tokens').insert({
          code: generatedCode,
          title: quickLabel.trim() || 'Descuento en contrato',
          platform: 'studiolexair',
          discount_type: 'porcentaje',
          discount_value: pct,
          usage_mode: 'single',
          max_uses: 1,
          applies_to_plans: form.planCode ? [form.planCode] : [],
          active: true,
        }),
      ).catch(() => null);
    }
    setTokenInput(generatedCode);
    setTokenCheck({ valid: true, code: generatedCode, title: quickLabel, discount_type: 'porcentaje', discount_value: pct });
    setBaseBeforeDiscount(currentTotal);
    setDiscountCup(off);
    setForm((f) => ({
      ...f,
      totalCup: String(nextTotal),
      advanceCup: advanceEdited ? f.advanceCup : String(advanceFor(nextTotal)),
    }));
    setQuickDiscountOpen(false);
    notifyAdminToast('ok', `Descuento ${pct}% (${generatedCode}) aplicado al contrato.`);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setCopied(false);
    const phone = normalizePhone(form.clientPhone);
    const total = Number(form.totalCup);
    const advance = Number(form.advanceCup);
    const scope = parseScope(form.scope);
    const phases = parsePhases(form.phases);
    if (form.clientName.trim().length < 2) return setError('Escribe el nombre del cliente.');
    if (!phone) return setError('El teléfono no es válido. Usa 8 dígitos cubanos o formato internacional (+53…).');
    if (form.planName.trim().length < 2) return setError('Escribe el plan o el nombre del proyecto.');
    if (!total || total <= 0) return setError('Escribe el total en CUP.');
    if (!advance || advance <= 0 || advance > total) return setError('El anticipo debe ser mayor que 0 y no superar el total.');
    if (scope.length === 0) return setError('Escribe al menos un punto del alcance (uno por línea).');
    if (phases === null) return setError('Cada fase va en una línea: Nombre | días (por ejemplo: Diseño | 5).');
    setBusy(true);
    try {
      const result = await createContract({
        clientName: form.clientName.trim(),
        clientPhone: form.clientPhone.trim(),
        planName: form.planName.trim(),
        totalCup: total,
        advanceCup: advance,
        scope,
        phases,
        timeline: form.timeline.trim(),
        warranty: form.warranty.trim(),
      });
      if (form.projectName.trim() || form.planCode || discountCup > 0 || tokenCheck?.valid) {
        await setContractMeta({
          contractId: result.id,
          projectName: form.projectName.trim() || undefined,
          planCode: form.planCode || undefined,
          discountToken: tokenCheck?.valid ? tokenCheck.code : undefined,
          discountCup: discountCup || 0,
          originalTotalCup: baseBeforeDiscount ?? total,
        }).catch(() => {});
      }
      if (tokenCheck?.valid && tokenCheck.code) {
        await redeemDiscountToken(tokenCheck.code).catch(() => {});
      }
      const link = contractLink(window.location.origin, result.id);
      const message = `Hola ${form.clientName.trim()}, este es tu contrato ${result.contractNumber} para revisar y firmar antes de transferir el anticipo: ${link}`;
      if (quoteFolio) {
        const sb = getSupabase();
        if (sb) await sb.from('web_quotes').update({ converted_contract_id: result.id }).eq('folio', quoteFolio);
      }
      void logAdminAction('contratos', 'crear_contrato', `${result.contractNumber} · ${form.clientName.trim()} (${total} CUP)`);
      notifyAdminToast('ok', `Contrato ${result.contractNumber} creado para ${form.clientName.trim()}.`);
      setCreated({ id: result.id, contractNumber: result.contractNumber, link, shareUrl: contractShareUrl(phone, message), clientName: form.clientName.trim() });
      setForm(EMPTY);
      setAdvanceEdited(false);
      setBaseBeforeDiscount(null);
      setDiscountCup(0);
      setTokenInput('');
      setTokenCheck(null);
      setQuoteFolio(null);
      onPrefillConsumed?.();
      refresh();
    } catch (err) {
      const msg = contractError(err);
      setError(msg);
      notifyAdminToast('err', msg);
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.link);
      setCopied(true);
      notifyAdminToast('ok', 'Enlace del contrato copiado.');
    } catch {
      setError('No pudimos copiar el enlace. Selecciónalo y cópialo a mano.');
    }
  };

  return (
    <section className="adm-card contracts-admin" aria-labelledby="contracts-title">
      <div className="adm-section-head">
        <div>
          <span className="adm-pill-live">Acuerdos verificables · Firma digital</span>
          <h2 id="contracts-title" className="h3">Contratos digitales</h2>
          <p className="adm-small adm-muted">Elige un plan real o personaliza el proyecto, aplica descuentos si hace falta y envíalo por WhatsApp.</p>
        </div>
      </div>

      {created && (
        <div className="contract-created" role="status">
          <p><strong>Contrato {created.contractNumber}</strong> creado para {created.clientName}.</p>
          <label className="contract-field">
            <span>Enlace para el cliente</span>
            <input readOnly value={created.link} onFocus={(e) => e.currentTarget.select()} />
          </label>
          <div className="btn-row">
            <button type="button" className="btn btn--ghost btn--small" onClick={() => void copyLink()}>{copied ? 'Enlace copiado' : 'Copiar enlace'}</button>
            {created.shareUrl && <a className="btn btn--whatsapp btn--small" href={created.shareUrl} target="_blank" rel="noopener noreferrer">Enviar por WhatsApp</a>}
          </div>
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="contract-form">
        <div className="adm-row">
          <label>Cliente<input value={form.clientName} maxLength={80} placeholder="Nombre completo" onChange={(e) => set('clientName', e.target.value)} /></label>
          <label>Teléfono (WhatsApp)<input inputMode="tel" value={form.clientPhone} maxLength={20} placeholder="5267 8747" onChange={(e) => set('clientPhone', e.target.value)} /></label>
          <label>Nombre del proyecto<input value={form.projectName} maxLength={80} placeholder="Ej. Boutique Aurora" onChange={(e) => set('projectName', e.target.value)} /></label>
        </div>

        <div className="adm-row">
          {plans.length > 0 && (
            <label>
              Elegir plan del catálogo
              <select value={form.planCode} onChange={(e) => onSelectRealPlan(e.target.value)}>
                <option value="">Personalizado / escribir abajo</option>
                {plans.map((p) => {
                  const eff = effectivePlanPriceCup(p);
                  return (
                    <option key={p.code} value={p.code}>
                      {p.name} — {formatCup(eff.finalCup)}
                    </option>
                  );
                })}
              </select>
            </label>
          )}
          <label>Plan o proyecto<input value={form.planName} maxLength={80} onChange={(e) => set('planName', e.target.value)} /></label>
          <label>Total (CUP)<input inputMode="numeric" value={form.totalCup} onChange={(e) => onTotal(e.target.value)} /></label>
          <label>Anticipo (CUP)<input inputMode="numeric" value={form.advanceCup} onChange={(e) => { setAdvanceEdited(true); set('advanceCup', e.target.value.replace(/[^0-9]/g, '')); }} /></label>
        </div>

        {/* Barra de token o descuento rápido inline */}
        <div className="adm-inline-editor">
          <div className="adm-section-head">
            <div>
              <strong>Descuento o token promocional</strong>
              <p className="adm-small adm-muted">
                {discountCup > 0
                  ? `Rebaja aplicada: -${formatCup(discountCup)}${tokenCheck?.code ? ` (${tokenCheck.code})` : ''}.`
                  : 'Opcional: pega un token creado en Planes o genera uno al vuelo para este contrato.'}
              </p>
            </div>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setQuickDiscountOpen((v) => !v)}>
              <Icon name="plus" size={14} /> {quickDiscountOpen ? 'Cerrar descuento rápido' : 'Crear descuento rápido'}
            </button>
          </div>
          <div className="adm-input-with-btn" style={{ marginTop: 8 }}>
            <input
              value={tokenInput}
              placeholder="Ej. LEX-ABC123"
              aria-label="Token de descuento"
              onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
            />
            <button type="button" className="btn btn--ghost btn--small" onClick={() => void applyTokenDiscount()} disabled={checkingToken}>
              {checkingToken ? 'Verificando…' : 'Aplicar token'}
            </button>
          </div>
          {tokenCheck && !tokenCheck.valid && (
            <p className="adm-small adm-err" style={{ marginTop: 4 }}>{tokenCheck.message}</p>
          )}
          {quickDiscountOpen && (
            <div className="adm-row" style={{ marginTop: 10 }}>
              <label className="field"><span>Etiqueta</span><input value={quickLabel} onChange={(e) => setQuickLabel(e.target.value)} /></label>
              <label className="field"><span>Porcentaje (%)</span><input type="number" min={1} max={90} value={quickPct} onChange={(e) => setQuickPct(e.target.value)} /></label>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button type="button" className="btn btn--primary btn--small" onClick={() => void applyQuickInlineDiscount()}>
                  Aplicar y generar token
                </button>
              </div>
            </div>
          )}
        </div>

        <label>Alcance (un punto por línea)<textarea rows={5} value={form.scope} onChange={(e) => set('scope', e.target.value)} /></label>
        <label>Fases (Nombre | días, una por línea)<textarea rows={3} value={form.phases} placeholder={'Análisis y diseño | 5\nDesarrollo | 10\nEntrega | 2'} onChange={(e) => set('phases', e.target.value)} /></label>
        <label>Plazos<textarea rows={2} value={form.timeline} onChange={(e) => set('timeline', e.target.value)} /></label>
        <label>Garantía<textarea rows={4} value={form.warranty} onChange={(e) => set('warranty', e.target.value)} /></label>
        <p className="adm-small adm-muted">Anticipo sugerido: {form.totalCup ? `${groupThousands(advanceFor(Number(form.totalCup)))} CUP (50 %)` : '50 % del total'}. Revisa la garantía antes de enviar.</p>
        {error && <p className="adm-small adm-err" role="alert">{error}</p>}
        <button type="submit" className="btn btn--primary btn--small" disabled={busy}>{busy ? 'Creando…' : 'Crear contrato y generar enlace'}</button>
      </form>

      <h3 className="h4">Últimos contratos</h3>
      {rows === null && <p className="adm-muted">Cargando…</p>}
      {rows && rows.length === 0 && <p className="adm-muted">Aún no hay contratos.</p>}
      {rows && rows.length > 0 && (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Número</th><th>Cliente</th><th>Total</th><th>Estado</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.contract_number}</strong></td>
                  <td>{r.client_name}</td>
                  <td>{groupThousands(r.total_cup)} CUP</td>
                  <td>
                    <span className={`adm-status-pill ${r.status === 'firmado' ? 'adm-status-pill--cerrado' : 'adm-status-pill--nuevo'}`}>
                      {r.status === 'firmado' ? `Firmado ${r.signed_at ? new Date(r.signed_at).toLocaleDateString('es-ES', { timeZone: 'America/Havana' }) : ''}` : 'Pendiente de firma'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
