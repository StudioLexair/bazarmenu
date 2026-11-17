import { useRef, useState, type FormEvent } from 'react';
import { Icon } from './Icon';
import { MODULES, configuratorLink } from '../data/repo';
import { submitLead, validateLead } from '../lib/leads';
import { RATE_MAX_SENDS, RATE_WINDOW_MS, checkRate, formatWait, registerAttempt } from '../lib/guard';
import { Honeypot } from './Honeypot';

// Configurador de apps a medida en 3 pasos guiados (con vista accesible de módulos, contacto y confirmación).
export function Configurator() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [picked, setPicked] = useState<string[]>([]);
  const [phone, setPhone] = useState('');
  const [idea, setIdea] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sentOk, setSentOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hp, setHp] = useState('');
  const startedAt = useRef(Date.now());

  const toggle = (label: string) =>
    setPicked((cur) => (cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label]));

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const problem = validateLead({ source: 'configurador', phone, message: idea });
    if (problem) {
      setError(problem);
      return;
    }
    if (picked.length === 0 && !idea.trim()) {
      setError('Elige al menos un módulo o cuéntanos tu idea.');
      return;
    }
    const limit = checkRate('configurador', RATE_MAX_SENDS, RATE_WINDOW_MS);
    if (!limit.allowed) {
      setError(`Ya enviaste varias solicitudes hace poco. Vuelve a intentarlo en ${formatWait(limit.retryInMs)}.`);
      return;
    }
    registerAttempt('configurador', RATE_WINDOW_MS);
    setError(null);
    // Se abre WhatsApp de inmediato (dentro del gesto del usuario, para que el navegador no lo bloquee).
    // El guardado en la base va después y no impide la solicitud si falla.
    window.open(configuratorLink(picked, phone.trim(), idea.trim()), '_blank', 'noopener,noreferrer');
    setBusy(true);
    await submitLead({ source: 'configurador', phone, modules: picked, message: idea, hp, startedAt: startedAt.current });
    setBusy(false);
    setSentOk(true);
    setStep(3);
  };

  return (
    <section id="configurador" className="section section--config" aria-labelledby="config-title">
      <div className="container config">
        <header className="section-head">
          <span className="eyebrow-pill">A medida</span>
          <h2 id="config-title" className="section-title">
            Una aplicación grande, hecha a tu medida.
          </h2>
          <p className="lead">Elige módulos y envíanos tu idea por WhatsApp en 3 pasos.</p>
        </header>

        <ol className="config-steps" aria-label="Progreso del configurador">
          {[
            { n: 1 as const, label: '1. Módulos' },
            { n: 2 as const, label: '2. Contacto e idea' },
            { n: 3 as const, label: '3. Confirmación' },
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
          <fieldset className={`config__modules${step === 2 ? ' is-compact' : ''}`}>
            <legend className="visually-hidden">Módulos</legend>
            {MODULES.map((m) => {
              const on = picked.includes(m.label);
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`module${on ? ' module--on' : ''}`}
                  aria-pressed={on}
                  onClick={() => {
                    toggle(m.label);
                    if (step === 1) setStep(2);
                  }}
                >
                  <span className="module__icon">
                    <Icon name={m.icon} size={22} />
                  </span>
                  <span>{m.label}</span>
                  {on && <Icon name="check" size={16} />}
                </button>
              );
            })}
          </fieldset>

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
              <span>Cuéntanos tu idea</span>
              <textarea
                rows={3}
                placeholder="Qué vendes, qué quieres automatizar..."
                value={idea}
                onChange={(e) => {
                  setIdea(e.target.value);
                  setSentOk(false);
                }}
                maxLength={1000}
              />
            </label>
          </div>

          {picked.length > 0 && (
            <p className="config__summary" aria-live="polite">
              <Icon name="checkCircle" size={15} /> {picked.length} {picked.length === 1 ? 'módulo seleccionado' : 'módulos seleccionados'}: {picked.join(' · ')}
            </p>
          )}

          {error && (
            <p className="config__error" role="alert">
              {error}
            </p>
          )}

          {sentOk && (
            <p className="portal-note portal-note--ok" role="status">
              Solicitud registrada. Ya abrimos WhatsApp con tus módulos e idea.
            </p>
          )}

          <button type="submit" className="btn btn--whatsapp btn--lg config__submit" disabled={busy}>
            <Icon name="send" size={18} />
            {busy ? 'Enviando...' : 'Enviar solicitud por WhatsApp'}
          </button>
        </form>
      </div>
    </section>
  );
}
