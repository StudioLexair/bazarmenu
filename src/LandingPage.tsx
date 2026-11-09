import { useEffect, useState } from 'react';
import { ComparisonVisual } from './components/Art';
import { Configurator } from './components/Configurator';
import { Icon } from './components/Icon';
import { Repository } from './components/Repository';
import { Reveal } from './components/Reveal';
import { BRAND } from './content';
import {
  GENERIC_LINK,
  LANDING_BADGE,
  LANDING_BENEFITS,
  LANDING_RECURRING,
  LANDING_RUBROS,
  LANDING_SUBTITLE,
  LANDING_TITLE,
} from './landing';
import {
  FALLBACK_PLANS,
  formatCup,
  loadPlans,
  planLink,
  saveLead,
  type PlanCode,
  type RepoPlan,
} from './data/repo';
import { PlanArt } from './components/Art';

// Hero: impacto inmediato, sin muros de texto.
function Hero() {
  return (
    <section className="hero" aria-labelledby="landing-title">
      <div className="hero__glow" aria-hidden="true" />
      <div className="container hero__inner">
        <span className="eyebrow-pill">
          <Icon name="sparkle" size={14} /> {LANDING_BADGE}
        </span>
        <h1 id="landing-title" className="hero__title">
          {LANDING_TITLE}
        </h1>
        <p className="hero__lead">{LANDING_SUBTITLE}</p>
        <div className="hero__ctas">
          <a className="btn btn--primary btn--lg" href="#precios">
            Ver Planes y Precios
          </a>
          <a className="btn btn--ghost btn--lg" href={GENERIC_LINK} target="_blank" rel="noopener noreferrer">
            Hablar con Yolexis por WhatsApp
          </a>
        </div>
        <ul className="hero__benefits" aria-label="Beneficios">
          {LANDING_BENEFITS.map((b) => (
            <li key={b.title}>
              <span className="hero__benefit-icon">
                <Icon name={b.icon} size={18} />
              </span>
              {b.title}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Comparison() {
  return (
    <section className="section" aria-labelledby="cmp-title">
      <div className="container">
        <header className="section-head section-head--center">
          <span className="eyebrow-pill">
            <Icon name="layers" size={14} /> Diferencia
          </span>
          <h2 id="cmp-title" className="section-title">
            Nada se parece a tu negocio, y eso se nota.
          </h2>
        </header>
        <Reveal>
          <ComparisonVisual />
        </Reveal>
      </div>
    </section>
  );
}

function Rubros() {
  return (
    <section className="section section--tight" aria-labelledby="rubros-title">
      <div className="container">
        <header className="section-head section-head--center">
          <h2 id="rubros-title" className="section-title section-title--sm">
            Para quién es ideal
          </h2>
        </header>
        <ul className="rubros">
          {LANDING_RUBROS.map((r) => (
            <li key={r.title} className="rubro">
              <span className="rubro__icon">
                <Icon name={r.icon} size={24} />
              </span>
              <span>{r.title}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function PlanCard({ plan }: { plan: RepoPlan }) {
  const featured = Boolean(plan.badge);
  return (
    <article className={`plan${featured ? ' plan--featured' : ''}`} aria-labelledby={`plan-${plan.code}`}>
      {plan.badge && <span className="plan__badge">{plan.badge}</span>}
      <PlanArt code={plan.code as PlanCode} />
      <p className="plan__number">Plan {plan.position}</p>
      <h3 id={`plan-${plan.code}`}>{plan.name}</h3>
      <p className="plan__price">{formatCup(plan.price_cup)}</p>
      <p className="plan__subtitle">{plan.subtitle}</p>
      <ul className="plan__list">
        {plan.points.slice(0, 3).map((p) => (
          <li key={p}>
            <Icon name="check" size={16} />
            <span>{p}</span>
          </li>
        ))}
      </ul>
      <a
        className={`btn ${featured ? 'btn--primary' : 'btn--ghost'} plan__cta`}
        href={planLink(plan)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => void saveLead({ source: 'plan', plan_code: plan.code })}
      >
        Solicitar este plan
      </a>
    </article>
  );
}

function Plans() {
  const [plans, setPlans] = useState<RepoPlan[]>(FALLBACK_PLANS);
  useEffect(() => {
    let alive = true;
    loadPlans().then((r) => alive && setPlans(r.data));
    return () => {
      alive = false;
    };
  }, []);
  return (
    <section id="precios" className="section" aria-labelledby="precios-title">
      <div className="container">
        <header className="section-head section-head--center">
          <span className="eyebrow-pill">
            <Icon name="cart" size={14} /> Planes
          </span>
          <h2 id="precios-title" className="section-title">
            Elige el plan que se ajusta a tu negocio
          </h2>
        </header>
        <Reveal>
          <div className="plans">
            {plans.map((p) => (
              <PlanCard key={p.code} plan={p} />
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function Recurring() {
  return (
    <section className="section section--tight" aria-label="Mantenimiento mensual opcional">
      <div className="container">
        <Reveal>
          <aside className="care">
            <span className="care__icon">
              <Icon name="shield" size={28} />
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

function FinalCta() {
  return (
    <section className="section" aria-labelledby="cierre-title">
      <div className="container">
        <Reveal>
          <div className="final">
            <span className="final__icon">
              <Icon name="heart" size={28} />
            </span>
            <h2 id="cierre-title">¿No sabes cuál elegir? No te preocupes.</h2>
            <p>
              En StudioLexair te orientamos gratis para encontrar la opción que mejor se adapte a tu negocio, tus
              necesidades y tu presupuesto.
            </p>
            <a className="btn btn--primary btn--lg" href={GENERIC_LINK} target="_blank" rel="noopener noreferrer">
              <Icon name="whatsapp" size={18} /> Contáctanos y conversemos sobre tu proyecto
            </a>
            <p className="final__contact">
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
      <Hero />
      <Repository />
      <Comparison />
      <Rubros />
      <Plans />
      <Recurring />
      <Configurator />
      <FinalCta />
    </>
  );
}
