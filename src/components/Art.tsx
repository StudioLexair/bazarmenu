// Ilustraciones planas limpias (sin neón ni filtros de brillo) y capturas de planes.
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

// Comparación limpia sin neón: izquierda gris idéntica, derecha 3 propuestas con identidad real.
export function ComparisonVisual() {
  return (
    <div className="cmp" role="img" aria-label="Izquierda: tres diseños idénticos en gris. Derecha: tres estilos distintos pensados para cada negocio.">
      <div className="cmp__side cmp__side--generic">
        <p className="cmp__badge cmp__badge--muted">Plantillas repetidas</p>
        <div className="cmp__row">
          {[0, 1, 2].map((i) => (
            <svg key={i} className="cmp__phone" viewBox="0 0 120 200" aria-hidden="true" focusable="false">
              <rect x="6" y="6" width="108" height="188" rx="14" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1.5" />
              <rect x="18" y="22" width="84" height="12" rx="4" fill="#cbd5e1" />
              <rect x="18" y="44" width="84" height="44" rx="6" fill="#e2e8f0" />
              <rect x="18" y="98" width="38" height="30" rx="5" fill="#cbd5e1" />
              <rect x="64" y="98" width="38" height="30" rx="5" fill="#cbd5e1" />
              <rect x="18" y="140" width="84" height="16" rx="8" fill="#94a3b8" />
            </svg>
          ))}
        </div>
      </div>

      <div className="cmp__side cmp__side--brand">
        <p className="cmp__badge">Diseño propio StudioLexair</p>
        <div className="cmp__row cmp__row--brand">
          <figure className="cmp__item">
            <svg className="cmp__phone" viewBox="0 0 120 200" aria-hidden="true" focusable="false">
              <rect x="6" y="6" width="108" height="188" rx="14" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1.5" />
              <rect x="14" y="16" width="92" height="28" rx="6" fill="#fef3c7" />
              <rect x="20" y="25" width="46" height="8" rx="4" fill="#b45309" />
              <rect x="14" y="52" width="43" height="44" rx="8" fill="#fffbeb" stroke="#fde68a" />
              <rect x="63" y="52" width="43" height="44" rx="8" fill="#fffbeb" stroke="#fde68a" />
              <rect x="14" y="104" width="43" height="44" rx="8" fill="#fffbeb" stroke="#fde68a" />
              <rect x="63" y="104" width="43" height="44" rx="8" fill="#fffbeb" stroke="#fde68a" />
              <rect x="14" y="158" width="92" height="20" rx="10" fill="#d97706" />
            </svg>
            <figcaption className="cmp__tag">Tu estilo de marca</figcaption>
          </figure>

          <figure className="cmp__item">
            <svg className="cmp__phone" viewBox="0 0 120 200" aria-hidden="true" focusable="false">
              <rect x="6" y="6" width="108" height="188" rx="14" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1.5" />
              <rect x="16" y="18" width="60" height="8" rx="4" fill="#0f766e" />
              <rect x="16" y="36" width="88" height="60" rx="8" fill="#ecfdf5" stroke="#a7f3d0" />
              <circle cx="60" cy="66" r="16" fill="#6ee7b7" />
              <rect x="16" y="106" width="88" height="10" rx="5" fill="#cbd5e1" />
              <rect x="16" y="122" width="56" height="8" rx="4" fill="#e2e8f0" />
              <rect x="16" y="156" width="88" height="20" rx="10" fill="#0f766e" />
            </svg>
            <figcaption className="cmp__tag">App instalable (PWA)</figcaption>
          </figure>

          <figure className="cmp__item">
            <svg className="cmp__phone" viewBox="0 0 120 200" aria-hidden="true" focusable="false">
              <rect x="6" y="6" width="108" height="188" rx="14" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1.5" />
              <rect x="16" y="18" width="54" height="8" rx="4" fill="#0b5ed7" />
              <rect x="20" y="90" width="10" height="36" rx="2" fill="#93c5fd" />
              <rect x="36" y="76" width="10" height="50" rx="2" fill="#60a5fa" />
              <rect x="52" y="62" width="10" height="64" rx="2" fill="#3b82f6" />
              <rect x="68" y="70" width="10" height="56" rx="2" fill="#60a5fa" />
              <rect x="84" y="48" width="10" height="78" rx="2" fill="#0b5ed7" />
              <rect x="16" y="138" width="68" height="16" rx="8" fill="#eff6ff" stroke="#bfdbfe" />
              <rect x="36" y="162" width="68" height="18" rx="9" fill="#0b5ed7" />
            </svg>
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

// Ilustraciones planas de las 4 fases del proceso (sin filtros ni brillos).
export function PhaseArt({ index }: { index: number }) {
  return (
    <svg className="phase-art" viewBox="0 0 240 120" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {index === 0 && (
          <>
            <rect x="44" y="20" width="94" height="80" rx="10" fill="#ffffff" />
            <path d="M60 44h62M60 62h62M60 80h36" />
            <circle cx="168" cy="70" r="20" fill="#eff6ff" />
            <path d="m182 84 14 14" />
          </>
        )}
        {index === 1 && (
          <>
            <rect x="40" y="18" width="60" height="84" rx="10" fill="#ffffff" />
            <rect x="140" y="34" width="60" height="68" rx="10" fill="#eff6ff" />
            <path d="M116 54l-8 8 8 8M124 72l8-8-8-8" />
          </>
        )}
        {index === 2 && (
          <>
            <rect x="60" y="18" width="120" height="84" rx="10" fill="#ffffff" />
            <path d="M80 46l6 6 12-12M80 74l6 6 12-12M108 46h48M108 74h48" />
            <circle cx="178" cy="30" r="14" fill="#ecfdf5" />
            <path d="m172 30 4 4 8-8" />
          </>
        )}
        {index === 3 && (
          <>
            <path d="M120 14c22 14 28 38 25 64l-25 16-25-16c-3-26 3-50 25-64Z" fill="#eff6ff" />
            <circle cx="120" cy="52" r="9" fill="#ffffff" />
            <path d="M106 94l-10 12M134 94l10 12M120 96v14" />
          </>
        )}
      </g>
    </svg>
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
