import { useEffect, useState, type CSSProperties } from 'react';
import { preloadImages, siteImageUrls } from '../imagePreload';

// Se muestra en cada visita. Se omite solo si el visitante pide reducir movimiento.
export function shouldShowPreloader(): boolean {
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
}

const WORD = 'STUDIO LEXAIR';
// Se queda al menos 4 s y hasta que cargan todas las imágenes; tope de 10 s por si la conexión es muy lenta.
const MIN_MS = 4000;
const MAX_MS = 10000;
const FADE_MS = 600;

export function Preloader() {
  const [visible, setVisible] = useState(shouldShowPreloader);
  const [minDone, setMinDone] = useState(false);
  const [imagesDone, setImagesDone] = useState(false);
  const [capped, setCapped] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const ready = (minDone && imagesDone) || capped;

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    const min = window.setTimeout(() => setMinDone(true), MIN_MS);
    const cap = window.setTimeout(() => setCapped(true), MAX_MS);
    preloadImages(siteImageUrls()).then(() => {
      if (alive) setImagesDone(true);
    });
    return () => {
      alive = false;
      window.clearTimeout(min);
      window.clearTimeout(cap);
    };
    // Solo se decide al montar: los temporizadores no deben reiniciarse.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready || !visible) return;
    setLeaving(true);
    const remove = window.setTimeout(() => setVisible(false), FADE_MS);
    return () => window.clearTimeout(remove);
  }, [ready, visible]);

  if (!visible) return null;

  return (
    <div className={`preloader ${leaving ? 'is-leaving' : ''}`} role="status" aria-label="Cargando Studio Lexair">
      <div className="preloader__glow" aria-hidden="true" />
      <div className="preloader__stage" aria-hidden="true">
        <svg className="preloader__ring" viewBox="0 0 120 120">
          <circle className="preloader__track" cx="60" cy="60" r="56" pathLength={1} />
          <circle className="preloader__draw" cx="60" cy="60" r="56" pathLength={1} />
        </svg>
        <img className="preloader__logo" src="/brand/logo-square-256.webp" alt="" width={76} height={76} />
      </div>
      <p className="preloader__word" aria-hidden="true">
        {Array.from(WORD).map((letter, i) => (
          <span key={i} style={{ '--i': i } as CSSProperties}>{letter === ' ' ? '\u00a0' : letter}</span>
        ))}
      </p>
      <p className="preloader__tag" aria-hidden="true">Desarrollo digital a tu medida</p>
      <div className="preloader__bar" aria-hidden="true"><span /></div>
    </div>
  );
}
