import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { PORTFOLIO } from '../content';

type Project = (typeof PORTFOLIO)[number];

// Cambio automático de proyecto cada 3 s. Se detiene para siempre en cuanto el visitante interactúa.
const AUTO_MS = 3000;

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Vitrina de proyectos: un proyecto a la vez, con su galería y sus enlaces.
export function ProjectShowcase({ projects }: { projects: readonly Project[] }) {
  const [active, setActive] = useState(0);
  const [slide, setSlide] = useState(0);
  const [autoplay, setAutoplay] = useState(() => !prefersReducedMotion());
  const [inView, setInView] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const uid = useId();
  const project = projects[active];
  const count = project.gallery.length;
  const current = project.gallery[slide] ?? project.gallery[0];

  // Avanza solo mientras la vitrina está en pantalla y el visitante no ha tocado nada.
  useEffect(() => {
    if (!autoplay || !inView || projects.length < 2) return;
    const id = window.setInterval(() => {
      setActive((a) => (a + 1) % projects.length);
      setSlide(0);
    }, AUTO_MS);
    return () => window.clearInterval(id);
  }, [autoplay, inView, projects.length]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Cualquier clic o tecla dentro de la vitrina (proyecto, flecha, miniatura, enlace) lo detiene.
  function stopAutoplay() {
    setAutoplay(false);
  }

  function select(i: number) {
    setActive(i);
    setSlide(0);
  }

  function go(delta: number) {
    setSlide((s) => (s + delta + count) % count);
  }

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowRight') select((active + 1) % projects.length);
    if (e.key === 'ArrowLeft') select((active - 1 + projects.length) % projects.length);
  }

  return (
    <div className="showcase" ref={rootRef} onClickCapture={stopAutoplay} onKeyDownCapture={stopAutoplay}>
      <div className="showcase-tabs" role="tablist" aria-label="Elige un proyecto">
        {projects.map((p, i) => (
          <button
            key={p.id}
            id={`${uid}-tab-${i}`}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-controls={`${uid}-panel`}
            tabIndex={i === active ? 0 : -1}
            className={`showcase-tab ${i === active ? 'is-active' : ''}`}
            onClick={() => select(i)}
            onKeyDown={onTabKey}
          >
            {p.title}
          </button>
        ))}
      </div>

      <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${active}`} className="showcase-panel card">
        <div className="showcase-media">
          <img key={current.src} src={current.src} alt={current.alt} width={1280} height={800} loading="eager" />
          {count > 1 && (
            <>
              <button type="button" className="showcase-nav showcase-prev" aria-label="Imagen anterior" onClick={() => go(-1)}>‹</button>
              <button type="button" className="showcase-nav showcase-next" aria-label="Imagen siguiente" onClick={() => go(1)}>›</button>
              <p className="showcase-count">{slide + 1} / {count}</p>
            </>
          )}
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
              <img src={g.src} alt="" width={160} height={100} loading="lazy" />
            </button>
          ))}
        </div>

        <div className="showcase-info">
          <p className="badge">{project.category}</p>
          <h3>{project.title}</h3>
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
      </div>
    </div>
  );
}
