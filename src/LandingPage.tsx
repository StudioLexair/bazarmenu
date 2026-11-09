import { Icon } from './components/Icon';
import { Reveal } from './components/Reveal';
import { BRAND, whatsappLink } from './content';
import {
  GENERIC_MESSAGE,
  LANDING_BADGE,
  LANDING_BENEFITS,
  LANDING_PLANS,
  LANDING_RECURRING,
  LANDING_RUBROS,
  LANDING_SUBTITLE,
  LANDING_TITLE,
  planLink,
} from './landing';

const GENERIC_LINK = whatsappLink(GENERIC_MESSAGE);

// A. Hero: impacto inicial, sin vídeo para cargar rápido en móviles.
function LandingHero() {
  return (
    <section className="landing-hero" aria-labelledby="landing-title">
      <div className="container landing-hero__inner">
        <span className="landing-badge">{LANDING_BADGE}</span>
        <h1 id="landing-title" className="landing-hero__title">
          {LANDING_TITLE}
        </h1>
        <p className="landing-hero__lead">{LANDING_SUBTITLE}</p>
        <div className="landing-hero__ctas">
          <a className="btn btn--primary btn--lg" href="#precios">
            Ver Planes y Precios
          </a>
          <a className="btn btn--ghost btn--lg" href={GENERIC_LINK} target="_blank" rel="noopener noreferrer">
            Hablar con Yolexis por WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
}

// B. Beneficios
function Benefits() {
  return (
    <section className="landing-section" aria-labelledby="beneficios-title">
      <div className="container">
        <Reveal>
          <header className="landing-head">
            <p className="eyebrow">Beneficios</p>
            <h2 id="beneficios-title">¿Por qué elegir StudioLexair?</h2>
          </header>
          <div className="landing-grid landing-grid--3">
            {LANDING_BENEFITS.map((b) => (
              <article className="landing-card" key={b.title}>
                <span className="landing-card__icon" aria-hidden="true">
                  <Icon name={b.icon} size={22} />
                </span>
                <h3>{b.title}</h3>
                <p>{b.text}</p>
              </article>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// C. ¿Para quién es ideal?
function Rubros() {
  return (
    <section className="landing-section landing-section--alt" aria-labelledby="rubros-title">
      <div className="container">
        <Reveal>
          <header className="landing-head">
            <p className="eyebrow">Ejemplos</p>
            <h2 id="rubros-title">¿Para quién es ideal?</h2>
          </header>
          <div className="landing-grid landing-grid--3">
            {LANDING_RUBROS.map((r) => (
              <article className="landing-card" key={r.title}>
                <span className="landing-card__emoji" aria-hidden="true">
                  {r.emoji}
                </span>
                <h3>{r.title}</h3>
                <p>{r.text}</p>
              </article>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// D. Planes y precios: cada tarjeta abre WhatsApp con su propio mensaje.
function Plans() {
  return (
    <section id="precios" className="landing-section" aria-labelledby="precios-title">
      <div className="container">
        <Reveal>
          <header className="landing-head">
            <p className="eyebrow">Planes y precios</p>
            <h2 id="precios-title">Elige el plan que se ajusta a tu negocio</h2>
          </header>
          <div className="landing-plans">
            {LANDING_PLANS.map((plan) => (
              <article
                key={plan.id}
                className={`landing-plan${plan.featured ? ' landing-plan--featured' : ''}`}
                aria-labelledby={`${plan.id}-name`}
              >
                {plan.featured && <span className="landing-plan__badge">MÁS POPULAR</span>}
                <p className="landing-plan__number">Plan {plan.number}</p>
                <h3 id={`${plan.id}-name`}>{plan.name}</h3>
                <p className="landing-plan__price">{plan.price}</p>
                <p className="landing-plan__subtitle">{plan.subtitle}</p>
                <p className="landing-plan__includes-label">Incluye:</p>
                <ul className="landing-plan__list">
                  {plan.includes.map((item) => (
                    <li key={item}>
                      <Icon name="check" size={16} /> <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <a
                  className={`btn ${plan.featured ? 'btn--primary' : 'btn--ghost'} landing-plan__cta`}
                  href={planLink(plan)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Solicitar este Plan
                </a>
              </article>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// E. Ingreso recurrente
function Recurring() {
  return (
    <section className="landing-section landing-section--tight" aria-label="Mantenimiento mensual opcional">
      <div className="container">
        <Reveal>
          <aside className="landing-recurring">
            <span className="landing-recurring__icon" aria-hidden="true">
              🛡️
            </span>
            <div>
              <h2>¿No tienes tiempo para administrar tu web?</h2>
              <p>{LANDING_RECURRING}</p>
            </div>
          </aside>
        </Reveal>
      </div>
    </section>
  );
}

// F. Cierre (CTA final)
function FinalCta() {
  return (
    <section className="landing-section" aria-labelledby="cierre-title">
      <div className="container">
        <Reveal>
          <div className="landing-final">
            <h2 id="cierre-title">❤️ ¿No sabes cuál elegir? ¡No te preocupes!</h2>
            <p>
              En StudioLexair te orientamos gratis para encontrar la opción que mejor se adapte a tu negocio, tus
              necesidades y tu presupuesto.
            </p>
            <a className="btn btn--primary btn--lg" href={GENERIC_LINK} target="_blank" rel="noopener noreferrer">
              📲 Contáctanos y conversemos sobre tu proyecto
            </a>
            <p className="landing-final__contact">
              <a href={`mailto:${BRAND.email}`}>{BRAND.email}</a>
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function LandingPage() {
  return (
    <>
      <LandingHero />
      <Benefits />
      <Rubros />
      <Plans />
      <Recurring />
      <FinalCta />
    </>
  );
}
