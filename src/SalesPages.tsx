import { useState } from 'react';
import { Link } from 'react-router-dom';
import { GlyphTile, type GlyphTone } from './components/Art';
import { Configurator } from './components/Configurator';
import { Repository } from './components/Repository';
import { STAR_SERVICES } from './content';
import { Hero } from './Pages';

// ---------- Resumen comercial (una sola página, con datos en vivo) ----------

const DOWNLOADS = [
  { id: 'comparacion', title: 'Comparación de planes', desc: 'Los cuatro planes y los contratos a medida, línea por línea.' },
  { id: 'fases', title: 'Fases del proyecto', desc: 'Qué recibes en cada fase y cuándo apruebas.' },
  { id: 'alcance-condiciones', title: 'Alcance y condiciones', desc: 'Qué incluye, qué no, pagos, garantía, cancelación y propiedad.' },
] as const;

const HOW_WE_START = [
  { title: 'Me escribes por WhatsApp', text: 'Cuéntame qué hace tu negocio y qué quieres resolver. Sin tecnicismos y sin compromiso.' },
  { title: 'Definimos tu negocio juntos', text: 'Revisamos los detalles por WhatsApp o desde el configurador para proponerte algo real, no genérico.' },
  { title: 'Te propongo un alcance', text: 'Con el mapa de pantallas y el precio confirmado por escrito. Si te conviene algo más sencillo, te lo digo.' },
  { title: 'Firmamos y desarrollo por fases', text: 'Con avances que puedes abrir y probar. Ninguna fase avanza sin tu aprobación.' },
  { title: 'Revisas, ajustamos y entrego', text: 'Pruebas, capacitación, publicación y traspaso de todas las claves a tu nombre.' },
];

const STATS = [
  { value: '6', label: 'Proyectos publicados' },
  { value: '4', label: 'Planes claros' },
  { value: '4', label: 'Fases con tu visto bueno' },
  { value: '100 %', label: 'Diseño propio' },
];

const TIES: { title: string; text: string; icon: string; tone: GlyphTone; to: string }[] = [
  { title: 'Pagos por fases', text: '50 % al confirmar y 50 % en la entrega. Con pago inicial + cuotas, el inicial se paga al confirmar y cada cuota se paga completa en su periodo.', icon: 'pin', tone: 'violet', to: '/condiciones' },
  { title: 'Propiedad al pago final', text: 'El sistema, el código y las claves pasan a tu nombre.', icon: 'lock', tone: 'cyan', to: '/condiciones' },
  { title: 'Cancelación clara', text: 'Lo que pasa en cada fase, por escrito y sin letra pequeña.', icon: 'cross', tone: 'blue', to: '/condiciones' },
];

export function ResumenPage() {
  const [howStep, setHowStep] = useState(0);
  const [doc, setDoc] = useState<(typeof DOWNLOADS)[number]['id']>('comparacion');
  const [theme, setTheme] = useState<'oscuro' | 'claro'>('oscuro');
  const docInfo = DOWNLOADS.find((d) => d.id === doc) ?? DOWNLOADS[0];
  const pdfPath = `/docs/${doc}-${theme}.pdf`;

  return (
    <>
      <Hero eyebrow="Resumen comercial" title="Tu proyecto," highlight="en una sola página">
        <p className="lead">Qué construimos, cómo trabajamos y cuánto cuesta empezar. Todo lo importante, sin vueltas.</p>
      </Hero>

      <section className="section">
        <div className="container">
          <ul className="grid grid-4 stat-row" aria-label="Cifras de Studio Lexair">
            {STATS.map((s) => (
              <li key={s.label} className="card stat-card">
                <strong className="stat-value">{s.value}</strong>
                <span className="muted">{s.label}</span>
              </li>
            ))}
          </ul>
          <p className="muted center narrow-center mt">Yolexis, desarrollador Full Stack. Creo páginas, aplicaciones y sistemas completos: lo que ve tu cliente, el servidor y la base de datos.</p>
        </div>
      </section>

      <section className="section section--alt">
        <div className="container">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Qué desarrollo</h2>
          </header>
          <ul className="resumen-services">
            {STAR_SERVICES.map((s) => (
              <li key={s.id} className="resumen-service">
                <GlyphTile name={s.glyph} tone={s.tone} size={24} />
                <span>{s.title}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Repository compact />
      <div className="center mt-s">
        <Link className="btn btn--ghost" to="/portafolio">Ver todo el portafolio</Link>
      </div>

      <section className="section">
        <div className="container narrow-center">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Cómo empezamos</h2>
            <p className="muted">Toca cada paso para ver qué pasa.</p>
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

      <section className="section section--alt">
        <div className="container">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Condiciones en claro</h2>
          </header>
          <ul className="ties-grid">
            {TIES.map((t) => (
              <li key={t.title}>
                <Link to={t.to} className="card tie-card">
                  <GlyphTile name={t.icon} tone={t.tone} size={24} />
                  <h3 className="h3">{t.title}</h3>
                  <p className="muted small">{t.text}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <header className="section-head section-head--center">
            <h2 className="section-title section-title--sm">Documentos para descargar</h2>
            <p className="muted">Cada documento sale en versión oscura y clara.</p>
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
                  <button type="button" className={theme === 'oscuro' ? 'is-active' : ''} aria-pressed={theme === 'oscuro'} onClick={() => setTheme('oscuro')}>Oscura</button>
                  <button type="button" className={theme === 'claro' ? 'is-active' : ''} aria-pressed={theme === 'claro'} onClick={() => setTheme('claro')}>Clara</button>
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
