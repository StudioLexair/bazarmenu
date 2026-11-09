import { recordProjectEvent } from '../lib/collab';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CategoryArt, DeviceGlyph } from './Art';
import { Icon } from './Icon';
import { projectLink, type RepoProject } from '../data/repo';
import { submitLead } from '../lib/leads';

type Mode = 'movil' | 'tablet' | 'pc';
const MODES: { id: Mode; label: string }[] = [
  { id: 'movil', label: 'Celular / PWA' },
  { id: 'tablet', label: 'Tablet' },
  { id: 'pc', label: 'PC' },
];

// Visor a pantalla completa dentro de la web: el sitio del proyecto se muestra en un marco
// interactivo sin abrir otra pestaña.
export function RepoViewer({ project, onClose }: { project: RepoProject; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('pc');
  const closeRef = useRef<HTMLButtonElement>(null);

  // Cuenta la apertura del visor en las analíticas del proyecto (sin bloquear la interfaz).
  useEffect(() => {
    void recordProjectEvent(project.slug, 'viewer_open');
  }, [project.slug]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      previous?.focus?.();
    };
  }, [onClose]);

  const titleId = `viewer-${project.slug}`;
  // Portal a body: los ancestros con transform no deben recortar la pantalla completa.
  return createPortal(
    <div className="viewer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="viewer__bar">
        <div className="viewer__title">
          <button ref={closeRef} type="button" className="viewer__close" onClick={onClose} aria-label="Cerrar visor">
            <Icon name="close" size={20} />
          </button>
          <div>
            <p className="viewer__kicker">{project.category}</p>
            <h2 id={titleId}>{project.title}</h2>
          </div>
        </div>

        <div className="viewer__devices" role="group" aria-label="Tamaño de vista">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className="viewer__device"
              aria-pressed={mode === m.id}
              onClick={() => setMode(m.id)}
              title={m.label}
            >
              <DeviceGlyph mode={m.id} />
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        <a
          className="btn btn--glow viewer__cta"
          href={projectLink(project)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            void submitLead({
              source: 'repositorio',
              business: project.title,
              message: `Interés desde el visor: ${project.title}`,
            })
          }
        >
          Quiero un sistema único como este para mi negocio
        </a>
      </div>

      <div className={`viewer__stage viewer__stage--${mode}`}>
        {project.embeddable ? (
          <div className="viewer__frame">
            <iframe
              key={`${project.slug}-${mode}`}
              src={project.project_url}
              title={`Vista en vivo de ${project.title}`}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        ) : (
          <div className="viewer__fallback">
            <div className="viewer__fallback-art">
              {project.image_url ? (
                <img src={project.image_url} alt={`Vista previa de ${project.title}`} loading="eager" decoding="async" />
              ) : (
                <CategoryArt category={project.category} />
              )}
            </div>
            <div className="viewer__fallback-text">
              <span className="chip chip--warn">
                <Icon name="shield" size={14} /> Este sitio no permite verse dentro de otra página
              </span>
              <p>
                Por seguridad, el sitio de {project.title} solo se puede abrir por separado. Puedes verlo en una pestaña nueva
                o escribirnos para crear uno igual para tu negocio.
              </p>
              <a className="btn btn--ghost" href={project.project_url} target="_blank" rel="noopener noreferrer">
                Abrir el sitio en una pestaña nueva
              </a>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
