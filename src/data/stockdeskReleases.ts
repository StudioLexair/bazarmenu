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
    platform: 'Android ARM64 (.apk)',
    badge: 'Ensayo · 41,56 MiB',
    title: 'Cliente móvil StockDesk',
    subtitle: 'Compilación ARM64 con almacén SQLite local, identidad criptográfica Keystore y activación offline con archivo .licencia.',
    status: 'ready',
    url: 'https://github.com/StudioLexair/stockdesk-releases/releases/download/ensayo-2026-11-17/stockdesk-cliente-arm64-ensayo.apk',
    external: true,
    fileName: 'stockdesk-cliente-arm64-ensayo.apk',
    sizeLabel: '41,56 MiB',
    sha256: '4945b08f73ac4bfe556007b92bf9fd38c727cb75323de7ad353cc7e645745a28',
    workflowRun: STOCKDESK_WORKFLOW_RUN,
    licenseNote: 'Compilación de evaluación. Requiere archivo .licencia (ES256/SDL1) emitido en el portal de cuenta.',
  },
  {
    id: 'windows',
    platform: 'Windows x64 (.zip portátil)',
    badge: 'Ensayo · 15,26 MiB',
    title: 'Cliente escritorio StockDesk',
    subtitle: 'Paquete Windows 64 bits con stockdesk_cliente.exe, SQLCipher local, identidad CNG/DPAPI de máquina y carga directa de .licencia.',
    status: 'ready',
    url: 'https://github.com/StudioLexair/stockdesk-releases/releases/download/ensayo-2026-11-17/stockdesk-cliente-windows-x64-ensayo.zip',
    external: true,
    fileName: 'stockdesk-cliente-windows-x64-ensayo.zip',
    sizeLabel: '15,26 MiB',
    sha256: 'daab6cb4aa000b1fdf3d18b9964f597c840d6b4cf622aa0f65c67fe7c02beb07',
    workflowRun: STOCKDESK_WORKFLOW_RUN,
    licenseNote: 'Descomprime y ejecuta stockdesk_cliente.exe. Requiere archivo .licencia (ES256/SDL1) del portal de cuenta.',
  },
  {
    id: 'web',
    platform: 'Web / PWA (Móvil y PC)',
    badge: 'Disponible ahora',
    title: 'StockDesk Online (Colaboradores)',
    subtitle: 'App web instalable como PWA en Android, Windows, iOS o navegador con respaldo en nube y tokens SDK multi-equipo.',
    status: 'live_web',
    url: '/stockdesk/app/',
    external: false,
    licenseNote: 'Acceso de 3 meses gratis para colaboradores LEX o activación por token SDK-XXXX-XXXX-XXXX.',
  },
];
