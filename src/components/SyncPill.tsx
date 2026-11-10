import { useEffect, useState } from 'react';

// Tiempo que se muestra el aviso «sincronizado» (p. ej. folio registrado) antes de ocultar la píldora.
const SYNCED_SHOW_MS = 6000;
import { POLL_MS, subscribeSync, syncSnapshot, type SyncSnapshot } from '../lib/offlineSync';

// Indicador de estado de conexión y cola. Icono SVG propio (sin emojis). Fijo abajo a la izquierda.
export function SyncPill() {
  const [snap, setSnap] = useState<SyncSnapshot>(() => syncSnapshot());
  const [showSynced, setShowSynced] = useState(false);

  useEffect(() => {
    // Solo avisa cuando hubo un envío real (hay mensaje); «synced» sin mensaje es el estado normal.
    if (snap.status !== 'synced' || !snap.message) {
      setShowSynced(false);
      return;
    }
    setShowSynced(true);
    const t = window.setTimeout(() => setShowSynced(false), SYNCED_SHOW_MS);
    return () => window.clearTimeout(t);
  }, [snap.status, snap.message]);

  useEffect(() => {
    const update = () => setSnap(syncSnapshot());
    const unsubscribe = subscribeSync(update);
    const timer = window.setInterval(update, POLL_MS);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const text = {
    offline: `Sin conexión${snap.pending ? ` · ${snap.pending} pendiente${snap.pending === 1 ? '' : 's'}` : ''}`,
    syncing: 'Sincronizando…',
    pending: `${snap.pending} pendiente${snap.pending === 1 ? '' : 's'} de envío`,
    synced: snap.message ?? 'Conectado',
    online: 'Conectado',
  }[snap.status];

  // Conectado y sin pendientes: no hay nada que avisar, así que no ocupa la esquina.
  if (snap.status === 'online' && !snap.pending) return null;
  // Tras enviar algo pendiente se muestra un momento y luego desaparece.
  if (snap.status === 'synced' && (!showSynced || !snap.message)) return null;

  return (
    <div className={`sync-pill sync-pill--${snap.status}`} role="status" aria-live="polite" data-testid="sync-pill">
      <svg className="sync-pill__icon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        {snap.status === 'offline' ? (
          <>
            <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M4 12 12 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </>
        ) : snap.status === 'syncing' ? (
          <>
            <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="9 4" className="sync-pill__spin" />
          </>
        ) : snap.status === 'pending' ? (
          <>
            <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M8 4.5V8l2.2 1.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="M5 8.2 7 10l4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
      </svg>
      <span className="sync-pill__text">{text}</span>
    </div>
  );
}
