import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { GlyphTile, type GlyphTone } from './components/Art';
import { Configurator } from './components/Configurator';
import { Honeypot } from './components/Honeypot';
import { Icon } from './components/Icon';
import { Repository } from './components/Repository';
import { BRAND, STAR_SERVICES, whatsappLink } from './content';
import {
  FORM_STEPS, STUDIO_EMAIL, buildFormText, mailtoLink, missingRequired, whatsappFormLink,
  type FormAnswers, type FormField,
} from './formText';
import { submitLead, validateLead, type SubmitResult } from './lib/leads';
import { RATE_MAX_SENDS, RATE_WINDOW_MS, checkRate, formatWait, registerAttempt } from './lib/guard';
import { Hero } from './Pages';

// ---------- Formulario inicial interactivo (documento 06) ----------

export function FormPage() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<FormAnswers>({});
  const [result, setResult] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const [copied, setCopied] = useState<'ok' | 'error' | null>(null);
  const [saved, setSaved] = useState<SubmitResult | 'pending'>('pending');
  const [hp, setHp] = useState('');
  const [limitWait, setLimitWait] = useState<string | null>(null);
  const startedAt = useRef(Date.now());

  const current = FORM_STEPS[step];
  const isLast = step === FORM_STEPS.length - 1;
  const text = useMemo(() => buildFormText(answers), [answers]);

  function setValue(key: string, value: string | string[]) {
    setAnswers((a) => ({ ...a, [key]: value }));
  }

  function toggle(key: string, option: string, checked: boolean) {
    const prev = Array.isArray(answers[key]) ? (answers[key] as string[]) : [];
    setValue(key, checked ? [...prev, option] : prev.filter((o) => o !== option));
  }

  function next() {
    if (!isLast) {
      setStep(step + 1);
      return;
    }
    const faltan = missingRequired(answers);
    setMissing(faltan);
    if (faltan.length === 0) {
      const limit = checkRate('formulario', RATE_MAX_SENDS, RATE_WINDOW_MS);
      if (!limit.allowed) {
        setLimitWait(formatWait(limit.retryInMs));
        return;
      }
      setLimitWait(null);
      registerAttempt('formulario', RATE_WINDOW_MS);
      setResult(true);
      // Guarda el prospecto una sola vez; si no hay red, la cola lo envía después.
      const text_ = buildFormText(answers).slice(0, 4000);
      const phoneText = typeof answers.whatsapp === 'string' ? answers.whatsapp.trim() : '';
      const phoneOk = !validateLead({ source: 'formulario', phone: phoneText });
      void submitLead({
        source: 'formulario',
        name: typeof answers.contacto === 'string' ? answers.contacto : undefined,
        business: typeof answers.negocio === 'string' ? answers.negocio : undefined,
        phone: phoneOk ? phoneText : undefined,
        message: text_,
        hp,
        startedAt: startedAt.current,
      }).then(setSaved);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('ok');
    } catch {
      setCopied('error');
    }
  }

  if (result) {
    return (
      <>
        <Hero eyebrow="Formulario inicial" title="Listo," highlight="elige cómo enviarlo">
          <p className="lead">
            {saved === 'queued'
              ? 'Sin conexión ahora: guardamos tu formulario y se enviará solo al volver la red.'
              : 'Tu formulario quedó registrado. Ahora puedes enviarlo también por WhatsApp.'}
          </p>
        </Hero>
        <section className="section">
          <div className="container narrow">
            <div className="btn-row form-send">
              <a className="btn btn--whatsapp btn--lg" href={whatsappFormLink(answers)} target="_blank" rel="noopener noreferrer">
                <Icon name="whatsapp" size={18} /> Enviar por WhatsApp
              </a>
              <a className="btn btn--ghost" href={mailtoLink(answers)}>Enviar por correo a {STUDIO_EMAIL}</a>
            </div>
            <details className="acc mt">
              <summary>
                <GlyphTile name="doc" tone="cyan" size={20} />
                <span>Ver el texto del formulario</span>
                <Icon name="chevron" size={18} />
              </summary>
              <div className="acc__body">
                <label className="field">
                  <span>Texto del formulario</span>
                  <textarea className="form-result" readOnly rows={14} value={text} aria-describedby="form-result-help" />
                </label>
                <p id="form-result-help" className="muted small">Si el correo no muestra todo el texto, usa «Copiar texto» y pégalo en el mensaje.</p>
                <div className="btn-row">
                  <button type="button" className="btn btn--ghost btn--small" onClick={copy}>Copiar texto</button>
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => setResult(false)}>Volver a editar</button>
                </div>
                <p role="status" className="muted small mt">
                  {copied === 'ok' && 'Texto copiado.'}
                  {copied === 'error' && 'No se pudo copiar automáticamente. Selecciona el texto y cópialo.'}
                </p>
              </div>
            </details>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <Hero eyebrow="Formulario inicial" title="Cuéntame tu negocio" highlight="paso a paso">
        <p className="lead">Lo que no sepas lo dejas en blanco y lo conversamos. No es un contrato ni un compromiso de compra.</p>
      </Hero>
      <section className="section">
        <div className="container narrow">
          <div className="form-progress-wrap">
            <p className="muted small" aria-live="polite">Paso {step + 1} de {FORM_STEPS.length}: {current.title}</p>
            <div
              className="form-progress"
              role="progressbar"
              aria-label="Avance del formulario"
              aria-valuemin={1}
              aria-valuemax={FORM_STEPS.length}
              aria-valuenow={step + 1}
            >
              <span style={{ width: `${((step + 1) / FORM_STEPS.length) * 100}%` }} />
            </div>
            <ol className="form-steps" aria-label="Bloques del formulario">
              {FORM_STEPS.map((s, i) => (
                <li key={s.id}>
                  <button
                    type="button"
                    className={`form-step-btn ${i === step ? 'is-current' : ''}`}
                    aria-current={i === step ? 'step' : undefined}
                    onClick={() => setStep(i)}
                  >
                    {i + 1}
                  </button>
                </li>
              ))}
            </ol>
          </div>

          <fieldset className="form-block card">
            <legend className="h3">{current.title}</legend>
            <p className="muted">{current.intro}</p>
            <Honeypot value={hp} onChange={setHp} />
            {current.fields.map((f) => (
              <FieldInput key={f.key} field={f} value={answers[f.key]} onText={(v) => setValue(f.key, v)} onToggle={(o, c) => toggle(f.key, o, c)} />
            ))}
          </fieldset>

          {missing.length > 0 && (
            <div className="notice notice--warn mt" role="alert">
              <p>Falta completar: {missing.join('; ')}.</p>
            </div>
          )}

          {limitWait && (
            <div className="notice notice--error mt" role="alert">
              <p>Ya generaste varios formularios hace poco. Vuelve a intentarlo en {limitWait}.</p>
            </div>
          )}

          <div className="btn-row form-nav">
            <button type="button" className="btn btn--ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Anterior</button>
            <button type="button" className="btn btn--primary" onClick={next}>
              {isLast ? 'Generar mi formulario' : 'Siguiente'}
            </button>
          </div>
          <p className="muted small mt">
            ¿Prefieres hablarlo? Escribe a <a href={whatsappLink('Hola, quiero llenar el formulario inicial de Studio Lexair.')} target="_blank" rel="noopener noreferrer">WhatsApp {BRAND.whatsappDisplay}</a>.
          </p>
        </div>
      </section>
    </>
  );
}

function FieldInput({
  field, value, onText, onToggle,
}: {
  field: FormField;
  value: string | string[] | undefined;
  onText: (v: string) => void;
  onToggle: (option: string, checked: boolean) => void;
}) {
  const label = `${field.label}${field.required ? ' *' : ''}`;
  const hint = field.hint ? <small className="muted">{field.hint}</small> : null;

  if (field.type === 'radio' && field.options) {
    return (
      <fieldset className="field-group">
        <legend>{label}</legend>
        {hint}
        <div className="choice-row">
          {field.options.map((o) => (
            <label key={o} className="choice">
              <input type="radio" name={field.key} value={o} checked={value === o} onChange={() => onText(o)} />
              <span>{o}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  if (field.type === 'checks' && field.options) {
    const selected = Array.isArray(value) ? value : [];
    return (
      <fieldset className="field-group">
        <legend>{label}</legend>
        {hint}
        <div className="choice-list">
          {field.options.map((o) => (
            <label key={o} className="choice">
              <input type="checkbox" checked={selected.includes(o)} onChange={(e) => onToggle(o, e.target.checked)} />
              <span>{o}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  const current = typeof value === 'string' ? value : '';
  return (
    <label className="field">
      <span>{label}</span>
      {hint}
      {field.type === 'textarea' ? (
        <textarea rows={3} value={current} onChange={(e) => onText(e.target.value)} />
      ) : (
        <input type={field.type === 'tel' ? 'tel' : 'text'} value={current} onChange={(e) => onText(e.target.value)} autoComplete="off" />
      )}
    </label>
  );
}


// ---------- Resumen comercial (una sola página, con datos en vivo) ----------

const DOWNLOADS = [
  { id: 'comparacion', title: 'Comparación de planes', desc: 'Los cuatro planes y los contratos a medida, línea por línea.' },
  { id: 'fases', title: 'Fases del proyecto', desc: 'Qué recibes en cada fase y cuándo apruebas.' },
  { id: 'alcance-condiciones', title: 'Alcance y condiciones', desc: 'Qué incluye, qué no, pagos, garantía, cancelación y propiedad.' },
] as const;

const HOW_WE_START = [
  { title: 'Me escribes por WhatsApp', text: 'Cuéntame qué hace tu negocio y qué quieres resolver. Sin tecnicismos y sin compromiso.' },
  { title: 'Llenamos el formulario inicial', text: 'Es el de esta misma página. Sirve para entender tu negocio y proponerte algo real, no genérico.' },
  { title: 'Te propongo un alcance', text: 'Con el mapa de pantallas y el precio confirmado por escrito. Si te conviene algo más sencillo, te lo digo.' },
  { title: 'Firmamos y desarrollo por fases', text: 'Con avances que puedes abrir y probar. Ninguna fase avanza sin tu aprobación.' },
  { title: 'Revisas, ajustamos y entrego', text: 'Pruebas, capacitación, publicación y traspaso de todas las claves a tu nombre.' },
];

const STATS = [
  { value: '6', label: 'Proyectos publicados' },
  { value: '4', label: 'Planes claros' },
  { value: '4', label: 'Fases con tu visto bueno' },
  { value: '100 %', label: 'Diseño propio' },
];

const TIES: { title: string; text: string; icon: string; tone: GlyphTone; to: string }[] = [
  { title: 'Pagos por fases', text: '50 % al confirmar y 50 % en la entrega. Con pago inicial + cuotas, el inicial se paga al confirmar y cada cuota se paga completa en su periodo.', icon: 'pin', tone: 'violet', to: '/condiciones' },
  { title: 'Propiedad al pago final', text: 'El sistema, el código y las claves pasan a tu nombre.', icon: 'lock', tone: 'cyan', to: '/condiciones' },
  { title: 'Cancelación clara', text: 'Lo que pasa en cada fase, por escrito y sin letra pequeña.', icon: 'cross', tone: 'blue', to: '/condiciones' },
];

export function ResumenPage() {
  const [howStep, setHowStep] = useState(0);
  const [doc, setDoc] = useState<(typeof DOWNLOADS)[number]['id']>('comparacion');
  const [theme, setTheme] = useState<'oscuro' | 'claro'>('oscuro');
  const docInfo = DOWNLOADS.find((d) => d.id === doc) ?? DOWNLOADS[0];
  const pdfPath = `/docs/${doc}-${theme}.pdf`;

  return (
    <>
      <Hero eyebrow="Resumen comercial" title="Tu proyecto," highlight="en una sola página">
        <p className="lead">Qué construimos, cómo trabajamos y cuánto cuesta empezar. Todo lo importante, sin vueltas.</p>
      </Hero>

      <section className="section">
        <div className="container">
          <ul className="grid grid-4 stat-row" aria-label="Cifras de Studio Lexair">
            {STATS.map((s) => (
              <li key={s.label} className="card stat-card">
                <strong className="stat-value">{s.value}</strong>
                <span className="muted">{s.label}</span>
              </li>
            ))}
          </ul>
          <p className="muted center narrow-center mt">Yolexis, desarrollador Full Stack. Creo páginas, aplicaciones y sistemas completos: lo que ve tu cliente, el servidor y la base de datos.</p>
        </div>
      </section>

      <section className="section section--alt">
        <div className="container">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Qué desarrollo</h2>
          </header>
          <ul className="resumen-services">
            {STAR_SERVICES.map((s) => (
              <li key={s.id} className="resumen-service">
                <GlyphTile name={s.glyph} tone={s.tone} size={24} />
                <span>{s.title}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Repository compact />
      <div className="center mt-s">
        <Link className="btn btn--ghost" to="/portafolio">Ver todo el portafolio</Link>
      </div>

      <section className="section">
        <div className="container narrow-center">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Cómo empezamos</h2>
            <p className="muted">Toca cada paso para ver qué pasa.</p>
          </header>
          <div className="how-tabs" role="tablist" aria-label="Pasos para empezar">
            {HOW_WE_START.map((s, i) => (
              <button
                key={s.title}
                type="button"
                role="tab"
                aria-selected={i === howStep}
                className={`how-tab ${i === howStep ? 'is-active' : ''}`}
                onClick={() => setHowStep(i)}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <div className="card how-panel" role="tabpanel">
            <h3 className="h3">{HOW_WE_START[howStep].title}</h3>
            <p>{HOW_WE_START[howStep].text}</p>
          </div>
        </div>
      </section>

      <section className="section section--alt">
        <div className="container">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Condiciones en claro</h2>
          </header>
          <ul className="ties-grid">
            {TIES.map((t) => (
              <li key={t.title}>
                <Link to={t.to} className="card tie-card">
                  <GlyphTile name={t.icon} tone={t.tone} size={24} />
                  <h3 className="h3">{t.title}</h3>
                  <p className="muted small">{t.text}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Documentos para descargar</h2>
            <p className="muted">Cada documento sale en versión oscura y clara.</p>
          </header>
          <div className="doc-tabs" role="tablist" aria-label="Documentos">
            {DOWNLOADS.map((d) => (
              <button
                key={d.id}
                type="button"
                role="tab"
                aria-selected={d.id === doc}
                className={`doc-tab ${d.id === doc ? 'is-active' : ''}`}
                onClick={() => setDoc(d.id)}
              >
                {d.title}
              </button>
            ))}
          </div>
          <div className="card doc-viewer">
            <div className="doc-viewer__head">
              <div>
                <h3 className="h3">{docInfo.title}</h3>
                <p className="muted">{docInfo.desc}</p>
              </div>
              <div className="btn-row doc-actions">
                <div className="theme-switch" role="group" aria-label="Versión del documento">
                  <button type="button" className={theme === 'oscuro' ? 'is-active' : ''} aria-pressed={theme === 'oscuro'} onClick={() => setTheme('oscuro')}>Oscura</button>
                  <button type="button" className={theme === 'claro' ? 'is-active' : ''} aria-pressed={theme === 'claro'} onClick={() => setTheme('claro')}>Clara</button>
                </div>
                <a className="btn btn--primary btn--small" href={pdfPath} download>Descargar PDF</a>
              </div>
            </div>
            <object key={pdfPath} data={pdfPath} type="application/pdf" className="pdf-preview" aria-label={`Vista previa: ${docInfo.title}, versión ${theme}`}>
              <p>Tu navegador no muestra la vista previa. <a href={pdfPath}>Abrir el PDF</a>.</p>
            </object>
          </div>
        </div>
      </section>

      <Configurator />
    </>
  );
}
