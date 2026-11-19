// Metadatos reales del lanzamiento oficial v1.0.2 compilado y verificado en GitHub Actions
// sobre StudioLexair/stockdesk-flutter (commit 27207494a2a9c140911f7337baf57d86684bffe9, run #44608681658).
// Las descargas binarias se sirven directamente desde /stockdesk/downloads/* para iniciar al instante en la misma pestaña.

export type DetectedClientPlatform = 'windows' | 'android' | 'web';

export interface StockDeskDeviceBuild {
  id: 'android' | 'windows' | 'web';
  platform: string;
  badge: string;
  title: string;
  subtitle: string;
  actionLabel: string;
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

export interface StockDeskDownloadVariant {
  id: 'windows-installer' | 'windows-portable' | 'android-apk' | 'web-online';
  platform: DetectedClientPlatform;
  name: string;
  description: string;
  sizeLabel: string;
  badge: string;
  url: string;
  external: boolean;
  fileName?: string;
  actionLabel: string;
}

export const STOCKDESK_WORKFLOW_RUN = 'https://github.com/StudioLexair/stockdesk-flutter/actions/runs/44608681658';

export const STOCKDESK_RELEASE_TAG = 'v1.0.2';

export const STOCKDESK_SHA256_SUMS_URL =
  'https://github.com/StudioLexair/stockdesk-releases/releases/download/v1.0.2/SHA256SUMS.txt';

export const STOCKDESK_CUENTA_URL = '/stockdesk/panel';

export const STOCKDESK_DEVICE_BUILDS: StockDeskDeviceBuild[] = [
  {
    id: 'android',
    platform: 'Android',
    badge: 'v1.0.2 · 29,0 MB',
    title: 'App móvil oficial',
    subtitle: 'Lleva tu inventario, caja y ventas desde tu teléfono o tablet, incluso sin conexión.',
    actionLabel: 'Descargar',
    status: 'ready',
    url: '/stockdesk/downloads/StockDesk-arm64.apk',
    external: false,
    fileName: 'StockDesk-arm64.apk',
    sizeLabel: '29,0 MB',
    sha256: '326af7f71675cb178213cce6fc269ecadc052e349d3ec43ebaf691e17b330f4d',
    workflowRun: STOCKDESK_WORKFLOW_RUN,
    licenseNote: 'Actívala con tu cuenta, código LEX o Token SDK y trabaja con o sin internet.',
  },
  {
    id: 'windows',
    platform: 'Windows',
    badge: 'v1.0.2 · 13,5 MB',
    title: 'App oficial para PC',
    subtitle: 'Instala StockDesk en tu computadora para cobrar rápido, imprimir tickets y controlar tu negocio.',
    actionLabel: 'Descargar',
    status: 'ready',
    url: '/stockdesk/downloads/StockDesk-Setup-x64.exe',
    external: false,
    fileName: 'StockDesk-Setup-x64.exe',
    sizeLabel: '13,5 MB',
    sha256: '278b5eb9f8eeae6f36402fbe22de3f02cf28f4e49c03fbf98f9421f05c90d435',
    portableUrl: '/stockdesk/downloads/StockDesk-Windows-x64.zip',
    portableFileName: 'StockDesk-Windows-x64.zip',
    portableSizeLabel: '16,3 MB',
    portableSha256: 'ccbbc20029d8238b0fde5d1b7371a1a0ad15902cab9bdc0224e3270a93fe405f',
    workflowRun: STOCKDESK_WORKFLOW_RUN,
    licenseNote: 'Compatible con Windows 10 y Windows 11. Disponible como instalador o versión portátil.',
  },
  {
    id: 'web',
    platform: 'Navegador',
    badge: 'Disponible ahora',
    title: 'StockDesk Online',
    subtitle: 'Úsalo directo desde cualquier navegador con sincronización automática entre tu caja principal y sucursales.',
    actionLabel: 'Abrir StockDesk',
    status: 'live_web',
    url: '/stockdesk/app/',
    external: false,
    licenseNote: 'Funciona al instante sin instalar nada en PC, Mac, iPhone o tablet.',
  },
];

export const STOCKDESK_DOWNLOAD_VARIANTS: StockDeskDownloadVariant[] = [
  {
    id: 'windows-installer',
    platform: 'windows',
    name: 'Windows · Instalador para PC',
    description: 'Instalación rápida recomendada para computadoras con Windows 10 u 11.',
    sizeLabel: '13,5 MB',
    badge: 'Recomendada para PC',
    url: '/stockdesk/downloads/StockDesk-Setup-x64.exe',
    external: false,
    fileName: 'StockDesk-Setup-x64.exe',
    actionLabel: 'Descargar',
  },
  {
    id: 'windows-portable',
    platform: 'windows',
    name: 'Windows · Versión portátil (.zip)',
    description: 'Descomprime la carpeta y abre el programa sin instalar nada en el sistema.',
    sizeLabel: '16,3 MB',
    badge: 'Sin instalación',
    url: '/stockdesk/downloads/StockDesk-Windows-x64.zip',
    external: false,
    fileName: 'StockDesk-Windows-x64.zip',
    actionLabel: 'Descargar',
  },
  {
    id: 'android-apk',
    platform: 'android',
    name: 'Android · App móvil oficial',
    description: 'Archivo de instalación directo para teléfonos y tablets Android.',
    sizeLabel: '29,0 MB',
    badge: 'Móvil y tablet',
    url: '/stockdesk/downloads/StockDesk-arm64.apk',
    external: false,
    fileName: 'StockDesk-arm64.apk',
    actionLabel: 'Descargar',
  },
  {
    id: 'web-online',
    platform: 'web',
    name: 'Navegador · StockDesk Online',
    description: 'Abre la aplicación directamente en tu navegador sin descargar archivos.',
    sizeLabel: 'Instantáneo',
    badge: 'Multiplataforma',
    url: '/stockdesk/app/',
    external: false,
    actionLabel: 'Abrir',
  },
];

export function detectClientPlatform(
  userAgent?: string,
  platformHint?: string,
): {
  platform: DetectedClientPlatform;
  deviceLabel: string;
  recommendedBuild: StockDeskDeviceBuild;
} {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const uaDataPlatform =
    typeof nav === 'object' && nav && 'userAgentData' in nav
      ? String((nav as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || '')
      : '';
  const ua = String(userAgent ?? nav?.userAgent ?? '').toLowerCase();
  const plat = String(platformHint ?? (uaDataPlatform || nav?.platform || '')).toLowerCase();

  let detected: DetectedClientPlatform = 'web';
  let deviceLabel = 'Tu navegador';

  if (ua.includes('android') || plat.includes('android')) {
    detected = 'android';
    deviceLabel = 'Android';
  } else if (
    ua.includes('windows') ||
    ua.includes('win64') ||
    ua.includes('win32') ||
    plat.includes('win')
  ) {
    detected = 'windows';
    deviceLabel = 'Windows';
  } else if (ua.includes('iphone') || ua.includes('ipad') || plat.includes('iphone') || plat.includes('ipad')) {
    detected = 'web';
    deviceLabel = 'iPhone / iPad';
  } else if (ua.includes('mac os') || ua.includes('macintosh') || plat.includes('mac')) {
    detected = 'web';
    deviceLabel = 'Mac';
  } else if (ua.includes('linux') || plat.includes('linux')) {
    detected = 'web';
    deviceLabel = 'Linux';
  }

  const recommendedBuild =
    STOCKDESK_DEVICE_BUILDS.find((b) => b.id === detected) || STOCKDESK_DEVICE_BUILDS[2];

  return {
    platform: detected,
    deviceLabel,
    recommendedBuild,
  };
}
