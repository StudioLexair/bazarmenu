import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { GlyphTile, type GlyphTone } from './components/Art';
import { Configurator } from './components/Configurator';
import { Icon } from './components/Icon';
import { Repository } from './components/Repository';
import { STAR_SERVICES, whatsappLink } from './content';
import { formatCup, planLink } from './data/repo';
import { useRates } from './data/settings';
import { usePlans, useProjects } from './data/useRepoData';
import { formatReference, type Currency } from './lib/currency';
import {
  DOC_INFOS,
  buildDocumentModel,
  generateLivePdfBlob,
  liveInstallmentsFor,
  livePdfFilename,
  type DocId,
  type DocTheme,
} from './lib/livePdf';
import { Hero } from './Pages';

// ---------- Resumen comercial (una sola página, interactivo y sincronizado en vivo) ----------

const HOW_WE_START = [
  { title: 'Escribes por WhatsApp', text: 'Cuentas qué vende tu negocio y qué quieres automatizar.', icon: 'whatsapp' },
  { title: 'Definimos tu sistema', text: 'Acordamos pantallas y solución adaptada a tu negocio.', icon: 'panel' },
  { title: 'Propuesta cerrada', text: 'Alcance claro y precio confirmado por escrito.', icon: 'doc' },
  { title: 'Desarrollo por fases', text: 'Pruebas avances reales antes de pasar de fase.', icon: 'layers' },
  { title: 'Entrega llave en mano', text: 'Publicación, capacitación y todas las claves a tu nombre.', icon: 'rocket' },
] as const;

const TIES: { title: string; badge: string; text: string; icon: string; tone: GlyphTone; to: string }[] = [
  { title: 'Pagos por fases', badge: '50 % / 50 %', text: '50 % al confirmar y 50 % en la entrega (o inicial + cuotas de renovación).', icon: 'pin', tone: 'blue', to: '/condiciones' },
  { title: 'Propiedad al pago final', badge: 'Tienda 100 % tuya', text: 'Tienda operando, marca y base de datos a tu nombre (sin entrega de código fuente).', icon: 'lock', tone: 'blue', to: '/condiciones' },
  { title: 'Cancelación clara', badge: 'Sin letra pequeña', text: 'Reglas transparentes en cada etapa.', icon: 'shield', tone: 'mint', to: '/condiciones' },
];

const STAR_IMAGES: Record<string, string> = {
  catalogos: '/brand/servicios/catalogos.webp',
  bots: '/brand/servicios/bots.webp',
  sistemas: '/brand/servicios/sistemas.webp',
  apps: '/brand/servicios/apps.webp',
};

export function ResumenPage() {
  const plans = usePlans();
  const projects = useProjects();
  const rates = useRates();

  const [activeSvc, setActiveSvc] = useState<string>(STAR_SERVICES[0].id);
  const [planCurrency, setPlanCurrency] = useState<Currency>('CUP');
  const [planPayMode, setPlanPayMode] = useState<'unico' | 'inicial'>('unico');
  const [howStep, setHowStep] = useState(0);
  const [howAuto, setHowAuto] = useState(true);
  const [doc, setDoc] = useState<DocId>('comparacion');
  const [theme, setTheme] = useState<DocTheme>('claro');
  const [pdfFeedback, setPdfFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!howAuto) return;
    const id = window.setInterval(() => {
      setHowStep((s) => (s + 1) % HOW_WE_START.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, [howAuto]);

  const stats = useMemo(
    () => [
      { value: String(projects.length), label: 'Proyectos en línea', icon: 'globe', tone: 'blue' as GlyphTone, href: '#resumen-portafolio' },
      { value: String(plans.length), label: 'Planes en CUP', icon: 'cart', tone: 'blue' as GlyphTone, href: '#resumen-planes' },
      { value: '4', label: 'Fases aprobadas', icon: 'layers', tone: 'blue' as GlyphTone, href: '#resumen-proceso' },
      { value: '100 %', label: 'Diseño propio', icon: 'sparkle', tone: 'mint' as GlyphTone, href: '#resumen-documentos' },
    ],
    [projects.length, plans.length],
  );

  const selectedSvc = STAR_SERVICES.find((s) => s.id === activeSvc) ?? STAR_SERVICES[0];
  const docModel = useMemo(
    () => buildDocumentModel(doc, { plans, projects, rates }),
    [doc, plans, projects, rates],
  );
  const howPercent = (howStep / (HOW_WE_START.length - 1)) * 100;

  const formatPlanValue = (cup: number) =>
    planCurrency === 'CUP' ? formatCup(cup) : formatReference(cup, 'USD', rates.usd);

  const handleDownloadPdf = () => {
    try {
      const blob = generateLivePdfBlob(doc, theme, { plans, projects, rates });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = livePdfFilename(doc, theme);
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 6000);
      setPdfFeedback(`PDF generado en vivo: ${livePdfFilename(doc, theme)}.`);
    } catch {
      setPdfFeedback('No pudimos generar el PDF en este navegador.');
    }
  };

  const handleOpenPdf = () => {
    try {
      const blob = generateLivePdfBlob(doc, theme, { plans, projects, rates });
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 15000);
      setPdfFeedback(null);
    } catch {
      setPdfFeedback('No pudimos abrir el PDF en una pestaña nueva.');
    }
  };

  return (
    <>
      <Hero eyebrow="Resumen comercial" title="Tu proyecto," highlight="en una sola página">
        <p className="lead">Servicios, precios vigentes, proceso y documentos PDF en vivo.</p>
      </Hero>

      <section className="section section--tight">
        <div className="container">
          <ul className="grid grid-4 stat-row" aria-label="Cifras de Studio Lexair">
            {stats.map((s) => (
              <li key={s.label}>
                <a className="card stat-card stat-card--link" href={s.href}>
                  <GlyphTile name={s.icon} tone={s.tone} size={20} />
                  <strong className="stat-value">{s.value}</strong>
                  <span className="muted">{s.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section section--alt section--tight">
        <div className="container">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Qué desarrollamos</h2>
            <p className="section-sub">Toca una solución para explorar qué incluye.</p>
          </header>
          <ul className="resumen-services" role="tablist" aria-label="Servicios destacados">
            {STAR_SERVICES.map((s) => {
              const active = s.id === selectedSvc.id;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`resumen-service${active ? ' is-active' : ''}`}
                    onClick={() => setActiveSvc(s.id)}
                  >
                    {STAR_IMAGES[s.id] ? (
                      <span className="resumen-service__art">
                        <img className="resumen-service__img" src={STAR_IMAGES[s.id]} alt="" width={240} height={156} loading="lazy" decoding="async" />
                      </span>
                    ) : (
                      <GlyphTile name={s.glyph} tone={s.tone} size={22} />
                    )}
                    <span className="resumen-service__title">{s.title}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="card resumen-service-detail" role="tabpanel" key={selectedSvc.id}>
            <div className="resumen-service-detail__main">
              {STAR_IMAGES[selectedSvc.id] ? (
                <span className="resumen-service-detail__art">
                  <img src={STAR_IMAGES[selectedSvc.id]} alt="" width={140} height={96} loading="lazy" decoding="async" />
                </span>
              ) : (
                <GlyphTile name={selectedSvc.glyph} tone={selectedSvc.tone} size={22} />
              )}
              <div>
                <h3 className="h3">{selectedSvc.title}</h3>
                <p className="muted small">{selectedSvc.pitch}</p>
              </div>
            </div>
            <ul className="resumen-service-detail__bullets">
              {selectedSvc.bullets.map((b) => (
                <li key={b}><Icon name="check" size={15} /> {b}</li>
              ))}
            </ul>
            <Link className="btn btn--ghost btn--small" to="/servicios">Ver todos los servicios</Link>
          </div>
        </div>
      </section>

      <section id="resumen-planes" className="section section--tight">
        <div className="container">
          <header className="section-head section-head--center">
            <span className="eyebrow-pill">Tarifas en vivo</span>
            <h2 className="section-title section-title--sm">Planes vigentes en CUP</h2>
          </header>
          <div className="resumen-plan-controls">
            <div className="seg" role="group" aria-label="Moneda del resumen">
              {(['CUP', 'USD'] as const).map((c) => (
                <button key={c} type="button" className={`seg__btn${planCurrency === c ? ' is-on' : ''}`} aria-pressed={planCurrency === c} onClick={() => setPlanCurrency(c)}>
                  {c === 'CUP' ? 'CUP oficial' : 'USD (ref.)'}
                </button>
              ))}
            </div>
            <div className="seg" role="group" aria-label="Modalidad en resumen">
              <button type="button" className={`seg__btn${planPayMode === 'unico' ? ' is-on' : ''}`} aria-pressed={planPayMode === 'unico'} onClick={() => setPlanPayMode('unico')}>
                Pago único
              </button>
              <button type="button" className={`seg__btn${planPayMode === 'inicial' ? ' is-on' : ''}`} aria-pressed={planPayMode === 'inicial'} onClick={() => setPlanPayMode('inicial')}>
                Inicial + cuotas
              </button>
            </div>
          </div>
          <ul className="resumen-plans-grid">
            {plans.map((pl) => {
              const inst = liveInstallmentsFor(pl);
              const displayed = planPayMode === 'inicial' && inst ? inst.inicial : pl.price_cup;
              return (
                <li key={pl.code} className={`card resumen-plan-card${pl.badge ? ' is-popular' : ''}`}>
                  <div className="resumen-plan-card__top">
                    <span className="muted small">Plan {pl.position}</span>
                    {pl.badge && <span className="pill">{pl.badge}</span>}
                  </div>
                  <h3 className="h3">{pl.name}</h3>
                  <strong className="resumen-plan-card__price">{formatPlanValue(displayed)}</strong>
                  <p className="muted small">
                    {planPayMode === 'inicial' && inst
                      ? `Inicial + ${formatPlanValue(inst.cuota.mensual)} / mes`
                      : pl.subtitle}
                  </p>
                  <a className="text-link" href={planLink(pl)} target="_blank" rel="noopener noreferrer">
                    Solicitar <Icon name="arrow" size={14} />
                  </a>
                </li>
              );
            })}
          </ul>
          <div className="center mt-s">
            <Link className="btn btn--ghost" to="/planes">Comparar planes y cuotas</Link>
          </div>
        </div>
      </section>

      <div id="resumen-portafolio">
        <Repository compact />
      </div>
      <div className="center mt-s">
        <Link className="btn btn--ghost" to="/portafolio">Ver portafolio completo</Link>
      </div>

      <section id="resumen-proceso" className="section section--tight">
        <div className="container narrow-center">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Cómo empezamos</h2>
            <div className="resumen-how-meta">
              <span className="amb-teaser__pill">Paso {howStep + 1} de {HOW_WE_START.length}</span>
              <button
                type="button"
                className={`amb-pipe-toggle${howAuto ? ' is-live' : ''}`}
                aria-pressed={howAuto}
                onClick={() => setHowAuto((v) => !v)}
              >
                <span className="amb-pipe-toggle__dot" aria-hidden="true" />
                {howAuto ? 'Recorrido activo · Pausar' : 'Reanudar recorrido'}
              </button>
            </div>
          </header>
          <div className="how-stepper">
            <div className="how-stepper__rail" aria-hidden="true">
              <span className="how-stepper__fill" style={{ width: `${howPercent}%` }} />
            </div>
            <div className="how-tabs" role="tablist" aria-label="Pasos para empezar">
              {HOW_WE_START.map((s, i) => (
                <button
                  key={s.title}
                  type="button"
                  role="tab"
                  aria-selected={i === howStep}
                  aria-label={`Paso ${i + 1}: ${s.title}`}
                  className={`how-tab${i < howStep ? ' is-done' : ''}${i === howStep ? ' is-active' : ''}`}
                  onClick={() => {
                    setHowStep(i);
                    setHowAuto(false);
                  }}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          </div>
          <div className="card how-panel" role="tabpanel" key={howStep}>
            <div className="how-panel__head">
              <GlyphTile name={HOW_WE_START[howStep].icon} tone={howStep === 0 ? 'mint' : 'blue'} size={22} />
              <div>
                <h3 className="h3">{HOW_WE_START[howStep].title}</h3>
                <p>{HOW_WE_START[howStep].text}</p>
              </div>
            </div>
            <div className="how-panel__nav">
              <button
                type="button"
                className="btn btn--ghost btn--small"
                disabled={howStep === 0}
                onClick={() => {
                  setHowStep((s) => Math.max(0, s - 1));
                  setHowAuto(false);
                }}
              >
                Anterior
              </button>
              {howStep === 0 && (
                <a className="btn btn--primary btn--small" href={whatsappLink('Hola Yolexis, quiero iniciar mi proyecto con Studio Lexair.')} target="_blank" rel="noopener noreferrer">
                  Escribir ahora
                </a>
              )}
              <button
                type="button"
                className="btn btn--ghost btn--small"
                disabled={howStep === HOW_WE_START.length - 1}
                onClick={() => {
                  setHowStep((s) => Math.min(HOW_WE_START.length - 1, s + 1));
                  setHowAuto(false);
                }}
              >
                Siguiente
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--alt section--tight">
        <div className="container">
          <ul className="ties-grid">
            {TIES.map((t) => (
              <li key={t.title}>
                <Link to={t.to} className="card tie-card">
                  <div className="tie-card__head">
                    <GlyphTile name={t.icon} tone={t.tone} size={22} />
                    <span className="pill">{t.badge}</span>
                  </div>
                  <h3 className="h3">{t.title}</h3>
                  <p className="muted small">{t.text}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="resumen-documentos" className="section section--tight">
        <div className="container">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Documentos PDF</h2>
            <p className="doc-live-badge">
              <span className="doc-live-badge__dot" aria-hidden="true" />
              Sincronizado en vivo · {docModel.liveSummary}
            </p>
          </header>
          <div className="doc-tabs" role="tablist" aria-label="Documentos">
            {DOC_INFOS.map((d) => (
              <button
                key={d.id}
                type="button"
                role="tab"
                aria-selected={d.id === doc}
                className={`doc-tab ${d.id === doc ? 'is-active' : ''}`}
                onClick={() => {
                  setDoc(d.id);
                  setPdfFeedback(null);
                }}
              >
                {d.title}
              </button>
            ))}
          </div>
          <div className="card doc-viewer">
            <div className="doc-viewer__head">
              <div>
                <h3 className="h3">{docModel.meta.title}</h3>
                <p className="muted">{docModel.meta.desc}</p>
              </div>
              <div className="btn-row doc-actions">
                <div className="theme-switch" role="group" aria-label="Versión del documento">
                  <button type="button" className={theme === 'claro' ? 'is-active' : ''} aria-pressed={theme === 'claro'} onClick={() => setTheme('claro')}>Clara</button>
                  <button type="button" className={theme === 'oscuro' ? 'is-active' : ''} aria-pressed={theme === 'oscuro'} onClick={() => setTheme('oscuro')}>Oscura</button>
                </div>
                <button type="button" className="btn btn--ghost btn--small" onClick={handleOpenPdf}>
                  <Icon name="eye" size={15} /> Abrir PDF
                </button>
                <button type="button" className="btn btn--primary btn--small" onClick={handleDownloadPdf}>
                  <Icon name="download" size={15} /> Descargar PDF
                </button>
              </div>
            </div>

            {pdfFeedback && (
              <p className="portal-note portal-note--ok" role="status">{pdfFeedback}</p>
            )}

            <article
              className={`doc-sheet doc-sheet--${theme}`}
              aria-label={`Vista previa: ${docModel.meta.title}, versión ${theme}`}
            >
              <div className="doc-sheet__bar" aria-hidden="true" />
              <header className="doc-sheet__header">
                <span className="doc-sheet__eyebrow">STUDIO LEXAIR · {docModel.meta.code} · {docModel.dateLabel}</span>
                <h4 className="doc-sheet__title">{docModel.meta.title}</h4>
                <p className="doc-sheet__lead">{docModel.meta.lead}</p>
                <div className="doc-sheet__sync-strip">{docModel.liveSummary}</div>
              </header>

              <div className="doc-sheet__body">
                {docModel.blocks.map((block, idx) => {
                  if (block.kind === 'h2') {
                    return <h5 key={idx} className="doc-sheet__h2">{block.text}</h5>;
                  }
                  if (block.kind === 'p') {
                    return <p key={idx} className={`doc-sheet__p${block.muted ? ' is-muted' : ''}`}>{block.text}</p>;
                  }
                  if (block.kind === 'bullets') {
                    return (
                      <ul key={idx} className="doc-sheet__list">
                        {block.items.map((item) => <li key={item}>{item}</li>)}
                      </ul>
                    );
                  }
                  if (block.kind === 'callout') {
                    return (
                      <div key={idx} className="doc-sheet__callout">
                        <strong>{block.title}</strong>
                        <p>{block.text}</p>
                      </div>
                    );
                  }
                  return (
                    <div key={idx} className="doc-sheet__table-wrap">
                      <table className="doc-sheet__table">
                        <thead>
                          <tr>
                            {block.headers.map((h) => <th key={h} scope="col">{h}</th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {block.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => <td key={cIdx}>{cell}</td>)}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })}
              </div>

              <footer className="doc-sheet__footer">
                <span>{docModel.footerNote}</span>
                <span>Versión {theme}</span>
              </footer>
            </article>
          </div>
        </div>
      </section>

      <Configurator />
    </>
  );
}
