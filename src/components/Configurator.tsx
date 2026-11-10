import { useRef, useState, type FormEvent } from 'react';
import { Icon } from './Icon';
import { MODULES, configuratorLink } from '../data/repo';
import { submitLead, validateLead } from '../lib/leads';
import { RATE_MAX_SENDS, RATE_WINDOW_MS, checkRate, formatWait, registerAttempt } from '../lib/guard';
import { Honeypot } from './Honeypot';

// Configurador de apps a medida: el cliente elige módulos, escribe su idea y se abre WhatsApp con la solicitud lista.
export function Configurator() {
  const [picked, setPicked] = useState<string[]>([]);
  const [phone, setPhone] = useState('');
  const [idea, setIdea] = useState('');
  const [error, setError] = useState<string | null>(null);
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
  };

  return (
    <section id="configurador" className="section section--config" aria-labelledby="config-title">
      <div className="container config">
        <header className="section-head">
          <span className="eyebrow-pill">
            <Icon name="wrench" size={14} /> Contratos directos
          </span>
          <h2 id="config-title" className="section-title">
            Una aplicación grande, hecha a tu medida.
          </h2>
          <p className="lead">Elige los módulos que necesitas y envíanos la solicitud por WhatsApp.</p>
        </header>

        <form className="config__form" onSubmit={submit} noValidate>
          <Honeypot value={hp} onChange={setHp} />
          <fieldset className="config__modules">
            <legend className="visually-hidden">Módulos</legend>
            {MODULES.map((m) => {
              const on = picked.includes(m.label);
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`module${on ? ' module--on' : ''}`}
                  aria-pressed={on}
                  onClick={() => toggle(m.label)}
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
              <input type="tel" inputMode="tel" autoComplete="tel" placeholder="+53 ..." value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={25} />
            </label>
            <label className="field field--wide">
              <span>Cuéntanos tu idea</span>
              <textarea rows={3} placeholder="Qué vendes, qué quieres automatizar..." value={idea} onChange={(e) => setIdea(e.target.value)} maxLength={1000} />
            </label>
          </div>

          {error && (
            <p className="config__error" role="alert">
              {error}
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
