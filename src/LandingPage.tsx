import { ComparisonVisual } from './components/Art';
import { CarePlan, PayModeSwitch, PlanCards } from './components/Plans';
import { DEFAULT_OPTION, type PaymentOption } from './data/pricing';
import { useEffect, useMemo, useState } from 'react';
import { BentoOneplace } from './components/BentoOneplace';
import { EmbajadoresTeaser } from './components/EmbajadoresTeaser';
import { Configurator } from './components/Configurator';
import { Icon } from './components/Icon';
import { Repository } from './components/Repository';
import { ReviewsSection } from './components/ReviewsSection';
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
import { usePlans, useProjects } from './data/useRepoData';
import { loadPublicReviews, summarizeReviews, type ReviewSummary, type WebReview } from './lib/reviews';

const GUARANTEES = [
  {
    icon: 'eye',
    title: 'Ves el avance real antes de cerrar',
    desc: 'Pruebas tu web funcionando en móvil y computadora por fases, sin sorpresas al final.',
  },
  {
    icon: 'doc',
    title: 'Contrato digital y propiedad total',
    desc: 'Al completar el pago final te entregamos tu web lista, tu dominio y libertad total sobre tu marca.',
  },
  {
    icon: 'bolt',
    title: 'Ligera para cualquier conexión',
    desc: 'Peso optimizado, imágenes WebP y carga instantánea incluso con datos móviles lentos.',
  },
  {
    icon: 'shield_check',
    title: 'Panel privado y soporte continuo',
    desc: 'Controlas visitas, clics a WhatsApp, código QR y solicitudes de ajuste desde tu cuenta.',
  },
] as const;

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
          <p className="hero__template-hint">
            <a href="/catalogo/plantilla">
              Probar 12 plantillas interactivas gratis <Icon name="arrow" size={14} />
            </a>
          </p>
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
              fetchPriority="high"
              decoding="async"
            />
          </div>
        </figure>
      </div>
    </section>
  );
}

function TrustStrip({ summary }: { summary: ReviewSummary }) {
  const projects = useProjects();
  return (
    <section className="trust-strip" aria-label="Indicadores de confianza StudioLexair">
      <div className="container trust-strip__grid">
        <a href="#repositorio" className="trust-strip__item">
          <span className="trust-strip__icon"><Icon name="grid" size={18} /></span>
          <div>
            <strong>{projects.length} proyectos activos</strong>
            <span>Míralos en vivo en móvil o PC</span>
          </div>
        </a>
        <a href="#resenas" className="trust-strip__item">
          <span className="trust-strip__icon"><Icon name="star" size={18} /></span>
          <div>
            <strong>
              {summary.count > 0
                ? `${summary.average.toFixed(1)} / 5 (${summary.count} ${summary.count === 1 ? 'reseña' : 'reseñas'})`
                : 'Reseñas verificadas'}
            </strong>
            <span>Solo de cuentas reales de StudioLexair</span>
          </div>
        </a>
        <div className="trust-strip__item">
          <span className="trust-strip__icon"><Icon name="shield_check" size={18} /></span>
          <div>
            <strong>Contrato y entrega por fases</strong>
            <span>Sin pagos ocultos ni letras pequeñas</span>
          </div>
        </div>
        <a href="/catalogo/plantilla" className="trust-strip__item">
          <span className="trust-strip__icon"><Icon name="layout" size={18} /></span>
          <div>
            <strong>12 catálogos de ejemplo</strong>
            <span>Listos para personalizar en línea</span>
          </div>
        </a>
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

function TrustGuarantees() {
  return (
    <section id="garantias" className="section section--tight" aria-labelledby="garantias-title">
      <div className="container">
        <header className="section-head section-head--center">
          <span className="eyebrow-pill">Respaldo real</span>
          <h2 id="garantias-title" className="section-title">
            Tu inversión protegida en cada paso.
          </h2>
        </header>
        <ul className="guarantees-grid">
          {GUARANTEES.map((g) => (
            <li key={g.title} className="card guarantee-card">
              <span className="guarantee-card__icon">
                <Icon name={g.icon} size={22} />
              </span>
              <h3>{g.title}</h3>
              <p>{g.desc}</p>
            </li>
          ))}
        </ul>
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
  const [reviews, setReviews] = useState<WebReview[]>([]);

  useEffect(() => {
    const ac = new AbortController();
    void loadPublicReviews(ac.signal).then((list) => {
      if (!ac.signal.aborted) setReviews(list);
    });
    return () => ac.abort();
  }, []);

  const summary = useMemo(() => summarizeReviews(reviews), [reviews]);

  return (
    <>
      <Hero />
      <TrustStrip summary={summary} />
      <BentoOneplace />
      <Comparison />
      <Plans />
      <Repository />
      <ReviewsSection reviews={reviews} onReviewsChanged={setReviews} />
      <EmbajadoresTeaser />
      <Rubros />
      <TrustGuarantees />
      <Configurator />
      <FinalCta />
    </>
  );
}
