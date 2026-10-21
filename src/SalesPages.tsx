import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AccordionItem } from './components/Accordion';
import { Icon } from './components/Icon';
import {
  BRAND, CANCELLATION, CHANGE_TYPES, CLIENT_MATERIAL, INCLUDED_ALWAYS, NEVER_INCLUDED, PORTFOLIO, SERVICES, whatsappLink,
} from './content';
import {
  FORM_STEPS, STUDIO_EMAIL, buildFormText, mailtoLink, missingRequired, whatsappFormLink,
  type FormAnswers, type FormField,
} from './formText';
import { Hero } from './Pages';

// ---------- Formulario inicial interactivo (documento 06) ----------

export function FormPage() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<FormAnswers>({});
  const [result, setResult] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const [copied, setCopied] = useState<'ok' | 'error' | null>(null);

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
    if (faltan.length === 0) setResult(true);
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
          <p className="lead">Este texto recoge tus respuestas. Por correo es la vía normal; puede que tarde un poco más en contestar. Por WhatsApp respondo el mismo día o al siguiente.</p>
        </Hero>
        <section className="section">
          <div className="container narrow">
            <label className="field">
              <span>Texto del formulario</span>
              <textarea className="form-result" readOnly rows={18} value={text} aria-describedby="form-result-help" />
            </label>
            <p id="form-result-help" className="muted small">Si el correo no muestra todo el texto, usa «Copiar texto» y pégalo en el mensaje.</p>
            <div className="btn-row">
              <a className="btn btn--primary" href={mailtoLink(answers)}>Enviar por correo a {STUDIO_EMAIL}</a>
              <a className="btn btn--whatsapp" href={whatsappFormLink(answers)} target="_blank" rel="noopener noreferrer">Enviar por WhatsApp</a>
              <button type="button" className="btn btn--ghost" onClick={copy}>Copiar texto</button>
              <button type="button" className="btn btn--ghost" onClick={() => setResult(false)}>Volver a editar</button>
            </div>
            <p role="status" className="muted small mt">
              {copied === 'ok' && 'Texto copiado.'}
              {copied === 'error' && 'No se pudo copiar automáticamente. Selecciona el texto y cópialo.'}
            </p>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <Hero eyebrow="Formulario inicial" title="Cuéntame tu negocio" highlight="paso a paso">
        <p className="lead">Es el primer paso del proyecto. No hace falta responderlo todo ni con perfección: lo que no sepas lo dejas en blanco y lo conversamos. No es un contrato ni un compromiso de compra.</p>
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
            {current.fields.map((f) => (
              <FieldInput key={f.key} field={f} value={answers[f.key]} onText={(v) => setValue(f.key, v)} onToggle={(o, c) => toggle(f.key, o, c)} />
            ))}
          </fieldset>

          {missing.length > 0 && (
            <div className="notice notice--warn mt" role="alert">
              <p>Falta completar: {missing.join('; ')}.</p>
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

const FUNCTION_OPTIONS = FORM_STEPS.find((s) => s.id === 'funciones')?.fields.find((f) => f.key === 'funciones')?.options ?? [];

function selectionText(picked: string[]): string {
  return `Hola, quiero cotizar un proyecto con Studio Lexair. Funciones que necesito:\n- ${picked.join('\n- ')}`;
}

function mailtoSelection(picked: string[]): string {
  const subject = 'Cotización de proyecto - selección de funciones';
  return `mailto:${STUDIO_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(selectionText(picked))}`;
}

// ---------- Resumen comercial (documento 07, sin planes) y alcance ----------

const DOWNLOADS = [
  { id: 'comparacion', title: 'Comparación de planes', desc: 'Las dos opciones línea por línea, con sus límites y condiciones.' },
  { id: 'fases', title: 'Fases del proyecto', desc: 'Qué pasa en cada fase, qué recibes y cuándo se aprueba.' },
  { id: 'alcance-condiciones', title: 'Alcance y condiciones', desc: 'Qué se incluye, qué no, cambios, pagos, garantía y cancelación.' },
] as const;

const HOW_WE_START = [
  { title: 'Me escribes por WhatsApp', text: 'Me cuentas qué hace tu negocio y qué te gustaría resolver. Sin tecnicismos y sin compromiso.' },
  { title: 'Llenamos el formulario inicial', text: 'Es el formulario de esta misma página. Sirve para entender tu negocio y proponerte algo real, no genérico.' },
  { title: 'Te propongo un alcance', text: 'Con el mapa de pantallas y el precio confirmado por escrito. Si te conviene una opción más sencilla, te lo digo.' },
  { title: 'Firmamos y desarrollo por fases', text: 'Con avances que puedes abrir y probar. Ninguna fase avanza sin que tú la apruebes.' },
  { title: 'Revisas, ajustamos y entrego', text: 'Pruebas, capacitación, publicación y traspaso de todas las claves a tu nombre.' },
];

const STATS = [
  { value: '4', label: 'Plataformas' },
  { value: '8', label: 'Servicios' },
  { value: '12', label: 'Tecnologías' },
  { value: '4', label: 'Fases con tu visto bueno' },
];

export function ResumenPage() {
  const [howStep, setHowStep] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [doc, setDoc] = useState<(typeof DOWNLOADS)[number]['id']>('comparacion');
  const [theme, setTheme] = useState<'oscuro' | 'claro'>('oscuro');
  const docInfo = DOWNLOADS.find((d) => d.id === doc) ?? DOWNLOADS[0];
  const pdfPath = `/docs/${doc}-${theme}.pdf`;

  return (
    <>
      <Hero eyebrow="Resumen comercial" title="Tu proyecto," highlight="mi código">
        <p className="lead">Quién soy, qué construyo y cómo trabajo. Una hoja de ruta rápida antes de entrar en detalles.</p>
      </Hero>

      <section className="section">
        <div className="container">
          <h2 className="section-title">Quién está detrás</h2>
          <p className="muted center narrow-center">Yolexis, desarrollador Full Stack. Trabajo bajo la marca Studio Lexair y desarrollo aplicaciones, páginas web y sistemas completos, ocupándome tanto de lo que el usuario ve como de lo que ocurre por detrás: el servidor, la base de datos y la publicación.</p>
          <ul className="grid grid-4 mt" aria-label="Cifras de Studio Lexair">
            {STATS.map((s) => (
              <li key={s.label} className="card stat-card">
                <strong className="stat-value">{s.value}</strong>
                <span className="muted">{s.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section section--alt">
        <div className="container">
          <h2 className="section-title">Qué desarrollo</h2>
          <div className="grid grid-4">
            {SERVICES.map((s) => (
              <article key={s.id} className="card card--service">
                <div className="card__icon"><Icon name={s.icon} /></div>
                <h3 className="h3">{s.title}</h3>
                <p>{s.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container narrow-center">
          <h2 className="section-title">Cómo empezamos</h2>
          <p className="muted center">Toca cada paso para ver qué pasa.</p>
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
          <h2 className="section-title">Alcance y condiciones</h2>
          <p className="muted center narrow-center">Lenguaje claro: qué se incluye, qué no, cómo se piden cambios y qué pasa si el proyecto se cancela.</p>
          <div className="mt">
            <AccordionItem question="Qué está siempre incluido" answer={INCLUDED_ALWAYS.join(' ')} defaultOpen />
            <AccordionItem question="Qué nunca está incluido sin cotización aparte" answer={NEVER_INCLUDED.join(' ')} />
            <AccordionItem question="Cambios durante el proyecto" answer={CHANGE_TYPES.map((c) => `${c.type}: ${c.cost}. ${c.examples}`).join(' ')} />
            <AccordionItem question="Material que debes entregar" answer={CLIENT_MATERIAL.join(' ')} />
            <AccordionItem question="De quién es cada cosa" answer="Hasta el pago final, el código es propiedad de Studio Lexair. Al pago final, el sistema completo, el código fuente, la base de datos, las imágenes y todas las cuentas y contraseñas pasan a tu nombre." />
            <AccordionItem question="Pagos y garantía" answer="Los pagos son 40 % al confirmar, 40 % al aprobar la revisión y 20 % en la entrega. Durante el período de soporte fijado en tu acuerdo se corrigen sin costo los errores del sistema." />
            <AccordionItem question="Cancelación" answer={CANCELLATION.map((c) => `${c.who}: ${c.result}`).join(' ')} />
          </div>
          <p className="muted small mt">Las condiciones completas están en <Link to="/condiciones">Condiciones</Link>.</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2 className="section-title">Documentos para descargar</h2>
          <p className="muted center narrow-center">Cada documento sale en versión oscura y clara. Elige uno para verlo aquí mismo.</p>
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

      <section className="section section--alt">
        <div className="container">
          <h2 className="section-title">Proyectos que ya construí</h2>
          <div className="grid grid-3">
            {PORTFOLIO.map((p) => (
              <figure key={p.id} className="card project-figure">
                <img src={p.image} alt={p.imageAlt} loading="lazy" width={1280} height={800} />
                <figcaption>
                  <strong>{p.title}</strong>
                  <span className="muted small">{p.category}</span>
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="muted small center mt">Ver todos en <Link to="/portafolio">Portafolio</Link>.</p>
        </div>
      </section>

      <section className="section section--alt">
        <div className="container narrow-center">
          <h2 className="section-title">Arma tu proyecto</h2>
          <p className="muted center">Marca lo que quieres que haga el sistema. No muestro cifras: el precio depende de las características y se confirma por escrito. Tu selección se envía tal cual.</p>
          <div className="choice-list mt" role="group" aria-label="Funciones del proyecto">
            {FUNCTION_OPTIONS.map((o) => (
              <label key={o} className="choice">
                <input
                  type="checkbox"
                  checked={picked.includes(o)}
                  onChange={(e) => setPicked((prev) => (e.target.checked ? [...prev, o] : prev.filter((x) => x !== o)))}
                />
                <span>{o}</span>
              </label>
            ))}
          </div>
          <div className="card mt" aria-live="polite">
            <h3 className="h3">Tu selección ({picked.length})</h3>
            {picked.length === 0 ? (
              <p className="muted">Todavía no has marcado nada.</p>
            ) : (
              <ul className="check-list">
                {picked.map((o) => <li key={o}>{o}</li>)}
              </ul>
            )}
            <div className="btn-row">
              <a
                className={`btn btn--whatsapp ${picked.length === 0 ? 'is-disabled' : ''}`}
                aria-disabled={picked.length === 0}
                href={whatsappLink(selectionText(picked))}
                target="_blank"
                rel="noopener noreferrer"
              >
                Pedir precio por WhatsApp
              </a>
              <a className="btn btn--ghost" aria-disabled={picked.length === 0} href={mailtoSelection(picked)}>Pedir precio por correo</a>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container center">
          <h2 className="section-title">¿Empezamos?</h2>
          <p className="muted narrow-center">Llena el formulario inicial y envíalo por correo o WhatsApp. Respondo para entender tu negocio y proponerte algo real.</p>
          <div className="btn-row btn-row--center">
            <Link className="btn btn--primary" to="/formulario">Llenar el formulario</Link>
            <a className="btn btn--whatsapp" href={whatsappLink('Hola, quiero información sobre un proyecto con Studio Lexair.')} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>
          </div>
        </div>
      </section>
    </>
  );
}
