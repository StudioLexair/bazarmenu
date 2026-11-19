import { useEffect, useRef, useState } from 'react';
import logoSquareInline from '../assets/logo-square-256.webp?inline';
import stockdeskIconInline from '../assets/stockdesk-icon.webp?inline';
import {
  applyUpdate,
  dismissInstallModal,
  getInstallSnapshot,
  promptNativeInstall,
  registerServiceWorker,
  subscribeInstall,
  subscribeUpdate,
  type InstallSnapshot,
} from '../pwa';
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
  version: '2026.11.20-stockdesk-ux-v6',
  title: 'Studio Lexair tiene novedades',
  description:
    'Descarga StockDesk directo sin pestañas externas, estrenamos los logos oficiales, alineamos el selector de pagos y renovamos el aviso de instalación.',
  features: [
    'Descargas directas inmediatas sin abrir páginas en blanco',
    'Logos oficiales en Studio Lexair y StockDesk comercial',
    'Modal de instalación limpio sin interferir con la cabecera móvil',
  ],
};

const DISMISSED_KEY = 'lexair_update_dismissed';

function formatShortDate(raw?: string): string | null {
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

// Gestiona el estado de conexión (toast flotante abajo), el modal accesible de instalación
// y la ventana de actualización sin superponer banners pegajosos sobre la cabecera.
export function PwaStatus() {
  const [installState, setInstallState] = useState<InstallSnapshot>(() => getInstallSnapshot());
  const [installing, setInstalling] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [releaseNotes, setReleaseNotes] = useState<ReleaseNotes>(DEFAULT_RELEASE_NOTES);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const dialogRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const installDialogRef = useRef<HTMLElement | null>(null);
  const installCloseRef = useRef<HTMLButtonElement | null>(null);

  const isStockDeskRoute =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/stockdesk');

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
    const unsubUpdate = subscribeUpdate(() => setUpdateReady(true));
    const unsubInstall = subscribeInstall(() => setInstallState(getInstallSnapshot()));
    setInstallState(getInstallSnapshot());

    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      unsubUpdate();
      unsubInstall();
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
        const title =
          typeof data.title === 'string' && data.title.trim() ? data.title.trim() : DEFAULT_RELEASE_NOTES.title;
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
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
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

  const showInstallModal = installState.modalOpen && !updateReady;

  useEffect(() => {
    if (!showInstallModal) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    installCloseRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!installing) dismissInstallModal();
        return;
      }
      if (event.key !== 'Tab') return;

      const dialog = installDialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !dialog.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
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
  }, [showInstallModal, installing]);

  const handleInstallClick = async () => {
    if (!installState.canPrompt) return;
    setInstalling(true);
    try {
      await promptNativeInstall();
    } finally {
      setInstalling(false);
    }
  };

  const releaseDateLabel = formatShortDate(releaseNotes.releasedAt);
  const manualSteps =
    installState.platformHint === 'ios'
      ? [
          'Toca el botón Compartir en la barra inferior de Safari.',
          'Selecciona «Añadir a pantalla de inicio» y confirma con Añadir.',
        ]
      : installState.platformHint === 'android'
        ? [
            'Abre el menú (⋮) en la esquina superior de Chrome.',
            'Toca «Instalar aplicación» o «Añadir a pantalla de inicio».',
          ]
        : [
            'Haz clic en el icono de instalar en la barra de direcciones.',
            'También puedes abrir el menú del navegador y elegir «Instalar aplicación».',
          ];

  return (
    <>
      {!online && (
        <div className="pwa-offline-toast" role="status" aria-live="polite">
          <Icon name="wifiOff" size={16} />
          <span>Sin conexión · Algunas secciones seguirán disponibles desde tu caché.</span>
        </div>
      )}

      {showInstallModal && (
        <div
          className="pwa-update pwa-install"
          onClick={(event) => {
            if (event.target === event.currentTarget && !installing) dismissInstallModal();
          }}
        >
          <section
            ref={installDialogRef}
            className={`pwa-update__dialog pwa-install__dialog${isStockDeskRoute ? ' is-stockdesk' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-title"
            aria-describedby="pwa-install-description"
            tabIndex={-1}
          >
            <button
              ref={installCloseRef}
              type="button"
              className="pwa-update__close"
              aria-label="Cerrar aviso de instalación"
              disabled={installing}
              onClick={dismissInstallModal}
            >
              <Icon name="close" size={19} />
            </button>

            <div className="pwa-install__hero">
              <div className="pwa-install__icon-wrap" aria-hidden="true">
                <img
                  src={isStockDeskRoute ? stockdeskIconInline : logoSquareInline}
                  alt=""
                  width={68}
                  height={68}
                />
              </div>
              <span className="pwa-install__pill">
                <Icon name="sparkle" size={13} />
                <span>{isStockDeskRoute ? 'App instalable · StockDesk' : 'App instalable · Studio Lexair'}</span>
              </span>
            </div>

            <div className="pwa-update__body">
              <h2 id="pwa-install-title" className="pwa-update__title">
                {isStockDeskRoute
                  ? 'Instala StockDesk en tu dispositivo'
                  : 'Instala Studio Lexair en tu dispositivo'}
              </h2>
              <p id="pwa-install-description" className="pwa-update__description">
                {isStockDeskRoute
                  ? 'Abre tu sistema de ventas e inventario como una aplicación independiente desde tu pantalla de inicio.'
                  : 'Ten el catálogo, planes y herramientas de Studio Lexair a un toque desde tu pantalla de inicio.'}
              </p>

              <ul className="pwa-update__features" aria-label="Ventajas de instalar la aplicación">
                <li>
                  <span className="pwa-update__feat-icon" aria-hidden="true"><Icon name="check" size={13} /></span>
                  <span className="pwa-update__feat-text">Acceso directo sin barra del navegador</span>
                </li>
                <li>
                  <span className="pwa-update__feat-icon" aria-hidden="true"><Icon name="check" size={13} /></span>
                  <span className="pwa-update__feat-text">Carga rápida incluso con conexión lenta</span>
                </li>
                <li>
                  <span className="pwa-update__feat-icon" aria-hidden="true"><Icon name="check" size={13} /></span>
                  <span className="pwa-update__feat-text">Siempre accesible desde el botón Instalar app</span>
                </li>
              </ul>

              {installState.installed ? (
                <div className="pwa-install__guide" role="status">
                  <strong>Ya está instalada en este dispositivo</strong>
                  <p>Ábrela desde tu pantalla de inicio o menú de aplicaciones cuando quieras.</p>
                </div>
              ) : installState.canPrompt ? (
                <div className="pwa-update__actions">
                  <button
                    type="button"
                    className="btn btn--primary pwa-update__apply"
                    disabled={installing}
                    onClick={() => void handleInstallClick()}
                  >
                    <Icon name="download" size={18} />
                    <span>{installing ? 'Preparando instalación…' : 'Instalar ahora'}</span>
                    <Icon name="arrow" size={18} />
                  </button>
                  <button
                    type="button"
                    className="pwa-update__later"
                    disabled={installing}
                    onClick={dismissInstallModal}
                  >
                    Ahora no
                  </button>
                </div>
              ) : (
                <div className="pwa-install__guide">
                  <strong>Instalación manual en 2 pasos</strong>
                  <ol>
                    {manualSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <div className="pwa-update__actions">
                    {isStockDeskRoute && installState.platformHint === 'android' && (
                      <a
                        className="btn btn--primary pwa-update__apply"
                        href="/stockdesk/downloads/StockDesk-arm64.apk"
                        download="StockDesk-arm64.apk"
                        onClick={dismissInstallModal}
                      >
                        <Icon name="download" size={18} />
                        <span>Descargar app nativa Android (.apk)</span>
                      </a>
                    )}
                    <button type="button" className="pwa-update__later" onClick={dismissInstallModal}>
                      Entendido
                    </button>
                  </div>
                </div>
              )}

              <p className="pwa-update__note">
                <Icon name="shield" size={14} /> Sin anuncios ni consumo extra · Puedes cerrarlo y volver cuando quieras.
              </p>
            </div>
          </section>
        </div>
      )}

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
