import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

export const PROTECTED_MESSAGE = 'Contenido y diseño original protegidos por StudioLexair';

// Zonas donde sí hace falta copiar o inspeccionar (panel privado y portal de clientes).
const OPEN_PREFIXES = ['/admin', '/colaboradores'];

function isOpenPath(path: string): boolean {
  return OPEN_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

// Elementos donde el usuario escribe o copia a propósito: nunca se bloquean.
// Las asas de reordenar del editor (data-reorder) también son libres: arrastrar filas no es copiar contenido.
const FREE_TARGET = 'input, textarea, select, [contenteditable="true"], [data-copiable], [data-reorder]';

function isFreeTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(FREE_TARGET) !== null;
}

/**
 * Protección ligera de la presentación: clic derecho, arrastre y atajos del navegador para ver el código.
 * Es disuasoria: el código siempre llega al navegador, así que no hay protección técnica completa.
 */
export function ContentGuard() {
  const location = useLocation();
  const [notice, setNotice] = useState(false);

  useEffect(() => {
    const open = isOpenPath(location.pathname);
    document.documentElement.classList.toggle('allow-select', open);
  }, [location.pathname]);

  useEffect(() => {
    let timer: number | undefined;
    const show = () => {
      setNotice(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setNotice(false), 2600);
    };
    const blocked = () => isOpenPath(window.location.pathname);

    const onContext = (e: MouseEvent) => {
      if (blocked() || isFreeTarget(e.target)) return;
      e.preventDefault();
      show();
    };
    const onDrag = (e: DragEvent) => {
      if (blocked() || isFreeTarget(e.target)) return;
      e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      if (blocked()) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const viewSource = mod && (key === 'u' || key === 's');
      const devTools = mod && e.shiftKey && (key === 'i' || key === 'j' || key === 'c');
      if (e.key === 'F12' || viewSource || devTools) {
        e.preventDefault();
        show();
      }
    };

    document.addEventListener('contextmenu', onContext);
    document.addEventListener('dragstart', onDrag);
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('contextmenu', onContext);
      document.removeEventListener('dragstart', onDrag);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  if (!notice) return null;
  return (
    <div className="guard-toast" role="status" aria-live="polite">
      {PROTECTED_MESSAGE}
    </div>
  );
}
