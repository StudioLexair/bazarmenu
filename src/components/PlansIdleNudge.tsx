import { useEffect, useState } from 'react';
import { Icon } from './Icon';

// Aviso discreto tras 25 s en /planes sin interacción para orientar al visitante hacia el diagnóstico de 3 toques.
export function PlansIdleNudge({ targetId = 'diag-title' }: { targetId?: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setOpen(true), 25000);
    return () => window.clearTimeout(timer);
  }, []);

  if (!open) return null;

  return (
    <aside className="idle-nudge card" role="complementary" aria-label="Asistente rápido de elección">
      <button
        type="button"
        className="idle-nudge__close"
        aria-label="Cerrar sugerencia"
        onClick={() => setOpen(false)}
      >
        <Icon name="close" size={15} />
      </button>
      <span className="idle-nudge__badge">
        <Icon name="sparkle" size={13} /> Ayuda rápida
      </span>
      <strong>¿Dudas entre el Bazar, Tienda Única o Pago Único?</strong>
      <p>Responde 3 toques abajo y te orientamos según tu presupuesto y ventas.</p>
      <a
        href={`#${targetId}`}
        className="btn btn--primary btn--small"
        onClick={(e) => {
          setOpen(false);
          const el = document.getElementById(targetId);
          if (el) {
            e.preventDefault();
            el.scrollIntoView({ behavior: 'smooth' });
          }
        }}
      >
        Hacer diagnóstico en 1 min <Icon name="arrow" size={14} />
      </a>
    </aside>
  );
}
