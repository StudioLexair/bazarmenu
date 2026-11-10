import { ComparisonVisual } from './components/Art';
import { CarePlan, PayModeSwitch, PlanCards } from './components/Plans';
import { DEFAULT_OPTION, type PaymentOption } from './data/pricing';
import { useState } from 'react';
import { BotShowcase } from './components/BotShowcase';
import { BentoOneplace } from './components/BentoOneplace';
import { Configurator } from './components/Configurator';
import { Icon } from './components/Icon';
import { Repository } from './components/Repository';
import { Reveal } from './components/Reveal';
import { BRAND } from './content';
import {
  GENERIC_LINK,
  LANDING_BADGE,
  LANDING_BENEFITS,
  LANDING_RUBROS,
  LANDING_SUBTITLE,
  LANDING_TITLE,
} from './landing';
import { usePlans } from './data/useRepoData';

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

function Plans() {
  const plans = usePlans();
  const [option, setOption] = useState<PaymentOption>(DEFAULT_OPTION);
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
        <PayModeSwitch option={option} onOptionChange={setOption} />
        <PlanCards plans={plans} option={option} />
        <div className="mt">
          <CarePlan />
        </div>
      </div>
    </section>
  );
}

function BotSection() {
  return (
    <section className="section section--alt" aria-labelledby="bot-title">
      <div className="container">
        <header className="section-head section-head--center">
          <span className="eyebrow-pill">
            <Icon name="bot" size={14} /> Bot Vendedor IA
          </span>
          <h2 id="bot-title" className="section-title">
            Mira cómo atendería un bot a tus clientes
          </h2>
          <p className="lead">Escribe, elige productos y confirma un pedido. Los productos son de ejemplo.</p>
        </header>
        <Reveal>
          <BotShowcase />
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
      <BentoOneplace />
      <Comparison />
      <Rubros />
      <Plans />
      <BotSection />
      <Configurator />
      <FinalCta />
    </>
  );
}
