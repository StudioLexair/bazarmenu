import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BotSimulator } from './BotSimulator';
import { useBackClose } from '../lib/backClose';

/** Tarjeta de presentación del simulador. Al abrirla, el bot ocupa un modal centrado y espacioso. */
export function BotShowcase() {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);

  const close = () => {
    setOpen(false);
    // Devuelve el foco al botón que abrió el modal.
    window.requestAnimationFrame(() => opener.current?.focus());
  };

  return (
    <>
      <div className="bot-showcase">
        <p>Prueba en vivo cómo nuestro Bot Inteligente atiende clientes y toma pedidos 24/7 sin que toques el teléfono.</p>
        <button ref={opener} type="button" className="btn btn--primary" onClick={() => setOpen(true)} aria-haspopup="dialog">
          Abrir Simulador del Bot en Pantalla Completa
        </button>
      </div>
      {/* En body: las secciones animadas crean un contenedor que rompería el position: fixed. */}
      {open && createPortal(<BotModal onClose={close} />, document.body)}
    </>
  );
}

function BotModal({ onClose }: { onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null);
  // El botón de atrás del móvil cierra el simulador en vez de salir de la página.
  useBackClose(true, onClose);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div className="bot-modal" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bot-modal__panel" role="dialog" aria-modal="true" aria-labelledby="bot-modal-title">
        <div className="bot-modal__head">
          <button ref={closeBtn} type="button" className="bot-modal__close" onClick={onClose} aria-label="Volver a la página">
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Volver
          </button>
          <h2 id="bot-modal-title">Simulador del bot</h2>
        </div>
        <BotSimulator variant="modal" />
      </div>
    </div>
  );
}
