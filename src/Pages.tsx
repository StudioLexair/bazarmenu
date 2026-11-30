import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AccordionItem } from './components/Accordion';
import { Configurator } from './components/Configurator';
import { SolutionsShowcase } from './components/SolutionsShowcase';
import { ContactForm } from './components/ContactForm';
import { GlyphTile, PhaseArt, type GlyphTone } from './components/Art';
import { Icon } from './components/Icon';
import { CarePlan, PlanCards, PlanCompare, PlanToolbar, PlansPromoBanner } from './components/Plans';
import { PlansIdleNudge } from './components/PlansIdleNudge';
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
import { effectiveInstallmentCup, effectivePlanPriceCup, formatCup, type RepoPlan } from './data/repo';
import { usePlans } from './data/useRepoData';
import { liveInstallmentsFor } from './lib/livePdf';
import { LandingPage } from './LandingPage';
import { ControlMapButton, ControlMapModal } from './components/ControlMapModal';
import { useControlBindings } from './lib/controlMap';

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

const SERVICE_META: Record<string, { img: string; alt: string; planCode?: RepoPlan['code']; tag: string; flow: [string, string, string] }> = {
  catalogos: {
    img: '/brand/servicios/catalogos.webp',
    alt: 'Catálogo web y móvil conectado con pedidos por WhatsApp',
    planCode: 'avanzada',
    tag: 'Ideal para vender más',
    flow: ['Cliente explora catálogo', 'Elige variantes y cantidad', 'Pedido llega a WhatsApp'],
  },
  bots: {
    img: '/brand/servicios/bots.webp',
    alt: 'Asistente automatizado con chat inteligente activo 24/7',
    planCode: 'bots',
    tag: 'Atención automática',
    flow: ['Pregunta a cualquier hora', 'Bot responde con tus precios', 'Guarda datos del interesado'],
  },
  sistemas: {
    img: '/brand/servicios/sistemas.webp',
    alt: 'Panel administrativo con base de datos, inventario y estadísticas',
    planCode: 'sistema',
    tag: 'Control total',
    flow: ['Registras venta o entrada', 'Stock y caja se actualizan', 'Consultas reportes al día'],
  },
  apps: {
    img: '/brand/servicios/apps.webp',
    alt: 'Aplicación adaptable e instalable en PC, tableta y móvil',
    tag: 'Sin tiendas externas',
    flow: ['Abres la web una vez', 'Instalas directo al inicio', 'Funciona rápida sin conexión'],
  },
};

const SERVICE_EXTRAS: Record<string, { badge: string; benefit: string }> = {
  android: { badge: 'APK / App directa', benefit: 'Instalación directa en teléfonos Android sin comisiones de tienda y con datos sincronizados.' },
  windows: { badge: 'Escritorio offline', benefit: 'Instalador para PC en recepción o almacén, rápido incluso sin conexión permanente.' },
  web: { badge: 'Carga ultraligera', benefit: 'Optimizada para redes móviles lentas, con botones claros y contacto en un toque.' },
  systems: { badge: 'Arquitectura propia', benefit: 'Frontend, servidor y base de datos diseñados juntos para tu flujo exacto.' },
  data: { badge: 'Tiempo real', benefit: 'Tablas seguras, copias ordenadas e integraciones con notificaciones automáticas.' },
  users: { badge: 'Roles y permisos', benefit: 'Cada vendedor o encargado ve únicamente lo que corresponde a su función.' },
  admin: { badge: 'Panel privado', benefit: 'Actualiza precios, catálogo, pedidos y mensajes sin depender de terceros.' },
  publish: { badge: 'Llave en mano', benefit: 'Dejamos tu dominio, certificado SSL y soporte inicial listos para operar.' },
};

export function ServicesPage() {
  const plans = usePlans();
  const [openFlow, setOpenFlow] = useState<string>('catalogos');
  const [selectedExtra, setSelectedExtra] = useState<string>(SERVICES[0].id);
  const activeService = SERVICES.find((s) => s.id === selectedExtra) ?? SERVICES[0];
  const extraDetail = SERVICE_EXTRAS[activeService.id];

  return (
    <>
      <Hero eyebrow="Servicios" title="Lo que tu negocio" highlight="gana con nosotros">
        <p className="lead">Soluciones pensadas para vender más y ahorrar tiempo.</p>
      </Hero>

      <section className="section">
        <div className="container">
          <ul className="svc-grid">
            {STAR_SERVICES.map((s) => {
              const meta = SERVICE_META[s.id];
              const matchedPlan = meta?.planCode ? plans.find((p) => p.code === meta.planCode) : undefined;
              const isOpen = openFlow === s.id;
              return (
                <li key={s.id} className={`svc-card svc-card--${s.tone}${isOpen ? ' is-focused' : ''}`}>
                  {meta && (
                    <div className="svc-card__art">
                      <img src={meta.img} alt={meta.alt} width={360} height={220} loading="lazy" decoding="async" />
                      <span className="svc-card__pill">
                        {matchedPlan ? `Desde ${formatCup(matchedPlan.price_cup)}` : meta.tag}
                      </span>
                    </div>
                  )}
                  <div className="svc-card__head">
                    <GlyphTile name={s.glyph} tone={s.tone} size={24} />
                    <h2 className="h3">{s.title}</h2>
                  </div>
                  <p className="svc-card__pitch">{s.pitch}</p>
                  <ul className="svc-card__list">
                    {s.bullets.map((b) => (
                      <li key={b}>
                        <Icon name="check" size={16} /> {b}
                      </li>
                    ))}
                  </ul>
                  {meta && (
                    <div className="svc-card__flow-wrap">
                      <button
                        type="button"
                        className="svc-flow-btn"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFlow(isOpen ? '' : s.id)}
                      >
                        <Icon name="bolt" size={15} />
                        <span>{isOpen ? 'Ocultar recorrido' : 'Ver cómo funciona en vivo'}</span>
                        <Icon name="chevron" size={15} />
                      </button>
                      {isOpen && (
                        <ol className="svc-flow-steps" aria-label={`Flujo de ${s.title}`}>
                          {meta.flow.map((stepText, idx) => (
                            <li key={stepText}>
                              <span className="svc-flow-num">{idx + 1}</span>
                              <span>{stepText}</span>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  )}
                  <div className="svc-card__foot">
                    <Link className="text-link" to="/contacto">
                      Quiero algo así <Icon name="arrow" size={14} />
                    </Link>
                    {matchedPlan && (
                      <Link className="svc-card__plan-link" to="/planes">
                        Ver {matchedPlan.name}
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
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
          <div className="more-services card">
            <div className="more-services__head">
              <div>
                <p className="eyebrow-pill">También desarrollamos</p>
                <h3 className="h3">Explora otras soluciones a medida</h3>
              </div>
              <span className="muted small">Selecciona una capacidad para ver detalles</span>
            </div>
            <div className="chips-list" role="tablist" aria-label="Otras capacidades técnicas">
              {SERVICES.map((s) => {
                const active = s.id === activeService.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`chip chip--btn${active ? ' is-active' : ''}`}
                    onClick={() => setSelectedExtra(s.id)}
                  >
                    <Icon name={s.icon} size={14} /> {s.title}
                  </button>
                );
              })}
            </div>
            <div className="svc-explorer__panel" role="tabpanel" key={activeService.id}>
              <GlyphTile name={activeService.icon} tone="blue" size={24} />
              <div className="svc-explorer__body">
                <div className="svc-explorer__title-row">
                  <strong>{activeService.title}</strong>
                  {extraDetail && <span className="pill">{extraDetail.badge}</span>}
                </div>
                <p>{activeService.description} {extraDetail?.benefit ?? ''}</p>
              </div>
              <a
                className="btn btn--primary btn--small"
                href={whatsappLink(`Hola Yolexis, me interesa desarrollar: ${activeService.title}.`)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Cotizar por WhatsApp
              </a>
            </div>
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
  const [toolMapOpen, setToolMapOpen] = useState(false);

  const toolControls = useControlBindings(
    [
      { id: 'tool.diag', scope: 'herramientas', group: 'Herramientas de /planes', label: 'Diagnóstico en 3 pasos', description: 'Cambia a la herramienta de diagnóstico rápido.', defaultKey: 'Alt+1', onRun: () => setActiveTool('diag') },
      { id: 'tool.espejo', scope: 'herramientas', group: 'Herramientas de /planes', label: 'Simulador en vivo', description: 'Prueba la consola del dueño frente a la tienda del cliente.', defaultKey: 'Alt+2', onRun: () => setActiveTool('espejo') },
      { id: 'tool.calc', scope: 'herramientas', group: 'Herramientas de /planes', label: 'Calculadora de retorno', description: 'Estima ventas y recuperación según tus consultas.', defaultKey: 'Alt+3', onRun: () => setActiveTool('calc') },
      { id: 'tool.vista', scope: 'herramientas', group: 'Herramientas de /planes', label: 'Vista con tu nombre', description: 'Previsualiza la web personalizada con el nombre de tu negocio.', defaultKey: 'Alt+4', onRun: () => setActiveTool('vista') },
      { id: 'tool.quote', scope: 'herramientas', group: 'Acciones en /planes', label: 'Ir a Cotización oficial', description: 'Salta directo al generador de folio de cotización.', defaultKey: 'Alt+Q', onRun: () => document.getElementById('cotizar')?.scrollIntoView({ behavior: 'smooth' }) },
      { id: 'tool.map', scope: 'herramientas', group: 'Acciones en /planes', label: 'Abrir mapa de herramientas', description: 'Muestra y permite cambiar los atajos de herramientas.', defaultKey: 'Alt+T', onRun: () => setToolMapOpen((v) => !v) },
    ],
    { paused: toolMapOpen },
  );

  const keyFor = (id: string) => toolControls.find((c) => c.id === id)?.keyCombo ?? '';

  return (
    <>
      <Hero eyebrow="Soluciones" title="Elige cómo empezar," highlight="con precio claro en CUP">
        <p className="lead">Bazar 7 días gratis, Tienda Única + Bazar con inicial 3× menor, o Pago Único a medida.</p>
      </Hero>

      <SolutionsShowcase currency={currency} rate={rate} />

      <section className="section section--alt" aria-label="Referencias modulares">
        <div className="container">
          <header className="section-head section-head--center">
            <span className="eyebrow-pill">Referencias modulares</span>
            <h2 className="section-title section-title--sm">Alcances de pago único o inicial 3× menor + cuotas</h2>
          </header>
          <PlansPromoBanner plans={plans} currency={currency} rate={rate} />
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
            <h2 id="comparativa-herramientas" className="section-title section-title--sm">Calcula o prueba antes de decidir</h2>
            <div style={{ marginTop: '0.25rem' }}>
              <ControlMapButton onClick={() => setToolMapOpen(true)} shortcut={keyFor('tool.map') || 'Alt+T'} label="Mapear herramientas" />
            </div>
          </header>
          <div className="tool-tabs" role="tablist" aria-label="Herramientas interactivas">
            {PLAN_TOOL_TABS.map((t) => {
              const hk = keyFor(`tool.${t.id}`);
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTool === t.id}
                  className={`seg__btn${activeTool === t.id ? ' is-on' : ''}`}
                  onClick={() => setActiveTool(t.id)}
                >
                  <span>{t.label}</span>
                  {hk && <kbd className="kbd-hint kbd-hint--desktop" aria-hidden="true">{hk}</kbd>}
                </button>
              );
            })}
          </div>
          {activeTool === 'diag' && <DiagnosticoTres />}
          {activeTool === 'espejo' && <DobleEspejo />}
          {activeTool === 'calc' && <CalculadoraRetorno />}
          {activeTool === 'vista' && <PersonalizadorNegocio />}
          <ControlMapModal open={toolMapOpen} onClose={() => setToolMapOpen(false)} scopeTitle="Herramientas" controls={toolControls} />
        </div>
      </section>

      <section id="cotizar" className="section section--alt" aria-label="Cotización oficial con folio">
        <div className="container">
          <QuotesSection plans={plans} />
        </div>
      </section>
      <PlansIdleNudge />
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
const CONDITION_SCENARIOS = [
  {
    id: 'ajuste',
    label: 'Cambiar foto o precio',
    badge: 'Incluido',
    tone: 'ok' as const,
    icon: 'refresh',
    title: 'Ajustes dentro de tus rondas de revisión',
    text: 'Textos, precios, colores o fotografías nuevas se aplican sin cargo adicional durante las rondas incluidas.',
  },
  {
    id: 'fallo',
    label: 'Error o botón sin respuesta',
    badge: 'Sin costo',
    tone: 'ok' as const,
    icon: 'shield_check',
    title: 'Garantía técnica activa',
    text: 'Cualquier fallo de programación o visual del sistema entregado se corrige sin costo durante el soporte acordado.',
  },
  {
    id: 'extra',
    label: 'Sumar módulo nuevo',
    badge: 'Cotización aparte',
    tone: 'blue' as const,
    icon: 'sparkle',
    title: 'Ampliación fuera del acuerdo inicial',
    text: 'Si decides agregar nuevas pantallas o módulos después de confirmar, te enviamos el presupuesto antes de construirlo.',
  },
  {
    id: 'cancel',
    label: 'Cancelación en desarrollo',
    badge: 'Entrega de avance',
    tone: 'blue' as const,
    icon: 'doc',
    title: 'Respaldo transparente ante cancelación',
    text: 'Si cancelas tú, entregamos todo lo desarrollado hasta esa fase con sus claves (sin devolución). Si cancela Studio Lexair, devolvemos el 100 %.',
  },
] as const;

export function ConditionsPage() {
  const plans = usePlans();
  const [simPlanCode, setSimPlanCode] = useState<RepoPlan['code']>('avanzada');
  const [simMode, setSimMode] = useState<'unico' | 'cuotas'>('unico');
  const [scenarioId, setScenarioId] = useState<string>(CONDITION_SCENARIOS[0].id);

  const selectedPlan = plans.find((p) => p.code === simPlanCode) ?? plans[1] ?? plans[0];
  const effectiveTotalCup = effectivePlanPriceCup(selectedPlan).finalCup;
  const halfCup = Math.round(effectiveTotalCup / 2);
  const restCup = effectiveTotalCup - halfCup;
  const rawInstallments = liveInstallmentsFor(selectedPlan);
  const installments = rawInstallments
    ? { ...rawInstallments, inicial: effectiveInstallmentCup(selectedPlan, rawInstallments.inicial) }
    : null;
  const scenario = CONDITION_SCENARIOS.find((s) => s.id === scenarioId) ?? CONDITION_SCENARIOS[0];

  return (
    <>
      <Hero eyebrow="Condiciones" title="Reglas claras" highlight="antes de empezar">
        <p className="lead">Qué incluye, cómo se paga y qué pasa en cada caso.</p>
      </Hero>

      <section className="section">
        <div className="container">
          <div className="cond-hero-strip card">
            <div className="cond-hero-strip__body">
              <div className="cond-hero-strip__head">
                <GlyphTile name="doc" tone="blue" size={24} />
                <div>
                  <span className="eyebrow-pill">Acuerdo transparente</span>
                  <h2 className="h3">Todo por escrito antes de programar</h2>
                </div>
              </div>
              <p>{SCOPE_NOTE}</p>
              <ul className="cond-hero-badges">
                <li><Icon name="check" size={15} /> Recibo en cada pago</li>
                <li><Icon name="check" size={15} /> Aprobación por fase</li>
                <li><Icon name="check" size={15} /> Tienda y datos a tu nombre</li>
              </ul>
            </div>
            <div className="cond-hero-strip__art">
              <img src="/brand/condiciones/acuerdo.webp" alt="Acuerdo verificado con división 50 y 50 y garantía técnica" width={360} height={285} decoding="async" />
            </div>
          </div>

          <div className="cond-grid">
            <article className="card cond-card">
              <div className="cond-card__head">
                <GlyphTile name="check" tone="mint" size={22} />
                <h2 className="h3">Siempre incluido</h2>
              </div>
              <CheckList items={INCLUDED_ALWAYS} />
            </article>

            <article className="card cond-card cond-card--pay">
              <div className="cond-card__head">
                <GlyphTile name="pin" tone="blue" size={22} />
                <div>
                  <h2 className="h3">Pagos por fases</h2>
                  <p className="muted small">Con recibo en cada pago. Simula tu plan:</p>
                </div>
              </div>
              <div className="cond-pay-controls">
                <div className="seg seg--wrap" role="group" aria-label="Elegir plan para simular pagos">
                  {plans.map((pl) => (
                    <button
                      key={pl.code}
                      type="button"
                      className={`seg__btn${pl.code === selectedPlan.code ? ' is-on' : ''}`}
                      aria-pressed={pl.code === selectedPlan.code}
                      onClick={() => setSimPlanCode(pl.code)}
                    >
                      {pl.name.replace('Web + Sistema de Gestión y Base de Datos', 'Sistema')}
                    </button>
                  ))}
                </div>
                <div className="seg" role="group" aria-label="Modalidad en condiciones">
                  <button type="button" className={`seg__btn${simMode === 'unico' ? ' is-on' : ''}`} aria-pressed={simMode === 'unico'} onClick={() => setSimMode('unico')}>
                    Pago único (50 / 50)
                  </button>
                  <button type="button" className={`seg__btn${simMode === 'cuotas' ? ' is-on' : ''}`} aria-pressed={simMode === 'cuotas'} onClick={() => setSimMode('cuotas')}>
                    Inicial + cuotas
                  </button>
                </div>
              </div>
              {simMode === 'unico' ? (
                <div className="pay-bar" role="img" aria-label="Pagos: 50 por ciento al confirmar y 50 por ciento en la entrega">
                  {PAYMENT_SPLIT.map((p, idx) => (
                    <span key={p.moment} className="pay-bar__seg" style={{ flexGrow: p.share }}>
                      <strong>{p.share} %</strong>
                      <small>{p.moment}</small>
                      <em className="pay-bar__cup">{formatCup(idx === 0 ? halfCup : restCup)}</em>
                    </span>
                  ))}
                </div>
              ) : (
                <div className="pay-bar pay-bar--cuotas">
                  <span className="pay-bar__seg" style={{ flexGrow: 60 }}>
                    <strong>Inicial</strong>
                    <small>Al confirmar el proyecto</small>
                    <em className="pay-bar__cup">{installments ? formatCup(installments.inicial) : formatCup(halfCup)}</em>
                  </span>
                  <span className="pay-bar__seg" style={{ flexGrow: 40 }}>
                    <strong>Mensual</strong>
                    <small>Renueva hosting y dominio</small>
                    <em className="pay-bar__cup">{installments ? formatCup(installments.cuota.mensual) : 'Según acuerdo'}</em>
                  </span>
                </div>
              )}
            </article>

            <article className="card cond-card cond-card--prop">
              <div className="cond-card__head">
                <GlyphTile name="lock" tone="blue" size={22} />
                <h2 className="h3">Propiedad</h2>
              </div>
              <div className="cond-prop-split">
                <ul className="own-list">
                  {OWNERSHIP.map((o) => (
                    <li key={o.title}>
                      <strong>{o.title}</strong>
                      <span className="muted small">{o.text}</span>
                    </li>
                  ))}
                </ul>
                <div className="cond-prop-art">
                  <img src="/brand/condiciones/propiedad.webp" alt="Llave de propiedad, carpeta de código fuente y servidor seguro" width={220} height={146} loading="lazy" decoding="async" />
                </div>
              </div>
            </article>

            <article className="card cond-card">
              <div className="cond-card__head">
                <GlyphTile name="shield" tone="blue" size={22} />
                <h2 className="h3">Garantía</h2>
              </div>
              <div className="split-note">
                <div className="warranty-box warranty-box--ok">
                  <strong className="ok-text"><Icon name="check" size={15} /> Cubre</strong>
                  <p className="muted small">{WARRANTY.covers}</p>
                </div>
                <div className="warranty-box warranty-box--no">
                  <strong className="no-text"><Icon name="cross" size={15} /> No cubre</strong>
                  <p className="muted small">{WARRANTY.excludes}</p>
                </div>
              </div>
            </article>
          </div>

          <section className="card cond-sim" aria-labelledby="cond-sim-title">
            <div className="cond-sim__head">
              <div>
                <span className="eyebrow-pill">Simulador de reglas</span>
                <h2 id="cond-sim-title" className="h3">Prueba qué aplica en cada caso</h2>
              </div>
            </div>
            <div className="cond-sim__tabs" role="tablist" aria-label="Escenarios frecuentes">
              {CONDITION_SCENARIOS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  role="tab"
                  aria-selected={sc.id === scenario.id}
                  className={`chip chip--btn${sc.id === scenario.id ? ' is-active' : ''}`}
                  onClick={() => setScenarioId(sc.id)}
                >
                  <Icon name={sc.icon} size={14} /> {sc.label}
                </button>
              ))}
            </div>
            <div className="cond-sim__result" role="tabpanel" key={scenario.id}>
              <GlyphTile name={scenario.icon} tone={scenario.tone === 'ok' ? 'mint' : 'blue'} size={24} />
              <div>
                <div className="cond-sim__title-row">
                  <strong>{scenario.title}</strong>
                  <span className={`pill${scenario.tone === 'ok' ? ' pill--ok' : ''}`}>{scenario.badge}</span>
                </div>
                <p className="muted small">{scenario.text}</p>
              </div>
            </div>
          </section>

          <div className="cond-grid cond-grid--3">
            {CHANGE_TYPES.map((c, idx) => (
              <article key={c.type} className="card cond-card">
                <div className="cond-card__head">
                  <GlyphTile name={idx === 0 ? 'refresh' : idx === 1 ? 'wrench' : 'sparkle'} tone={idx === 2 ? 'blue' : 'mint'} size={20} />
                  <span className="pill">{c.cost}</span>
                </div>
                <h3 className="h3">{c.type}</h3>
                <p className="muted small">{c.examples}</p>
              </article>
            ))}
          </div>
          <div className="cond-grid">
            {CANCELLATION.map((c, idx) => (
              <article key={c.who} className="card cond-card">
                <div className="cond-card__head">
                  <GlyphTile name={idx === 0 ? 'user' : 'shield'} tone="blue" size={20} />
                  <h3 className="h3">Cancelación · {c.who}</h3>
                </div>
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
    <section className="section state" aria-labelledby="not-found-title">
      <div className="container">
        <div className="card state-card">
          <div className="state-card__icon is-warn" aria-hidden="true">
            <Icon name="compass" size={28} />
          </div>
          <span className="state-card__pill">Error 404 · Ruta no disponible</span>
          <h1 id="not-found-title">Página no encontrada</h1>
          <p className="lead state-card__lead">
            La dirección que escribiste no existe, cambió de nombre o se movió a otra sección de Studio Lexair.
          </p>
          <div className="state-card__tips">
            <p>Prueba volver a la portada, explorar los planes vigentes o abrir el portal que necesitas.</p>
          </div>
          <div className="btn-row center state-card__actions">
            <Link to="/" className="btn btn--primary">
              <Icon name="arrow" size={16} /> Volver al inicio
            </Link>
            <Link to="/planes" className="btn btn--ghost">Ver planes</Link>
            <Link to="/stockdesk" className="btn btn--ghost">StockDesk</Link>
            <Link to="/contacto" className="btn btn--ghost">Contacto</Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LoadingState() {
  return (
    <section className="section state" role="status" aria-live="polite">
      <div className="container">
        <div className="card state-card state-card--compact">
          <div className="spinner" aria-hidden="true" />
          <span className="state-card__pill">Cargando sección</span>
          <p className="lead state-card__lead">Estamos preparando los recursos de esta vista…</p>
        </div>
      </div>
    </section>
  );
}

export function ErrorState({
  onRetry,
  onHardReload,
  kind = 'runtime',
}: {
  onRetry?: () => void;
  onHardReload?: () => void;
  kind?: 'chunk' | 'offline' | 'runtime';
}) {
  const isChunk = kind === 'chunk';
  const isOffline = kind === 'offline';

  const pillText = isChunk
    ? 'Actualización de plataforma'
    : isOffline
      ? 'Sin conexión a internet'
      : 'Incidencia temporal';

  const title = isChunk
    ? 'Hay una versión nueva lista'
    : isOffline
      ? 'No pudimos conectar con el servidor'
      : 'Algo no salió bien';

  const description = isChunk
    ? 'Publicamos mejoras recientes en Studio Lexair y esta pestaña conservaba un archivo anterior en caché.'
    : isOffline
      ? 'Tu navegador perdió conexión mientras cargaba esta sección. Reconéctate para continuar.'
      : 'No pudimos mostrar esta vista por un fallo temporal al cargar los módulos de la página.';

  const guide = isChunk
    ? 'Pulsa Actualizar y recargar para limpiar los archivos antiguos y abrir la versión vigente al instante.'
    : isOffline
      ? 'Comprueba tu Wi-Fi o datos móviles y vuelve a intentarlo sin perder tu ruta actual.'
      : 'Si el problema continúa tras reintentar, recarga limpiando caché o escríbenos directo por WhatsApp.';

  const iconName = isOffline ? 'wifiOff' : isChunk ? 'refresh' : 'alertCircle';
  const reloadNow = onHardReload ?? (() => window.location.reload());

  return (
    <section className="section state" role="alert" aria-labelledby="error-state-title">
      <div className="container">
        <div className={`card state-card state-card--${kind}`}>
          <div className={`state-card__icon is-${kind}`} aria-hidden="true">
            <Icon name={iconName} size={28} />
          </div>
          <span className={`state-card__pill is-${kind}`}>{pillText}</span>
          <h1 id="error-state-title">{title}</h1>
          <p className="lead state-card__lead">{description}</p>
          <div className="state-card__tips">
            <Icon name="shield_check" size={16} />
            <span>{guide}</span>
          </div>
          <div className="btn-row center state-card__actions">
            <button type="button" className="btn btn--primary" onClick={reloadNow}>
              <Icon name="refresh" size={16} /> Actualizar y recargar
            </button>
            {onRetry && (
              <button type="button" className="btn btn--ghost" onClick={onRetry}>
                Reintentar
              </button>
            )}
            <Link to="/" className="btn btn--ghost">Volver al inicio</Link>
            <a href={whatsappLink('Hola Studio Lexair, vi un error al abrir una sección de la web.')} target="_blank" rel="noopener noreferrer" className="btn btn--ghost">
              <Icon name="whatsapp" size={16} /> Reportar por WhatsApp
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

