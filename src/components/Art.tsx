// Ilustraciones SVG propias (sin imágenes externas ni emojis).
// Cada SVG usa gradientes y brillo (glow) con ids únicos por instancia.
import { useId } from 'react';
import type { FeatureState, PlanCode, ProjectCategory } from '../data/repo';
import { Icon, iconPath } from './Icon';

const CATEGORY_ICON: Record<ProjectCategory, string> = {
  'Web Básica': 'globe',
  'Catálogo Avanzado': 'grid2',
  'Web + Bot': 'chat',
  'Sistema BD / PWA': 'database',
  'Herramienta Digital': 'bolt',
};

// Fondo degradado con icono, para proyectos sin captura.
export function CategoryArt({ category }: { category: ProjectCategory }) {
  const id = useId().replace(/:/g, '');
  return (
    <div className="repo-art" aria-hidden="true">
      <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
        <defs>
          <linearGradient id={`g-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#0b2a5b" />
            <stop offset="0.55" stopColor="#3b1f7a" />
            <stop offset="1" stopColor="#0a1a33" />
          </linearGradient>
          <linearGradient id={`s-${id}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#38bdf8" />
            <stop offset="1" stopColor="#a78bfa" />
          </linearGradient>
          <filter id={`f-${id}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="6" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <rect width="320" height="200" fill={`url(#g-${id})`} />
        <circle cx="260" cy="30" r="70" fill="#38bdf8" opacity="0.18" />
        <circle cx="50" cy="190" r="80" fill="#a78bfa" opacity="0.2" />
        <g filter={`url(#f-${id})`} stroke={`url(#s-${id})`} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" transform="translate(120 50) scale(3.2)">
          <CategoryPath name={CATEGORY_ICON[category]} />
        </g>
      </svg>
    </div>
  );
}

function CategoryPath({ name }: { name: string }) {
  switch (name) {
    case 'globe':
      return <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 0c3 3 3 17 0 20m0-20c-3 3-3 17 0 20M2 12h20" />;
    case 'grid2':
      return <path d="M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z" />;
    case 'chat':
      return <path d="M4 5h16v11H9l-5 4V5Z" />;
    case 'database':
      return <path d="M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Zm0 0v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />;
    default:
      return <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />;
  }
}

// Ilustración de cada plan: un diseño distinto por nivel.
export function PlanArt({ code }: { code: PlanCode }) {
  const id = useId().replace(/:/g, '');
  const stroke = `url(#p-${id})`;
  return (
    <svg className="plan-art" viewBox="0 0 160 96" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`p-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#38bdf8" />
          <stop offset="1" stopColor="#a78bfa" />
        </linearGradient>
        <filter id={`pf-${id}`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <g filter={`url(#pf-${id})`} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {code === 'basica' && (
          <>
            <rect x="30" y="12" width="100" height="72" rx="8" />
            <path d="M30 26h100" />
            <rect x="42" y="36" width="50" height="8" rx="4" />
            <rect x="42" y="50" width="76" height="6" rx="3" opacity="0.6" />
            <rect x="42" y="64" width="34" height="12" rx="6" />
          </>
        )}
        {code === 'avanzada' && (
          <>
            <rect x="22" y="14" width="40" height="32" rx="6" />
            <rect x="98" y="14" width="40" height="32" rx="6" />
            <rect x="22" y="52" width="40" height="30" rx="6" />
            <rect x="98" y="52" width="40" height="30" rx="6" />
          </>
        )}
        {code === 'bots' && (
          <>
            <path d="M18 18h70v30H50l-14 10V48H18Z" />
            <path d="M92 44h50v26h-8v10l-10-10H92Z" opacity="0.8" />
            <path d="M120 12l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" />
          </>
        )}
        {code === 'sistema' && (
          <>
            <rect x="14" y="12" width="92" height="72" rx="8" />
            <path d="M24 60l14-14 12 8 14-18 14 12" />
            <ellipse cx="132" cy="24" rx="16" ry="6" />
            <path d="M116 24v24c0 3.3 7.2 6 16 6s16-2.7 16-6V24" />
            <path d="M116 40c0 3.3 7.2 6 16 6s16-2.7 16-6" />
          </>
        )}
      </g>
    </svg>
  );
}

// Comparación visual: a la izquierda, plantillas iguales en gris; a la derecha, tres diseños distintos y animados.
export function ComparisonVisual() {
  const id = useId().replace(/:/g, '');
  return (
    <div className="cmp" role="img" aria-label="Izquierda: tres teléfonos grises idénticos. Derecha: tres diseños distintos y animados para cada marca.">
      <div className="cmp__side cmp__side--generic">
        <p className="cmp__badge cmp__badge--muted">Donde todos los negocios son una copia igual al otro</p>
        <div className="cmp__row">
          {[0, 1, 2].map((i) => (
            <svg key={i} className="cmp__phone cmp__phone--gray" viewBox="0 0 120 220" aria-hidden="true" focusable="false">
              <rect x="6" y="6" width="108" height="208" rx="18" fill="#4b5058" />
              <rect x="14" y="20" width="92" height="180" rx="8" fill="#8a9099" />
              <rect x="22" y="30" width="76" height="14" rx="4" fill="#a4aab2" />
              <rect x="22" y="54" width="76" height="46" rx="6" fill="#9aa0a8" />
              <rect x="22" y="110" width="36" height="30" rx="5" fill="#a4aab2" />
              <rect x="62" y="110" width="36" height="30" rx="5" fill="#a4aab2" />
              <rect x="22" y="150" width="76" height="16" rx="8" fill="#6f757e" />
            </svg>
          ))}
        </div>
      </div>

      <div className="cmp__side cmp__side--brand">
        <p className="cmp__badge">Ecosistema StudioLexair</p>
        <div className="cmp__row cmp__row--brand">
          <figure className="cmp__item">
            <svg className="cmp__phone" viewBox="0 0 120 220" aria-hidden="true" focusable="false">
              <defs>
                <linearGradient id={`st-${id}`} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#1b1040" /><stop offset="1" stopColor="#3b1f7a" />
                </linearGradient>
                <linearGradient id={`sc-${id}`} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#38bdf8" /><stop offset="1" stopColor="#a78bfa" />
                </linearGradient>
              </defs>
              <rect x="6" y="6" width="108" height="208" rx="18" fill="#0f0a24" stroke={`url(#sc-${id})`} strokeOpacity="0.9" />
              <rect x="14" y="20" width="92" height="180" rx="8" fill={`url(#st-${id})`} />
              <rect className="cmp-shine" x="14" y="20" width="92" height="180" rx="8" fill="#fff" opacity="0.05" />
              <rect x="22" y="30" width="48" height="8" rx="4" fill="#38bdf8" />
              <rect x="22" y="48" width="36" height="36" rx="8" fill={`url(#sc-${id})`} className="cmp-glow" />
              <rect x="62" y="48" width="36" height="36" rx="8" fill={`url(#sc-${id})`} opacity="0.7" className="cmp-glow" />
              <rect x="22" y="92" width="36" height="36" rx="8" fill="#a78bfa" opacity="0.6" />
              <rect x="62" y="92" width="36" height="36" rx="8" fill="#38bdf8" opacity="0.6" />
              <rect x="22" y="142" width="76" height="20" rx="10" fill={`url(#sc-${id})`} />
            </svg>
            <figcaption className="cmp__tag">Diseño 100% Único para tu Marca</figcaption>
          </figure>

          <figure className="cmp__item">
            <svg className="cmp__phone" viewBox="0 0 120 220" aria-hidden="true" focusable="false">
              <defs>
                <linearGradient id={`rg-${id}`} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#0d0b08" /><stop offset="1" stopColor="#2a1d08" />
                </linearGradient>
                <linearGradient id={`gd-${id}`} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#fde68a" /><stop offset="1" stopColor="#b7791f" />
                </linearGradient>
              </defs>
              <rect x="6" y="6" width="108" height="208" rx="18" fill="#17120a" stroke="#d6a84a" strokeOpacity="0.5" />
              <rect x="14" y="20" width="92" height="180" rx="8" fill={`url(#rg-${id})`} />
              <rect x="24" y="32" width="72" height="8" rx="4" fill={`url(#gd-${id})`} />
              <rect x="24" y="48" width="72" height="54" rx="8" fill="#2a1d08" stroke="#d6a84a" strokeOpacity="0.6" />
              <circle cx="60" cy="75" r="16" fill={`url(#gd-${id})`} opacity="0.85" />
              <rect x="24" y="110" width="72" height="8" rx="4" fill="#d6a84a" opacity="0.7" />
              <rect x="24" y="124" width="48" height="6" rx="3" fill="#d6a84a" opacity="0.4" />
              <rect x="24" y="152" width="72" height="20" rx="10" fill={`url(#gd-${id})`} className="cmp-pulse" />
            </svg>
            <figcaption className="cmp__tag">Tu Propia PWA Instalable</figcaption>
          </figure>

          <figure className="cmp__item">
            <svg className="cmp__phone" viewBox="0 0 120 220" aria-hidden="true" focusable="false">
              <defs>
                <linearGradient id={`ab-${id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#0b2a5b" /><stop offset="1" stopColor="#06142b" />
                </linearGradient>
                <linearGradient id={`bar-${id}`} x1="0" y1="1" x2="0" y2="0">
                  <stop offset="0" stopColor="#38bdf8" /><stop offset="1" stopColor="#a78bfa" />
                </linearGradient>
              </defs>
              <rect x="6" y="6" width="108" height="208" rx="18" fill="#06142b" stroke="#38bdf8" strokeOpacity="0.5" />
              <rect x="14" y="20" width="92" height="180" rx="8" fill={`url(#ab-${id})`} />
              <rect x="22" y="30" width="60" height="7" rx="3.5" fill="#38bdf8" />
              <g>
                <rect className="cmp-bar" x="24" y="110" width="8" height="40" rx="2" fill={`url(#bar-${id})`} style={{ animationDelay: '0s' }} />
                <rect className="cmp-bar" x="36" y="96" width="8" height="54" rx="2" fill={`url(#bar-${id})`} style={{ animationDelay: '0.3s' }} />
                <rect className="cmp-bar" x="48" y="80" width="8" height="70" rx="2" fill={`url(#bar-${id})`} style={{ animationDelay: '0.6s' }} />
                <rect className="cmp-bar" x="60" y="88" width="8" height="62" rx="2" fill={`url(#bar-${id})`} style={{ animationDelay: '0.9s' }} />
                <rect className="cmp-bar" x="72" y="70" width="8" height="80" rx="2" fill={`url(#bar-${id})`} style={{ animationDelay: '1.2s' }} />
                <rect className="cmp-bar" x="84" y="60" width="8" height="90" rx="2" fill={`url(#bar-${id})`} style={{ animationDelay: '1.5s' }} />
              </g>
              <polyline className="cmp-line" points="24,100 40,88 56,94 72,70 88,58" fill="none" stroke="#a78bfa" strokeWidth="2" strokeLinecap="round" />
              <rect x="22" y="136" width="62" height="18" rx="9" fill="#38bdf8" opacity="0.2" />
              <rect x="26" y="142" width="40" height="6" rx="3" fill="#38bdf8" />
              <rect x="40" y="162" width="56" height="18" rx="9" fill="#a78bfa" opacity="0.35" />
              <rect x="44" y="168" width="36" height="6" rx="3" fill="#a78bfa" />
            </svg>
            <figcaption className="cmp__tag">Tu Propia IA y Base de Datos</figcaption>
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

// ---------- Iconos con degradado (servicios y tarjetas) ----------
const TONES = {
  cyan: ['#38bdf8', '#0868d7'],
  violet: ['#c4b5fd', '#7c3aed'],
  blue: ['#7dd3fc', '#2563eb'],
  mint: ['#6ee7b7', '#12bdf4'],
} as const;

export type GlyphTone = keyof typeof TONES;

export function GlyphTile({ name, tone = 'cyan', size = 26 }: { name: string; tone?: GlyphTone; size?: number }) {
  const id = useId().replace(/:/g, '');
  const [from, to] = TONES[tone];
  return (
    <span className={`glyph glyph--${tone}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        <defs>
          <linearGradient id={`gl-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        </defs>
        <path d={iconPath(name)} stroke={`url(#gl-${id})`} />
      </svg>
    </span>
  );
}

// ---------- Ilustraciones de las 4 fases del proceso ----------
export function PhaseArt({ index }: { index: number }) {
  const id = useId().replace(/:/g, '');
  const stroke = `url(#ph-${id})`;
  return (
    <svg className="phase-art" viewBox="0 0 240 140" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`ph-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#38bdf8" />
          <stop offset="1" stopColor="#a78bfa" />
        </linearGradient>
        <filter id={`phf-${id}`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <g filter={`url(#phf-${id})`} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {index === 0 && (
          <>
            <rect x="40" y="26" width="98" height="88" rx="10" />
            <path d="M56 50h66M56 68h66M56 86h40" />
            <circle cx="168" cy="82" r="22" />
            <path d="m184 98 14 14" />
          </>
        )}
        {index === 1 && (
          <>
            <rect x="34" y="20" width="62" height="100" rx="11" />
            <rect x="144" y="42" width="62" height="78" rx="11" />
            <path d="M118 62l-10 10 10 10M122 84l10-10-10-10" />
            <path d="M46 40h38M46 104h38" opacity="0.6" />
          </>
        )}
        {index === 2 && (
          <>
            <rect x="60" y="22" width="120" height="96" rx="12" />
            <path d="M80 50l6 6 12-12M80 80l6 6 12-12M108 50h40M108 80h40" />
            <circle cx="180" cy="36" r="16" />
            <path d="m173 36 5 5 9-10" />
          </>
        )}
        {index === 3 && (
          <>
            <path d="M120 16c26 16 34 44 30 74l-30 20-30-20c-4-30 4-58 30-74Z" />
            <circle cx="120" cy="60" r="11" />
            <path d="M104 110l-12 14M136 110l12 14M120 112v16" />
          </>
        )}
      </g>
    </svg>
  );
}

// ---------- Estado en la comparativa: incluido, se puede sumar o no incluido ----------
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
