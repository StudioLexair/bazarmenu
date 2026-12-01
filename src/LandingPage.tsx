import { ComparisonVisual } from './components/Art';
import { SolutionsShowcase } from './components/SolutionsShowcase';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BentoOneplace } from './components/BentoOneplace';
import { EmbajadoresTeaser } from './components/EmbajadoresTeaser';
import { Configurator, type BuilderMode } from './components/Configurator';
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
import { useProjects } from './data/useRepoData';
import { useRates } from './data/settings';
import { rateFor, type Currency } from './lib/currency';
import { CurrencySwitch } from './components/CurrencyConverter';
import { BAZAR_PRIMARY_URL } from './lib/bazarHost';
import { loadPublicReviews, summarizeReviews, type ReviewSummary, type WebReview } from './lib/reviews';
import logoSquareInline from './assets/logo-square-256.webp?inline';

const GUARANTEES = [
  {
    icon: 'eye',
    title: 'Ves el avance real antes de cerrar',
    desc: 'Pruebas tu solución funcionando en móvil y computadora por fases, sin sorpresas al final.',
  },
  {
    icon: 'doc',
    title: 'Tu tienda y datos 100 % tuyos',
    desc: 'Al completar el pago único tu tienda operando, tu marca y tu base de datos son tuyas sin cuotas obligatorias (sin entrega de código fuente).',
  },
  {
    icon: 'bolt',
    title: 'Ligera con datos móviles lentos',
    desc: 'Imágenes WebP comprimidas y carga rápida pensada para redes de Cuba, evitando enviar fotos pesadas por WhatsApp.',
  },
  {
    icon: 'shield_check',
    title: 'Doble exposición con el Bazar',
    desc: 'Si eliges Tienda Única en cuotas, además de tu propio enlace apareces destacado dentro de Bazar Studio Lexair.',
  },
] as const;

const HERO_RUBROS = [
  { id: 'tiendas-de-ropa', label: 'Tienda / Calzado', hint: 'Catálogo con tallas, carrito y pedido directo a tu WhatsApp.', showcase: 'tienda-cuba' as const },
  { id: 'restaurantes-y-reposteria', label: 'Restaurante / Dulcería', hint: 'Menú digital visual con combos, horarios y QR para mesas.', showcase: 'catalogo' as const },
  { id: 'servicios-y-reservas', label: 'Servicios / Turnos', hint: 'Lista clara de servicios, reseñas y atención automática 24/7.', showcase: 'catalogo' as const },
  { id: 'ferreteria-y-hogar', label: 'Ferretería / Hogar', hint: 'Buscador instantáneo de artículos y consulta rápida de stock.', showcase: 'tienda' as const },
  { id: 'inventarios-pwa', label: 'Inventario / Sistema', hint: 'App instalable (PWA) para controlar stock, ventas y turnos.', showcase: 'stockdesk' as const },
] as const;

const HERO_SHOWCASES = [
  {
    id: 'tienda-cuba' as const,
    tab: 'Yole Shop',
    domain: 'yoleshop.ddns.net',
    title: 'Yole Shop · Tienda Online',
    subtitle: '+430 artículos en CUP y USD con tallas al día, gestores con enlace propio, panel admin y WhatsApp.',
    image: '/portfolio/yoleshop-desktop.webp',
    alt: 'Vista real de Yole Shop, Tienda Online desarrollada por Studio Lexair',
    metrics: ['+430 productos WebP', 'Gestores + WhatsApp'],
    href: `${BAZAR_PRIMARY_URL}/yole-shop`,
    ctaLabel: 'Ver en el Bazar',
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
  {
    id: 'tienda' as const,
    tab: 'PequeModas-Juguetería',
    domain: 'pequemodas.vercel.app',
    title: 'PequeModas-Juguetería',
    subtitle: 'Buscador instantáneo, variantes por talla/edad, chat en vivo y carrito en CUP y USD.',
    image: '/portfolio/pequemodas-desktop.webp',
    alt: 'Vista real de la tienda en línea PequeModas-Juguetería con buscador y catálogo en CUP y USD',
    metrics: ['Buscador y categorías', 'Chat en vivo + carrito'],
    href: `${BAZAR_PRIMARY_URL}/pequemodas`,
    ctaLabel: 'Ver en el Bazar',
  },
  {
    id: 'catalogo' as const,
    tab: "Meñi's Cake",
    domain: 'menis-cake.vercel.app',
    title: "Meñi's Cake · Santa Clara",
    subtitle: 'Catálogo offline con precios claros, Asesora Dulce y pedido directo por WhatsApp.',
    image: '/portfolio/menis-cake-desktop.webp',
    alt: "Vista real del catálogo interactivo de Meñi's Cake en Santa Clara desarrollado por Studio Lexair",
    metrics: ['Funciona sin internet (PWA)', 'Pedidos directo a WhatsApp'],
    href: `${BAZAR_PRIMARY_URL}/menis-cake`,
    ctaLabel: 'Ver en el Bazar',
  },
] as const;

type ShowcaseId = (typeof HERO_SHOWCASES)[number]['id'];

function Hero() {
  const [selectedRubro, setSelectedRubro] = useState<string>(() => {
    try {
      const r = new URLSearchParams(window.location.search).get('rubro')?.toLowerCase() ?? '';
      return HERO_RUBROS.find((x) => x.id.includes(r) && r.length > 2)?.id ?? '';
    } catch {
      return '';
    }
  });
  const [showcaseId, setShowcaseId] = useState<ShowcaseId>('tienda-cuba');
  const activeRubro = HERO_RUBROS.find((x) => x.id === selectedRubro);
  const activeShot = HERO_SHOWCASES.find((s) => s.id === showcaseId) ?? HERO_SHOWCASES[0];

  const handleSelectRubro = (r: (typeof HERO_RUBROS)[number]) => {
    setSelectedRubro((cur) => {
      const next = cur === r.id ? '' : r.id;
      if (next) setShowcaseId(r.showcase);
      return next;
    });
  };

  return (
    <section className="hero hero--wolf" aria-labelledby="landing-title">
      <div className="hero__wolf-bg" aria-hidden="true" />
      <div className="container hero__grid">
        <div className="hero__inner">
          <div className="hero__wolf-banner">
            <img src={logoSquareInline} alt="" width={54} height={54} className="hero__wolf-emblem" />
            <div className="hero__wolf-meta">
              <span className="hero__wolf-kicker">{LANDING_BADGE}</span>
              <a href={BAZAR_PRIMARY_URL} target="_blank" rel="noopener noreferrer" className="hero-promo-pill">
                <span className="hero-promo-pill__dot" aria-hidden="true" />
                <span>Bazar · 7 días gratis → 2.500 CUP/mes</span>
                <Icon name="arrow" size={12} />
              </a>
            </div>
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
            <a className="btn btn--primary btn--lg hero__btn-cyan" href="#soluciones">
              Ver las 3 formas de empezar
            </a>
            <a className="btn btn--ghost btn--lg hero__btn-glass" href={BAZAR_PRIMARY_URL} target="_blank" rel="noopener noreferrer">
              Explorar Bazar en vivo
            </a>
            <a className="btn btn--whatsapp btn--lg" href={GENERIC_LINK} target="_blank" rel="noopener noreferrer">
              <Icon name="whatsapp" size={18} /> WhatsApp directo
            </a>
          </div>
          <p className="hero__template-hint">
            <a href="#configurador">
              Armar mi solución a medida en 1 minuto <Icon name="arrow" size={14} />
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
          <div className="hero-showcase hero-showcase--wolf" aria-label="Escaparate real de proyectos desarrollados por Studio Lexair">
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
                  <span className="is-promo">En línea hoy</span>
                </div>
              </div>
              {activeShot.href.startsWith('http') ? (
                <a href={activeShot.href} target="_blank" rel="noopener noreferrer" className="btn btn--primary btn--small hero-showcase__action hero__btn-cyan">
                  {activeShot.ctaLabel} <Icon name="arrow" size={14} />
                </a>
              ) : (
                <Link to={activeShot.href} className="btn btn--primary btn--small hero-showcase__action hero__btn-cyan">
                  {activeShot.ctaLabel} <Icon name="arrow" size={14} />
                </Link>
              )}
            </figcaption>
          </div>
        </figure>
      </div>
      <div className="container hero__modes-wrap">
        <div className="hero__modes-strip" aria-label="Resumen rápido de las 3 rutas">
          <a href={BAZAR_PRIMARY_URL} target="_blank" rel="noopener noreferrer" className="hero-mode-pill">
            <span className="hero-mode-pill__num">01</span>
            <div>
              <strong>Bazar Studio Lexair</strong>
              <span>7 días gratis · 2.500 CUP/mes</span>
            </div>
            <Icon name="arrow" size={14} />
          </a>
          <a href="#soluciones" className="hero-mode-pill is-highlight">
            <span className="hero-mode-pill__num">02</span>
            <div>
              <strong>Tienda Única + Bazar</strong>
              <span>Desde 12.000 CUP inicial (3× menor)</span>
            </div>
            <Icon name="arrow" size={14} />
          </a>
          <a href="#configurador" className="hero-mode-pill">
            <span className="hero-mode-pill__num">03</span>
            <div>
              <strong>Solución a Medida · Pago Único</strong>
              <span>Desde 36.000 CUP · 100 % tuya</span>
            </div>
            <Icon name="arrow" size={14} />
          </a>
        </div>
      </div>
    </section>
  );
}

function TrustStrip({ summary }: { summary: ReviewSummary }) {
  const projects = useProjects();
  return (
    <section className="trust-strip" aria-label="Indicadores de Studio Lexair">
      <div className="container trust-strip__grid">
        <a href={BAZAR_PRIMARY_URL} target="_blank" rel="noopener noreferrer" className="trust-strip__item">
          <span className="trust-strip__icon"><Icon name="store" size={18} /></span>
          <div>
            <strong>Bazar Studio Lexair</strong>
            <span>7 días gratis → 2.500 CUP/mes</span>
          </div>
        </a>
        <a href="#soluciones" className="trust-strip__item">
          <span className="trust-strip__icon"><Icon name="bolt" size={18} /></span>
          <div>
            <strong>Tienda Única + Bazar</strong>
            <span>Inicial 3× menos (desde 12.000 CUP)</span>
          </div>
        </a>
        <a href="#repositorio" className="trust-strip__item">
          <span className="trust-strip__icon"><Icon name="grid" size={18} /></span>
          <div>
            <strong>{projects.length} proyectos en línea</strong>
            <span>Míralos en vivo en móvil o PC</span>
          </div>
        </a>
        <a href="#condiciones" className="trust-strip__item">
          <span className="trust-strip__icon"><Icon name="shield_check" size={18} /></span>
          <div>
            <strong>
              {summary.count >= 2
                ? `${summary.average.toFixed(1)} / 5 (${summary.count} reseñas)`
                : 'Pago único sin cuotas'}
            </strong>
            <span>
              {summary.count >= 2
                ? 'Opiniones de cuentas reales'
                : 'Tu tienda y datos 100 % tuyos'}
            </span>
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
            Tu negocio no es una plantilla repetida.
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

function TrustGuarantees() {
  return (
    <section id="condiciones" className="section section--tight" aria-labelledby="garantias-title">
      <div className="container">
        <header className="section-head section-head--center">
          <span className="eyebrow-pill">Reglas claras</span>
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
            <h2 id="cierre-title">¿Quieres empezar con los 7 días gratis o armar tu Tienda Única?</h2>
            <p>Escríbenos hoy por WhatsApp y elegimos contigo la ruta más rentable para tu negocio.</p>
            <div className="btn-row center" style={{ justifyContent: 'center' }}>
              <a className="btn btn--primary btn--lg" href={GENERIC_LINK} target="_blank" rel="noopener noreferrer">
                <Icon name="whatsapp" size={18} /> Escribir por WhatsApp
              </a>
              <a className="btn btn--ghost btn--lg" href={BAZAR_PRIMARY_URL} target="_blank" rel="noopener noreferrer">
                Ver Bazar Studio Lexair
              </a>
            </div>
            <p className="final__contact" data-copiable="true">
              <a href={`mailto:${BRAND.email}`}>{BRAND.email}</a>
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function LandingPage() {
  const rates = useRates();
  const [currency, setCurrency] = useState<Currency>('CUP');
  const rate = rateFor(currency, rates);
  const [builderMode, setBuilderMode] = useState<BuilderMode>('unica_bazar');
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
    if (summary.count < 2) {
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
      <div id="precios" className="container home-currency-wrap">
        <CurrencySwitch value={currency} onChange={setCurrency} mlcAvailable={rates.mlc !== null} />
      </div>
      <SolutionsShowcase
        currency={currency}
        rate={rate}
        onSelectCustomBuilder={(m) => setBuilderMode(m)}
      />
      <BentoOneplace />
      <Comparison />
      <Configurator preferredMode={builderMode} />
      <Repository />
      {summary.count >= 2 && <ReviewsSection reviews={reviews} onReviewsChanged={setReviews} />}
      <EmbajadoresTeaser />
      <Rubros />
      <TrustGuarantees />
      <FinalCta />
    </>
  );
}
