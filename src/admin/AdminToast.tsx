// Sistema global de feedback visual (Toast) para todas las acciones de /admin.
import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';

export interface AdminToastMessage {
  id: number;
  kind: 'ok' | 'err' | 'info';
  text: string;
}

const EVENT_NAME = 'bazarmenu:admin-toast';
let nextToastId = 1;

export function notifyAdminToast(kind: 'ok' | 'err' | 'info', text: string): void {
  if (typeof window === 'undefined' || !text.trim()) return;
  window.dispatchEvent(
    new CustomEvent<AdminToastMessage>(EVENT_NAME, {
      detail: { id: nextToastId++, kind, text: text.trim() },
    }),
  );
}

export function AdminToastHost() {
  const [items, setItems] = useState<AdminToastMessage[]>([]);

  useEffect(() => {
    const onToast = (ev: Event) => {
      const detail = (ev as CustomEvent<AdminToastMessage>).detail;
      if (!detail) return;
      setItems((cur) => [...cur.slice(-3), detail]);
      window.setTimeout(() => {
        setItems((cur) => cur.filter((x) => x.id !== detail.id));
      }, 4200);
    };
    window.addEventListener(EVENT_NAME, onToast);
    return () => window.removeEventListener(EVENT_NAME, onToast);
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="adm-toast-stack" role="region" aria-live="polite" aria-label="Notificaciones del panel">
      {items.map((item) => (
        <div key={item.id} className={`adm-toast adm-toast--${item.kind}`}>
          <span className="adm-toast__icon" aria-hidden="true">
            <Icon name={item.kind === 'ok' ? 'checkCircle' : item.kind === 'err' ? 'close' : 'zap'} size={17} />
          </span>
          <span className="adm-toast__text">{item.text}</span>
          <button
            type="button"
            className="adm-toast__close"
            aria-label="Cerrar notificación"
            onClick={() => setItems((cur) => cur.filter((x) => x.id !== item.id))}
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
