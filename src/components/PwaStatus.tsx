import { useEffect, useRef, useState } from 'react';
import { registerServiceWorker, subscribeUpdate, applyUpdate, type InstallPromptEvent } from '../pwa';
import { Icon } from './Icon';

interface ReleaseNotes {
  version?: string;
  buildId?: string;
  releasedAt?: string;
  title: string;
  description: string;
  features: string[];
}

export const DEFAULT_RELEASE_NOTES: ReleaseNotes = {
  version: '2026.11.20-stockdesk-v1.0.1',
  title: 'Studio Lexair tiene novedades',
  description: 'Simplificamos las descargas para cada dispositivo, activamos la pantalla de carga en Stock Desk y mejoramos el panel de actualización.',
  features: [
    'Detección automática de tu dispositivo y botón de otras versiones',
    'Pantalla de carga animada en Stock Desk Online, PC y Android',
    'Nuevo panel y aviso de actualización con estado en vivo',
  ],
};

const DISMISSED_KEY = 'lexair_update_dismissed';

function formatShortDate(raw?: string): string | null {
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

// Muestra el botón de instalación si el navegador lo permite, el estado de conexión
// y una ventana accesible cuando hay una versión nueva lista para aplicar.
export function PwaStatus() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [releaseNotes, setReleaseNotes] = useState<ReleaseNotes>(DEFAULT_RELEASE_NOTES);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const dialogRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const dismiss = () => {
    try {
      const ver = releaseNotes.buildId
        ? `${releaseNotes.version?.trim() || 'live'}+${releaseNotes.buildId}`
        : releaseNotes.version?.trim() || 'sw-waiting';
      sessionStorage.setItem(DISMISSED_KEY, ver);
    } catch {
      /* sin almacenamiento */
    }
    setUpdateReady(false);
  };

  useEffect(() => {
    registerServiceWorker();
    const unsub = subscribeUpdate(() => setUpdateReady(true));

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

  useEffect(() => {
    if (!updateReady) return;
    const ac = new AbortController();
    void fetch(`/release-notes.json?t=${Date.now()}`, { cache: 'no-store', signal: ac.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((raw: unknown) => {
        if (!raw || typeof raw !== 'object' || ac.signal.aborted) return;
        const data = raw as Partial<ReleaseNotes> & { notes?: unknown };
        const rawList = Array.isArray(data.features)
          ? data.features
          : Array.isArray(data.notes)
            ? data.notes
            : [];
        const features = rawList
          .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
          .slice(0, 4);
        const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : DEFAULT_RELEASE_NOTES.title;
        const description =
          typeof data.description === 'string' && data.description.trim()
            ? data.description.trim()
            : features.length > 0
              ? 'Ya está lista una versión más rápida y cuidada para tu sesión actual.'
              : DEFAULT_RELEASE_NOTES.description;
        if (features.length > 0) {
          setReleaseNotes({
            version: typeof data.version === 'string' ? data.version.trim() : undefined,
            buildId: typeof data.buildId === 'string' ? data.buildId.trim() : undefined,
            releasedAt: typeof data.releasedAt === 'string' ? data.releasedAt.trim() : undefined,
            title,
            description,
            features,
          });
        }
      })
      .catch(() => {
        /* mantiene DEFAULT_RELEASE_NOTES si no hay red */
      });
    return () => ac.abort();
  }, [updateReady]);

  useEffect(() => {
    if (!updateReady) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!updating) dismiss();
        return;
      }
      if (event.key !== 'Tab') return;

      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ));
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const focusOutsideDialog = !dialog.contains(active);
      if (event.shiftKey && (active === first || focusOutsideDialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || focusOutsideDialog)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [updateReady, updating]);

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === 'accepted') setInstalled(true);
    setInstallEvent(null);
  };

  const releaseDateLabel = formatShortDate(releaseNotes.releasedAt);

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

      {updateReady && (
        <div
          className="pwa-update"
          onClick={(event) => {
            if (event.target === event.currentTarget && !updating) dismiss();
          }}
        >
          <section
            ref={dialogRef}
            className="pwa-update__dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-update-title"
            aria-describedby="pwa-update-description"
            tabIndex={-1}
          >
            <div className="pwa-update__art" aria-hidden="true">
              <div className="pwa-update__art-glow" />
              <span className="pwa-update__art-badge">
                <Icon name="sparkle" size={14} />
                <span>{releaseDateLabel ? `Novedades · ${releaseDateLabel}` : 'Nueva versión lista'}</span>
              </span>
              <img src="/brand/update-modal.webp" alt="" width="720" height="683" />
              <span className="pwa-update__art-note">
                <span className="pwa-update__art-check"><Icon name="check" size={14} /></span>
                <span><strong>Todo listo</strong><small>Sin perder tus datos</small></span>
              </span>
            </div>

            <button
              ref={closeButtonRef}
              type="button"
              className="pwa-update__close"
              aria-label="Cerrar aviso de actualización"
              disabled={updating}
              onClick={dismiss}
            >
              <Icon name="close" size={19} />
            </button>

            <div className="pwa-update__body">
              <div className="pwa-update__meta-row">
                <div className="pwa-update__eyebrow"><span aria-hidden="true" /> Actualización disponible</div>
                {releaseNotes.version && (
                  <span className="pwa-update__ver-pill">{releaseNotes.version}</span>
                )}
              </div>

              <h2 id="pwa-update-title" className="pwa-update__title">{releaseNotes.title}</h2>
              <p id="pwa-update-description" className="pwa-update__description">
                {releaseNotes.description}
              </p>

              <ul className="pwa-update__features" aria-label="Novedades de esta versión">
                {releaseNotes.features.map((feat) => (
                  <li key={feat}>
                    <span className="pwa-update__feat-icon" aria-hidden="true"><Icon name="check" size={13} /></span>
                    <span className="pwa-update__feat-text">{feat}</span>
                  </li>
                ))}
              </ul>

              <div className="pwa-update__actions">
                <button
                  type="button"
                  className={`btn btn--primary pwa-update__apply${updating ? ' is-updating' : ''}`}
                  disabled={updating}
                  onClick={() => {
                    setUpdating(true);
                    applyUpdate();
                  }}
                >
                  <Icon name="refresh" size={18} />
                  <span>{updating ? 'Actualizando…' : 'Actualizar ahora'}</span>
                  <Icon name="arrow" size={18} />
                </button>
                <button type="button" className="pwa-update__later" disabled={updating} onClick={dismiss}>
                  Ahora no
                </button>
              </div>
              <p className="pwa-update__note">
                <Icon name="shield" size={14} /> Tu sesión se mantiene intacta · recarga en segundos.
              </p>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
