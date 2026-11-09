import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AccordionItem } from './components/Accordion';
import { ContactForm } from './components/ContactForm';
import { Icon } from './components/Icon';
import { ProjectShowcase } from './components/ProjectShowcase';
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

// Ratón con movimiento y sin "reducir movimiento": activa vídeo, paralaje e inclinación.
// Banner: inclinación 3D, halo que sigue al cursor (solo con ratón).
// Tarjetas de proyecto: inclinación 3D al pasar el ratón.

// ---------- Inicio ----------
export { LandingPage as HomePage } from './LandingPage';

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
              <Link className="text-link" to="/contacto">Consultar este servicio <Icon name="arrow" size={14} /></Link>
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
              <nav className="plan-jump" aria-label="Ir a una sección de planes">
          {PLANS.map((plan) => <a key={plan.id} href={`#plan-${plan.id}`}>{plan.name}</a>)}
          <a href="#costos">Costos adicionales</a>
        </nav>
      </Hero>
      <section className="section">
        <div className="container stack">
          {PLANS.map((plan) => <PlanDetail key={plan.id} plan={plan} />)}
        </div>
      </section>
      <section className="section section--alt">
        <div className="container">
          <h2 id="costos" className="section-title">Costos adicionales</h2>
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
                  <a href={BRAND.siteUrl} target="_blank" rel="noopener noreferrer">{BRAND.siteUrl.replace('https://', '')}</a>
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
export function PortfolioPage() {
  return (
    <>
      <Hero eyebrow="Portafolio" title="Proyectos" highlight="publicados" />
      <section className="section">
        <div className="container">
          <ProjectShowcase projects={PORTFOLIO} />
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
