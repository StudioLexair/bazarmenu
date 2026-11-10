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
import { BotSimulator } from './components/BotSimulator';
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
          <p>Escríbenos por WhatsApp y en la misma conversación definimos tu proyecto.</p>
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
  { title: 'Diseño 100 % único', text: 'Ninguna plantilla repetida: tu marca, tus colores y tu forma de vender.', icon: 'sparkle', tone: 'violet' },
  { title: 'Rápido en mala conexión', text: 'Pensado para datos móviles lentos. Lo esencial carga primero y sigue disponible sin conexión.', icon: 'bolt', tone: 'cyan' },
  { title: 'Control total', text: 'Tus datos en tu propia base de datos. Tú decides quién ve y cambia cada cosa.', icon: 'shield', tone: 'mint' },
];

export function ServicesPage() {
  return (
    <>
      <Hero eyebrow="Servicios" title="Lo que tu negocio" highlight="gana con nosotros">
        <p className="lead">Cuatro soluciones pensadas para vender más, atender sin esperas y tener el control.</p>
      </Hero>

      <section className="section">
        <div className="container">
          <ul className="svc-grid">
            {STAR_SERVICES.map((s) => (
              <li key={s.id} className={`svc-card svc-card--${s.tone}`}>
                <GlyphTile name={s.glyph} tone={s.tone} size={30} />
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

      <section className="section section--alt">
        <div className="container">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Lo que hace diferente cada proyecto</h2>
          </header>
          <ul className="promise-grid">
            {SERVICE_PROMISES.map((p) => (
              <li key={p.title}>
                <Reveal>
                  <div className="promise">
                    <GlyphTile name={p.icon} tone={p.tone} size={26} />
                    <h3 className="h3">{p.title}</h3>
                    <p>{p.text}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
          <div className="more-services">
            <p className="eyebrow-pill">También hacemos</p>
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
export function PlansPage() {
  const plans = usePlans();
  const rates = useRates();
  const [currency, setCurrency] = useState<Currency>('CUP');
  const rate = rateFor(currency, rates);
  const [option, setOption] = useState<PaymentOption>(DEFAULT_OPTION);
  return (
    <>
      <Hero eyebrow="Planes" title="Elige tu plan," highlight="con precio claro en CUP">
        <p className="lead">Cuatro niveles para empezar pequeño o crecer sin cambiar de proveedor. Puedes subir de nivel cuando quieras.</p>
      </Hero>

      <section className="section" aria-label="Los cuatro planes">
        <div className="container">
          <PlanToolbar plans={plans} currency={currency} rate={rate} onChange={setCurrency} option={option} onOptionChange={setOption} mlcAvailable={rates.mlc !== null} />
          <PlanCards plans={plans} currency={currency} rate={rate} option={option} />
        </div>
      </section>

      <section className="section section--alt" aria-labelledby="sim-title">
        <div className="container">
          <header className="section-head section-head--center">
            <span className="eyebrow-pill"><Icon name="bot" size={14} /> Bot Vendedor IA</span>
            <h2 id="sim-title" className="section-title section-title--sm">Prueba cómo atiende un bot a tus clientes</h2>
            <p className="lead">Elige un tipo de negocio. Los productos y precios son de ejemplo.</p>
          </header>
          <BotSimulator />
        </div>
      </section>

      <section className="section section--alt" id="comparativa" aria-labelledby="comparativa-title">
        <div className="container">
          <header className="section-head section-head--center">
            <span className="eyebrow-pill">
              <Icon name="layers" size={14} /> Comparativa
            </span>
            <h2 id="comparativa-title" className="section-title section-title--sm">Compara los cuatro planes de un vistazo</h2>
          </header>
          <Reveal>
            <PlanCompare plans={plans} option={option} />
          </Reveal>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <CarePlan />
        </div>
      </section>

      <Configurator />
      <section className="section" aria-label="Herramientas para elegir">
        <div className="container">
          <DiagnosticoTres />
          <DobleEspejo />
          <CalculadoraRetorno />
          <PersonalizadorNegocio />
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
      <Hero eyebrow="Proceso de trabajo" title="Cuatro fases," highlight="tú apruebas cada una">
        <p className="lead">Velocidad, transparencia y entrega llave en mano. Ningún paso avanza sin tu visto bueno.</p>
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
                        <span className="muted small">Avanza cuando: {step.advancesWhen}</span>
                      </div>
                    </div>
                  </article>
                </Reveal>
              </li>
            ))}
          </ol>
          <div className="notice notice--info mt">
            <p>
              <strong>¿Cuánto demora?</strong> La fecha se escribe en el acuerdo al terminar la primera fase, cuando ya sabemos qué construir.
            </p>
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
      <Hero eyebrow="Alcance y condiciones" title="Claridad" highlight="antes de empezar">
        <p className="lead">Qué incluye, qué se cotiza aparte y cómo te protegemos. Sin letra pequeña.</p>
      </Hero>

      <section className="section">
        <div className="container">
          <div className="cond-note card">
            <GlyphTile name="doc" tone="blue" size={26} />
            <p>{SCOPE_NOTE}</p>
          </div>

          <div className="cond-grid">
            <article className="card cond-card">
              <GlyphTile name="check" tone="mint" size={24} />
              <h2 className="h3">Siempre incluido</h2>
              <p className="muted small">En cualquier plan.</p>
              <Disclosure title={`Ver los ${INCLUDED_ALWAYS.length} puntos`} tone="mint" icon="check" open>
                <CheckList items={INCLUDED_ALWAYS} />
              </Disclosure>
            </article>

            <article className="card cond-card">
              <GlyphTile name="pin" tone="violet" size={24} />
              <h2 className="h3">Pagos por fases</h2>
              <p className="muted small">Cada pago tiene su recibo firmado.</p>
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
              <GlyphTile name="lock" tone="cyan" size={24} />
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
              <GlyphTile name="shield" tone="blue" size={24} />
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

          <header className="section-head section-head--left">
            <h2 className="section-title section-title--sm">Cambios y cancelación</h2>
          </header>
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
                <GlyphTile name="cross" tone="violet" size={22} />
                <h3 className="h3">{c.who}</h3>
                <p className="muted small">{c.result}</p>
              </article>
            ))}
          </div>

          <header className="section-head section-head--left">
            <h2 className="section-title section-title--sm">Detalles</h2>
          </header>
          <div className="acc-list">
            <Disclosure title="Lo que nunca incluimos sin cotización aparte" tone="violet" icon="cross">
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
            <Disclosure title="Lo que debes entregar tú" tone="cyan" icon="doc">
              <CheckList items={CLIENT_MATERIAL} />
            </Disclosure>
          </div>

          <div className="notice notice--info mt">
            <p>Esta información resume las condiciones de Studio Lexair. Lo que vale es el acuerdo firmado con cada cliente.</p>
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
    { icon: 'whatsapp', tone: 'mint' as const, label: 'WhatsApp', text: BRAND.whatsappDisplay, href: whatsappLink(), hint: 'Respuesta el mismo día o al siguiente.' },
    { icon: 'mail', tone: 'cyan' as const, label: 'Correo', text: BRAND.email, href: `mailto:${BRAND.email}`, hint: 'Para documentos y propuestas.' },
    { icon: 'globe', tone: 'blue' as const, label: 'Web', text: BRAND.siteUrl.replace('https://', ''), href: BRAND.siteUrl, hint: 'Proyectos y planes.' },
    { icon: 'chat', tone: 'violet' as const, label: 'Canal de WhatsApp', text: 'Seguir el canal', href: COMMUNITY_LINKS.channel, hint: 'Novedades y proyectos.' },
  ];
  return (
    <>
      <Hero eyebrow="Contacto" title="Hablemos de" highlight="tu proyecto">
        <p className="lead">Escríbenos por WhatsApp o déjanos tu mensaje. Lo guardamos aunque no haya señal.</p>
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
      <Hero eyebrow="Portafolio" title="Proyectos" highlight="que puedes probar">
        <p className="lead">Abre cada uno aquí mismo y cambia entre celular, tableta y PC.</p>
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
          <h2>Datos que se recogen</h2>
          <p>Los que escribes en los formularios de contacto, del formulario inicial, del configurador y de los botones de plan: nombre, correo, teléfono, nombre del negocio y el mensaje.</p>
          <h2>Dónde se guardan</h2>
          <p>
            Se guardan en la base de datos de Studio Lexair para responder tu consulta. Si no hay conexión, se quedan temporalmente en tu navegador
            («pendientes») y se envían solos al volver la red; al enviarse, se borran de tu navegador.
          </p>
          <h2>Datos del navegador</h2>
          <p>
            La web guarda en tu navegador los planes y proyectos para cargar más rápido, y los recursos para funcionar sin conexión. Esa caché no contiene
            datos personales.
          </p>
          <h2>WhatsApp</h2>
          <p>Cuando pulsas un botón de WhatsApp, el mensaje se envía a través de WhatsApp y se rige por sus propias condiciones.</p>
          <h2>Cotizaciones</h2>
          <p>
            Si generas una cotización, guardamos tu nombre, tu número de WhatsApp, el plan y los montos durante 7 días para
            poder atenderla. Para consultarla usas el folio y los últimos 4 dígitos de tu WhatsApp; nunca mostramos tu nombre ni tu número.
          </p>
          <h2>Enlaces de recomendación</h2>
          <p>
            Si llegas desde el sello de un negocio cliente (un enlace con <code>?from=</code>), guardamos ese nombre de proyecto en tu navegador
            durante 30 días. Si después escribes una consulta, la asociamos a ese negocio para saber qué clientes nos traen nuevos interesados.
            No guardamos nada más de tu visita.
          </p>
          <h2>Programa de embajadores</h2>
          <p>
            Si te registras como embajador, guardamos tu nombre, tu teléfono, el titular de tu tarjeta CUP y el número de tu tarjeta. Estos datos se
            guardan cifrados. Después de guardarlos, la web solo te muestra los últimos 4 dígitos. El número completo lo copia el administrador únicamente
            cuando hay una comisión aprobada pendiente de transferir, y cada copia queda registrada.
          </p>
          <p>
            Cuando alguien entra con tu enlace de embajador (un enlace con <code>?ref=</code>), guardamos en su navegador un identificador aleatorio
            durante 30 días. En la base de datos guardamos ese identificador, una huella de la dirección IP (un código calculado con una sal secreta, no la
            dirección original) y el tipo de navegador. Si la persona deja sus datos en la web, su consulta se asocia a ese embajador.
          </p>
          <p>
            Solo el administrador ve estos datos técnicos. El embajador ve el número de visitas, el número de personas distintas, sus clientes referidos
            (nombre y negocio) y el estado de cada uno. Nunca ve la huella del IP ni el número completo de la tarjeta.
          </p>
          <p>
            Estos datos se usan para saber qué clientes llegaron por cada embajador y para pagar las comisiones. No se usan para publicidad ni se venden.
          </p>
          <p>
            <strong>Plazo de conservación:</strong> guardamos los datos de visitas y de embajadores durante 6 meses desde la última actividad. Pasado ese
            plazo se eliminan o se anonimizan. Los registros de pagos se conservan lo que exija la normativa aplicable.
          </p>
          <p>
            <strong>Base legal:</strong> la ejecución del programa y el pago de comisiones (contrato), tu consentimiento al registrarte como embajador,
            y el interés legítimo de Studio Lexair para atribuir clientes y prevenir abusos en los enlaces.
          </p>
          <h2>Directorio de negocios</h2>
          <p>Solo aparecen negocios que dieron su consentimiento por escrito y que Studio Lexair verificó.</p>
          <h2>Finalidad</h2>
          <p>Responder tu consulta comercial. No se usan para publicidad ni se venden a terceros.</p>
          <h2>Confidencialidad</h2>
          <p>Studio Lexair no comparte con nadie los precios, los clientes ni la información interna de los proyectos.</p>
          <h2>Tus derechos</h2>
          <p>Puedes pedir acceso, corrección o eliminación de tus datos escribiendo por WhatsApp o al correo {BRAND.email}.</p>
          <p className="muted small">Texto preliminar pendiente de revisión legal antes de su publicación definitiva.</p>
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

