import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AccordionItem } from './components/Accordion';
import { Configurator } from './components/Configurator';
import { ContactForm } from './components/ContactForm';
import { GlyphTile, PhaseArt, type GlyphTone } from './components/Art';
import { Icon } from './components/Icon';
import { CarePlan, PlanCards, PlanCompare, PlanToolbar } from './components/Plans';
import { CalculadoraRetorno, DiagnosticoTres, DobleEspejo, PersonalizadorNegocio } from './components/SalesTools';
import { QuotesSection } from './components/Quotes';
import { CYCLES, DEFAULT_OPTION, PLAN_PRICING, type PaymentOption } from './data/pricing';
import { rateFor, type Currency } from './lib/currency';
import { useRates } from './data/settings';
import { Repository } from './components/Repository';
import { Reveal } from './components/Reveal';
import {
  BRAND, CANCELLATION, CHANGE_TYPES, CLIENT_MATERIAL, COMMUNITY_LINKS, EXTRA_COSTS, FAQ_ITEMS, INCLUDED_ALWAYS,
  NEVER_INCLUDED, OWNERSHIP, PAYMENT_SPLIT, PROCESS_STEPS, SCOPE_NOTE, SERVICES, STAR_SERVICES, WARRANTY, whatsappLink,
} from './content';
import { formatCup, type RepoPlan } from './data/repo';
import { usePlans } from './data/useRepoData';
import { LandingPage } from './LandingPage';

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
          <p>Cuéntanos tu proyecto por WhatsApp.</p>
        </div>
        <div className="btn-row">
          <a className="btn btn--whatsapp" href={whatsappLink('Hola, quiero información sobre un proyecto con Studio Lexair.')} target="_blank" rel="noopener noreferrer">
            Escribir por WhatsApp
          </a>
          <Link to="/planes" className="btn btn--ghost">Ver planes</Link>
        </div>
      </div>
    </section>
  );
}

// Bloque desplegable con icono: lista larga sin muro de texto.
function Disclosure({ title, tone = 'cyan', icon, open = false, children }: { title: string; tone?: GlyphTone; icon: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="acc" open={open}>
      <summary>
        <GlyphTile name={icon} tone={tone} size={20} />
        <span>{title}</span>
        <Icon name="chevron" size={18} />
      </summary>
      <div className="acc__body">{children}</div>
    </details>
  );
}

function CheckList({ items }: { items: readonly string[] }) {
  return (
    <ul className="check-list">
      {items.map((i) => (
        <li key={i}>
          <Icon name="check" size={16} /> {i}
        </li>
      ))}
    </ul>
  );
}

// ---------- Inicio (portada) ----------
export { LandingPage as HomePage };

// ---------- Servicios ----------
const SERVICE_PROMISES: { title: string; text: string; icon: string; tone: GlyphTone }[] = [
  { title: 'Diseño único', text: 'Tu marca y tus colores, sin plantillas repetidas.', icon: 'sparkle', tone: 'blue' },
  { title: 'Ligero en datos', text: 'Carga rápido y sigue disponible sin conexión.', icon: 'bolt', tone: 'blue' },
  { title: 'Control total', text: 'Tu propia base de datos y panel privado.', icon: 'shield', tone: 'mint' },
];

export function ServicesPage() {
  return (
    <>
      <Hero eyebrow="Servicios" title="Lo que tu negocio" highlight="gana con nosotros">
        <p className="lead">Soluciones pensadas para vender más y ahorrar tiempo.</p>
      </Hero>

      <section className="section">
        <div className="container">
          <ul className="svc-grid">
            {STAR_SERVICES.map((s) => (
              <li key={s.id} className={`svc-card svc-card--${s.tone}`}>
                <GlyphTile name={s.glyph} tone={s.tone} size={26} />
                <h2 className="h3">{s.title}</h2>
                <p className="svc-card__pitch">{s.pitch}</p>
                <ul className="svc-card__list">
                  {s.bullets.map((b) => (
                    <li key={b}>
                      <Icon name="check" size={16} /> {b}
                    </li>
                  ))}
                </ul>
                <Link className="text-link" to="/contacto">
                  Quiero algo así <Icon name="arrow" size={14} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section section--alt section--tight">
        <div className="container">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">En cada proyecto</h2>
          </header>
          <ul className="promise-grid">
            {SERVICE_PROMISES.map((p) => (
              <li key={p.title}>
                <Reveal>
                  <div className="promise">
                    <GlyphTile name={p.icon} tone={p.tone} size={24} />
                    <h3 className="h3">{p.title}</h3>
                    <p>{p.text}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
          <div className="more-services">
            <p className="eyebrow-pill">También desarrollamos</p>
            <ul className="chips-list">
              {SERVICES.map((s) => (
                <li key={s.id} className="chip">
                  <Icon name={s.icon} size={14} /> {s.title}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}

// ---------- Planes ----------
const PLAN_TOOL_TABS = [
  { id: 'diag', label: 'Diagnóstico en 3 pasos' },
  { id: 'espejo', label: 'Simulador en vivo' },
  { id: 'calc', label: 'Calculadora' },
  { id: 'vista', label: 'Vista con tu nombre' },
] as const;

export function PlansPage() {
  const plans = usePlans();
  const rates = useRates();
  const [currency, setCurrency] = useState<Currency>('CUP');
  const rate = rateFor(currency, rates);
  const [option, setOption] = useState<PaymentOption>(DEFAULT_OPTION);
  const [activeTool, setActiveTool] = useState<(typeof PLAN_TOOL_TABS)[number]['id']>('diag');

  return (
    <>
      <Hero eyebrow="Planes" title="Elige tu plan," highlight="con precio claro en CUP">
        <p className="lead">Cuatro niveles para empezar o escalar cuando lo necesites.</p>
      </Hero>

      <section className="section" aria-label="Los cuatro planes">
        <div className="container">
          <PlanToolbar plans={plans} currency={currency} rate={rate} onChange={setCurrency} option={option} onOptionChange={setOption} mlcAvailable={rates.mlc !== null} />
          <PlanCards plans={plans} currency={currency} rate={rate} option={option} />
        </div>
      </section>

      <section className="section section--alt" id="comparativa" aria-labelledby="comparativa-title">
        <div className="container">
          <header className="section-head section-head--center">
            <span className="eyebrow-pill">Comparativa</span>
            <h2 id="comparativa-title" className="section-title section-title--sm">Qué incluye cada plan</h2>
          </header>
          <Reveal>
            <PlanCompare plans={plans} option={option} />
          </Reveal>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          <CarePlan />
        </div>
      </section>

      <Configurator />

      <section className="section section--tight" aria-label="Herramientas para elegir">
        <div className="container">
          <header className="section-head section-head--center">
            <span className="eyebrow-pill">Herramientas</span>
            <h2 className="section-title section-title--sm">Calcula o prueba antes de decidir</h2>
          </header>
          <div className="tool-tabs" role="tablist" aria-label="Herramientas interactivas">
            {PLAN_TOOL_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeTool === t.id}
                className={`seg__btn${activeTool === t.id ? ' is-on' : ''}`}
                onClick={() => setActiveTool(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          {activeTool === 'diag' && <DiagnosticoTres />}
          {activeTool === 'espejo' && <DobleEspejo />}
          {activeTool === 'calc' && <CalculadoraRetorno />}
          {activeTool === 'vista' && <PersonalizadorNegocio />}
        </div>
      </section>

      <section className="section section--alt" aria-label="Cotización oficial con folio">
        <div className="container">
          <QuotesSection plans={plans} />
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
      <Hero eyebrow="Proceso" title="Cuatro fases," highlight="con tu visto bueno">
        <p className="lead">Avances visibles y entrega llave en mano.</p>
      </Hero>

      <section className="section">
        <div className="container">
          <ol className="tl">
            {PROCESS_STEPS.map((step, i) => (
              <li key={step.title} className="tl__item">
                <span className="tl__node" aria-hidden="true">{i + 1}</span>
                <Reveal>
                  <article className="tl__card card">
                    <div className="tl__art">
                      <PhaseArt index={i} />
                    </div>
                    <div className="tl__body">
                      <h2 className="h3">{step.title}</h2>
                      <p className="tl__headline">{step.headline}</p>
                      <ul className="check-list">
                        {step.details.map((d) => (
                          <li key={d}>
                            <Icon name="check" size={16} /> {d}
                          </li>
                        ))}
                      </ul>
                      <div className="tl__meta">
                        <span className="pill">{step.payment}</span>
                        <span className="muted small">{step.advancesWhen}</span>
                      </div>
                    </div>
                  </article>
                </Reveal>
              </li>
            ))}
          </ol>
          <div className="notice notice--info mt">
            <p><strong>Plazo:</strong> la fecha de entrega se fija por escrito en la fase 1 según el alcance.</p>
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
      <Hero eyebrow="Condiciones" title="Reglas claras" highlight="antes de empezar">
        <p className="lead">Qué incluye, cómo se paga y qué pasa en cada caso.</p>
      </Hero>

      <section className="section">
        <div className="container">
          <div className="cond-note card">
            <GlyphTile name="doc" tone="blue" size={24} />
            <p>{SCOPE_NOTE}</p>
          </div>

          <div className="cond-grid">
            <article className="card cond-card">
              <GlyphTile name="check" tone="mint" size={22} />
              <h2 className="h3">Siempre incluido</h2>
              <CheckList items={INCLUDED_ALWAYS} />
            </article>

            <article className="card cond-card">
              <GlyphTile name="pin" tone="blue" size={22} />
              <h2 className="h3">Pagos por fases</h2>
              <p className="muted small">Con recibo en cada pago.</p>
              <div className="pay-bar" role="img" aria-label="Pagos: 50 por ciento al confirmar y 50 por ciento en la entrega">
                {PAYMENT_SPLIT.map((p) => (
                  <span key={p.moment} className="pay-bar__seg" style={{ flexGrow: p.share }}>
                    <strong>{p.share} %</strong>
                    <small>{p.moment}</small>
                  </span>
                ))}
              </div>
            </article>

            <article className="card cond-card">
              <GlyphTile name="lock" tone="blue" size={22} />
              <h2 className="h3">Propiedad</h2>
              <ul className="own-list">
                {OWNERSHIP.map((o) => (
                  <li key={o.title}>
                    <strong>{o.title}</strong>
                    <span className="muted small">{o.text}</span>
                  </li>
                ))}
              </ul>
            </article>

            <article className="card cond-card">
              <GlyphTile name="shield" tone="blue" size={22} />
              <h2 className="h3">Garantía</h2>
              <div className="split-note">
                <div>
                  <strong className="ok-text">Cubre</strong>
                  <p className="muted small">{WARRANTY.covers}</p>
                </div>
                <div>
                  <strong className="no-text">No cubre</strong>
                  <p className="muted small">{WARRANTY.excludes}</p>
                </div>
              </div>
            </article>
          </div>

          <div className="cond-grid cond-grid--3">
            {CHANGE_TYPES.map((c) => (
              <article key={c.type} className="card cond-card">
                <span className="pill">{c.cost}</span>
                <h3 className="h3">{c.type}</h3>
                <p className="muted small">{c.examples}</p>
              </article>
            ))}
          </div>
          <div className="cond-grid">
            {CANCELLATION.map((c) => (
              <article key={c.who} className="card cond-card">
                <GlyphTile name="cross" tone="blue" size={20} />
                <h3 className="h3">Cancelación · {c.who}</h3>
                <p className="muted small">{c.result}</p>
              </article>
            ))}
          </div>

          <div className="acc-list">
            <Disclosure title="No incluido por defecto" tone="blue" icon="cross">
              <ul className="muted-list">
                {NEVER_INCLUDED.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </Disclosure>
            <Disclosure title="Costos adicionales" tone="blue" icon="receipt">
              <ul className="cost-list">
                {EXTRA_COSTS.map((c) => (
                  <li key={c.item}>
                    <span>{c.item}</span>
                    <strong>{c.cost}</strong>
                  </li>
                ))}
              </ul>
            </Disclosure>
            <Disclosure title="Lo que entregas tú para empezar" tone="blue" icon="doc">
              <CheckList items={CLIENT_MATERIAL} />
            </Disclosure>
          </div>
        </div>
      </section>
      <CtaBanner />
    </>
  );
}

// ---------- FAQ ----------
function priceAnswer(plans: RepoPlan[]): string {
  const parts = plans.map((p) => {
    const pr = PLAN_PRICING[p.code];
    const mensual = CYCLES[0].id;
    if (!pr) return `${p.name} ${formatCup(p.price_cup)} (pago único)`;
    return `${p.name} ${formatCup(p.price_cup)} de pago único, o pago inicial de ${formatCup(pr.inicial)} y cuota mensual de ${formatCup(pr.cuota[mensual])} para renovar hosting y dominio`;
  });
  return `${parts.join('. ')}. Los contratos a medida se cotizan según los módulos que elijas.`;
}

export function FaqPage() {
  const plans = usePlans();
  const items = [
    { q: '¿Cuánto cuesta cada plan?', a: priceAnswer(plans) },
    ...FAQ_ITEMS,
  ];
  return (
    <>
      <Hero eyebrow="Preguntas frecuentes" title="Respuestas" highlight="claras y directas">
        <p className="lead">Si no encuentras la tuya, escríbenos por WhatsApp.</p>
      </Hero>
      <section className="section">
        <div className="container narrow">
          {items.map((item, i) => (
            <AccordionItem key={item.q} question={item.q} answer={item.a} defaultOpen={i === 0} />
          ))}
          <div className="notice notice--info mt">
            <p>¿Tienes otra pregunta? <a href={whatsappLink()} target="_blank" rel="noopener noreferrer">Escríbenos por WhatsApp</a>.</p>
          </div>
        </div>
      </section>
    </>
  );
}

// ---------- Contacto ----------
export function ContactPage() {
  const channels = [
    { icon: 'whatsapp', tone: 'mint' as const, label: 'WhatsApp', text: BRAND.whatsappDisplay, href: whatsappLink(), hint: 'Respuesta en el día.' },
    { icon: 'mail', tone: 'blue' as const, label: 'Correo', text: BRAND.email, href: `mailto:${BRAND.email}`, hint: 'Propuestas y documentos.' },
    { icon: 'globe', tone: 'blue' as const, label: 'Web', text: BRAND.siteUrl.replace('https://', ''), href: BRAND.siteUrl, hint: 'Proyectos y planes.' },
    { icon: 'chat', tone: 'blue' as const, label: 'Canal de WhatsApp', text: 'Seguir el canal', href: COMMUNITY_LINKS.channel, hint: 'Novedades.' },
  ];
  return (
    <>
      <Hero eyebrow="Contacto" title="Hablemos de" highlight="tu proyecto">
        <p className="lead">Escríbenos por WhatsApp o déjanos tu mensaje.</p>
      </Hero>
      <section className="section">
        <div className="container contact-grid">
          <ul className="cc-list">
            {channels.map((c) => (
              <li key={c.label} className="cc-card">
                <GlyphTile name={c.icon} tone={c.tone} size={24} />
                <div>
                  <strong>{c.label}</strong>
                  <a href={c.href} target="_blank" rel="noopener noreferrer">{c.text}</a>
                  <small className="muted">{c.hint}</small>
                </div>
              </li>
            ))}
          </ul>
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
      <Hero eyebrow="Portafolio" title="Proyectos" highlight="en vivo">
        <p className="lead">Pruébalos en celular, tablet o PC.</p>
      </Hero>
      <Repository showHeader={false} />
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
          <p>Responsable: Studio Lexair ({BRAND.responsible}). Contacto: WhatsApp {BRAND.whatsappDisplay} o {BRAND.email}.</p>
          <h2>Datos que recogemos</h2>
          <p>Nombre, correo, teléfono, nombre del negocio y mensaje cuando envías formularios o cotizaciones (conservadas 7 días).</p>
          <h2>Uso y almacenamiento</h2>
          <p>Se usan únicamente para responder tu consulta o gestionar tu proyecto. Sin señal, quedan temporalmente en tu navegador hasta sincronizarse. No se venden ni se usan para publicidad.</p>
          <h2>Embajadores y recomendaciones</h2>
          <p>Los enlaces con <code>?from=</code> y <code>?ref=</code> guardan un identificador durante 30 días. Los datos de cobro de embajadores (tarjeta CUP y teléfono) van cifrados; la web solo muestra los últimos 4 dígitos. Se conservan 6 meses tras la última actividad.</p>
          <h2>Tus derechos</h2>
          <p>Puedes pedir acceso, corrección o eliminación escribiendo a WhatsApp o a {BRAND.email}.</p>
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

