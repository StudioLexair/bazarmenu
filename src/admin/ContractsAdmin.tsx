// Gestor de contratos para Yolexis: crear un contrato en pocos campos, copiar el enlace o enviarlo por WhatsApp.
import { useEffect, useState, type FormEvent } from 'react';
import '../contracts.css';
import { logAdminAction } from '../lib/audit';
import { groupThousands } from '../lib/currency';
import { getSupabase } from '../lib/supabase';
import {
  DEFAULT_TIMELINE, advanceFor, contractError, contractLink, contractShareUrl, createContract, defaultWarranty,
  listContracts, normalizePhone, parsePhases, parseScope, type ContractRowSummary,
} from '../lib/contracts';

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
  clientName: '', clientPhone: '', planName: '', totalCup: '', advanceCup: '',
  scope: '', phases: '', timeline: DEFAULT_TIMELINE, warranty: defaultWarranty(),
};

export function ContractsAdmin({ prefill, onPrefillConsumed }: { prefill?: ContractPrefill | null; onPrefillConsumed?: () => void } = {}) {
  const [form, setForm] = useState(EMPTY);
  const [advanceEdited, setAdvanceEdited] = useState(false);
  const [quoteFolio, setQuoteFolio] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState(false);
  const [rows, setRows] = useState<ContractRowSummary[] | null>(null);

  const refresh = () => {
    listContracts().then(setRows).catch(() => setRows([]));
  };
  useEffect(refresh, []);

  useEffect(() => {
    if (!prefill) return;
    const digits = prefill.totalCup.replace(/[^0-9]/g, '');
    setForm({
      ...EMPTY,
      clientName: prefill.clientName,
      clientPhone: prefill.clientPhone,
      planName: prefill.planName,
      totalCup: digits,
      advanceCup: digits ? String(advanceFor(Number(digits))) : '',
      scope: prefill.scope || 'Diseño y desarrollo de sitio web a medida\nPanel administrador y catálogo en línea\nPublicación en hosting y certificado HTTPS',
      phases: 'Análisis y diseño | 4\nDesarrollo | 7\nEntrega | 2',
    });
    setAdvanceEdited(false);
    setQuoteFolio(prefill.quoteFolio ?? null);
    setCreated(null);
    setError(null);
  }, [prefill]);

  const set = <K extends keyof typeof EMPTY>(key: K, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const onTotal = (value: string) => {
    const digits = value.replace(/[^0-9]/g, '');
    setForm((f) => ({ ...f, totalCup: digits, advanceCup: advanceEdited ? f.advanceCup : (digits ? String(advanceFor(Number(digits))) : '') }));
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
      const link = contractLink(window.location.origin, result.id);
      const message = `Hola ${form.clientName.trim()}, este es tu contrato ${result.contractNumber} para revisar y firmar antes de transferir el anticipo: ${link}`;
      if (quoteFolio) {
        const sb = getSupabase();
        if (sb) await sb.from('web_quotes').update({ converted_contract_id: result.id }).eq('folio', quoteFolio);
      }
      void logAdminAction('contratos', 'crear_contrato', `${result.contractNumber} · ${form.clientName.trim()} (${total} CUP)`);
      setCreated({ id: result.id, contractNumber: result.contractNumber, link, shareUrl: contractShareUrl(phone, message), clientName: form.clientName.trim() });
      setForm(EMPTY);
      setAdvanceEdited(false);
      setQuoteFolio(null);
      onPrefillConsumed?.();
      refresh();
    } catch (err) {
      setError(contractError(err));
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.link);
      setCopied(true);
    } catch {
      setError('No pudimos copiar el enlace. Selecciónalo y cópialo a mano.');
    }
  };

  return (
    <section className="adm-card contracts-admin" aria-labelledby="contracts-title">
      <h2 id="contracts-title" className="h3">Contratos digitales</h2>
      <p className="adm-small adm-muted">Crea el contrato, envíalo por WhatsApp y el cliente lo firma antes de transferir el anticipo.</p>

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
          <label>Cliente<input value={form.clientName} maxLength={80} onChange={(e) => set('clientName', e.target.value)} /></label>
          <label>Teléfono (WhatsApp)<input inputMode="tel" value={form.clientPhone} maxLength={20} onChange={(e) => set('clientPhone', e.target.value)} /></label>
        </div>
        <div className="adm-row">
          <label>Plan o proyecto<input value={form.planName} maxLength={80} onChange={(e) => set('planName', e.target.value)} /></label>
          <label>Total (CUP)<input inputMode="numeric" value={form.totalCup} onChange={(e) => onTotal(e.target.value)} /></label>
          <label>Anticipo (CUP)<input inputMode="numeric" value={form.advanceCup} onChange={(e) => { setAdvanceEdited(true); set('advanceCup', e.target.value.replace(/[^0-9]/g, '')); }} /></label>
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
                  <td>{r.contract_number}</td>
                  <td>{r.client_name}</td>
                  <td>{groupThousands(r.total_cup)} CUP</td>
                  <td>{r.status === 'firmado' ? `Firmado ${r.signed_at ? new Date(r.signed_at).toLocaleDateString('es-ES', { timeZone: 'America/Havana' }) : ''}` : 'Pendiente de firma'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
