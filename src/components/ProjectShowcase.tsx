import { useEffect, useId, useRef, useState, type TouchEvent, type TransitionEvent } from 'react';
import type { PORTFOLIO } from '../content';

type Project = (typeof PORTFOLIO)[number];

// Ritmo: una diapositiva cada 6 s, con un desplazamiento suave de 1,1 s.
const AUTO_MS = 6000;
const SLIDE_MS = 1100;

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Carrusel de proyectos: las diapositivas van una al lado de otra y se desplazan de derecha a izquierda.
// Al pasar de la última a la primera se usa una copia de la primera para que el giro sea continuo.
export function ProjectShowcase({ projects }: { projects: readonly Project[] }) {
  const n = projects.length;
  const reduce = prefersReducedMotion();
  const [index, setIndex] = useState(0); // 0..n; n es la copia de la primera diapositiva
  const [animate, setAnimate] = useState(true);
  const [autoplay, setAutoplay] = useState(!reduce);
  const [inView, setInView] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef<number | null>(null);
  const uid = useId();
  const realIndex = index % n;

  // Avanza solo mientras el carrusel está en pantalla y el visitante no ha interactuado.
  useEffect(() => {
    if (!autoplay || !inView || n < 2) return;
    const id = window.setInterval(() => setIndex((i) => i + 1), AUTO_MS);
    return () => window.clearInterval(id);
  }, [autoplay, inView, n]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Salto sin animación (para volver al inicio o ir al final desde el primero).
  function jumpTo(i: number) {
    setAnimate(false);
    setIndex(i);
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => setAnimate(true)));
  }

  // Al terminar el desplazamiento hacia la copia, vuelve al inicio sin que se note.
  function onTrackEnd(e: TransitionEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return;
    if (index === n) jumpTo(0);
  }

  function next() {
    setIndex((i) => i + 1);
  }

  function prev() {
    if (index === 0) jumpTo(n - 1);
    else setIndex((i) => i - 1);
  }

  function goTo(i: number) {
    if (i === realIndex) return;
    setIndex(i);
  }

  // Cualquier clic, tecla o deslizamiento dentro del carrusel lo detiene para siempre en esta visita.
  function stopAutoplay() {
    setAutoplay(false);
  }

  function onTouchStart(e: TouchEvent<HTMLDivElement>) {
    touchStart.current = e.touches[0]?.clientX ?? null;
  }

  function onTouchEnd(e: TouchEvent<HTMLDivElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    const end = e.changedTouches[0]?.clientX;
    if (start === null || end === undefined) return;
    const dx = end - start;
    if (Math.abs(dx) > 40) {
      stopAutoplay();
      if (dx < 0) next();
      else prev();
    }
  }

  const slides = [...projects, projects[0]];
  const transition = animate && !reduce ? `transform ${SLIDE_MS}ms cubic-bezier(0.65, 0, 0.35, 1)` : 'none';

  return (
    <div className="showcase" ref={rootRef} onClickCapture={stopAutoplay} onKeyDownCapture={stopAutoplay}>
      <div className="carousel" role="region" aria-roledescription="carrusel" aria-label="Proyectos de referencia">
        <div className="carousel__viewport" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <div className="carousel__track" style={{ transform: `translate3d(${-index * 100}%, 0, 0)`, transition }} onTransitionEnd={onTrackEnd}>
            {slides.map((p, i) => {
              const isCopy = i === n;
              const hidden = isCopy || i !== realIndex;
              return (
                <div
                  key={`${p.id}-${i}`}
                  className="carousel__slide"
                  role="group"
                  aria-roledescription="diapositiva"
                  aria-label={`${(i % n) + 1} de ${n}: ${p.title}`}
                  aria-hidden={hidden || undefined}
                  inert={hidden}
                >
                  <ProjectSlide project={p} idPrefix={`${uid}-${i}`} />
                </div>
              );
            })}
          </div>
        </div>
        <button type="button" className="carousel__arrow carousel__arrow--prev" aria-label="Proyecto anterior" onClick={prev}>‹</button>
        <button type="button" className="carousel__arrow carousel__arrow--next" aria-label="Proyecto siguiente" onClick={next}>›</button>
      </div>

      <div className="carousel__dots">
        {projects.map((p, i) => (
          <button
            key={p.id}
            type="button"
            className="carousel__dot"
            aria-label={`Ir a ${p.title}`}
            aria-current={i === realIndex ? 'true' : undefined}
            onClick={() => goTo(i)}
          />
        ))}
      </div>
    </div>
  );
}

// Una diapositiva: imagen principal, galería del proyecto e información.
function ProjectSlide({ project, idPrefix }: { project: Project; idPrefix: string }) {
  const [slide, setSlide] = useState(0);
  const current = project.gallery[slide] ?? project.gallery[0];
  return (
    <article className="showcase-panel card" aria-labelledby={`${idPrefix}-title`}>
      <div className="showcase-media">
        <img src={current.src} alt={current.alt} width={1280} height={800} loading="lazy" decoding="async" />
      </div>

      <div className="showcase-thumbs" role="group" aria-label={`Galería de ${project.title}`}>
        {project.gallery.map((g, i) => (
          <button
            key={g.src}
            type="button"
            className={i === slide ? 'is-active' : ''}
            aria-label={`Ver imagen ${i + 1}: ${g.alt}`}
            aria-pressed={i === slide}
            onClick={() => setSlide(i)}
          >
            <img src={g.src} alt="" width={160} height={100} loading="lazy" decoding="async" />
          </button>
        ))}
      </div>

      <div className="showcase-info">
        <p className="badge">{project.category}</p>
        <h3 id={`${idPrefix}-title`}>{project.title}</h3>
        <p>{project.description}</p>
        <p className="muted small">{project.status}. {project.note}</p>
        <div className="btn-row">
          <a className="btn btn--primary btn--small" href={project.url} target="_blank" rel="noopener noreferrer">
            Ver proyecto<span className="sr-only"> {project.title} (se abre en otra pestaña)</span>
          </a>
          {project.links.map((l) => (
            <a key={l.url} className="btn btn--ghost btn--small" href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a>
          ))}
        </div>
      </div>
    </article>
  );
}
