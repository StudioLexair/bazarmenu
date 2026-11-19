// Controlador global unificado de versiones y lanzamientos para Studio Lexair y StockDesk.
// Centraliza los 6 canales oficiales: Studio Lexair Web, StockDesk Web, StockDesk Panel,
// StockDesk POS Online, Windows x64 (.exe/.zip) y Android ARM64 (.apk).

import {
  STOCKDESK_DEVICE_BUILDS,
  STOCKDESK_RELEASE_TAG,
} from '../data/stockdeskReleases';

export type GlobalChannelId =
  | 'studio'
  | 'stockdesk-web'
  | 'stockdesk-panel'
  | 'stockdesk-pos'
  | 'stockdesk-windows'
  | 'stockdesk-android';

export interface ChannelReleaseInfo {
  version: string;
  buildId?: string;
  releasedAt?: string;
  title?: string;
  description?: string;
  features?: string[];
  feedUrl?: string;
  downloadUrl?: string;
  portableUrl?: string;
  sha256?: string;
  portableSha256?: string;
  sizeLabel?: string;
  portableSizeLabel?: string;
}

export interface GlobalVersionsManifest {
  schemaVersion: number;
  generatedAt: string;
  swBuildId?: string;
  releaseTag?: string;
  channels: Partial<Record<GlobalChannelId, ChannelReleaseInfo>>;
}

export interface PlatformVersionSummary {
  id: GlobalChannelId;
  label: string;
  scope: 'web' | 'pos' | 'native';
  embeddedVersion: string;
  embeddedBuildId?: string;
  liveVersion?: string;
  liveBuildId?: string;
  status: 'uptodate' | 'update_available' | 'unknown';
  title?: string;
  releasedAt?: string;
  downloadUrl?: string;
  portableUrl?: string;
}

function readGlobalConst(fn: () => string): string {
  try {
    const val = fn();
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

export function parseSemver(version?: string | null): [number, number, number] | null {
  if (!version) return null;
  const m = version.trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function compareSemver(a?: string | null, b?: string | null): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

export function getLocalEmbeddedChannels(): Record<GlobalChannelId, ChannelReleaseInfo> {
  const win = STOCKDESK_DEVICE_BUILDS.find((b) => b.id === 'windows');
  const and = STOCKDESK_DEVICE_BUILDS.find((b) => b.id === 'android');
  const nativeVer = STOCKDESK_RELEASE_TAG.replace(/^v/i, '');

  return {
    studio: {
      version: readGlobalConst(() => __APP_VERSION__) || 'dev',
      buildId: readGlobalConst(() => __APP_BUILD_ID__) || 'local',
      feedUrl: '/release-notes.json',
    },
    'stockdesk-web': {
      version: readGlobalConst(() => __SD_WEB_VERSION__) || 'dev',
      buildId: readGlobalConst(() => __SD_WEB_BUILD_ID__) || 'local',
      feedUrl: '/stockdesk/release-notes.json',
    },
    'stockdesk-panel': {
      version: readGlobalConst(() => __SD_PANEL_VERSION__) || 'dev',
      buildId: readGlobalConst(() => __SD_PANEL_BUILD_ID__) || 'local',
      feedUrl: '/stockdesk/panel-release-notes.json',
    },
    'stockdesk-pos': {
      version: readGlobalConst(() => __SD_POS_VERSION__) || 'dev',
      buildId: readGlobalConst(() => __SD_POS_BUILD_ID__) || 'local',
      feedUrl: '/stockdesk/app/release-notes.json',
    },
    'stockdesk-windows': {
      version: nativeVer,
      downloadUrl: win?.url || '/stockdesk/downloads/StockDesk-Setup-x64.exe',
      portableUrl: win?.portableUrl || '/stockdesk/downloads/StockDesk-Windows-x64.zip',
      sha256: win?.sha256,
      portableSha256: win?.portableSha256,
      sizeLabel: win?.sizeLabel,
      portableSizeLabel: win?.portableSizeLabel,
    },
    'stockdesk-android': {
      version: nativeVer,
      downloadUrl: and?.url || '/stockdesk/downloads/StockDesk-arm64.apk',
      sha256: and?.sha256,
      sizeLabel: and?.sizeLabel,
    },
  };
}

export async function fetchGlobalVersionsManifest(): Promise<GlobalVersionsManifest | null> {
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch(`/versions.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const raw = (await res.json()) as Partial<GlobalVersionsManifest>;
    if (!raw || typeof raw !== 'object' || !raw.channels || typeof raw.channels !== 'object') {
      return null;
    }
    return {
      schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1,
      generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : new Date().toISOString(),
      swBuildId: typeof raw.swBuildId === 'string' ? raw.swBuildId : undefined,
      releaseTag: typeof raw.releaseTag === 'string' ? raw.releaseTag : undefined,
      channels: raw.channels,
    };
  } catch {
    return null;
  }
}

export function summarizeAllChannels(
  manifest: GlobalVersionsManifest | null,
): PlatformVersionSummary[] {
  const local = getLocalEmbeddedChannels();
  const defs: Array<{ id: GlobalChannelId; label: string; scope: 'web' | 'pos' | 'native' }> = [
    { id: 'studio', label: 'Studio Lexair Web', scope: 'web' },
    { id: 'stockdesk-web', label: 'StockDesk Web', scope: 'web' },
    { id: 'stockdesk-panel', label: 'StockDesk Panel', scope: 'web' },
    { id: 'stockdesk-pos', label: 'StockDesk POS Online', scope: 'pos' },
    { id: 'stockdesk-windows', label: 'StockDesk Windows x64', scope: 'native' },
    { id: 'stockdesk-android', label: 'StockDesk Android ARM64', scope: 'native' },
  ];

  return defs.map((def) => {
    const emb = local[def.id];
    const remote = manifest?.channels?.[def.id];
    if (!remote || !remote.version) {
      return {
        id: def.id,
        label: def.label,
        scope: def.scope,
        embeddedVersion: emb.version,
        embeddedBuildId: emb.buildId,
        status: 'unknown',
        downloadUrl: emb.downloadUrl,
        portableUrl: emb.portableUrl,
      };
    }

    let updateAvailable = false;
    if (def.scope === 'native') {
      updateAvailable = compareSemver(remote.version, emb.version) > 0;
    } else {
      const verDiff =
        Boolean(remote.version) &&
        Boolean(emb.version) &&
        emb.version !== 'dev' &&
        remote.version !== emb.version;
      const buildDiff =
        Boolean(remote.buildId) &&
        Boolean(emb.buildId) &&
        emb.buildId !== 'local' &&
        remote.buildId !== emb.buildId;
      updateAvailable = verDiff || buildDiff;
    }

    return {
      id: def.id,
      label: def.label,
      scope: def.scope,
      embeddedVersion: emb.version,
      embeddedBuildId: emb.buildId,
      liveVersion: remote.version,
      liveBuildId: remote.buildId,
      status: updateAvailable ? 'update_available' : 'uptodate',
      title: remote.title,
      releasedAt: remote.releasedAt,
      downloadUrl: remote.downloadUrl || emb.downloadUrl,
      portableUrl: remote.portableUrl || emb.portableUrl,
    };
  });
}
