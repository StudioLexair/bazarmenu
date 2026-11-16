import { useEffect, useRef, useState } from 'react';
import { registerServiceWorker, subscribeUpdate, applyUpdate, type InstallPromptEvent } from '../pwa';

// Muestra: botón de instalación (si el navegador lo permite), aviso de nueva versión
// como modal centrado con ilustración y descripción, y aviso de falta de conexión.
export function PwaStatus() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const primaryRef = useRef<HTMLButtonElement>(null);

  const open = updateReady && !dismissed;

  useEffect(() => {
    registerServiceWorker();
    const unsub = subscribeUpdate(() => {
      setUpdateReady(true);
      setDismissed(false);
    });

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
    };
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      unsub();
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Bloquea el desplazamiento y enfoca la acción principal mientras el modal está abierto.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDismissed(true);
    };
    window.addEventListener('keydown', onKey);
    primaryRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open ]);

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === 'accepted') setInstalled(true);
    setInstallEvent(null);
  };

  return (
    <>
      <div className="pwa-bar" role="region" aria-label="Estado de la aplicación">
        {!online && (
          <p className="notice notice--warn" role="status">
            Sin conexión. Algunas páginas pueden no estar disponibles hasta que vuelva la red.
          </p>
        )}
        {installEvent && !installed && (
          <p className="notice notice--info">
            Puedes instalar Studio Lexair en tu dispositivo.{' '}
            <button type="button" className="btn btn--small" onClick={install}>Instalar</button>
          </p>
        )}
      </div>

      {open && (
        <div className="update-modal" data-testid="update-modal">
          <div
            className="update-modal__panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="update-modal-title"
            aria-describedby="update-modal-desc"
          >
            <button
              type="button"
              className="update-modal__close"
              onClick={() => setDismissed(true)}
              aria-label="Cerrar aviso de actualización"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>

            <div className="update-modal__art" aria-hidden="true">
              <svg viewBox="0 0 220 150" role="img" aria-label="Ilustración de actualización disponible">
                <ellipse cx="110" cy="134" rx="82" ry="9" fill="#0b5ed7" opacity="0.08" />
                {/* Ventana del sitio */}
                <rect x="34" y="26" width="118" height="96" rx="12" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />
                <line x1="34" y1="46" x2="152" y2="46" stroke="#cbd5e1" strokeWidth="2" />
                <circle cx="46" cy="36" r="3.4" fill="#f59e0b" />
                <circle cx="57" cy="36" r="3.4" fill="#0b5ed7" />
                <circle cx="68" cy="36" r="3.4" fill="#15803d" />
                <rect x="80" y="31" width="58" height="10" rx="5" fill="#eff6ff" stroke="#bfdbfe" strokeWidth="1.5" />
                <rect x="46" y="58" width="52" height="34" rx="6" fill="#eff6ff" stroke="#bfdbfe" strokeWidth="1.5" />
                <circle cx="62" cy="70" r="6" fill="#0b5ed7" opacity="0.25" />
                <path d="M52 86l8-9 6 6 6-7 8 10z" fill="#0b5ed7" opacity="0.45" />
                <rect x="104" y="58" width="36" height="8" rx="4" fill="#0f172a" opacity="0.75" />
                <rect x="104" y="70" width="28" height="6" rx="3" fill="#94a3b8" />
                <rect x="104" y="80" width="32" height="6" rx="3" fill="#cbd5e1" />
                <rect x="46" y="100" width="94" height="10" rx="5" fill="#0b5ed7" />
                {/* Insignia de actualización */}
                <circle className="update-modal__spin" cx="168" cy="66" r="34" fill="none" stroke="#0b5ed7" strokeWidth="2.5" strokeDasharray="7 9" opacity="0.45" />
                <circle cx="168" cy="66" r="27" fill="#0b5ed7" />
                <circle cx="168" cy="66" r="27" fill="none" stroke="#ffffff" strokeWidth="2" opacity="0.35" />
                <path d="M180 60a14 14 0 0 0-24 6" fill="none" stroke="#ffffff" strokeWidth="3.4" strokeLinecap="round" />
                <path d="M154 56l-1.5 9.5 9.5-1.5z" fill="#ffffff" />
                <path d="M156 72a14 14 0 0 0 24-6" fill="none" stroke="#ffffff" strokeWidth="3.4" strokeLinecap="round" />
                <path d="M182 76l1.5-9.5-9.5 1.5z" fill="#ffffff" />
                {/* Sello de listo */}
                <circle cx="52" cy="112" r="13" fill="#15803d" stroke="#ffffff" strokeWidth="3" />
                <path d="M46 112l4.5 4.5L59 108" fill="none" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                {/* Destellos */}
                <path d="M196 108l2.2 5.6 5.6 2.2-5.6 2.2-2.2 5.6-2.2-5.6-5.6-2.2 5.6-2.2z" fill="#f59e0b" />
                <path d="M24 92l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill="#0b5ed7" opacity="0.7" />
                <circle cx="202" cy="34" r="3.5" fill="#0b5ed7" opacity="0.5" />
                <circle cx="20" cy="52" r="3" fill="#f59e0b" opacity="0.7" />
              </svg>
            </div>

            <p className="update-modal__badge">
              <span className="update-modal__dot" aria-hidden="true" />
              Actualización disponible
            </p>
            <h2 className="update-modal__title" id="update-modal-title">
              Hay una versión nueva y más rápida
            </h2>
            <p className="update-modal__desc" id="update-modal-desc">
              Actualiza Studio Lexair para ver las últimas mejoras. Tarda unos segundos y no pierdes
              nada de lo que estabas haciendo.
            </p>
            <ul className="update-modal__list">
              <li>
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
                  <circle cx="9" cy="9" r="8" fill="#eff6ff" />
                  <path d="M5.8 9.2l2.2 2.2 4.2-4.6" fill="none" stroke="#0b5ed7" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Portada más ligera con nuevo hero editorial
              </li>
              <li>
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
                  <circle cx="9" cy="9" r="8" fill="#eff6ff" />
                  <path d="M5.8 9.2l2.2 2.2 4.2-4.6" fill="none" stroke="#0b5ed7" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Embajadores interactivo con seguimiento animado
              </li>
              <li>
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
                  <circle cx="9" cy="9" r="8" fill="#eff6ff" />
                  <path d="M5.8 9.2l2.2 2.2 4.2-4.6" fill="none" stroke="#0b5ed7" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Proceso con imágenes por fase y pie renovado
              </li>
            </ul>
            <div className="update-modal__actions">
              <button
                ref={primaryRef}
                type="button"
                className="btn btn--primary btn--block update-modal__cta"
                onClick={applyUpdate}
              >
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
                  <path d="M15 9a6 6 0 1 1-1.8-4.3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  <path d="M15 1.8v3.6h-3.6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Actualizar ahora
              </button>
              <button type="button" className="btn btn--ghost btn--block" onClick={() => setDismissed(true)}>
                Más tarde
              </button>
            </div>
            <p className="update-modal__note">La página se recargará sola al actualizar.</p>
          </div>
        </div>
      )}

      {updateReady && dismissed && (
        <button
          type="button"
          className="update-fab"
          onClick={() => setDismissed(false)}
          aria-label="Ver la nueva versión disponible"
        >
          <span className="update-fab__dot" aria-hidden="true" />
          Nueva versión
        </button>
      )}
    </>
  );
}
