import { useEffect, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AccordionItem } from './components/Accordion';
import { ContactForm } from './components/ContactForm';
import { Icon } from './components/Icon';
import {
  BRAND, CANCELLATION, CHANGE_TYPES, CLIENT_MATERIAL, COMPARISON_CONDITIONS, COMPARISON_MANAGEMENT, COMPARISON_PUBLIC,
  COMMUNITY_LINKS, EXTRA_COSTS, FAQ_ITEMS, INCLUDED_ALWAYS, NEVER_INCLUDED, PLANS, PORTFOLIO, PROCESS_STEPS, SERVICES, UPGRADE_COST, whatsappLink,
} from './content';

export function Hero({ eyebrow, title, highlight, children }: { eyebrow?: string; title: string; highlight?: string; children?: ReactNode }) {
  return (
    <section className="page-hero">
      <div className="container">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>
          {title} {highlight && <span className="accent">{highlight}</span>}
        </h1>
        {children}
      </div>
    </section>
  );
}

const START_STEPS: [string, string][] = [
  ['Me escribes por WhatsApp', 'Cuéntame qué hace tu negocio y qué quieres resolver. Sin tecnicismos y sin compromiso.'],
  ['Llenamos el formulario inicial', 'Con tus respuestas preparo una propuesta real, no genérica.'],
  ['Te propongo un plan y un alcance', 'Con el mapa de pantallas y el precio según lo que necesites. Si te conviene el plan más barato, te lo digo.'],
  ['Firmamos y desarrollo por fases', 'Con avances que puedes abrir y probar. Ninguna fase avanza sin tu aprobación.'],
  ['Revisas, ajustamos y entrego', 'Pruebas, capacitación, publicación y traspaso de todas las claves a tu nombre.'],
];

function StartStepper() {
  const [active, setActive] = useState(0);
  const last = START_STEPS.length - 1;
  const [title, text] = START_STEPS[active];
  return (
    <div className="stepper">
      <div className="stepper__track" role="tablist" aria-label="Pasos para empezar">
        {START_STEPS.map(([name], i) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`step-tab-${i}`}
            aria-selected={i === active}
            aria-controls="step-panel"
            className={`stepper__dot ${i <= active ? 'is-done' : ''} ${i === active ? 'is-on' : ''}`}
            onClick={() => setActive(i)}
          >
            <span className="stepper__num">{String(i + 1).padStart(2, '0')}</span>
            <span className="stepper__name">{name}</span>
          </button>
        ))}
      </div>
      <div className="stepper__bar" aria-hidden="true"><span style={{ width: `${((active + 1) / START_STEPS.length) * 100}%` }} /></div>
      <div className="stepper__panel" id="step-panel" role="tabpanel" aria-labelledby={`step-tab-${active}`} aria-live="polite">
        <p className="eyebrow">Paso {active + 1} de {START_STEPS.length}</p>
        <h3>{title}</h3>
        <p>{text}</p>
        <div className="btn-row">
          <button type="button" className="btn btn--ghost" disabled={active === 0} onClick={() => setActive((a) => Math.max(0, a - 1))}>Anterior</button>
          {active < last
            ? <button type="button" className="btn btn--primary" onClick={() => setActive((a) => Math.min(last, a + 1))}>Siguiente</button>
            : <a className="btn btn--whatsapp" href={whatsappLink('Hola, quiero empezar un proyecto con Studio Lexair.')} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>}
        </div>
      </div>
    </div>
  );
}

function ServiceTabs() {
  const [active, setActive] = useState(0);
  const current = SERVICES[active];
  return (
    <div className="svc-tabs">
      <div className="svc-tabs__list" role="tablist" aria-label="Servicios">
        {SERVICES.map((s, i) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            id={`svc-tab-${s.id}`}
            aria-selected={i === active}
            aria-controls="svc-panel"
            className={`svc-tab ${i === active ? 'svc-tab--on' : ''}`}
            onClick={() => setActive(i)}
          >
            <Icon name={s.icon} size={18} /> {s.title}
          </button>
        ))}
      </div>
      <div className="svc-panel" id="svc-panel" role="tabpanel" aria-labelledby={`svc-tab-${current.id}`}>
        <h3 className="h3">{current.title}</h3>
        <p>{current.description}</p>
        <Link to="/contacto" className="text-link">Consultar este servicio →</Link>
      </div>
    </div>
  );
}

function Card({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <article className="card">
      <div className="card__icon"><Icon name={icon} /></div>
      <h3>{title}</h3>
      <p>{text}</p>
    </article>
  );
}

function CtaBanner() {
  return (
    <section className="cta-banner">
      <div className="container cta-inner">
        <div>
          <h2>¿Empezamos?</h2>
          <p>Escríbeme por WhatsApp. En la misma conversación definimos tu alcance y te envío el acuerdo por escrito.</p>
        </div>
        <div className="btn-row">
          <a className="btn btn--whatsapp" href={whatsappLink('Hola, quiero información sobre un proyecto con Studio Lexair.')} target="_blank" rel="noopener noreferrer">
            Escribir por WhatsApp
          </a>
          <Link to="/contacto" className="btn btn--ghost">Enviar mensaje</Link>
        </div>
      </div>
    </section>
  );
}

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Ratón con movimiento y sin "reducir movimiento": activa vídeo, paralaje e inclinación.
function useWideMotion(): boolean {
  const [ok, setOk] = useState(
    () => window.matchMedia('(min-width: 761px)').matches && !reducedMotion(),
  );
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 761px)');
    const rm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setOk(wide.matches && !rm.matches);
    wide.addEventListener('change', update);
    rm.addEventListener('change', update);
    return () => {
      wide.removeEventListener('change', update);
      rm.removeEventListener('change', update);
    };
  }, []);
  return ok;
}

// Banner: inclinación 3D, halo que sigue al cursor (solo con ratón).
function tiltBanner(e: ReactPointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse' || reducedMotion()) return;
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width;
  const y = (e.clientY - r.top) / r.height;
  el.style.setProperty('--rx', ((x - 0.5) * 6).toFixed(2));
  el.style.setProperty('--ry', ((0.5 - y) * 4).toFixed(2));
  el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
  el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
}
function enterBanner(e: ReactPointerEvent<HTMLElement>) {
  if (e.pointerType === 'mouse') e.currentTarget.style.setProperty('--glow-on', '1');
}
function resetBanner(e: ReactPointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  el.style.setProperty('--rx', '0');
  el.style.setProperty('--ry', '0');
  el.style.setProperty('--glow-on', '0');
}

// Tarjetas de proyecto: inclinación 3D al pasar el ratón.
function tiltCard(e: ReactPointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse' || reducedMotion()) return;
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5;
  const y = (e.clientY - r.top) / r.height - 0.5;
  el.style.setProperty('--rx', (x * 10).toFixed(2));
  el.style.setProperty('--ry', (-y * 8).toFixed(2));
}
function resetCard(e: ReactPointerEvent<HTMLElement>) {
  e.currentTarget.style.setProperty('--rx', '0');
  e.currentTarget.style.setProperty('--ry', '0');
}

// ---------- Inicio ----------
export function HomePage() {
  const wide = useWideMotion();

  // Paralaje: la imagen se mueve más despacio que el texto (máx. 77 px en los primeros 220 px de scroll).
  useEffect(() => {
    if (!wide) return;
    const el = document.querySelector<HTMLElement>('.hero--banner');
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      el.style.setProperty('--py', (Math.min(window.scrollY, 220) * 0.35).toFixed(1));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
      el.style.removeProperty('--py');
    };
  }, [wide]);

  return (
    <>
      <section className="hero hero--banner" aria-label="Presentación" onPointerEnter={enterBanner} onPointerMove={tiltBanner} onPointerLeave={resetBanner}>
        <div className="hero-banner__bg" role="img" aria-label="Laptop y teléfono mostrando interfaces de Studio Lexair">
          {wide && (
            <video className="hero-banner__video" autoPlay muted loop playsInline preload="auto" poster="/brand/hero-devices-1280.webp" aria-hidden="true">
              <source src="/brand/hero-devices-loop.webm" type="video/webm" />
              <source src="/brand/hero-devices-loop.mp4" type="video/mp4" />
            </video>
          )}
        </div>
        <div className="container hero-grid hero-grid--banner">
          <div>
            <p className="eyebrow">{BRAND.claim}</p>
            <h1>
              Tu presencia digital, <span className="accent">en serio.</span>
            </h1>
            <p className="lead">
              Sitios web, aplicaciones y sistemas a medida para tu negocio. Un alcance escrito antes de empezar, precio confirmado por escrito y soporte incluido.
            </p>
            <div className="btn-row">
              <Link to="/planes" className="btn btn--primary">Ver planes y precios</Link>
              <a className="btn btn--ghost" href={whatsappLink('Hola, quiero información sobre un proyecto con Studio Lexair.')} target="_blank" rel="noopener noreferrer">
                Escribir por WhatsApp
              </a>
            </div>
            <ul className="platform-list" aria-label="Plataformas">
              <li><Icon name="globe" /> Web</li>
              <li><Icon name="phone" /> Android</li>
              <li><Icon name="devices" /> iPhone (PWA)</li>
              <li><Icon name="monitor" /> Windows</li>
            </ul>
          </div>
          <div className="hero-visual" aria-hidden="true">

          </div>
        </div>
      </section>

            <section className="section section--alt">
        <div className="container">
          <h2 className="section-title">Qué desarrollamos</h2>
          <ServiceTabs />
          <div className="center mt"><Link to="/servicios" className="btn btn--ghost">Ver todos los servicios</Link></div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2 className="section-title">Cómo empezamos</h2>
          <StartStepper />
        </div>
      </section>

      <section className="section section--alt">
        <div className="container">
          <h2 className="section-title">Cuatro razones para confiar el trabajo</h2>
          <div className="grid grid-4">
            <Card icon="shield" title="Todo por escrito" text="Alcance, precio, fechas, pagos y soporte quedan en un acuerdo firmado antes de que pagues." />
            <Card icon="check" title="Precio según alcance" text="Depende de lo que necesites y se confirma por escrito. Cualquier trabajo adicional se cotiza y se aprueba antes de hacerse." />
            <Card icon="cloud" title="El sistema es tuyo" text="Al pago final recibes el código y todas las claves a tu nombre." />
            <Card icon="devices" title="Respondo" text="El mismo día o al siguiente, durante el proyecto y durante todo el período de soporte." />
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2 className="section-title">Proyectos de referencia</h2>
          <div className="grid grid-2">
            {PORTFOLIO.map((item) => <PortfolioCard key={item.id} item={item} />)}
          </div>
        </div>
      </section>

      <CtaBanner />
    </>
  );
}

// ---------- Servicios ----------
export function ServicesPage() {
  return (
    <>
      <Hero eyebrow="Servicios" title="Qué" highlight="desarrollamos">
        <p className="lead">Servicios del resumen comercial de Studio Lexair. El alcance exacto de cada proyecto se define por escrito en la Fase 1.</p>
      </Hero>
      <section className="section">
        <div className="container grid grid-3">
          {SERVICES.map((s) => (
            <article key={s.id} className="card card--service">
              <div className="card__icon"><Icon name={s.icon} /></div>
              <h2 className="h3">{s.title}</h2>
              <p>{s.description}</p>
              <Link className="text-link" to="/contacto">Consultar este servicio →</Link>
            </article>
          ))}
        </div>
      </section>
      <CtaBanner />
    </>
  );
}

// ---------- Planes ----------
function PlanDetail({ plan }: { plan: (typeof PLANS)[number] }) {
  const message = `Hola, me interesa el ${plan.name}. Quiero conocer el alcance y el precio.`;
  return (
    <article className={`plan-detail ${plan.id === 'premium' ? 'plan-detail--featured' : ''}`} aria-labelledby={`plan-${plan.id}`}>
      <div className="plan-detail__head">
        <h2 id={`plan-${plan.id}`} className="h2">{plan.name}</h2>
        <p className="muted">{plan.tagline}</p>
        <p className="price price--label">{plan.priceLabel}</p>
        <a className="btn btn--primary" href={whatsappLink(message)} target="_blank" rel="noopener noreferrer">Quiero este plan</a>
      </div>
      <div className="plan-detail__body">
        <h3 className="h3">Qué recibes</h3>
        <ul className="check-list">
          {plan.included.map((f) => <li key={f}><Icon name="check" size={16} /> {f}</li>)}
        </ul>
        <h3 className="h3 mt-s">No incluido en este plan</h3>
        <ul className="muted-list">
          {plan.notIncluded.map((f) => <li key={f}>{f}</li>)}
        </ul>
        <h3 className="h3 mt-s">Forma de pago</h3>
        <div className="table-wrap">
          <table className="compare compare--simple">
            <caption className="sr-only">Pagos del {plan.name}</caption>
            <thead><tr><th scope="col">Momento</th><th scope="col">Porcentaje del total acordado</th></tr></thead>
            <tbody>
              {plan.payments.map((p) => (
                <tr key={p.moment}><th scope="row">{p.moment}</th><td>{p.share}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </article>
  );
}

export function PlansPage() {
  return (
    <>
      <Hero eyebrow="Planes" title="Dos planes," highlight="y su alcance">
        <p className="lead">Cada plan incluye un conjunto de entregables. El precio depende mucho de las características que necesitas y se confirma por escrito antes de empezar. Los planes se renuevan mensual o anualmente, a tu elección: no es un pago único, porque el soporte y las actualizaciones continúan. Los pagos se hacen por fases y cada pago se acompaña de un recibo firmado.</p>
      </Hero>
      <section className="section">
        <div className="container stack">
          {PLANS.map((plan) => <PlanDetail key={plan.id} plan={plan} />)}
        </div>
      </section>
      <section className="section section--alt">
        <div className="container">
          <h2 className="section-title">Costos adicionales</h2>
          <p className="muted center narrow-center">Solo se cobran si los pides. Cualquier trabajo adicional se cotiza y se aprueba por escrito antes de hacerse.</p>
          <div className="table-wrap mt">
            <table className="compare compare--simple">
              <caption className="sr-only">Costos adicionales</caption>
              <thead><tr><th scope="col">Concepto</th><th scope="col">Costo</th></tr></thead>
              <tbody>
                {EXTRA_COSTS.map((c) => <tr key={c.item}><th scope="row">{c.item}</th><td>{c.cost}</td></tr>)}
              </tbody>
            </table>
          </div>
          <p className="muted small center mt">Alojamiento sin costo mensual en ambos planes. El dominio propio .com es opcional.</p>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}

// ---------- Comparación ----------
function CompareTable({ id, caption, rows, basicoLabel, premiumLabel }: { id: string; caption: string; rows: { feature: string; basico: string; premium: string }[]; basicoLabel: string; premiumLabel: string }) {
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-labelledby={`${id}-caption`}>
      <table className="compare">
        <caption id={`${id}-caption`}>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Función</th>
            <th scope="col">{basicoLabel}</th>
            <th scope="col">{premiumLabel}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.feature}>
              <th scope="row">{row.feature}</th>
              <td>{row.basico}</td>
              <td>{row.premium}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ComparisonPage() {
  return (
    <>
      <Hero eyebrow="Comparación" title="Decide en" highlight="cinco minutos">
        <p className="lead">Las dos opciones, línea por línea, con los límites reales de cada una.</p>
      </Hero>
      <section className="section">
        <div className="container stack">
          <div>
            <h2 className="h2">La base: lo que ven tus clientes</h2>
            <CompareTable id="pub" caption="Entregables de la parte pública" rows={COMPARISON_PUBLIC} basicoLabel="Básico" premiumLabel="Premium" />
          </div>
          <div>
            <h2 className="h2">La gestión: lo que usas tú</h2>
            <p className="muted">Todo lo de esta tabla existe solo en el Plan Premium, porque requiere base de datos propia y panel privado.</p>
            <CompareTable id="mgmt" caption="Funciones de gestión" rows={COMPARISON_MANAGEMENT} basicoLabel="Básico" premiumLabel="Premium" />
          </div>
          <div>
            <h2 className="h2">Condiciones de cada plan</h2>
            <CompareTable id="cond" caption="Condiciones" rows={COMPARISON_CONDITIONS} basicoLabel="Básico" premiumLabel="Premium" />
          </div>
          <div className="notice notice--info">
            <p>
              <strong>¿Y si empiezo con el Básico y luego quiero el Premium?</strong> {UPGRADE_COST.note}
            </p>
          </div>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}

// ---------- Proceso ----------
export function ProcessPage() {
  return (
    <>
      <Hero eyebrow="Proceso de trabajo" title="Cuatro fases," highlight="tú apruebas cada una">
        <p className="lead">Ninguna fase avanza sin tu aprobación. Recibes algo que puedes abrir y probar en cada etapa.</p>
      </Hero>
      <section className="section">
        <div className="container">
          <ol className="steps steps--large">
            {PROCESS_STEPS.map((step, i) => (
              <li key={step.title} className="step step--detailed">
                <span className="step__num">{i + 1}</span>
                <div>
                  <h2 className="h3">{step.title}</h2>
                  <p className="pill">{step.payment}</p>
                  <p><strong>Qué recibes:</strong> {step.what}</p>
                  <ul className="check-list">
                    {step.details.map((d) => <li key={d}><Icon name="check" size={16} /> {d}</li>)}
                  </ul>
                  <p className="muted small"><strong>Avanza cuando:</strong> {step.advancesWhen}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="notice notice--info mt">
            <p>
              <strong>¿Cuánto demora?</strong> La estimación de entrega se escribe en el acuerdo al terminar la Fase 1, cuando ya está definido qué hay que construir.
              Antes de eso, cualquier fecha sería inventada.
            </p>
          </div>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}

// ---------- Condiciones ----------
export function ConditionsPage() {
  return (
    <>
      <Hero eyebrow="Alcance y condiciones" title="Claridad" highlight="antes de empezar" />
      <section className="section">
        <div className="container narrow stack">
          <div>
            <h2 className="h2">Qué significa «alcance»</h2>
            <p>El alcance es la lista exacta de lo que se va a construir. Lo que está en el acuerdo firmado se construye. Lo que no está, no se construye hasta que se cotice y se apruebe por escrito.</p>
          </div>

          <div>
            <h2 className="h2">Siempre incluido, en cualquier plan</h2>
            <ul className="check-list">
              {INCLUDED_ALWAYS.map((i) => <li key={i}><Icon name="check" size={16} /> {i}</li>)}
            </ul>
          </div>

          <div>
            <h2 className="h2">Nunca incluido sin cotización aparte</h2>
            <ul className="muted-list">
              {NEVER_INCLUDED.map((i) => <li key={i}>{i}</li>)}
            </ul>
          </div>

          <div>
            <h2 className="h2">Cambios durante el proyecto</h2>
            <div className="table-wrap">
              <table className="compare compare--simple">
                <caption className="sr-only">Tipos de cambio</caption>
                <thead><tr><th scope="col">Tipo</th><th scope="col">Costo</th><th scope="col">Ejemplos</th></tr></thead>
                <tbody>
                  {CHANGE_TYPES.map((c) => (
                    <tr key={c.type}><th scope="row">{c.type}</th><td>{c.cost}</td><td>{c.examples}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted small mt-s">Las rondas de ajustes se abren cuando envías tu lista completa, no observación por observación.</p>
          </div>

          <div>
            <h2 className="h2">Garantía</h2>
            <p>Durante el período de soporte fijado en tu acuerdo se corrige sin costo cualquier error del sistema o diferencia respecto a lo acordado, sin discutir de quién fue la causa.</p>
            <p><strong>No cubre:</strong> cambios de contenido pedidos después del soporte, funciones nuevas, fallos causados por modificaciones externas, caídas de servicios de alojamiento externos o problemas del equipo, la red o el teléfono del cliente.</p>
          </div>

          <div>
            <h2 className="h2">Cancelación</h2>
            <div className="table-wrap">
              <table className="compare compare--simple">
                <caption className="sr-only">Condiciones de cancelación</caption>
                <thead><tr><th scope="col">Quién cancela</th><th scope="col">Resultado</th></tr></thead>
                <tbody>
                  {CANCELLATION.map((c) => <tr key={c.who}><th scope="row">{c.who}</th><td>{c.result}</td></tr>)}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h2 className="h2">Material que debes entregar</h2>
            <ul className="check-list">
              {CLIENT_MATERIAL.map((m) => <li key={m}><Icon name="check" size={16} /> {m}</li>)}
            </ul>
          </div>

          <div>
            <h2 className="h2">Propiedad</h2>
            <p><strong>Tuyo al pago final:</strong> el sistema completo, el código fuente, la base de datos, las imágenes y todas las cuentas y contraseñas pasan a tu nombre.</p>
            <p><strong>Mío hasta el pago final:</strong> el código es propiedad de Studio Lexair. Es la única garantía de cobro en este tipo de acuerdo.</p>
            <p><strong>Confidencialidad:</strong> no se comparten con nadie tus precios, tus clientes ni la información interna de tu negocio.</p>
          </div>

          <div className="notice notice--info">
            <p>
              Esta información resume las condiciones de los documentos comerciales de Studio Lexair. No constituye una garantía legal distinta de la que figure en el acuerdo firmado con cada cliente.
            </p>
          </div>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}

// ---------- FAQ ----------
export function FaqPage() {
  return (
    <>
      <Hero eyebrow="Preguntas frecuentes" title="Preguntas" highlight="frecuentes">
        <p className="lead">Si no encuentras tu respuesta, escríbeme por WhatsApp.</p>
      </Hero>
      <section className="section">
        <div className="container narrow">
          {FAQ_ITEMS.map((item, i) => (
            <AccordionItem key={item.q} question={item.q} answer={item.a} defaultOpen={i === 0} />
          ))}
          <div className="notice notice--info mt">
            <p>¿Tienes otra pregunta? <a href={whatsappLink()} target="_blank" rel="noopener noreferrer">Escríbeme por WhatsApp</a>.</p>
          </div>
        </div>
      </section>
    </>
  );
}

// ---------- Contacto ----------
export function ContactPage() {
  return (
    <>
      <Hero eyebrow="Contacto" title="Hablemos de" highlight="tu proyecto" />
      <section className="section">
        <div className="container contact-grid">
          <div>
            <ul className="contact-list">
              <li>
                <Icon name="whatsapp" />
                <div>
                  <strong>WhatsApp</strong><br />
                  <a href={whatsappLink()} target="_blank" rel="noopener noreferrer">{BRAND.whatsappDisplay}</a><br />
                  <small className="muted">Respuesta el mismo día o al siguiente.</small>
                </div>
              </li>
              <li>
                <Icon name="globe" />
                <div>
                  <strong>Web</strong><br />
                  <a href={BRAND.siteUrl} target="_blank" rel="noopener noreferrer">studio-lexair.vercel.app</a>
                </div>
              </li>
              <li>
                <Icon name="whatsapp" />
                <div>
                  <strong>Canal de WhatsApp</strong><br />
                  <a href={COMMUNITY_LINKS.channel} target="_blank" rel="noopener noreferrer">Seguir el canal</a>
                </div>
              </li>
              <li>
                <Icon name="whatsapp" />
                <div>
                  <strong>Comunidad de WhatsApp</strong><br />
                  <a href={COMMUNITY_LINKS.community} target="_blank" rel="noopener noreferrer">Unirme a la comunidad</a>
                </div>
              </li>
            </ul>
            <div className="notice notice--info mt">
              <p>Para empezar, lo más útil es el formulario inicial del negocio. Puedes responderlo por WhatsApp; no hace falta completarlo todo de una vez.</p>
            </div>
          </div>
          <ContactForm />
        </div>
      </section>
    </>
  );
}

// ---------- Portafolio ----------
function PortfolioCard({ item }: { item: (typeof PORTFOLIO)[number] }) {
  return (
    <article className="card card--project" onPointerMove={tiltCard} onPointerLeave={resetCard}>
      <div className="project-shot">
        <img src={item.image} alt={item.imageAlt} width={1280} height={800} loading="lazy" />
      </div>
      <div className="project-body">
        <p className="badge">{item.category}</p>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
        <p className="muted small">{item.status}. {item.note}</p>
        <a className="btn btn--primary btn--small" href={item.url} target="_blank" rel="noopener noreferrer">
          Ver proyecto<span className="sr-only"> {item.title} (se abre en otra pestaña)</span>
        </a>
      </div>
    </article>
  );
}

export function PortfolioPage() {
  return (
    <>
      <Hero eyebrow="Portafolio" title="Proyectos" highlight="publicados" />
      <section className="section">
        <div className="container grid grid-2">
          {PORTFOLIO.map((item) => <PortfolioCard key={item.id} item={item} />)}
        </div>
        <p className="muted small center mt">Se muestran solo proyectos verificados. Cada enlace lleva al sitio real del proyecto.</p>
      </section>
      <CtaBanner />
    </>
  );
}

// ---------- Privacidad ----------
export function PrivacyPage() {
  return (
    <>
      <Hero eyebrow="Legal" title="Aviso de" highlight="privacidad" />
      <section className="section">
        <div className="container narrow prose">
          <p>Responsable del sitio: Studio Lexair ({BRAND.responsible}). Contacto: WhatsApp {BRAND.whatsappDisplay}.</p>
          <h2>Datos que se recogen</h2>
          <p>Solo los que escribes en el formulario de contacto (nombre, correo opcional, teléfono opcional y el mensaje). El formulario no guarda datos en ningún servidor: al enviarlo se abre WhatsApp con el texto preparado.</p>
          <h2>Finalidad</h2>
          <p>Responder a tu consulta comercial.</p>
          <h2>Almacenamiento local</h2>
          <p>La web puede guardar en tu navegador los recursos necesarios para funcionar sin conexión (service worker). No guarda datos personales.</p>
          <h2>Confidencialidad</h2>
          <p>Studio Lexair no comparte con nadie los precios, los clientes ni la información interna de los proyectos.</p>
          <h2>Tus derechos</h2>
          <p>Puedes pedir acceso, rectificación o supresión de tus datos escribiendo por WhatsApp.</p>
          <p className="muted small">Texto preliminar pendiente de revisión legal antes de su publicación definitiva.</p>
        </div>
      </section>
    </>
  );
}

// ---------- Estados ----------
export function NotFoundPage() {
  return (
    <section className="section state">
      <div className="container center">
        <p className="eyebrow">Error 404</p>
        <h1>Página no encontrada</h1>
        <p className="lead">La dirección que buscas no existe o se ha movido.</p>
        <div className="btn-row center"><Link to="/" className="btn btn--primary">Volver al inicio</Link></div>
      </div>
    </section>
  );
}

export function LoadingState() {
  return (
    <div className="state center" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <p>Cargando…</p>
    </div>
  );
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  return (
    <section className="section state center" role="alert">
      <h1>Algo no salió bien</h1>
      <p className="lead">Ha ocurrido un error inesperado. Puedes intentarlo de nuevo.</p>
      <div className="btn-row center">
        <button type="button" className="btn btn--primary" onClick={onRetry ?? (() => window.location.reload())}>Reintentar</button>
        <Link to="/" className="btn btn--ghost">Volver al inicio</Link>
      </div>
    </section>
  );
}
