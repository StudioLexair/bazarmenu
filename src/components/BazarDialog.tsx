import { useId, useRef, type ReactNode } from 'react';
import { useBazarFocusScope } from '../lib/useBazarFocusScope';
import { BazarIcon as Icon } from './BazarIcon';

export function BazarDialog({ title, children, onClose, busy = false, destructive = false, initialFocus }: { title: string; children: ReactNode; onClose: () => void; busy?: boolean; destructive?: boolean; initialFocus?: string }) {
  const root = useRef<HTMLElement>(null);
  const id = useId();
  const close = () => { if (!busy) onClose(); };
  useBazarFocusScope(true, root, close, destructive ? '[data-dialog-cancel]' : initialFocus);
  return <div className="bazar-modal-backdrop" onClick={close}>
    <section ref={root} role={destructive ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby={id} aria-busy={busy} tabIndex={-1} className={`bazar-modal-card bazar-dialog ${destructive ? 'is-destructive' : ''}`} onClick={e => e.stopPropagation()}>
      <header className="bazar-modal-head"><h2 id={id}>{title}</h2><button type="button" onClick={close} disabled={busy} aria-label="Cerrar diálogo"><Icon name="close" size={19}/></button></header>
      {children}
    </section>
  </div>;
}
