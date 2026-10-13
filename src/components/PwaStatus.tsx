import { useEffect, useState } from 'react';
import { registerServiceWorker, subscribeUpdate, applyUpdate, type InstallPromptEvent } from '../pwa';

// Muestra: botón de instalación (si el navegador lo permite), aviso de nueva versión
// (actualización controlada) y aviso de falta de conexión.
export function PwaStatus() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);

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

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === 'accepted') setInstalled(true);
    setInstallEvent(null);
  };

  return (
    <div className="pwa-bar" role="region" aria-label="Estado de la aplicación">
      {!online && (
        <p className="notice notice--warn" role="status">
          Sin conexión. Algunas páginas pueden no estar disponibles hasta que vuelva la red.
        </p>
      )}
      {updateReady && (
        <p className="notice notice--info" role="status">
          Hay una nueva versión disponible.{' '}
          <button type="button" className="btn btn--small" onClick={applyUpdate}>Actualizar</button>
        </p>
      )}
      {installEvent && !installed && (
        <p className="notice notice--info">
          Puedes instalar Studio Lexair en tu dispositivo.{' '}
          <button type="button" className="btn btn--small" onClick={install}>Instalar</button>
        </p>
      )}
    </div>
  );
}
