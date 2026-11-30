import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Icon } from './Icon';
import { formatCup } from '../data/repo';
import { SOLUTION_MODULES, bazarJoinLink } from '../data/solutions';
import { whatsappLink } from '../content';
import { submitLead, validateLead } from '../lib/leads';
import { RATE_MAX_SENDS, RATE_WINDOW_MS, checkRate, formatWait, registerAttempt } from '../lib/guard';
import { Honeypot } from './Honeypot';

export type BuilderMode = 'bazar' | 'unica_bazar' | 'pago_unico';

export function Configurator({ preferredMode }: { preferredMode?: BuilderMode }) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [mode, setMode] = useState<BuilderMode>(preferredMode ?? 'unica_bazar');
  const [pickedIds, setPickedIds] = useState<string[]>(['catalogo_wa', 'bazar_plus']);
  const [phone, setPhone] = useState('');
  const [idea, setIdea] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sentOk, setSentOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hp, setHp] = useState('');
  const startedAt = useRef(Date.now());

  // Sync preferred mode when clicked from SolutionsShowcase
  const effectiveMode = preferredMode && step === 1 && pickedIds.length <= 2 ? preferredMode : mode;

  const pickedLabels = useMemo(
    () => SOLUTION_MODULES.filter((m) => pickedIds.includes(m.id)).map((m) => m.label),
    [pickedIds],
  );

  const estimate = useMemo(() => {
    const selected = SOLUTION_MODULES.filter((m) => pickedIds.includes(m.id));
    if (selected.length === 0) return { unicaInicial: 12000, pagoUnico: 36000 };
    const unicaSum = selected.reduce((acc, m) => acc + m.unicaInitialAddCup, 0);
    const fullSum = selected.reduce((acc, m) => acc + m.fullPriceAddCup, 0);
    return {
      unicaInicial: Math.max(12000, Math.min(24800, unicaSum)),
      pagoUnico: Math.max(36000, fullSum),
    };
  }, [pickedIds]);

  const toggle = (id: string) => {
    setPickedIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
    setSentOk(false);
  };

  const buildWhatsappHref = () => {
    if (effectiveMode === 'bazar') return bazarJoinLink();
    const modeLabel =
      effectiveMode === 'unica_bazar'
        ? `Forma 2 (Tienda Única + Bazar · inicial aprox. ${formatCup(estimate.unicaInicial)} + cuota)`
        : `Forma 3 (Pago Único a medida · aprox. ${formatCup(estimate.pagoUnico)}, sin cuotas)`;
    const lines = [
      'Hola Yolexis, armé mi solución en la web:',
      `• Modalidad: ${modeLabel}`,
      pickedLabels.length > 0 ? `• Módulos: ${pickedLabels.join(', ')}` : '• Módulos: Por definir juntos',
      phone.trim() ? `• Mi WhatsApp: ${phone.trim()}` : '',
      idea.trim() ? `• Mi negocio / idea: ${idea.trim()}` : '',
    ].filter(Boolean);
    return whatsappLink(lines.join('\n'));
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const problem = validateLead({ source: 'configurador', phone, message: idea });
    if (problem) {
      setError(problem);
      return;
    }
    if (pickedIds.length === 0 && !idea.trim()) {
      setError('Elige al menos un módulo o cuéntanos qué necesita tu negocio.');
      return;
    }
    const limit = checkRate('configurador', RATE_MAX_SENDS, RATE_WINDOW_MS);
    if (!limit.allowed) {
      setError(`Ya enviaste varias solicitudes hace poco. Vuelve a intentarlo en ${formatWait(limit.retryInMs)}.`);
      return;
    }
    registerAttempt('configurador', RATE_WINDOW_MS);
    setError(null);
    window.open(buildWhatsappHref(), '_blank', 'noopener,noreferrer');
    setBusy(true);
    await submitLead({
      source: 'configurador',
      phone,
      modules: [effectiveMode, ...pickedLabels],
      message: idea,
      hp,
      startedAt: startedAt.current,
    });
    setBusy(false);
    setSentOk(true);
    setStep(3);
  };

  return (
    <section id="configurador" className="section section--config" aria-labelledby="config-title">
      <div className="container config">
        <header className="section-head">
          <span className="eyebrow-pill">Solución a tu medida</span>
          <h2 id="config-title" className="section-title">
            Arma exactamente lo que tu negocio necesita hoy.
          </h2>
          <p className="lead">Marca los módulos que quieres resolver y compara al instante Tienda Única en cuotas frente a Pago Único.</p>
        </header>

        <ol className="config-steps" aria-label="Progreso del configurador">
          {[
            { n: 1 as const, label: '1. Modalidad y módulos' },
            { n: 2 as const, label: '2. Tu negocio' },
            { n: 3 as const, label: '3. Envío directo' },
          ].map((s) => (
            <li key={s.n} className={step === s.n ? 'is-on' : step > s.n ? 'is-done' : ''}>
              <button type="button" onClick={() => setStep(s.n)} aria-current={step === s.n ? 'step' : undefined}>
                {s.label}
              </button>
            </li>
          ))}
        </ol>

        <form className="config__form" onSubmit={submit} noValidate>
          <Honeypot value={hp} onChange={setHp} />

          <div className="config-mode-bar" role="group" aria-label="Modalidad preferida">
            <button
              type="button"
              className={`seg__btn${effectiveMode === 'bazar' ? ' is-on' : ''}`}
              aria-pressed={effectiveMode === 'bazar'}
              onClick={() => setMode('bazar')}
            >
              Forma 1 · Bazar (7 días gratis)
            </button>
            <button
              type="button"
              className={`seg__btn${effectiveMode === 'unica_bazar' ? ' is-on' : ''}`}
              aria-pressed={effectiveMode === 'unica_bazar'}
              onClick={() => setMode('unica_bazar')}
            >
              Forma 2 · Tienda Única + Bazar (~3× menos inicial)
            </button>
            <button
              type="button"
              className={`seg__btn${effectiveMode === 'pago_unico' ? ' is-on' : ''}`}
              aria-pressed={effectiveMode === 'pago_unico'}
              onClick={() => setMode('pago_unico')}
            >
              Forma 3 · Pago Único (sin cuotas)
            </button>
          </div>

          <fieldset className={`config__modules${step === 2 ? ' is-compact' : ''}`}>
            <legend className="visually-hidden">Módulos de tu solución</legend>
            {SOLUTION_MODULES.map((m) => {
              const on = pickedIds.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`module${on ? ' module--on' : ''}`}
                  aria-pressed={on}
                  onClick={() => {
                    toggle(m.id);
                    if (step === 1) setStep(2);
                  }}
                >
                  <span className="module__icon">
                    <Icon name={m.icon} size={22} />
                  </span>
                  <span className="module__copy">
                    <strong>{m.label}</strong>
                    <small>{m.shortDesc}</small>
                  </span>
                  {on && <Icon name="check" size={16} />}
                </button>
              );
            })}
          </fieldset>

          <div className="config-estimate" data-copiable="true">
            <div>
              <span className="config-estimate__label">Referencia estimada según tu selección</span>
              {effectiveMode === 'bazar' ? (
                <strong className="config-estimate__val">7 días gratis → 2.500 CUP / mes</strong>
              ) : effectiveMode === 'unica_bazar' ? (
                <strong className="config-estimate__val">
                  Inicial aprox. {formatCup(estimate.unicaInicial)} + cuota (incluye presencia en Bazar)
                </strong>
              ) : (
                <strong className="config-estimate__val">
                  Pago único aprox. {formatCup(estimate.pagoUnico)} (tienda y datos 100 % tuyos, sin cuotas)
                </strong>
              )}
            </div>
            <span className="config-estimate__note">
              {effectiveMode === 'pago_unico'
                ? 'Sin entrega de código fuente · 50 % al iniciar / 50 % al entregar.'
                : 'Descuentos reales pagando cada 3, 6 o 12 meses.'}
            </span>
          </div>

          <div className="config__fields">
            <label className="field">
              <span>Tu número de WhatsApp</span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+53 ..."
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setSentOk(false);
                }}
                maxLength={25}
              />
            </label>
            <label className="field field--wide">
              <span>Cuéntanos qué vende tu negocio</span>
              <textarea
                rows={3}
                placeholder="Ej. Tengo tienda de ropa en Santa Clara, vendo en CUP/USD y quiero catálogo + gestores..."
                value={idea}
                onChange={(e) => {
                  setIdea(e.target.value);
                  setSentOk(false);
                }}
                maxLength={1000}
              />
            </label>
          </div>

          {pickedLabels.length > 0 && (
            <p className="config__summary" aria-live="polite">
              <Icon name="checkCircle" size={15} /> {pickedLabels.length} {pickedLabels.length === 1 ? 'capacidad elegida' : 'capacidades elegidas'}: {pickedLabels.join(' · ')}
            </p>
          )}

          {error && (
            <p className="config__error" role="alert">
              {error}
            </p>
          )}

          {sentOk && (
            <p className="portal-note portal-note--ok" role="status">
              Solicitud registrada. Ya abrimos WhatsApp con tu solución configurada.
            </p>
          )}

          <button type="submit" className="btn btn--whatsapp btn--lg config__submit" disabled={busy}>
            <Icon name="send" size={18} />
            {busy ? 'Enviando...' : 'Enviar mi solución por WhatsApp'}
          </button>
        </form>
      </div>
    </section>
  );
}
