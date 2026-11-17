import { ComparisonVisual } from './components/Art';
import { CarePlan, PayModeSwitch, PlanCards } from './components/Plans';
import { CurrencySwitch } from './components/CurrencyConverter';
import { RoiCalculator } from './components/RoiCalculator';
import { DEFAULT_OPTION, type PaymentOption } from './data/pricing';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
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
import { useRates } from './data/settings';
import { rateFor, type Currency } from './lib/currency';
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

const HERO_RUBROS = [
  { id: 'tiendas-de-ropa', label: 'Tienda / Calzado', hint: 'Catálogo con tallas, carrito y pedido directo a tu WhatsApp.' },
  { id: 'restaurantes-y-reposteria', label: 'Restaurante / Dulcería', hint: 'Menú digital visual con combos, horarios y QR para mesas.' },
  { id: 'servicios-y-reservas', label: 'Servicios / Turnos', hint: 'Lista clara de servicios, reseñas y atención automática 24/7.' },
  { id: 'ferreteria-y-hogar', label: 'Ferretería / Hogar', hint: 'Buscador instantáneo de artículos y consulta rápida de stock.' },
  { id: 'inventarios-pwa', label: 'Inventario / Sistema', hint: 'App instalable (PWA) para controlar stock, ventas y turnos.' },
] as const;

function Hero() {
  const [selectedRubro, setSelectedRubro] = useState<string>(() => {
    try {
      const r = new URLSearchParams(window.location.search).get('rubro')?.toLowerCase() ?? '';
      return HERO_RUBROS.find((x) => x.id.includes(r) && r.length > 2)?.id ?? '';
    } catch {
      return '';
    }
  });
  const activeRubro = HERO_RUBROS.find((x) => x.id === selectedRubro);

  return (
    <section className="hero" aria-labelledby="landing-title">
      <div className="container hero__grid">
        <div className="hero__inner">
          <span className="eyebrow-pill">{LANDING_BADGE}</span>
          <h1 id="landing-title" className="hero__title">
            {LANDING_TITLE}
          </h1>
          <p className="hero__lead">{activeRubro ? activeRubro.hint : LANDING_SUBTITLE}</p>
          <div className="hero__rubro-chips" role="group" aria-label="Elige tu tipo de negocio">
            {HERO_RUBROS.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`hero-chip${selectedRubro === r.id ? ' is-on' : ''}`}
                aria-pressed={selectedRubro === r.id}
                onClick={() => setSelectedRubro((cur) => (cur === r.id ? '' : r.id))}
              >
                {r.label}
              </button>
            ))}
            {activeRubro && (
              <Link to={`/webs-para/${activeRubro.id}`} className="hero-chip hero-chip--go">
                Ver solución <Icon name="arrow" size={12} />
              </Link>
            )}
          </div>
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
  const rates = useRates();
  const [currency, setCurrency] = useState<Currency>('CUP');
  const rate = rateFor(currency, rates);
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
        <div className="home-plan-bar">
          <PayModeSwitch option={option} onOptionChange={setOption} />
          <CurrencySwitch value={currency} onChange={setCurrency} mlcAvailable={rates.mlc !== null} />
        </div>
        {currency !== 'CUP' && rate !== undefined && (
          <p className="plan-tools__note" style={{ textAlign: 'center', marginBottom: 14 }}>
            Tasa de referencia: {rate} CUP por {currency}. El precio oficial se mantiene en CUP.
          </p>
        )}
        <PlanCards plans={plans} currency={currency} rate={rate} option={option} />
        <div className="mt">
          <RoiCalculator />
        </div>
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

  useEffect(() => {
    const id = 'lexair-aggregate-rating';
    const existing = document.getElementById(id);
    if (summary.count === 0) {
      existing?.remove();
      return;
    }
    const script = (existing as HTMLScriptElement | null) ?? document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'ProfessionalService',
      name: 'Studio Lexair',
      url: 'https://studiolexair.ddns.net/',
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: Number(summary.average.toFixed(1)),
        reviewCount: summary.count,
        bestRating: 5,
        worstRating: 1,
      },
    });
    if (!existing) document.head.appendChild(script);
    return () => {
      document.getElementById(id)?.remove();
    };
  }, [summary.average, summary.count]);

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
