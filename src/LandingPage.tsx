import { ComparisonVisual } from './components/Art';
import { CarePlan, PayModeSwitch, PlanCards } from './components/Plans';
import { DEFAULT_OPTION, type PaymentOption } from './data/pricing';
import { useState } from 'react';
import { BentoOneplace } from './components/BentoOneplace';
import { EmbajadoresTeaser } from './components/EmbajadoresTeaser';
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

function Hero() {
  return (
    <section className="hero" aria-labelledby="landing-title">
      <div className="container hero__grid">
        <div className="hero__inner">
          <span className="eyebrow-pill">{LANDING_BADGE}</span>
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
                  <Icon name={b.icon} size={16} />
                </span>
                {b.title}
              </li>
            ))}
          </ul>
        </div>
        <figure className="hero__visual">
          <div className="hero__frame">
            <img
              src="/brand/hero-editorial.webp"
              width={1200}
              height={778}
              alt="Panel de métricas, catálogo interactivo y asistente digital en navegador y teléfono móvil"
              loading="eager"
              decoding="async"
            />
          </div>
        </figure>
      </div>
    </section>
  );
}

function Comparison() {
  return (
    <section className="section section--tight" aria-labelledby="cmp-title">
      <div className="container">
        <header className="section-head section-head--center">
          <span className="eyebrow-pill">Diferencia</span>
          <h2 id="cmp-title" className="section-title">
            Tu marca no es una plantilla repetida.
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
                <Icon name={r.icon} size={22} />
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
          <span className="eyebrow-pill">Planes</span>
          <h2 id="precios-title" className="section-title">
            Planes claros en CUP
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

function FinalCta() {
  return (
    <section className="section section--tight" aria-labelledby="cierre-title">
      <div className="container">
        <Reveal>
          <div className="final">
            <h2 id="cierre-title">¿No sabes qué plan elegir?</h2>
            <p>Escríbenos y te orientamos gratis según tu negocio y tu presupuesto.</p>
            <a className="btn btn--primary btn--lg" href={GENERIC_LINK} target="_blank" rel="noopener noreferrer">
              <Icon name="whatsapp" size={18} /> Escribir por WhatsApp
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
      <BentoOneplace />
      <Comparison />
      <Plans />
      <Repository />
      <EmbajadoresTeaser />
      <Rubros />
      <Configurator />
      <FinalCta />
    </>
  );
}
