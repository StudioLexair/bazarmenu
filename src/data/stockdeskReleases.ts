// Metadatos reales del lanzamiento oficial v1.0.0 compilado y verificado en GitHub Actions
// sobre StudioLexair/stockdesk-flutter (commit 191d02704d3fa54be604a97f05f265efbd08734c, run #44580191874).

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
  portableUrl?: string;
  portableFileName?: string;
  portableSizeLabel?: string;
  portableSha256?: string;
  workflowRun?: string;
  licenseNote: string;
}

export const STOCKDESK_WORKFLOW_RUN = 'https://github.com/StudioLexair/stockdesk-flutter/actions/runs/44580191874';

export const STOCKDESK_RELEASE_TAG = 'v1.0.0';

export const STOCKDESK_SHA256_SUMS_URL =
  'https://github.com/StudioLexair/stockdesk-releases/releases/download/v1.0.0/SHA256SUMS.txt';

export const STOCKDESK_CUENTA_URL = '/stockdesk/panel';

export const STOCKDESK_DEVICE_BUILDS: StockDeskDeviceBuild[] = [
  {
    id: 'android',
    platform: 'Android (.apk)',
    badge: 'v1.0.0 · 29,00 MB',
    title: 'App móvil Android',
    subtitle: 'POS oficial firmado con trabajo offline SHA-256, Keystore seguro y proxy integrado para teléfono o tablet.',
    status: 'ready',
    url: 'https://github.com/StudioLexair/stockdesk-releases/releases/download/v1.0.0/StockDesk-arm64.apk',
    external: true,
    fileName: 'StockDesk-arm64.apk',
    sizeLabel: '29,00 MB',
    sha256: 'c84ddb22c21b20fac02bcd484d29349b00c37e3ddbd037a6d52770b6a9598285',
    workflowRun: STOCKDESK_WORKFLOW_RUN,
    licenseNote: 'APK ARM64 firmado oficialmente. Actívalo con tu cuenta, código LEX o Token SDK y funciona offline.',
  },
  {
    id: 'windows',
    platform: 'Windows x64 (.exe)',
    badge: 'v1.0.0 · 13,45 MB',
    title: 'App escritorio Windows',
    subtitle: 'Instalador oficial Inno Setup para Windows 10/11 x64 con túnel proxy DPAPI y bundle offline verificado.',
    status: 'ready',
    url: 'https://github.com/StudioLexair/stockdesk-releases/releases/download/v1.0.0/StockDesk-Setup-x64.exe',
    external: true,
    fileName: 'StockDesk-Setup-x64.exe',
    sizeLabel: '13,45 MB',
    sha256: '5717d3b106aa2d48628ba2477543d93bb79dc1fb2c68dcda0450ab931f574c15',
    portableUrl: 'https://github.com/StudioLexair/stockdesk-releases/releases/download/v1.0.0/StockDesk-Windows-x64.zip',
    portableFileName: 'StockDesk-Windows-x64.zip',
    portableSizeLabel: '16,26 MB',
    portableSha256: '90da1dd56d194feb482aefa030c10114d101453a5ad119778ba3ea26d6bbf203',
    workflowRun: STOCKDESK_WORKFLOW_RUN,
    licenseNote: 'Ejecuta StockDesk-Setup-x64.exe o usa la versión portátil ZIP (StockDesk.exe) sin certificado Authenticode comercial.',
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
    licenseNote: 'Planes USD/CUP, 3 meses gratis para colaboradores o desbloqueo directo con Token SDK.',
  },
];
