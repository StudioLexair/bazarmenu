import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PayModeSwitch } from './Plans';
import { Honeypot } from './Honeypot';
import { Icon } from './Icon';
import { DEFAULT_OPTION, type PaymentOption } from '../data/pricing';
import type { RepoPlan } from '../data/repo';
import { BRAND } from '../content';
import { RATE_MAX_SENDS, RATE_WINDOW_MS, checkRate, formatWait, looksAutomated, registerAttempt } from '../lib/guard';
import { readReferral } from '../lib/referral';
import { enqueueQuote } from '../lib/offlineSync';
import {
  createQuote, lookupQuote, normalizeFolio, quoteAmountLines, quoteTimeLeft, quoteWhatsappLink,
  formatQuoteDate, validateQuoteForm, type QuoteFormErrors, type QuoteRecord,
} from '../lib/quotes';

const QUOTE_RATE_KEY = 'cotizacion';

// Refresca el tiempo restante cada minuto (suficiente para días y horas).
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Ficha de una cotización: folio, montos, vigencia y acciones. */
export function QuoteResult({ quote, onReset }: { quote: QuoteRecord; onReset?: () => void }) {
  const now = useNow();
  const left = quoteTimeLeft(quote.expires_at, now);
  const expired = quote.expired === true || left.expired;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const download = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const [{ drawQuoteCard }, { canvasBlob, saveBlob }] = await Promise.all([
        import('../lib/quoteCard'),
        import('../lib/canvasCards'),
      ]);
      const canvas = document.createElement('canvas');
      drawQuoteCard(canvas, quote);
      const blob = await canvasBlob(canvas, 'image/png');
      saveBlob(blob, `${quote.folio}.png`);
    } catch {
      setMsg('No pudimos generar la imagen en este navegador. Puedes confirmar por WhatsApp.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="quote-result" aria-labelledby="quote-result-title">
      <p className="quote-result__eyebrow" id="quote-result-title">Cotización oficial</p>
      <p className="quote-result__folio" aria-label={`Folio ${quote.folio}`}>{quote.folio}</p>
      <dl className="quote-result__rows">
        <div><dt>Plan</dt><dd>{quote.plan_name}</dd></div>
        <div><dt>Modalidad</dt><dd>{quote.payment_mode === 'unico' ? 'Pago único' : 'Pago inicial + cuotas'}</dd></div>
        {quoteAmountLines(quote).map((row) => (
          <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>
        ))}
        <div><dt>Válida hasta</dt><dd>{formatQuoteDate(quote.expires_at)}</dd></div>
      </dl>
      {expired ? (
        <p className="notice notice--error" role="status">Esta cotización venció. Genera una nueva para ver precios vigentes.</p>
      ) : (
        <p className="quote-result__left" role="status">
          Vigente: {left.days} {left.days === 1 ? 'día' : 'días'} y {left.hours} {left.hours === 1 ? 'hora' : 'horas'}.
        </p>
      )}
      <div className="quote-result__actions">
        <button type="button" className="btn btn--ghost" onClick={() => void download()} disabled={busy}>
          <Icon name="arrow" size={16} /> {busy ? 'Generando imagen…' : 'Descargar imagen PNG'}
        </button>
        {!expired && (
          <a className="btn btn--whatsapp" href={quoteWhatsappLink(quote)} target="_blank" rel="noopener noreferrer">
            Confirmar por WhatsApp
          </a>
        )}
      </div>
      {msg && <p className="notice notice--error" role="alert">{msg}</p>}
      {onReset && (
        <button type="button" className="quote-result__reset" onClick={onReset}>Generar otra cotización</button>
      )}
    </article>
  );
}

/** Formulario para generar una cotización con folio. */
export function QuoteMaker({ plans }: { plans: RepoPlan[] }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [planCode, setPlanCode] = useState('');
  const [option, setOption] = useState<PaymentOption>(DEFAULT_OPTION);
  const [hp, setHp] = useState('');
  const [errors, setErrors] = useState<QuoteFormErrors>({});
  const [status, setStatus] = useState<'idle' | 'invalid' | 'limit' | 'sending' | 'error' | 'queued' | 'done'>('idle');
  const [wait, setWait] = useState('');
  const [quote, setQuote] = useState<QuoteRecord | null>(null);
  const startedAt = useRef(Date.now());

  const reset = () => {
    setQuote(null);
    setStatus('idle');
    setErrors({});
    startedAt.current = Date.now();
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Campo trampa o envío demasiado rápido: no se crea nada, sin mensaje técnico.
    if (looksAutomated({ honeypot: hp, startedAt: startedAt.current })) {
      setStatus('error');
      return;
    }
    const form = { name, phone, planCode, mode: option.mode, cycle: option.cycle };
    const found = validateQuoteForm(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setStatus('invalid');
      return;
    }
    const limit = checkRate(QUOTE_RATE_KEY, RATE_MAX_SENDS, RATE_WINDOW_MS);
    if (!limit.allowed) {
      setWait(formatWait(limit.retryInMs));
      setStatus('limit');
      return;
    }
    setStatus('sending');
    const referredBy = readReferral();
    const result = await createQuote(form, referredBy);
    if (result.ok) {
      registerAttempt(QUOTE_RATE_KEY, RATE_WINDOW_MS);
      setQuote(result.quote);
      setStatus('done');
    } else if (result.reason === 'network') {
      // Sin red: la cotización se guarda en este dispositivo y se envía sola al recuperar la conexión.
      enqueueQuote(form, referredBy);
      setStatus('queued');
    } else if (result.reason === 'limit') {
      setStatus('error');
      setWait('');
    } else {
      setStatus('error');
    }
  };

  if (quote && status === 'done') {
    return <QuoteResult quote={quote} onReset={reset} />;
  }

  return (
    <form className="quote-form" onSubmit={(e) => void onSubmit(e)} noValidate aria-label="Generar cotización">
      <Honeypot value={hp} onChange={setHp} />
      <div className={`field ${errors.name ? 'has-error' : ''}`}>
        <label htmlFor="q-name">Nombre<span className="required" aria-hidden="true"> *</span></label>
        <input id="q-name" name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} aria-describedby={errors.name ? 'q-name-err' : undefined} />
        {errors.name && <p id="q-name-err" className="field-error">{errors.name}</p>}
      </div>
      <div className={`field ${errors.phone ? 'has-error' : ''}`}>
        <label htmlFor="q-phone">WhatsApp<span className="required" aria-hidden="true"> *</span></label>
        <input id="q-phone" name="phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? 'q-phone-err' : undefined} />
        {errors.phone && <p id="q-phone-err" className="field-error">{errors.phone}</p>}
      </div>
      <div className={`field ${errors.planCode ? 'has-error' : ''}`}>
        <label htmlFor="q-plan">Plan<span className="required" aria-hidden="true"> *</span></label>
        <select id="q-plan" value={planCode} onChange={(e) => setPlanCode(e.target.value)} aria-invalid={!!errors.planCode} aria-describedby={errors.planCode ? 'q-plan-err' : undefined}>
          <option value="">Elige un plan</option>
          {plans.map((p) => (
            <option key={p.code} value={p.code}>{p.name}</option>
          ))}
        </select>
        {errors.planCode && <p id="q-plan-err" className="field-error">{errors.planCode}</p>}
      </div>
      <PayModeSwitch option={option} onOptionChange={setOption} />
      <p className="muted small quote-form__note">
        Precio congelado durante 7 días. Con pago inicial + cuotas, la cuota renueva el hosting y el dominio.
      </p>
      <button type="submit" className="btn btn--primary btn--lg" disabled={status === 'sending'}>
        {status === 'sending' ? 'Generando folio…' : 'Generar mi cotización'}
      </button>
      <div role="status" aria-live="polite" className="form-status">
        {status === 'invalid' && <p className="notice notice--error">Revisa los campos marcados antes de continuar.</p>}
        {status === 'limit' && <p className="notice notice--error">Ya generaste varias cotizaciones hace poco. Vuelve a intentarlo en {wait}.</p>}
        {status === 'error' && (
          <p className="notice notice--error">
            No pudimos crear la cotización ahora. Inténtalo de nuevo o escribe a {BRAND.whatsappDisplay}.
          </p>
        )}
        {status === 'queued' && (
          <p className="notice">
            Sin conexión. Tu solicitud quedó guardada en este dispositivo y se envía sola al recuperar la red.
            El folio aparecerá en el indicador de la esquina cuando se registre.
          </p>
        )}
      </div>
    </form>
  );
}

const LOOKUP_MSG: Record<string, string> = {
  notfound: 'No encontramos una cotización con esos datos. Revisa el folio y los últimos 4 dígitos de tu WhatsApp.',
  locked: 'Se bloqueó la consulta por demasiados intentos. Escríbenos por WhatsApp para revisarla.',
  invalid: 'Escribe el folio como COT-AAAA-XXXXXX y los 4 últimos dígitos de tu WhatsApp.',
  network: 'Sin conexión ahora. Inténtalo de nuevo en un momento.',
  unavailable: 'La consulta no está disponible en este momento. Escríbenos por WhatsApp.',
};

/** Consulta de una cotización por folio y los últimos 4 dígitos del teléfono. */
export function QuoteLookup() {
  const [folio, setFolio] = useState('');
  const [last4, setLast4] = useState('');
  const [busy, setBusy] = useState(false);
  const [quote, setQuote] = useState<QuoteRecord | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setQuote(null);
    setProblem(null);
    setBusy(true);
    const result = await lookupQuote(folio, last4.trim());
    setBusy(false);
    if (result.ok) setQuote(result.quote);
    else setProblem(LOOKUP_MSG[result.reason] ?? LOOKUP_MSG.unavailable);
  };

  return (
    <div className="quote-lookup">
      <form className="quote-form" onSubmit={(e) => void onSubmit(e)} noValidate aria-label="Consultar cotización">
        <div className="field">
          <label htmlFor="ql-folio">Folio</label>
          <input id="ql-folio" name="folio" placeholder="COT-2026-XXXXXX" autoCapitalize="characters" value={folio} onChange={(e) => setFolio(normalizeFolio(e.target.value))} />
        </div>
        <div className="field">
          <label htmlFor="ql-last4">Últimos 4 dígitos de tu WhatsApp</label>
          <input id="ql-last4" name="last4" inputMode="numeric" maxLength={4} autoComplete="off" value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))} />
        </div>
        <button type="submit" className="btn btn--ghost" disabled={busy}>{busy ? 'Consultando…' : 'Consultar folio'}</button>
      </form>
      <div role="status" aria-live="polite" className="form-status">
        {problem && <p className="notice notice--error">{problem}</p>}
      </div>
      {quote && <QuoteResult quote={quote} />}
    </div>
  );
}

/** Sección completa: generar y consultar cotizaciones. */
export function QuotesSection({ plans }: { plans: RepoPlan[] }) {
  return (
    <section className="quote-tools" aria-labelledby="quote-tools-title">
      <header className="quote-tools__head">
        <span className="eyebrow-pill"><Icon name="layers" size={14} /> Cotización oficial</span>
        <h2 id="quote-tools-title" className="section-title section-title--sm">Genera tu cotización con folio</h2>
        <p className="lead">Tu precio queda congelado durante 7 días. Puedes descargarla como imagen y confirmarla por WhatsApp.</p>
      </header>
      <div className="quote-tools__grid">
        <div className="quote-tools__card">
          <h3>Nueva cotización</h3>
          <QuoteMaker plans={plans} />
        </div>
        <div className="quote-tools__card">
          <h3>Consultar un folio</h3>
          <QuoteLookup />
        </div>
      </div>
    </section>
  );
}
