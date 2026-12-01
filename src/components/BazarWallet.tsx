import { useRef, useState, type FormEvent } from 'react';
import { permanenceSummary, requestBazarRecharge, BAZAR_UNIT_REF_PRICE, type BazarBusiness, type BazarCreditEntry } from '../lib/bazar';
import { conversionQuote, convertCurrency, exchangeBazarWallets } from '../lib/bazarExchange';
import { BazrTokenIcon, BazTokenIcon } from './BazarVisualControls';

type Props = { business: BazarBusiness; ledger: BazarCreditEntry[]; onBusiness: (b: BazarBusiness) => void; onRefresh: () => Promise<void> };
const number = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });
const labels: Record<string, string> = { bono_prueba: 'Bienvenida', bono_baz: 'Bono', recarga: 'Recarga', recarga_baz: 'Recarga', consumo_diario: 'Permanencia', consumo_baz: 'Uso del agente', ajuste_admin: 'Ajuste', referido: 'Referido', solicitud_recarga: 'Solicitud de recarga', conversion: 'Conversión' };

export function BazarWallet({ business, ledger, onBusiness, onRefresh }: Props) {
  const perm = permanenceSummary(business);
  const [section, setSection] = useState<'activity' | 'recharge' | 'exchange' | 'calculator'>('activity');
  const [showAllActivity, setShowAllActivity] = useState(false);
  const [source, setSource] = useState<'bazr' | 'baz'>('bazr');
  const [amount, setAmount] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const lock = useRef(false);
  // Kept after uncertain network failures: retry cannot debit twice.
  const request = useRef<{ key: string; id: string } | null>(null);
  const [from, setFrom] = useState('USD'); const [to, setTo] = useState('CUP');
  const [fiatAmount, setFiatAmount] = useState(''); const [rate, setRate] = useState('');
  const [rechargeAmount, setRechargeAmount] = useState('3000');
  const [rechargeWallet, setRechargeWallet] = useState<'bazr' | 'baz'>('bazr');
  const received = conversionQuote(source, Number(amount));
  const available = source === 'bazr' ? perm.bazrCredits : perm.bazCredits;
  const valid = received !== null && Number(amount) <= available;
  const target = source === 'bazr' ? 'BAZ' : 'BAZR';
  const daysDelta = received === null ? 0 : source === 'bazr' ? -Number(amount) / perm.dailyRateBazr : received / perm.dailyRateBazr;
  const estimate = fiatAmount && rate ? convertCurrency(Number(fiatAmount), Number(rate)) : null;
  function changeSection(next: typeof section) { setSection(next); setConfirm(false); setMessage(''); }
  async function exchange(e: FormEvent) {
    e.preventDefault(); if (!valid || lock.current) return;
    if (!confirm) { setConfirm(true); return; }
    lock.current = true; setBusy(true); setMessage('');
    const key = `${business.id}:${source}:${amount}`;
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    try {
      const updated = await exchangeBazarWallets(business.id, source, Number(amount), request.current.id);
      onBusiness(updated); setAmount(''); setConfirm(false); request.current = null;
      setMessage('Conversión completada.');
      try { await onRefresh(); } catch { setMessage('Conversión completada. Actualiza los movimientos cuando vuelva la conexión.'); }
    } catch (err) { setMessage(err instanceof Error ? err.message : 'No se pudo convertir.'); }
    finally { lock.current = false; setBusy(false); }
  }
  async function recharge(e: FormEvent) {
    e.preventDefault(); if (lock.current) return;
    const qty = Number(rechargeAmount); if (!Number.isFinite(qty) || qty < 100 || qty > 10000000) return;
    lock.current = true; setBusy(true); setMessage('');
    try {
      const entry = await requestBazarRecharge(business.id, qty, 'tokens_custom', 'Solicitud desde mi billetera', rechargeWallet);
      setMessage(`Solicitud ${entry.reference} registrada. Pendiente de pago y aprobación.`);
      try { await onRefresh(); } catch { /* Request persisted: don't encourage duplicate submissions. */ }
    } catch (err) { setMessage(err instanceof Error ? err.message : 'No se pudo solicitar la recarga.'); }
    finally { lock.current = false; setBusy(false); }
  }
  return <div className="bazar-wallet bazar-panel-section">
    <h2>Mi billetera</h2>
    <div className="bazar-wallet-balances">
      <article className="bazar-wallet-balance"><BazrTokenIcon size={80}/><div><span>BAZR</span><strong>{number(perm.bazrCredits)}</strong><small>{perm.daysLeft} días</small></div></article>
      <article className="bazar-wallet-balance"><BazTokenIcon size={80}/><div><span>BAZ</span><strong>{number(perm.bazCredits)}</strong><small>Uso</small></div></article>
    </div>
    <nav className="bazar-wallet-actions" aria-label="Herramientas de billetera">
      {([['recharge','Recargar'],['activity','Movimientos'],['exchange','Convertir tokens'],['calculator','Conversor de monedas']] as const).map(([id,label])=><button key={id} type="button" className={`btn ${section===id?'bazar-btn-sky':'btn--ghost'}`} aria-pressed={section===id} disabled={busy} onClick={()=>changeSection(id)}>{label}</button>)}
    </nav>
    {message && <p role="status" className="bazar-wallet-feedback">{message}</p>}
    {section==='exchange' && <form className="bazar-panel-card bazar-form" onSubmit={exchange} aria-busy={busy}>
      <h3>Convertir tokens</h3>
      <div className="bazar-field-row"><label>De<select value={source} disabled={busy} onChange={e=>{setSource(e.target.value as typeof source);setConfirm(false);}}><option value="bazr">BAZR → BAZ</option><option value="baz">BAZ → BAZR</option></select></label>
      <label>Cantidad<input type="number" min={source==='baz'?'0.1':'0.01'} step={source==='baz'?'0.1':'0.01'} max={available} required value={amount} disabled={busy} onChange={e=>{setAmount(e.target.value);setConfirm(false);}}/></label></div>
      <small>Disponible: {number(available)} {source.toUpperCase()} · 1 BAZR = 10 BAZ · Sin comisión ni bono</small>
      <output className="bazar-wallet-quote">{received===null?'—':number(received)} {target}</output>
      {received!==null && <p>{daysDelta>=0?'+':''}{number(daysDelta)} días de permanencia</p>}
      {confirm && <p role="alert">Convertir {number(Number(amount))} {source.toUpperCase()} en {number(received!)} {target}. Se actualizarán ambos saldos. {daysDelta<0?'Reducirá tu permanencia.':''}</p>}
      <button className="btn bazar-btn-sky" type="submit" disabled={!valid||busy}>{busy?'Convirtiendo…':confirm?'Confirmar conversión':'Revisar conversión'}</button>
    </form>}
    {section==='calculator' && <section className="bazar-panel-card bazar-form"><h3>Conversor de monedas</h3>
      <div className="bazar-field-row"><label>De<select value={from} onChange={e=>{setFrom(e.target.value);setRate('');}}>{['USD','CUP','EUR','MLC'].map(code=><option key={code}>{code}</option>)}</select></label><label>A<select value={to} onChange={e=>{setTo(e.target.value);setRate('');}}>{['CUP','USD','EUR','MLC'].map(code=><option key={code}>{code}</option>)}</select></label></div>
      <div className="bazar-field-row"><label>Importe<input type="number" min="0" step="any" value={fiatAmount} onChange={e=>setFiatAmount(e.target.value)}/></label><label>Tasa manual · 1 {from} en {to}<input type="number" min="0.000001" step="any" placeholder="Introduce una tasa" value={rate} onChange={e=>setRate(e.target.value)}/></label></div>
      <output className="bazar-wallet-quote">{estimate===null?'—':number(estimate)} {to}</output><small>Estimación con tu tasa manual. No mueve saldos.</small>
    </section>}
    {section==='recharge' && <form className="bazar-panel-card bazar-form" onSubmit={recharge}><h3>Solicitar recarga</h3>
      <div className="bazar-field-row"><label>Moneda<select value={rechargeWallet} disabled={busy} onChange={e=>setRechargeWallet(e.target.value as typeof rechargeWallet)}><option value="bazr">BAZR</option><option value="baz">BAZ</option></select></label><label>Cantidad<input type="number" min="100" max="10000000" step="1" required value={rechargeAmount} disabled={busy} onChange={e=>setRechargeAmount(e.target.value)}/></label></div>
      <small>{rechargeWallet==='bazr'?`Incluye ${number(Number(rechargeAmount)*10)} BAZ de bono. `:''}El saldo se acredita tras verificar el pago.</small>
      <details><summary>Referencia de compra</summary><p>{rechargeWallet==='bazr'?BAZAR_UNIT_REF_PRICE:BAZAR_UNIT_REF_PRICE/10} por token. Referencia interna, no cotización de mercado.</p></details>
      <button type="submit" className="btn bazar-btn-sky" disabled={busy}>{busy?'Enviando…':'Solicitar recarga'}</button>
    </form>}
    {section==='activity' && <section className="bazar-panel-card"><h3>Actividad</h3>{!ledger.length?<p className="bazar-muted-note">Sin movimientos.</p>:<div className="bazar-table-list">{(showAllActivity ? ledger : ledger.slice(0,6)).map(entry=><details key={entry.id} className="bazar-wallet-entry"><summary><span>{labels[entry.kind]||entry.kind}<small>{new Date(entry.created_at).toLocaleDateString('es-ES')}{entry.status==='pendiente'?' · Pendiente':''}</small></span><strong>{entry.amount_cup>0?'+':''}{number(Number(entry.amount_cup))} {entry.wallet==='baz'?'BAZ':'BAZR'}</strong></summary><p>{entry.reference} · {entry.status}</p><p>{entry.note}</p><small>Saldo: {number(Number(entry.balance_after_cup))}</small></details>)}</div>}{ledger.length>6&&<button type="button" className="btn btn--ghost btn--small" onClick={()=>setShowAllActivity(v=>!v)}>{showAllActivity?'Ver menos':'Ver más movimientos'}</button>}</section>}
  </div>;
}
