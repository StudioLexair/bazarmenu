import { useState } from 'react';
import { Link } from 'react-router-dom';
import { GlyphTile, type GlyphTone } from './components/Art';
import { Configurator } from './components/Configurator';
import { Repository } from './components/Repository';
import { STAR_SERVICES } from './content';
import { Hero } from './Pages';

// ---------- Resumen comercial (una sola página, directo al grano) ----------

const DOWNLOADS = [
  { id: 'comparacion', title: 'Comparación de planes', desc: 'Planes y módulos a medida.' },
  { id: 'fases', title: 'Fases del proyecto', desc: 'Entregas y aprobaciones.' },
  { id: 'alcance-condiciones', title: 'Alcance y condiciones', desc: 'Pagos, garantía y propiedad.' },
] as const;

const HOW_WE_START = [
  { title: 'Escribes por WhatsApp', text: 'Cuentas qué vende tu negocio y qué quieres automatizar.' },
  { title: 'Definimos tu sistema', text: 'Acordamos pantallas y solución adaptada a tu negocio.' },
  { title: 'Propuesta cerrada', text: 'Alcance claro y precio confirmado por escrito.' },
  { title: 'Desarrollo por fases', text: 'Pruebas avances reales antes de pasar de fase.' },
  { title: 'Entrega llave en mano', text: 'Publicación, capacitación y todas las claves a tu nombre.' },
];

const STATS = [
  { value: '6', label: 'Proyectos en línea' },
  { value: '4', label: 'Planes en CUP' },
  { value: '4', label: 'Fases aprobadas' },
  { value: '100 %', label: 'Diseño propio' },
];

const TIES: { title: string; text: string; icon: string; tone: GlyphTone; to: string }[] = [
  { title: 'Pagos por fases', text: '50 % al confirmar y 50 % en la entrega (o inicial + cuotas de renovación).', icon: 'pin', tone: 'blue', to: '/condiciones' },
  { title: 'Propiedad al pago final', text: 'Código, base de datos y claves a tu nombre.', icon: 'lock', tone: 'blue', to: '/condiciones' },
  { title: 'Cancelación clara', text: 'Sin letra pequeña en ninguna fase.', icon: 'cross', tone: 'blue', to: '/condiciones' },
];

export function ResumenPage() {
  const [howStep, setHowStep] = useState(0);
  const [doc, setDoc] = useState<(typeof DOWNLOADS)[number]['id']>('comparacion');
  const [theme, setTheme] = useState<'claro' | 'oscuro'>('claro');
  const docInfo = DOWNLOADS.find((d) => d.id === doc) ?? DOWNLOADS[0];
  const pdfPath = `/docs/${doc}-${theme}.pdf`;

  return (
    <>
      <Hero eyebrow="Resumen comercial" title="Tu proyecto," highlight="en una sola página">
        <p className="lead">Servicios, precios, proceso y documentos descargables.</p>
      </Hero>

      <section className="section section--tight">
        <div className="container">
          <ul className="grid grid-4 stat-row" aria-label="Cifras de Studio Lexair">
            {STATS.map((s) => (
              <li key={s.label} className="card stat-card">
                <strong className="stat-value">{s.value}</strong>
                <span className="muted">{s.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section section--alt section--tight">
        <div className="container">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Qué desarrollamos</h2>
          </header>
          <ul className="resumen-services">
            {STAR_SERVICES.map((s) => (
              <li key={s.id} className="resumen-service">
                <GlyphTile name={s.glyph} tone={s.tone} size={22} />
                <span>{s.title}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Repository compact />
      <div className="center mt-s">
        <Link className="btn btn--ghost" to="/portafolio">Ver portafolio completo</Link>
      </div>

      <section className="section section--tight">
        <div className="container narrow-center">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Cómo empezamos</h2>
          </header>
          <div className="how-tabs" role="tablist" aria-label="Pasos para empezar">
            {HOW_WE_START.map((s, i) => (
              <button
                key={s.title}
                type="button"
                role="tab"
                aria-selected={i === howStep}
                className={`how-tab ${i === howStep ? 'is-active' : ''}`}
                onClick={() => setHowStep(i)}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <div className="card how-panel" role="tabpanel">
            <h3 className="h3">{HOW_WE_START[howStep].title}</h3>
            <p>{HOW_WE_START[howStep].text}</p>
          </div>
        </div>
      </section>

      <section className="section section--alt section--tight">
        <div className="container">
          <ul className="ties-grid">
            {TIES.map((t) => (
              <li key={t.title}>
                <Link to={t.to} className="card tie-card">
                  <GlyphTile name={t.icon} tone={t.tone} size={22} />
                  <h3 className="h3">{t.title}</h3>
                  <p className="muted small">{t.text}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section section--tight">
        <div className="container">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Documentos PDF</h2>
          </header>
          <div className="doc-tabs" role="tablist" aria-label="Documentos">
            {DOWNLOADS.map((d) => (
              <button
                key={d.id}
                type="button"
                role="tab"
                aria-selected={d.id === doc}
                className={`doc-tab ${d.id === doc ? 'is-active' : ''}`}
                onClick={() => setDoc(d.id)}
              >
                {d.title}
              </button>
            ))}
          </div>
          <div className="card doc-viewer">
            <div className="doc-viewer__head">
              <div>
                <h3 className="h3">{docInfo.title}</h3>
                <p className="muted">{docInfo.desc}</p>
              </div>
              <div className="btn-row doc-actions">
                <div className="theme-switch" role="group" aria-label="Versión del documento">
                  <button type="button" className={theme === 'claro' ? 'is-active' : ''} aria-pressed={theme === 'claro'} onClick={() => setTheme('claro')}>Clara</button>
                  <button type="button" className={theme === 'oscuro' ? 'is-active' : ''} aria-pressed={theme === 'oscuro'} onClick={() => setTheme('oscuro')}>Oscura</button>
                </div>
                <a className="btn btn--primary btn--small" href={pdfPath} download>Descargar PDF</a>
              </div>
            </div>
            <object key={pdfPath} data={pdfPath} type="application/pdf" className="pdf-preview" aria-label={`Vista previa: ${docInfo.title}, versión ${theme}`}>
              <p>Tu navegador no muestra la vista previa. <a href={pdfPath}>Abrir el PDF</a>.</p>
            </object>
          </div>
        </div>
      </section>

      <Configurator />
    </>
  );
}
