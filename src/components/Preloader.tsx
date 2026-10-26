import { useEffect, useState, type CSSProperties } from 'react';

// Clave de sesión: la pantalla de carga aparece una sola vez por pestaña.
export const PRELOADER_KEY = 'lexair-intro-seen';

// Solo se muestra en la primera carga de la sesión y sin «reducir movimiento».
export function shouldShowPreloader(): boolean {
  try {
    if (sessionStorage.getItem(PRELOADER_KEY)) return false;
  } catch {
    /* sin almacenamiento de sesión: se muestra una vez por carga */
  }
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
}

const WORD = 'STUDIO LEXAIR';
const LEAVE_AFTER_MS = 1800;
const REMOVE_AFTER_MS = 2400;

export function Preloader() {
  const [visible, setVisible] = useState(shouldShowPreloader);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(PRELOADER_KEY, '1');
    } catch {
      /* sin persistencia */
    }
    const leave = window.setTimeout(() => setLeaving(true), LEAVE_AFTER_MS);
    const remove = window.setTimeout(() => setVisible(false), REMOVE_AFTER_MS);
    return () => {
      window.clearTimeout(leave);
      window.clearTimeout(remove);
    };
    // Solo se decide al montar: el temporizador no debe reiniciarse.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!visible) return null;

  const skip = () => setLeaving(true);

  return (
    <div
      className={`preloader ${leaving ? 'is-leaving' : ''}`}
      role="status"
      aria-label="Cargando Studio Lexair"
      onClick={skip}
    >
      <div className="preloader__glow" aria-hidden="true" />
      <div className="preloader__stage" aria-hidden="true">
        <svg className="preloader__ring" viewBox="0 0 120 120">
          <circle className="preloader__track" cx="60" cy="60" r="56" pathLength={1} />
          <circle className="preloader__draw" cx="60" cy="60" r="56" pathLength={1} />
        </svg>
        <img className="preloader__logo" src="/brand/logo-square-256.png" alt="" width={76} height={76} />
      </div>
      <p className="preloader__word" aria-hidden="true">
        {Array.from(WORD).map((letter, i) => (
          <span key={i} style={{ '--i': i } as CSSProperties}>{letter === ' ' ? '\u00a0' : letter}</span>
        ))}
      </p>
      <div className="preloader__bar" aria-hidden="true"><span /></div>
      <p className="preloader__hint" aria-hidden="true">Toca para continuar</p>
    </div>
  );
}
