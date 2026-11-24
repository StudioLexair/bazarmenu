import { ComparisonVisual } from './components/Art';
import { CarePlan, PayModeSwitch, PlanCards, PlansPromoBanner } from './components/Plans';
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
import { effectivePlanPriceCup, formatCup } from './data/repo';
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
  { id: 'tiendas-de-ropa', label: 'Tienda / Calzado', hint: 'Catálogo con tallas, carrito y pedido directo a tu WhatsApp.', showcase: 'tienda' as const },
  { id: 'restaurantes-y-reposteria', label: 'Restaurante / Dulcería', hint: 'Menú digital visual con combos, horarios y QR para mesas.', showcase: 'catalogo' as const },
  { id: 'servicios-y-reservas', label: 'Servicios / Turnos', hint: 'Lista clara de servicios, reseñas y atención automática 24/7.', showcase: 'catalogo' as const },
  { id: 'ferreteria-y-hogar', label: 'Ferretería / Hogar', hint: 'Buscador instantáneo de artículos y consulta rápida de stock.', showcase: 'tienda' as const },
  { id: 'inventarios-pwa', label: 'Inventario / Sistema', hint: 'App instalable (PWA) para controlar stock, ventas y turnos.', showcase: 'stockdesk' as const },
] as const;

const HERO_SHOWCASES = [
  {
    id: 'catalogo' as const,
    tab: 'Catálogo WhatsApp',
    domain: 'menis-cake.vercel.app',
    title: "Meñi's Cake · Santa Clara",
    subtitle: 'Catálogo offline con precios claros, Asesora Dulce y pedido directo por WhatsApp.',
    image: '/portfolio/menis-cake-desktop.webp',
    alt: "Vista real del catálogo interactivo de Meñi's Cake en Santa Clara desarrollado por Studio Lexair",
    metrics: ['Funciona sin internet (PWA)', 'Pedidos directo a WhatsApp'],
    href: '#repositorio',
    ctaLabel: 'Probar en vivo',
  },
  {
    id: 'tienda' as const,
    tab: 'Tienda CUP / USD',
    domain: 'pequemodas.vercel.app',
    title: 'PequeModas-Juguetería',
    subtitle: 'Buscador instantáneo, variantes por talla/edad, chat en vivo y carrito en CUP y USD.',
    image: '/portfolio/pequemodas-desktop.webp',
    alt: 'Vista real de la tienda en línea PequeModas-Juguetería con buscador y catálogo en CUP y USD',
    metrics: ['Buscador y categorías', 'Chat en vivo + carrito'],
    href: '/catalogo/plantilla',
    ctaLabel: 'Probar 12 plantillas',
  },
  {
    id: 'tienda-cuba' as const,
    tab: 'Tienda Online Cuba',
    domain: 'yoleshop.ddns.net',
    title: 'Yole Shop · Tienda Online para Cuba',
    subtitle: '+260 artículos en CUP y USD con tallas al día, buscador inteligente, panel admin y WhatsApp.',
    image: '/portfolio/yoleshop-desktop.webp',
    alt: 'Vista real de Yole Shop, Tienda Online para Cuba desarrollada por Studio Lexair',
    metrics: ['+260 productos WebP', 'Buscador IA + WhatsApp'],
    href: '#repositorio',
    ctaLabel: 'Probar en vivo',
  },
  {
    id: 'stockdesk' as const,
    tab: 'StockDesk v1.0.4',
    domain: 'studiolexair.ddns.net/stockdesk',
    title: 'StockDesk · Inventario y Cajas',
    subtitle: 'Control de stock, ventas por turno y Árbol Madre y Cajas en Windows, Android y web.',
    image: '/portfolio/stockdesk-desktop.webp',
    alt: 'Vista real de StockDesk, sistema de inventario, ventas y múltiples cajas por Studio Lexair',
    metrics: ['Windows · Android · Web', 'Sincronización en vivo'],
    href: '/stockdesk',
    ctaLabel: 'Explorar StockDesk',
  },
] as const;

type ShowcaseId = (typeof HERO_SHOWCASES)[number]['id'];

function Hero() {
  const plans = usePlans();
  const [selectedRubro, setSelectedRubro] = useState<string>(() => {
    try {
      const r = new URLSearchParams(window.location.search).get('rubro')?.toLowerCase() ?? '';
      return HERO_RUBROS.find((x) => x.id.includes(r) && r.length > 2)?.id ?? '';
    } catch {
      return '';
    }
  });
  const [showcaseId, setShowcaseId] = useState<ShowcaseId>('catalogo');
  const activeRubro = HERO_RUBROS.find((x) => x.id === selectedRubro);
  const activeShot = HERO_SHOWCASES.find((s) => s.id === showcaseId) ?? HERO_SHOWCASES[0];

  const promoInfo = useMemo(() => {
    const active = plans.map((p) => ({ plan: p, eff: effectivePlanPriceCup(p) })).filter((x) => x.eff.hasDiscount);
    if (active.length === 0) return null;
    const minItem = active.reduce((a, b) => (b.eff.finalCup < a.eff.finalCup ? b : a), active[0]);
    const pct = Math.max(...active.map((x) => x.eff.discountPct));
    const label = active.find((x) => x.plan.discount_label)?.plan.discount_label ?? `${pct}% DTO · Hasta el 1 de enero`;
    return { pct, label, minFinalCup: minItem.eff.finalCup, minBaseCup: minItem.eff.baseCup };
  }, [plans]);

  const handleSelectRubro = (r: (typeof HERO_RUBROS)[number]) => {
    setSelectedRubro((cur) => {
      const next = cur === r.id ? '' : r.id;
      if (next) setShowcaseId(r.showcase);
      return next;
    });
  };

  return (
    <section className="hero" aria-labelledby="landing-title">
      <div className="container hero__grid">
        <div className="hero__inner">
          <div className="hero__top-badges">
            <span className="eyebrow-pill">{LANDING_BADGE}</span>
            {promoInfo && (
              <a href="#precios" className="hero-promo-pill">
                <span className="hero-promo-pill__dot" aria-hidden="true" />
                <span>{promoInfo.label}</span>
                <Icon name="arrow" size={12} />
              </a>
            )}
          </div>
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
                onClick={() => handleSelectRubro(r)}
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
              {promoInfo ? `Ver Planes (-${promoInfo.pct}% hasta el 1 ene)` : 'Ver Planes y Precios'}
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
          <div className="hero-showcase" aria-label="Escaparate real de proyectos desarrollados por Studio Lexair">
            <div className="hero-showcase__tabs" role="tablist" aria-label="Ejemplos reales en producción">
              {HERO_SHOWCASES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={showcaseId === s.id}
                  className={`hero-showcase__tab${showcaseId === s.id ? ' is-on' : ''}`}
                  onClick={() => setShowcaseId(s.id)}
                >
                  {s.tab}
                </button>
              ))}
            </div>
            <div className="hero-showcase__window">
              <div className="hero-showcase__chrome" aria-hidden="true">
                <span className="hero-showcase__dots">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="hero-showcase__url">{activeShot.domain}</span>
                <span className="hero-showcase__live">En producción</span>
              </div>
              <div className="hero-showcase__screen">
                <img
                  key={activeShot.id}
                  src={activeShot.image}
                  width={1280}
                  height={800}
                  alt={activeShot.alt}
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                />
              </div>
            </div>
            <figcaption className="hero-showcase__foot">
              <div className="hero-showcase__info">
                <strong>{activeShot.title}</strong>
                <span>{activeShot.subtitle}</span>
                <div className="hero-showcase__chips">
                  {activeShot.metrics.map((m) => (
                    <span key={m}>{m}</span>
                  ))}
                  {promoInfo && <span className="is-promo">Desde {formatCup(promoInfo.minFinalCup)} (-{promoInfo.pct}%)</span>}
                </div>
              </div>
              {activeShot.href.startsWith('/') ? (
                <Link to={activeShot.href} className="btn btn--primary btn--small hero-showcase__action">
                  {activeShot.ctaLabel} <Icon name="arrow" size={14} />
                </Link>
              ) : (
                <a href={activeShot.href} className="btn btn--primary btn--small hero-showcase__action">
                  {activeShot.ctaLabel} <Icon name="arrow" size={14} />
                </a>
              )}
            </figcaption>
          </div>
        </figure>
      </div>
    </section>
  );
}

function TrustStrip({ summary }: { summary: ReviewSummary }) {
  const projects = useProjects();
  const plans = usePlans();
  const activePromo = useMemo(() => plans.map((p) => effectivePlanPriceCup(p)).find((e) => e.hasDiscount), [plans]);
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
        <a href="#precios" className="trust-strip__item">
          <span className="trust-strip__icon"><Icon name="shield_check" size={18} /></span>
          <div>
            <strong>{activePromo ? `${activePromo.discountPct}% DTO hasta el 1 de enero` : 'Contrato y entrega por fases'}</strong>
            <span>{activePromo ? 'Sin pagos ocultos · Código 100% tuyo' : 'Sin pagos ocultos ni letras pequeñas'}</span>
          </div>
        </a>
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
        <PlansPromoBanner plans={plans} currency={currency} rate={rate} />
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
