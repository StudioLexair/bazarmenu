// Cierra un diálogo con el botón de atrás del móvil o del navegador, sin salir de la página.
// Al abrir se añade una entrada al historial; al pulsar atrás se cierra el diálogo.
// Si se cierra con un botón, se retira esa entrada para que el historial quede limpio.
import { useEffect, useRef } from 'react';

export function useBackClose(active: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    const pushed = { current: true };
    window.history.pushState({ ...(window.history.state ?? {}), lexairDialog: true }, '');
    const onPop = () => {
      pushed.current = false;
      onCloseRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (pushed.current) {
        pushed.current = false;
        window.history.back();
      }
    };
  }, [active]);
}
