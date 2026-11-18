// Metadatos reales de las compilaciones de evaluación (ensayo) generadas por GitHub Actions en StudioLexair/stockdesk-flutter
// (ejecución #44077849300) y publicadas para descarga pública sin modificar el código fuente de stockdesk-flutter.

export interface StockDeskDeviceBuild {
  id: 'android' | 'windows' | 'web';
  platform: string;
  badge: string;
  title: string;
  subtitle: string;
  status: 'ready' | 'building' | 'live_web';
  url: string | null;
  external?: boolean;
  fileName?: string;
  sizeLabel?: string;
  sha256?: string;
  workflowRun?: string;
  licenseNote: string;
}

export const STOCKDESK_WORKFLOW_RUN = 'https://github.com/StudioLexair/stockdesk-flutter/actions/runs/44077849300';

export const STOCKDESK_RELEASE_TAG = 'ensayo-2026-11-17';

export const STOCKDESK_SHA256_SUMS_URL =
  'https://github.com/StudioLexair/stockdesk-releases/releases/download/ensayo-2026-11-17/SHA256SUMS.txt';

export const STOCKDESK_CUENTA_URL = 'https://stockdesk-cuenta-lexair.vercel.app/cuenta';

export const STOCKDESK_DEVICE_BUILDS: StockDeskDeviceBuild[] = [
  {
    id: 'android',
    platform: 'Android (.apk)',
    badge: 'Ensayo · 41,56 MB',
    title: 'App móvil Android',
    subtitle: 'Lleva tu inventario y caja en el teléfono o tablet Android con trabajo offline fluido.',
    status: 'ready',
    url: 'https://github.com/StudioLexair/stockdesk-releases/releases/download/ensayo-2026-11-17/stockdesk-cliente-arm64-ensayo.apk',
    external: true,
    fileName: 'stockdesk-cliente-arm64-ensayo.apk',
    sizeLabel: '41,56 MB',
    sha256: '4945b08f73ac4bfe556007b92bf9fd38c727cb75323de7ad353cc7e645745a28',
    workflowRun: STOCKDESK_WORKFLOW_RUN,
    licenseNote: 'Instalador de prueba. Se activa con tu archivo .licencia desde el portal.',
  },
  {
    id: 'windows',
    platform: 'Windows (.zip)',
    badge: 'Ensayo · 15,26 MB',
    title: 'App escritorio Windows',
    subtitle: 'Instalación portátil para PC de mostrador con caja rápida, tickets e historial.',
    status: 'ready',
    url: 'https://github.com/StudioLexair/stockdesk-releases/releases/download/ensayo-2026-11-17/stockdesk-cliente-windows-x64-ensayo.zip',
    external: true,
    fileName: 'stockdesk-cliente-windows-x64-ensayo.zip',
    sizeLabel: '15,26 MB',
    sha256: 'daab6cb4aa000b1fdf3d18b9964f597c840d6b4cf622aa0f65c67fe7c02beb07',
    workflowRun: STOCKDESK_WORKFLOW_RUN,
    licenseNote: 'Descomprime y ejecuta stockdesk_cliente.exe con tu .licencia.',
  },
  {
    id: 'web',
    platform: 'Web / PWA (Nube)',
    badge: 'Disponible ahora',
    title: 'StockDesk Online',
    subtitle: 'Funciona desde cualquier navegador con sincronización automática entre Máquina Madre y cajas.',
    status: 'live_web',
    url: '/stockdesk/app/',
    external: false,
    licenseNote: 'Planes CUP, 3 meses gratis para colaboradores o desbloqueo directo con Token SDK.',
  },
];
