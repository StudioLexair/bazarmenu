import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AppRoutes } from './App';
import { startLeadSync } from './lib/leads';
import { startOfflineSync } from './lib/offlineSync';
import { startEventSync } from './lib/collab';
import { captureReferral } from './lib/referral';
import { captureAmbassadorRef } from './lib/ambassadors';
import { enforceOriginLock } from './lib/antiClone';
import './styles.css';
import './portal.css';
import './polish.css';
import './wolf-redesign.css';
import './bazar-interface.css';
import './bazar-wallet.css';
import './bazar-panel-polish.css';

// Bloquea ejecución en clones o copias descargadas antes de hidratar la aplicación.
enforceOriginLock();

// Tema claro por defecto; si el visitante eligió otro, se respeta.
document.documentElement.dataset.theme = 'light';
try {
  const savedTheme = localStorage.getItem('lexair-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.dataset.theme = savedTheme;
} catch {
  /* almacenamiento no disponible: se queda el modo claro */
}

// Reenvía los prospectos guardados sin conexión cuando vuelve la red.
startLeadSync();
startOfflineSync();
// Reenvía los eventos de analíticas guardados sin conexión.
startEventSync();
// Sello viral: guarda el cliente que trajo la visita (?from=slug), validado contra la base.
void captureReferral(window.location.search);
// Embajadores: guarda el código de quien te recomendó (?ref=CODIGO), validado contra la base.
void captureAmbassadorRef(window.location.search);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  </StrictMode>,
);
