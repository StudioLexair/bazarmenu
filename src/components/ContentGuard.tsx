import { useEffect, useState } from 'react';
import { enforceOriginLock } from '../lib/antiClone';

export const PROTECTED_MESSAGE = 'Contenido y diseño original protegidos por StudioLexair';

// Elementos interactivos donde el usuario escribe, copia o reordena a propósito: nunca se bloquean.
const FREE_TARGET = 'input, textarea, select, [contenteditable="true"], [data-copiable], [data-reorder]';

function isFreeTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(FREE_TARGET) !== null;
}

/**
 * Blindaje visual y de contenido aplicado por igual en TODA la plataforma
 * (portada, páginas públicas, /admin, /colaboradores, /embajadores, /stockdesk y /editor):
 * bloquea selección de texto, copia/arrastre de imágenes y atajos de inspección/guardado,
 * además de comprobar la integridad de origen anticlonación.
 */
export function ContentGuard() {
  const [notice, setNotice] = useState(false);

  useEffect(() => {
    document.documentElement.classList.remove('allow-select');
    enforceOriginLock();
  }, []);

  useEffect(() => {
    let timer: number | undefined;
    const show = () => {
      setNotice(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setNotice(false), 2600);
    };

    const onContext = (e: MouseEvent) => {
      if (isFreeTarget(e.target)) return;
      e.preventDefault();
      show();
    };
    const onDrag = (e: DragEvent) => {
      if (isFreeTarget(e.target)) return;
      e.preventDefault();
    };
    const onSelectStart = (e: Event) => {
      if (isFreeTarget(e.target)) return;
      e.preventDefault();
    };
    const onCopyOrCut = (e: ClipboardEvent) => {
      if (isFreeTarget(e.target) || isFreeTarget(document.activeElement)) return;
      e.preventDefault();
      show();
    };
    const onKey = (e: KeyboardEvent) => {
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
    document.addEventListener('selectstart', onSelectStart);
    document.addEventListener('copy', onCopyOrCut);
    document.addEventListener('cut', onCopyOrCut);
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('contextmenu', onContext);
      document.removeEventListener('dragstart', onDrag);
      document.removeEventListener('selectstart', onSelectStart);
      document.removeEventListener('copy', onCopyOrCut);
      document.removeEventListener('cut', onCopyOrCut);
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
