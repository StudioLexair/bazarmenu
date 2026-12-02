import { useRef, useState, type FormEvent } from 'react';
import { permanenceSummary, requestBazarRecharge, isValidWalletAmount, newBazarOperationId, BAZAR_MAX_PENDING_RECHARGES, BAZAR_RECHARGE_MAX, BAZAR_RECHARGE_MIN, BAZAR_UNIT_REF_PRICE, type BazarBusiness, type BazarCreditEntry } from '../lib/bazar';
import { conversionQuote, convertCurrency, exchangeBazarWallets } from '../lib/bazarExchange';
import { BazarTokenLabel } from './BazarTokenLabel';
import { BazarIcon as Icon } from './BazarIcon';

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
  const rechargeRequest = useRef<{ key: string; id: string } | null>(null);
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
  const pendingRecharges = ledger.filter(entry => entry.kind === 'solicitud_recarga' && entry.status === 'pendiente').length;
  const rechargeQty = Number(rechargeAmount);
  const rechargeValid = isValidWalletAmount(rechargeQty, BAZAR_RECHARGE_MIN, BAZAR_RECHARGE_MAX) && Number.isInteger(rechargeQty);
  const rechargeBlocked = pendingRecharges >= BAZAR_MAX_PENDING_RECHARGES;
  async function recharge(e: FormEvent) {
    e.preventDefault(); if (lock.current) return;
    if (!rechargeValid) { setMessage(`Elige una cantidad entera entre ${number(BAZAR_RECHARGE_MIN)} y ${number(BAZAR_RECHARGE_MAX)}.`); return; }
    if (rechargeBlocked) { setMessage(`Tienes ${pendingRecharges} solicitudes pendientes. Espera su aprobación antes de pedir otra.`); return; }
    lock.current = true; setBusy(true); setMessage('');
    // Same wallet+amount retried after an uncertain failure keeps its key: the server returns the existing request.
    const key = `${business.id}:${rechargeWallet}:${rechargeQty}`;
    if (rechargeRequest.current?.key !== key) rechargeRequest.current = { key, id: newBazarOperationId() };
    try {
      const entry = await requestBazarRecharge({ businessId: business.id, amount: rechargeQty, wallet: rechargeWallet, idempotencyKey: rechargeRequest.current.id, cycleId: 'tokens_custom', note: 'Solicitud desde mi billetera' });
      rechargeRequest.current = null;
      setMessage(`Solicitud ${entry.reference} registrada. Pendiente de pago y aprobación.`);
      try { await onRefresh(); } catch { /* Request persisted: don't encourage duplicate submissions. */ }
    } catch (err) { setMessage(err instanceof Error ? err.message : 'No se pudo solicitar la recarga.'); }
    finally { lock.current = false; setBusy(false); }
  }
  const rateReference = rechargeWallet === 'bazr' ? BAZAR_UNIT_REF_PRICE : BAZAR_UNIT_REF_PRICE / 10;
  function swapTokens() { if (busy) return; setSource(v => v === 'bazr' ? 'baz' : 'bazr'); setAmount(''); setConfirm(false); }
  return <div className="bazar-wallet bazar-panel-section bazar-wallet-v21">
    <div className="bazar-wallet-heading"><div><span className="bazar-wallet-eyebrow">TU NEGOCIO, EN EQUILIBRIO</span><h2>Mi billetera</h2></div><span className="bazar-wallet-secure"><Icon name="shield" size={16}/> Saldos protegidos</span></div>
    <div className="bazar-wallet-balances">
      <article className="bazar-wallet-balance is-bazr"><div className="bazar-wallet-balance__head"><BazarTokenLabel code="BAZR" size={48}/><span>Permanencia</span></div><strong>{number(perm.bazrCredits)}</strong><div className="bazar-wallet-balance__foot"><span><Icon name="clock" size={16}/> {perm.daysLeft} días disponibles</span><span>{perm.dailyRateBazr}/día</span></div></article>
      <article className="bazar-wallet-balance is-baz"><div className="bazar-wallet-balance__head"><BazarTokenLabel code="BAZ" size={48}/><span>Herramientas</span></div><strong>{number(perm.bazCredits)}</strong><div className="bazar-wallet-balance__foot"><span><Icon name="sparkle" size={16}/> Agente y acciones</span><span>Acumulativo</span></div></article>
    </div>
    <nav className="bazar-wallet-actions" aria-label="Herramientas de billetera">
      {([['activity','Movimientos','clock'],['recharge','Recargar','plus'],['exchange','Convertir tokens','refresh'],['calculator','Conversor de monedas','globe']] as const).map(([id,label,icon])=><button key={id} type="button" className={section===id?'is-active':''} aria-pressed={section===id} disabled={busy} onClick={()=>changeSection(id)}><Icon name={icon} size={19}/><span>{label}</span></button>)}
    </nav>
    {message && <p role="status" className="bazar-wallet-feedback"><Icon name="bell" size={19}/>{message}</p>}
    {section==='exchange' && <form className="bazar-panel-card bazar-form bazar-wallet-tool" onSubmit={exchange} aria-busy={busy}>
      <div className="bazar-wallet-tool__head"><div><h3>Convertir tokens</h3><p>Entre tus dos billeteras. Sin comisión.</p></div><span className="bazar-wallet-rate">1 <BazarTokenLabel code="BAZR" size={20}/> = 10 <BazarTokenLabel code="BAZ" size={20}/></span></div>
      <fieldset className="bazar-coin-picker"><legend>Moneda de origen</legend>{(['bazr','baz'] as const).map(coin=><button key={coin} type="button" aria-label={`Convertir desde ${coin.toUpperCase()}`} aria-pressed={source===coin} disabled={busy} onClick={()=>{setSource(coin);setConfirm(false);}}><BazarTokenLabel code={coin} size={26}/>{source===coin&&<Icon name="check" size={17}/>}</button>)}</fieldset>
      <div className="bazar-exchange-stage">
        <div className="bazar-amount-box"><label htmlFor="bz-exchange-amount">Cantidad</label><div className="bazar-amount-box__value"><input id="bz-exchange-amount" type="number" placeholder="0" inputMode="decimal" min={source==='baz'?'0.1':'0.01'} step={source==='baz'?'0.1':'0.01'} max={available} required value={amount} disabled={busy} onChange={e=>{setAmount(e.target.value);setConfirm(false);}}/><BazarTokenLabel code={source} size={30}/></div><small>Disponible: {number(available)}</small></div>
        <button className="bazar-wallet-swap" type="button" aria-label="Invertir conversión" disabled={busy} onClick={swapTokens}><Icon name="refresh" size={21}/></button>
        <div className="bazar-amount-box is-result"><span>Recibes</span><output className="bazar-wallet-quote">{received===null?'—':number(received)} <BazarTokenLabel code={target} size={30}/></output><small>Sin bono adicional</small></div>
      </div>
      <div className="bazar-wallet-tool__foot"><span className="bazar-wallet-impact"><Icon name="clock" size={18}/>{received===null?'Consulta el cambio en tu permanencia':`${daysDelta>=0?'+':''}${number(daysDelta)} días de permanencia`}</span><button className="btn bazar-btn-sky" type="submit" disabled={!valid||busy}>{busy?'Convirtiendo…':confirm?'Confirmar conversión':'Revisar conversión'}<Icon name="arrow" size={18}/></button></div>
      {confirm && <div className="bazar-wallet-confirm" role="alert"><Icon name="shield" size={21}/><span>Convertir {number(Number(amount))} <BazarTokenLabel code={source} size={20}/> en {number(received!)} <BazarTokenLabel code={target} size={20}/>. {daysDelta<0?'Reducirá tu permanencia.':'Aumentará tu permanencia.'}</span></div>}
    </form>}
    {section==='calculator' && <section className="bazar-panel-card bazar-form bazar-wallet-tool"><div className="bazar-wallet-tool__head"><div><h3>Conversor de monedas</h3><p>Calcula con tu tasa. No mueve saldos.</p></div><span className="bazar-wallet-manual"><Icon name="edit" size={16}/> Tasa manual</span></div>
      <div className="bazar-currency-pair"><label>De<div className="bazar-currency-control"><BazarTokenLabel code={from} size={28}/><select aria-label="Moneda de origen" value={from} onChange={e=>{setFrom(e.target.value);setRate('');}}>{['USD','CUP','EUR','MLC'].map(code=><option key={code}>{code}</option>)}</select><Icon name="chevronDown" size={17}/></div></label><span className="bazar-currency-arrow"><Icon name="arrow" size={22}/></span><label>A<div className="bazar-currency-control"><BazarTokenLabel code={to} size={28}/><select aria-label="Moneda de destino" value={to} onChange={e=>{setTo(e.target.value);setRate('');}}>{['CUP','USD','EUR','MLC'].map(code=><option key={code}>{code}</option>)}</select><Icon name="chevronDown" size={17}/></div></label></div>
      <div className="bazar-field-row"><label htmlFor="bz-fiat-amount">Importe<input id="bz-fiat-amount" type="number" min="0" step="any" inputMode="decimal" placeholder="0,00" value={fiatAmount} onChange={e=>setFiatAmount(e.target.value)}/></label><label htmlFor="bz-manual-rate">Tasa manual · 1 {from} en {to}<input id="bz-manual-rate" type="number" min="0.000001" step="any" inputMode="decimal" placeholder="Introduce una tasa" value={rate} onChange={e=>setRate(e.target.value)}/></label></div>
      <div className="bazar-fiat-result"><span>Resultado estimado</span><output className="bazar-wallet-quote">{estimate===null?'—':number(estimate)} <BazarTokenLabel code={to} size={32}/></output><small>Con tu tasa manual, no una cotización en vivo.</small></div>
    </section>}
    {section==='recharge' && <form className="bazar-panel-card bazar-form bazar-wallet-tool" onSubmit={recharge}><div className="bazar-wallet-tool__head"><div><h3>Recargar billetera</h3><p>Elige la moneda y la cantidad.</p></div><Icon name="wallet" size={25}/></div>
      <fieldset className="bazar-coin-picker is-recharge"><legend>Moneda</legend>{(['bazr','baz'] as const).map(coin=><button key={coin} type="button" aria-label={`Recargar ${coin.toUpperCase()}`} aria-pressed={rechargeWallet===coin} disabled={busy} onClick={()=>setRechargeWallet(coin)}><BazarTokenLabel code={coin} size={36}/><small>{coin==='bazr'?'Permanencia':'Herramientas'}</small>{rechargeWallet===coin&&<Icon name="check" size={18}/>}</button>)}</fieldset>
      <div className="bazar-amount-box"><label htmlFor="bz-recharge-amount">Cantidad</label><div className="bazar-amount-box__value"><input id="bz-recharge-amount" type="number" min={BAZAR_RECHARGE_MIN} max={BAZAR_RECHARGE_MAX} step="1" required aria-describedby="bz-recharge-limits" value={rechargeAmount} disabled={busy} onChange={e=>setRechargeAmount(e.target.value)}/><BazarTokenLabel code={rechargeWallet} size={30}/></div><small id="bz-recharge-limits">Entre {number(BAZAR_RECHARGE_MIN)} y {number(BAZAR_RECHARGE_MAX)} por solicitud · máximo {BAZAR_MAX_PENDING_RECHARGES} pendientes{pendingRecharges?` (tienes ${pendingRecharges})`:''}</small></div>
      {rechargeWallet==='bazr'&&<div className="bazar-wallet-bonus"><Icon name="gift" size={20}/><span>Incluye {number(Number(rechargeAmount)*10)} <BazarTokenLabel code="BAZ" size={22}/> de bono</span></div>}
      <details className="bazar-wallet-reference"><summary>Referencia de compra</summary><p>{rateReference.toLocaleString('es-ES',{minimumFractionDigits:4,maximumFractionDigits:4})} por <BazarTokenLabel code={rechargeWallet} size={20}/>. Referencia interna, no cotización de mercado.</p></details>
      <div className="bazar-wallet-tool__foot"><small><Icon name="shield" size={16}/> Se acredita al verificar el pago.</small><button type="submit" className="btn bazar-btn-sky" disabled={busy||!rechargeValid||rechargeBlocked}>{busy?'Enviando…':'Solicitar recarga'}<Icon name="arrow" size={18}/></button></div>
    </form>}
    {section==='activity' && <section className="bazar-panel-card bazar-wallet-tool"><div className="bazar-wallet-tool__head"><div><h3>Actividad</h3><p>Los movimientos de tu negocio.</p></div><Icon name="clock" size={24}/></div>{!ledger.length?<div className="bazar-wallet-empty"><Icon name="wallet" size={32}/><p>Sin movimientos.</p></div>:<div className="bazar-table-list">{(showAllActivity ? ledger : ledger.slice(0,6)).map(entry=><details key={entry.id} className="bazar-wallet-entry"><summary><span className={`bazar-wallet-entry__icon ${entry.amount_cup>=0?'is-in':'is-out'}`}><Icon name={entry.amount_cup>=0?'plus':'arrow'} size={18}/></span><span>{labels[entry.kind]||entry.kind}<small>{new Date(entry.created_at).toLocaleDateString('es-ES')}{entry.status==='pendiente'?' · Pendiente':''}</small></span><strong>{entry.amount_cup>0?'+':''}{number(Number(entry.amount_cup))} <BazarTokenLabel code={entry.wallet==='baz'?'BAZ':'BAZR'} size={22}/></strong></summary><p>{entry.reference} · {entry.status}</p><p>{entry.note}</p><small>Saldo: {number(Number(entry.balance_after_cup))} <BazarTokenLabel code={entry.wallet==='baz'?'BAZ':'BAZR'} size={18}/></small></details>)}</div>}{ledger.length>6&&<button type="button" className="btn btn--ghost btn--small" onClick={()=>setShowAllActivity(v=>!v)}>{showAllActivity?'Ver menos':'Ver más movimientos'}</button>}</section>}
  </div>;
}
