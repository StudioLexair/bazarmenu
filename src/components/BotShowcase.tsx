import { useEffect, useRef, useState } from 'react';
import { BotSimulator } from './BotSimulator';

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
      {open && <BotModal onClose={close} />}
    </>
  );
}

function BotModal({ onClose }: { onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null);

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
          <h2 id="bot-modal-title">Simulador del bot</h2>
          <button ref={closeBtn} type="button" className="bot-modal__close" onClick={onClose} aria-label="Cerrar simulador">Cerrar</button>
        </div>
        <BotSimulator variant="modal" />
      </div>
    </div>
  );
}
