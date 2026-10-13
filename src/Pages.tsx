import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AccordionItem } from './components/Accordion';
import { ContactForm } from './components/ContactForm';
import { Icon } from './components/Icon';
import {
  ADDITIONAL_SERVICES, BRAND, COMPARISON_ROWS, CONDITIONS, FAQ_ITEMS, PLANS, PORTFOLIO, PROCESS_STEPS, SERVICES, whatsappLink,
} from './content';

function Hero({ eyebrow, title, highlight, children }: { eyebrow?: string; title: string; highlight?: string; children?: ReactNode }) {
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

// ---------- Inicio ----------
export function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <p className="eyebrow">{BRAND.claim}</p>
            <h1>
              Ideas que se convierten en <span className="accent">soluciones digitales</span>
            </h1>
            <p className="lead">
              Desarrollo de páginas web, aplicaciones y sistemas a medida. Tu proyecto, nuestra tecnología.
            </p>
            <div className="btn-row">
              <Link to="/contacto" className="btn btn--primary">Comenzar proyecto</Link>
              <Link to="/servicios" className="btn btn--ghost">Ver servicios</Link>
            </div>
            <ul className="platform-list" aria-label="Plataformas">
              <li><Icon name="globe" /> Web</li>
              <li><Icon name="phone" /> Android</li>
              <li><Icon name="monitor" /> Windows</li>
              <li><Icon name="grid" /> Sistemas</li>
            </ul>
          </div>
          <div className="hero-visual" aria-hidden="true">
            <div className="glow-card">
              <img src="/icons/logo-icon-guia.png" alt="" width={96} height={84} />
              <p>Desarrollo digital a medida</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2 className="section-title">Ventajas de trabajar con nosotros</h2>
          <div className="grid grid-4">
            <Card icon="devices" title="Responsivo" text="Se adapta a escritorio, tableta y móvil." />
            <Card icon="layers" title="Instalable (PWA)" text="Puede instalarse desde el navegador en dispositivos compatibles." />
            <Card icon="bolt" title="Rendimiento" text="Código ligero y recursos optimizados." />
            <Card icon="shield" title="Buenas prácticas" text="Seguridad y validación de datos desde el diseño." />
          </div>
        </div>
      </section>

      <section className="section section--alt">
        <div className="container">
          <h2 className="section-title">Servicios principales</h2>
          <div className="grid grid-3">
            {SERVICES.slice(0, 3).map((s) => (
              <Card key={s.id} icon={s.icon} title={s.title} text={s.description} />
            ))}
          </div>
          <div className="center mt"><Link to="/servicios" className="btn btn--ghost">Ver todos los servicios</Link></div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2 className="section-title">Cómo trabajamos</h2>
          <ol className="steps">
            {PROCESS_STEPS.map((step, i) => (
              <li key={step.title} className="step">
                <span className="step__num">{String(i + 1).padStart(2, '0')}</span>
                <div><h3>{step.title}</h3><p>{step.description}</p></div>
              </li>
            ))}
          </ol>
          <div className="center mt"><Link to="/proceso" className="btn btn--ghost">Ver el proceso completo</Link></div>
        </div>
      </section>

      <section className="section section--alt">
        <div className="container">
          <h2 className="section-title">Proyecto de referencia</h2>
          <PortfolioCard item={PORTFOLIO[0]} />
        </div>
      </section>

      <CtaBanner />
    </>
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
          <h2>¿Tienes una idea? Hablemos.</h2>
          <p>Cuéntanos qué necesitas y te orientamos sobre la mejor solución.</p>
        </div>
        <div className="btn-row">
          <Link to="/contacto" className="btn btn--primary">Solicitar propuesta</Link>
          <a className="btn btn--whatsapp" href={whatsappLink()} target="_blank" rel="noopener noreferrer">WhatsApp</a>
        </div>
      </div>
    </section>
  );
}

// ---------- Servicios ----------
export function ServicesPage() {
  return (
    <>
      <Hero eyebrow="Servicios" title="Soluciones digitales" highlight="a medida">
        <p className="lead">Servicios respaldados por nuestra documentación comercial. El alcance exacto se define en cada propuesta.</p>
      </Hero>
      <section className="section">
        <div className="container grid grid-3">
          {SERVICES.map((s) => (
            <article key={s.id} className="card card--service">
              <div className="card__icon"><Icon name={s.icon} /></div>
              <h2 className="h3">{s.title}</h2>
              <p>{s.description}</p>
              <ul className="check-list">
                {s.benefits.map((b) => <li key={b}><Icon name="check" size={16} /> {b}</li>)}
              </ul>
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
export function PlansPage() {
  return (
    <>
      <Hero eyebrow="Planes y precios" title="Planes y" highlight="precios">
        <p className="lead">Elige el plan que mejor se adapte a tu proyecto. Precios en pesos cubanos (CUP).</p>
      </Hero>
      <section className="section">
        <div className="container grid grid-2 plans">
          {PLANS.map((plan) => (
            <article key={plan.id} className={`plan ${plan.id === 'premium' ? 'plan--featured' : ''}`}>
              <h2 className="h3">{plan.name}</h2>
              <p className="price">{plan.price}</p>
              <ul className="check-list">
                {plan.features.map((f) => <li key={f}><Icon name="check" size={16} /> {f}</li>)}
              </ul>
              <Link to="/contacto" className={`btn ${plan.id === 'premium' ? 'btn--primary' : 'btn--ghost'} btn--block`}>
                Elegir {plan.name.replace('Plan ', '')}
              </Link>
            </article>
          ))}
        </div>
      </section>
      <section className="section section--alt">
        <div className="container">
          <h2 className="section-title">Servicios adicionales</h2>
          <div className="grid grid-3">
            {ADDITIONAL_SERVICES.map((s) => (
              <Card key={s.title} icon="grid" title={s.title} text={s.description} />
            ))}
          </div>
          <p className="muted center mt small">Los precios de los servicios adicionales se indican en la propuesta.</p>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}

// ---------- Comparación ----------
export function ComparisonPage() {
  return (
    <>
      <Hero eyebrow="Comparación" title="Comparación de" highlight="planes">
        <p className="lead">Revisa las diferencias y elige la opción que mejor te convenga.</p>
      </Hero>
      <section className="section">
        <div className="container">
          {/* Contenedor desplazable con foco de teclado para móviles. */}
          <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="cmp-caption">
            <table className="compare">
              <caption id="cmp-caption">Funcionalidades incluidas en cada plan</caption>
              <thead>
                <tr>
                  <th scope="col">Característica</th>
                  <th scope="col">Básico<br /><small>7.500 CUP</small></th>
                  <th scope="col">Premium<br /><small>12.000 CUP</small></th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <th scope="row">{row.feature}</th>
                    <td>{row.basico ? <span className="yes" aria-label="Incluido">✓</span> : <span className="no" aria-label="No incluido">–</span>}</td>
                    <td>{row.premium ? <span className="yes" aria-label="Incluido">✓</span> : <span className="no" aria-label="No incluido">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small mt">Verifica siempre la propuesta final: esta tabla resume la guía comercial.</p>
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
      <Hero eyebrow="Proceso de trabajo" title="Nuestro" highlight="proceso">
        <p className="lead">Trabajamos de forma organizada y transparente para garantizar tu satisfacción.</p>
      </Hero>
      <section className="section">
        <div className="container">
          <ol className="steps steps--large">
            {PROCESS_STEPS.map((step, i) => (
              <li key={step.title} className="step">
                <span className="step__num">{String(i + 1).padStart(2, '0')}</span>
                <div><h2 className="h3">{step.title}</h2><p>{step.description}</p></div>
              </li>
            ))}
          </ol>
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
      <Hero eyebrow="Información importante" title="Condiciones y" highlight="alcance" />
      <section className="section">
        <div className="container narrow">
          <h2 className="h2">Condiciones generales</h2>
          <dl className="conditions">
            {CONDITIONS.map((c) => (
              <div key={c.title} className="condition">
                <dt>{c.title}</dt>
                <dd>{c.text}</dd>
              </div>
            ))}
          </dl>
          <h2 className="h2 mt">Alcance y exclusiones</h2>
          <p>
            El alcance de cada proyecto se define por escrito en la propuesta. Las modificaciones adicionales a lo acordado se cotizan por separado.
          </p>
          <div className="notice notice--info mt">
            <p>
              Esta información es orientativa. No constituye una garantía legal. Las condiciones definitivas son las que figuran en la propuesta
              y el acuerdo firmado con cada cliente.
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
        <p className="lead">Si no encuentras tu respuesta, escríbenos por WhatsApp.</p>
      </Hero>
      <section className="section">
        <div className="container narrow">
          {FAQ_ITEMS.map((item, i) => (
            <AccordionItem key={item.q} question={item.q} answer={item.a} defaultOpen={i === 0} />
          ))}
          <div className="notice notice--info mt">
            <p>¿No encuentras la respuesta? <a href={whatsappLink()} target="_blank" rel="noopener noreferrer">Contáctanos por WhatsApp</a>.</p>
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
      <Hero eyebrow="Contacto" title="Contáctanos" />
      <section className="section">
        <div className="container contact-grid">
          <div>
            <ul className="contact-list">
              <li><Icon name="whatsapp" /> <div><strong>WhatsApp</strong><br /><a href={whatsappLink()} target="_blank" rel="noopener noreferrer">{BRAND.whatsappDisplay}</a><br /><small className="muted">Escríbenos y te respondemos rápido.</small></div></li>
              <li><Icon name="mail" /> <div><strong>Correo</strong><br /><a href={`mailto:${BRAND.email}`}>{BRAND.email}</a><br /><small className="muted">{BRAND.responseTime}.</small></div></li>
              <li><Icon name="pin" /> <div><strong>Ubicación</strong><br />{BRAND.location}</div></li>
            </ul>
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
    <article className="card card--project">
      <div className="project-thumb" aria-hidden="true">
        <span>{item.title}</span>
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
      <Hero eyebrow="Portafolio" title="Nuestro" highlight="portafolio">
        <p className="lead">Proyectos publicados. Cada enlace lleva al sitio real del proyecto.</p>
      </Hero>
      <section className="section">
        <div className="container grid grid-2">
          {PORTFOLIO.map((item) => <PortfolioCard key={item.id} item={item} />)}
        </div>
        <p className="muted small center mt">Se muestran solo proyectos verificados. Si tienes un proyecto que quieras incluir, escríbenos.</p>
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
          <p>Responsable del sitio: Studio Lexair ({BRAND.responsible}). Contacto: <a href={`mailto:${BRAND.email}`}>{BRAND.email}</a>.</p>
          <h2>Datos que se recogen</h2>
          <p>Solo los que escribes en el formulario de contacto (nombre, correo, teléfono opcional y el mensaje). No se guardan en un servidor: al enviar se abre WhatsApp con el texto preparado.</p>
          <h2>Finalidad</h2>
          <p>Responder a tu consulta comercial.</p>
          <h2>Almacenamiento local</h2>
          <p>La web puede guardar en tu navegador los recursos necesarios para funcionar sin conexión (service worker). No guarda datos personales.</p>
          <h2>Tus derechos</h2>
          <p>Puedes pedir acceso, rectificación o supresión de tus datos escribiendo a {BRAND.email}.</p>
          <p className="muted small">Texto pendiente de revisión legal antes de su publicación definitiva.</p>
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
