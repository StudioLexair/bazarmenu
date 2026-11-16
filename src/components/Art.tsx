// Ilustraciones planas limpias (sin neón ni filtros de brillo), mini vistas animadas y capturas de planes.
import type { FeatureState, PlanCode, ProjectCategory } from '../data/repo';
import { Icon } from './Icon';

const CATEGORY_ICON: Record<ProjectCategory, string> = {
  'Web Básica': 'globe',
  'Catálogo Avanzado': 'grid2',
  'Web + Bot': 'chat',
  'Sistema BD / PWA': 'database',
  'Herramienta Digital': 'bolt',
};

// Tarjeta de respaldo para proyectos sin captura: fondo neutro y trazo limpio.
export function CategoryArt({ category }: { category: ProjectCategory }) {
  return (
    <div className="repo-art repo-art--flat" aria-hidden="true">
      <Icon name={CATEGORY_ICON[category]} size={44} />
    </div>
  );
}

const PLAN_ART: Record<PlanCode, string> = {
  basica: '/brand/plans/plan-1.webp',
  avanzada: '/brand/plans/plan-2.webp',
  bots: '/brand/plans/plan-3.webp',
  sistema: '/brand/plans/plan-4.webp',
};

export function PlanArt({ code }: { code: PlanCode }) {
  return <img className="plan-art" src={PLAN_ART[code]} width={640} height={400} alt="" loading="lazy" decoding="async" />;
}

// Comparación limpia: izquierda 3 pantallas grises iguales; derecha 3 apps en movimiento con identidad propia.
export function ComparisonVisual() {
  return (
    <div className="cmp" role="img" aria-label="Izquierda: tres diseños idénticos en gris. Derecha: tres aplicaciones en movimiento pensadas para cada negocio.">
      <div className="cmp__side cmp__side--generic">
        <p className="cmp__badge cmp__badge--muted">Plantillas repetidas</p>
        <div className="cmp__row">
          {[0, 1, 2].map((i) => (
            <svg key={i} className="cmp__phone cmp__phone--static" viewBox="0 0 120 216" aria-hidden="true" focusable="false">
              <rect x="6" y="6" width="108" height="204" rx="16" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1.6" />
              <rect x="44" y="12" width="32" height="4" rx="2" fill="#cbd5e1" />
              <rect x="16" y="26" width="88" height="12" rx="4" fill="#cbd5e1" />
              <rect x="16" y="46" width="88" height="48" rx="6" fill="#e2e8f0" />
              <rect x="16" y="102" width="40" height="34" rx="5" fill="#cbd5e1" />
              <rect x="64" y="102" width="40" height="34" rx="5" fill="#cbd5e1" />
              <rect x="16" y="144" width="88" height="12" rx="4" fill="#e2e8f0" />
              <rect x="16" y="172" width="88" height="20" rx="10" fill="#94a3b8" />
            </svg>
          ))}
        </div>
      </div>

      <div className="cmp__side cmp__side--brand">
        <p className="cmp__badge">Diseño propio StudioLexair</p>
        <div className="cmp__row cmp__row--brand">
          <figure className="cmp__item">
            <div className="cmp-screen cmp-screen--amber" aria-hidden="true">
              <div className="cmp-screen__notch" />
              <div className="cmp-screen__bar">
                <span className="cmp-dot" />
                <span className="cmp-line cmp-line--w50" />
                <span className="cmp-pill-badge">2</span>
              </div>
              <div className="cmp-screen__viewport">
                <div className="cmp-stream">
                  {[0, 1].map((dup) => (
                    <div key={dup} className="cmp-stream__group">
                      <div className="cmp-mini-hero cmp-mini-hero--amber">
                        <span className="cmp-thumb cmp-thumb--warm" />
                        <div>
                          <span className="cmp-line cmp-line--dark" />
                          <span className="cmp-line cmp-line--sub" />
                        </div>
                      </div>
                      <div className="cmp-mini-grid">
                        <div className="cmp-mini-card">
                          <span className="cmp-mini-card__img cmp-swatch--1" />
                          <span className="cmp-line cmp-line--dark" />
                          <span className="cmp-price-pill" />
                        </div>
                        <div className="cmp-mini-card">
                          <span className="cmp-mini-card__img cmp-swatch--2" />
                          <span className="cmp-line cmp-line--dark" />
                          <span className="cmp-price-pill" />
                        </div>
                        <div className="cmp-mini-card">
                          <span className="cmp-mini-card__img cmp-swatch--3" />
                          <span className="cmp-line cmp-line--dark" />
                          <span className="cmp-price-pill" />
                        </div>
                        <div className="cmp-mini-card">
                          <span className="cmp-mini-card__img cmp-swatch--4" />
                          <span className="cmp-line cmp-line--dark" />
                          <span className="cmp-price-pill" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="cmp-screen__cta cmp-btn-pulse" />
            </div>
            <figcaption className="cmp__tag">Tu estilo de marca</figcaption>
          </figure>

          <figure className="cmp__item">
            <div className="cmp-screen cmp-screen--teal" aria-hidden="true">
              <div className="cmp-screen__notch" />
              <div className="cmp-screen__bar cmp-screen__bar--teal">
                <span className="cmp-dot cmp-dot--live" />
                <span className="cmp-line cmp-line--light" />
                <span className="cmp-dot cmp-dot--soft" />
              </div>
              <div className="cmp-chips-row">
                <span className="cmp-chip-pill is-active" />
                <span className="cmp-chip-pill" />
                <span className="cmp-chip-pill" />
              </div>
              <div className="cmp-pwa-banner">
                <span className="cmp-thumb cmp-thumb--mint" />
                <div className="cmp-pwa-banner__lines">
                  <span className="cmp-line cmp-line--dark" />
                  <span className="cmp-line cmp-line--sub" />
                </div>
              </div>
              <div className="cmp-pwa-list">
                <div className="cmp-pwa-row cmp-pwa-row--1">
                  <span className="cmp-square" />
                  <span className="cmp-line cmp-line--dark" />
                  <span className="cmp-plus">+</span>
                </div>
                <div className="cmp-pwa-row cmp-pwa-row--2">
                  <span className="cmp-square cmp-square--alt" />
                  <span className="cmp-line cmp-line--dark" />
                  <span className="cmp-plus">+</span>
                </div>
              </div>
              <div className="cmp-screen__cta cmp-screen__cta--teal" />
            </div>
            <figcaption className="cmp__tag">App instalable (PWA)</figcaption>
          </figure>

          <figure className="cmp__item">
            <div className="cmp-screen cmp-screen--blue" aria-hidden="true">
              <div className="cmp-screen__notch" />
              <div className="cmp-screen__bar cmp-screen__bar--blue">
                <span className="cmp-dot cmp-dot--live" />
                <span className="cmp-line cmp-line--light" />
              </div>
              <div className="cmp-chart-box">
                <span className="cmp-bar cmp-bar--1" />
                <span className="cmp-bar cmp-bar--2" />
                <span className="cmp-bar cmp-bar--3" />
                <span className="cmp-bar cmp-bar--4" />
                <span className="cmp-bar cmp-bar--5" />
              </div>
              <div className="cmp-chat-stack">
                <span className="cmp-bubble cmp-bubble--user" />
                <span className="cmp-bubble cmp-bubble--bot">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="cmp-bubble cmp-bubble--reply" />
              </div>
              <div className="cmp-screen__cta cmp-screen__cta--blue" />
            </div>
            <figcaption className="cmp__tag">Panel y atención 24/7</figcaption>
          </figure>
        </div>
      </div>
    </div>
  );
}

export function DeviceGlyph({ mode }: { mode: 'movil' | 'tablet' | 'pc' }) {
  const name = mode === 'movil' ? 'phone' : mode === 'tablet' ? 'tablet' : 'monitor';
  return <Icon name={name} size={18} />;
}

export type GlyphTone = 'cyan' | 'violet' | 'blue' | 'mint';

export function GlyphTile({ name, tone = 'blue', size = 24 }: { name: string; tone?: GlyphTone; size?: number }) {
  return (
    <span className={`glyph glyph--${tone}`} aria-hidden="true">
      <Icon name={name} size={size} />
    </span>
  );
}

const PHASE_IMAGES = [
  '/brand/proceso/fase-1.webp',
  '/brand/proceso/fase-2.webp',
  '/brand/proceso/fase-3.webp',
  '/brand/proceso/fase-4.webp',
] as const;

// Ilustraciones editoriales planas de las 4 fases del proceso.
export function PhaseArt({ index }: { index: number }) {
  const src = PHASE_IMAGES[index] ?? PHASE_IMAGES[0];
  return (
    <img
      className="phase-art"
      src={src}
      width={360}
      height={260}
      alt=""
      loading="lazy"
      decoding="async"
    />
  );
}

export function StateIcon({ state }: { state: FeatureState }) {
  if (state === 'si') {
    return (
      <span className="pc-state pc-state--si">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12l5 5L20 7" /></svg>
        <span className="sr-only">Incluido</span>
      </span>
    );
  }
  if (state === 'extra') {
    return (
      <span className="pc-state pc-state--extra">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14" /></svg>
        <span className="sr-only">Se puede sumar después</span>
      </span>
    );
  }
  return (
    <span className="pc-state pc-state--no">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14" /></svg>
      <span className="sr-only">No incluido</span>
    </span>
  );
}
