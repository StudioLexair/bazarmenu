// Registro del service worker, canales de actualización separados por app
// (Studio Lexair Web, StockDesk Web Comercial y StockDesk Panel Administrativo)
// e instalación PWA controlada por modal según la ruta activa.

import { isStandaloneBazarHost } from './lib/bazarHost';

export type AppChannel = 'studio' | 'stockdesk-web' | 'stockdesk-panel' | 'private';

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface InstallSnapshot {
  canPrompt: boolean;
  installed: boolean;
  modalOpen: boolean;
  platformHint: 'ios' | 'android' | 'desktop';
  channel: AppChannel;
}

export interface ReleaseNotesSnapshot {
  version?: string;
  buildId?: string;
  releasedAt?: string;
  mandatory?: boolean;
  title?: string;
  description?: string;
  features?: string[];
}

export interface ActiveUpdateSnapshot {
  channel: AppChannel;
  pending: boolean;
  notes: ReleaseNotesSnapshot | null;
}

export interface UpdateCheckResult {
  status: 'available' | 'uptodate' | 'error';
  version?: string;
  buildId?: string;
  notes?: ReleaseNotesSnapshot;
  source?: 'release-notes' | 'service-worker' | 'local';
  channel?: AppChannel;
}

const CHECK_MIN_INTERVAL_MS = 10_000;
const POLL_INTERVAL_MS = 30_000;

interface ChannelConfig {
  feedUrl: string;
  dismissKey: string;
  embeddedVersion: () => string;
  embeddedBuildId: () => string;
}

function readDefined(fn: () => string): string {
  try {
    const val = fn();
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

const CHANNEL_CONFIG: Record<Exclude<AppChannel, 'private'>, ChannelConfig> = {
  studio: {
    feedUrl: '/release-notes.json',
    dismissKey: 'lexair_update_dismissed_studio',
    embeddedVersion: () => readDefined(() => __APP_VERSION__),
    embeddedBuildId: () => readDefined(() => __APP_BUILD_ID__),
  },
  'stockdesk-web': {
    feedUrl: '/stockdesk/release-notes.json',
    dismissKey: 'lexair_update_dismissed_sd_web',
    embeddedVersion: () => readDefined(() => __SD_WEB_VERSION__),
    embeddedBuildId: () => readDefined(() => __SD_WEB_BUILD_ID__),
  },
  'stockdesk-panel': {
    feedUrl: '/stockdesk/panel-release-notes.json',
    dismissKey: 'lexair_update_dismissed_sd_panel',
    embeddedVersion: () => readDefined(() => __SD_PANEL_VERSION__),
    embeddedBuildId: () => readDefined(() => __SD_PANEL_BUILD_ID__),
  },
};

type Listener = () => void;
const listeners = new Set<Listener>();
const installListeners = new Set<Listener>();
let waitingWorker: ServiceWorker | null = null;
let activeReg: ServiceWorkerRegistration | null = null;

const notifiedKeyByChannel: Partial<Record<AppChannel, string | null>> = {};
const snapshotByChannel: Partial<Record<AppChannel, ReleaseNotesSnapshot | null>> = {};
const lastCheckByChannel: Partial<Record<AppChannel, number>> = {};

let deferredInstallPrompt: InstallPromptEvent | null = null;
let appInstalled = false;
let installModalOpen = false;
let installAutoTriggeredChannel: Partial<Record<string, boolean>> = {};
let installEventsBound = false;
let currentRoutePath = '/';

export function resolveAppChannel(pathname?: string): AppChannel {
  const raw =
    typeof pathname === 'string'
      ? pathname
      : typeof window !== 'undefined'
        ? window.location.pathname || '/'
        : currentRoutePath;
  const p = raw.toLowerCase();
  if (p === '/stockdesk/panel' || p.startsWith('/stockdesk/panel/')) return 'stockdesk-panel';
  if (p === '/stockdesk' || p === '/stockdesk/') return 'stockdesk-web';
  if (
    isStandaloneBazarHost() ||
    p === '/admin' ||
    p.startsWith('/admin/') ||
    p === '/embajadores/panel' ||
    p.startsWith('/embajadores/panel/') ||
    p === '/colaboradores/panel' ||
    p.startsWith('/colaboradores/panel/') ||
    p.startsWith('/para/') ||
    p.startsWith('/contrato/')
  ) {
    return 'private';
  }
  return 'studio';
}

function installScopeGroup(channel: AppChannel): 'stockdesk' | 'studio' | 'private' {
  if (channel === 'stockdesk-web' || channel === 'stockdesk-panel') return 'stockdesk';
  if (channel === 'private') return 'private';
  return 'studio';
}

function detectInstallPlatform(): 'ios' | 'android' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'desktop';
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return mediaStandalone || iosStandalone;
}

function installDismissKeyForChannel(channel: AppChannel): string {
  return installScopeGroup(channel) === 'stockdesk' ? 'lexair_install_dismissed_sd' : 'lexair_install_dismissed_studio';
}

function wasInstallDismissedThisSession(channel: AppChannel): boolean {
  try {
    return sessionStorage.getItem(installDismissKeyForChannel(channel)) === '1';
  } catch {
    return false;
  }
}

function emitInstall() {
  installListeners.forEach((fn) => fn());
}

function emitUpdate() {
  listeners.forEach((fn) => fn());
}

export function bindInstallListeners() {
  if (installEventsBound || typeof window === 'undefined') return;
  installEventsBound = true;
  if (isStandaloneMode()) {
    appInstalled = true;
  }

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredInstallPrompt = e as InstallPromptEvent;
    appInstalled = false;
    const channel = resolveAppChannel();
    const group = installScopeGroup(channel);
    if (group !== 'private' && !installAutoTriggeredChannel[group] && !wasInstallDismissedThisSession(channel)) {
      installAutoTriggeredChannel[group] = true;
      installModalOpen = true;
    }
    emitInstall();
  });

  window.addEventListener('appinstalled', () => {
    appInstalled = true;
    deferredInstallPrompt = null;
    installModalOpen = false;
    emitInstall();
  });
}

function ensureHeadLink(rel: string): HTMLLinkElement | null {
  if (typeof document === 'undefined' || !document.head) return null;
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    document.head.appendChild(el);
  }
  return el;
}

export function syncRoutePwaContext(pathname?: string) {
  if (typeof pathname === 'string') currentRoutePath = pathname;
  const channel = resolveAppChannel(currentRoutePath);
  const group = installScopeGroup(channel);

  if (typeof document !== 'undefined' && document.head) {
    const manifestLink = document.head.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const iconLink = ensureHeadLink('icon');
    const appleLink = ensureHeadLink('apple-touch-icon');
    const themeMeta = document.head.querySelector<HTMLMetaElement>('meta[name="theme-color"]');

    if (isStandaloneBazarHost()) {
      const m = ensureHeadLink('manifest');
      if (m) m.setAttribute('href', '/bazar.webmanifest');
      if (iconLink) {
        iconLink.setAttribute('type', 'image/png');
        iconLink.setAttribute('href', '/brand/logo-bazar-192.png');
      }
      if (appleLink) appleLink.setAttribute('href', '/brand/logo-bazar-192.png');
      if (themeMeta) themeMeta.setAttribute('content', '#0369a1');
    } else if (group === 'stockdesk') {
      const m = ensureHeadLink('manifest');
      if (m) m.setAttribute('href', '/stockdesk/platform.webmanifest');
      if (iconLink) {
        iconLink.setAttribute('type', 'image/png');
        iconLink.setAttribute('href', '/stockdesk/assets/icon-192.png');
      }
      if (appleLink) appleLink.setAttribute('href', '/stockdesk/assets/icon-192.png');
      if (themeMeta) themeMeta.setAttribute('content', '#ea580c');
    } else if (group === 'private') {
      manifestLink?.remove();
      if (iconLink) {
        iconLink.setAttribute('type', 'image/png');
        iconLink.setAttribute('href', '/icons/icon-192.png');
      }
      if (appleLink) appleLink.setAttribute('href', '/icons/icon-192.png');
      if (themeMeta) themeMeta.setAttribute('content', '#ffffff');
    } else {
      const m = ensureHeadLink('manifest');
      if (m) m.setAttribute('href', '/manifest.webmanifest');
      if (iconLink) {
        iconLink.setAttribute('type', 'image/png');
        iconLink.setAttribute('href', '/icons/icon-192.png');
      }
      if (appleLink) appleLink.setAttribute('href', '/icons/icon-192.png');
      if (themeMeta) themeMeta.setAttribute('content', '#ffffff');
    }
  }

  if (group === 'private' && installModalOpen) {
    installModalOpen = false;
    emitInstall();
  } else if (
    deferredInstallPrompt &&
    group !== 'private' &&
    !installAutoTriggeredChannel[group] &&
    !wasInstallDismissedThisSession(channel)
  ) {
    installAutoTriggeredChannel[group] = true;
    installModalOpen = true;
    emitInstall();
  }

  emitUpdate();
  if (channel !== 'private' && import.meta.env.PROD) {
    void checkForUpdatesNow(false, currentRoutePath);
  }
}

export function getInstallSnapshot(pathname?: string): InstallSnapshot {
  const channel = resolveAppChannel(pathname);
  return {
    canPrompt: Boolean(deferredInstallPrompt),
    installed: appInstalled || isStandaloneMode(),
    modalOpen: channel === 'private' ? false : installModalOpen,
    platformHint: detectInstallPlatform(),
    channel,
  };
}

export function subscribeInstall(fn: Listener): () => void {
  bindInstallListeners();
  installListeners.add(fn);
  return () => installListeners.delete(fn);
}

export function openInstallModal(pathname?: string) {
  bindInstallListeners();
  const channel = resolveAppChannel(pathname);
  if (channel === 'private') return;
  installModalOpen = true;
  emitInstall();
}

export function dismissInstallModal(pathname?: string) {
  const channel = resolveAppChannel(pathname);
  try {
    sessionStorage.setItem(installDismissKeyForChannel(channel), '1');
  } catch {
    /* modo privado */
  }
  installModalOpen = false;
  emitInstall();
}

export async function promptNativeInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredInstallPrompt) return 'unavailable';
  const promptEvent = deferredInstallPrompt;
  deferredInstallPrompt = null;
  await promptEvent.prompt();
  const choice = await promptEvent.userChoice;
  if (choice.outcome === 'accepted') {
    appInstalled = true;
    installModalOpen = false;
  } else {
    dismissInstallModal();
  }
  emitInstall();
  return choice.outcome;
}

function getDismissedVersion(channel: Exclude<AppChannel, 'private'>): string {
  try {
    return sessionStorage.getItem(CHANNEL_CONFIG[channel].dismissKey) || '';
  } catch {
    return '';
  }
}

export function subscribeUpdate(fn: Listener): () => void {
  listeners.add(fn);
  const channel = resolveAppChannel();
  if (channel !== 'private' && (waitingWorker || notifiedKeyByChannel[channel])) fn();
  return () => listeners.delete(fn);
}

export function getLatestReleaseSnapshot(pathname?: string): ReleaseNotesSnapshot | null {
  const channel = resolveAppChannel(pathname);
  const effective = channel === 'private' ? 'studio' : channel;
  return snapshotByChannel[effective] || null;
}

export function hasPendingUpdate(pathname?: string): boolean {
  const channel = resolveAppChannel(pathname);
  if (channel === 'private') return false;
  return Boolean(waitingWorker || notifiedKeyByChannel[channel]);
}

export function getActiveUpdateSnapshot(pathname?: string): ActiveUpdateSnapshot {
  const channel = resolveAppChannel(pathname);
  if (channel === 'private') {
    return { channel, pending: false, notes: null };
  }
  return {
    channel,
    pending: Boolean(notifiedKeyByChannel[channel] || waitingWorker),
    notes: snapshotByChannel[channel] || null,
  };
}

export function dismissActiveUpdateModal(channelOverride?: AppChannel) {
  const channel = channelOverride || resolveAppChannel();
  if (channel === 'private') return;
  const snap = snapshotByChannel[channel];
  const ver = snap?.buildId
    ? `${snap.version?.trim() || 'live'}+${snap.buildId}`
    : snap?.version?.trim() || 'sw-waiting';
  try {
    sessionStorage.setItem(CHANNEL_CONFIG[channel].dismissKey, ver);
  } catch {
    /* modo privado */
  }
  notifiedKeyByChannel[channel] = null;
  emitUpdate();
}

function notifyChannel(
  channel: Exclude<AppChannel, 'private'>,
  worker: ServiceWorker | null,
  versionKey?: string,
  force = false,
) {
  if (worker) waitingWorker = worker;
  const key = versionKey || (worker ? `sw-waiting:${worker.scriptURL || 'sw'}` : '');
  if (!key) return;
  if (!force && getDismissedVersion(channel) === key) return;
  if (!force && notifiedKeyByChannel[channel] === key) return;
  notifiedKeyByChannel[channel] = key;
  emitUpdate();
}

export function openUpdateModal(pathname?: string) {
  const rawChannel = resolveAppChannel(pathname);
  const channel: Exclude<AppChannel, 'private'> = rawChannel === 'private' ? 'studio' : rawChannel;
  try {
    sessionStorage.removeItem(CHANNEL_CONFIG[channel].dismissKey);
  } catch {
    /* modo privado */
  }
  const snap = snapshotByChannel[channel];
  const key = snap?.buildId
    ? `${snap.version || 'live'}+${snap.buildId}`
    : snap?.version || notifiedKeyByChannel[channel] || 'manual-open';
  notifyChannel(channel, waitingWorker || activeReg?.waiting || null, key, true);
}

function normalizeReleasePayload(raw: unknown): ReleaseNotesSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const rawFeatures = Array.isArray(data.features)
    ? data.features
    : Array.isArray(data.notes)
      ? data.notes
      : [];
  const features = rawFeatures
    .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
    .slice(0, 4);
  return {
    version: typeof data.version === 'string' ? data.version.trim() : undefined,
    buildId: typeof data.buildId === 'string' ? data.buildId.trim() : undefined,
    releasedAt: typeof data.releasedAt === 'string' ? data.releasedAt.trim() : undefined,
    mandatory: typeof data.mandatory === 'boolean' ? data.mandatory : undefined,
    title: typeof data.title === 'string' ? data.title.trim() : undefined,
    description: typeof data.description === 'string' ? data.description.trim() : undefined,
    features: features.length > 0 ? features : undefined,
  };
}

async function fetchChannelReleasePayload(
  channel: Exclude<AppChannel, 'private'>,
): Promise<ReleaseNotesSnapshot | null> {
  const cfg = CHANNEL_CONFIG[channel];
  try {
    const res = await fetch(`/versions.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const globalRaw = (await res.json()) as { channels?: Record<string, unknown>; version?: unknown; title?: unknown } | null;
      if (globalRaw && globalRaw.channels && typeof globalRaw.channels === 'object') {
        const normalized = normalizeReleasePayload(globalRaw.channels[channel]);
        if (normalized) return normalized;
      } else {
        const direct = normalizeReleasePayload(globalRaw);
        if (direct) return direct;
      }
    }
  } catch {
    /* respaldo al feed individual del canal */
  }
  const res = await fetch(`${cfg.feedUrl}?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) return null;
  return normalizeReleasePayload(await res.json());
}

async function checkReleaseVersion(
  channel: Exclude<AppChannel, 'private'>,
  forceModal = false,
): Promise<UpdateCheckResult> {
  const cfg = CHANNEL_CONFIG[channel];
  const embeddedVer = cfg.embeddedVersion();
  const embeddedBuild = cfg.embeddedBuildId();
  if (typeof fetch !== 'function') {
    return { status: 'uptodate', version: embeddedVer || undefined, buildId: embeddedBuild || undefined, source: 'local', channel };
  }
  try {
    const snap = await fetchChannelReleasePayload(channel);
    if (!snap) return { status: 'error', channel };
    snapshotByChannel[channel] = snap;

    const liveVer = snap.version || '';
    const liveBuild = snap.buildId || '';
    const versionChanged = Boolean(liveVer && embeddedVer && embeddedVer !== 'dev' && liveVer !== embeddedVer);
    const buildChanged = Boolean(liveBuild && embeddedBuild && embeddedBuild !== 'local' && liveBuild !== embeddedBuild);
    const workerWaiting = Boolean(waitingWorker || activeReg?.waiting);

    if (versionChanged || buildChanged || workerWaiting) {
      const updateKey = liveBuild ? `${liveVer || 'live'}+${liveBuild}` : liveVer || 'sw-waiting';
      activeReg?.update().catch(() => undefined);
      notifyChannel(channel, activeReg?.waiting ?? waitingWorker, updateKey, forceModal);
      return {
        status: 'available',
        version: liveVer || embeddedVer || undefined,
        buildId: liveBuild || embeddedBuild || undefined,
        notes: snap,
        source: workerWaiting && !versionChanged && !buildChanged ? 'service-worker' : 'release-notes',
        channel,
      };
    }

    return {
      status: 'uptodate',
      version: liveVer || embeddedVer || undefined,
      buildId: liveBuild || embeddedBuild || undefined,
      notes: snap,
      source: 'release-notes',
      channel,
    };
  } catch {
    if (waitingWorker || activeReg?.waiting) {
      return { status: 'available', version: embeddedVer || undefined, source: 'service-worker', channel };
    }
    return { status: 'error', channel };
  }
}

export async function checkForUpdatesNow(force = false, pathname?: string): Promise<UpdateCheckResult> {
  const rawChannel = resolveAppChannel(pathname);
  const channel: Exclude<AppChannel, 'private'> = rawChannel === 'private' ? 'studio' : rawChannel;
  const embeddedVer = CHANNEL_CONFIG[channel].embeddedVersion();
  if (!import.meta.env.PROD && !force) {
    return { status: 'uptodate', version: embeddedVer || undefined, source: 'local', channel };
  }
  const now = Date.now();
  const prevAt = lastCheckByChannel[channel] || 0;
  if (!force && now - prevAt < CHECK_MIN_INTERVAL_MS) {
    if (hasPendingUpdate(pathname)) {
      return {
        status: 'available',
        version: snapshotByChannel[channel]?.version || embeddedVer || undefined,
        buildId: snapshotByChannel[channel]?.buildId,
        notes: snapshotByChannel[channel] || undefined,
        channel,
      };
    }
    return {
      status: 'uptodate',
      version: snapshotByChannel[channel]?.version || embeddedVer || undefined,
      notes: snapshotByChannel[channel] || undefined,
      source: 'local',
      channel,
    };
  }
  lastCheckByChannel[channel] = now;
  activeReg?.update().catch(() => undefined);
  return checkReleaseVersion(channel, false);
}

export function applyUpdate(channelOverride?: AppChannel) {
  const rawChannel = channelOverride || resolveAppChannel();
  const channel: Exclude<AppChannel, 'private'> = rawChannel === 'private' ? 'studio' : rawChannel;
  try {
    sessionStorage.removeItem(CHANNEL_CONFIG[channel].dismissKey);
  } catch {
    /* modo privado */
  }
  const clearAndReload = () => {
    if (typeof window === 'undefined') return;
    const cacheApi = 'caches' in window ? window.caches : null;
    if (cacheApi) {
      void cacheApi
        .keys()
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith('studio-lexair-')).map((k) => cacheApi.delete(k))))
        .finally(() => window.location.reload());
      return;
    }
    window.location.reload();
  };

  const targetWaiting = waitingWorker || activeReg?.waiting || null;
  if (targetWaiting) {
    targetWaiting.postMessage({ type: 'SKIP_WAITING' });
    // Respaldo por si controllerchange no se dispara a tiempo
    window.setTimeout(clearAndReload, 1500);
    return;
  }
  activeReg?.update().catch(() => undefined);
  clearAndReload();
}

let registered = false;

export function registerServiceWorker() {
  bindInstallListeners();
  if (registered) return;
  registered = true;
  if (!import.meta.env.PROD) return;

  const announceWaitingWorker = (worker: ServiceWorker) => {
    waitingWorker = worker;
    const rawChannel = resolveAppChannel();
    if (rawChannel === 'private') return;
    void checkReleaseVersion(rawChannel, false).then((result) => {
      if (result.status !== 'available') {
        const snap = snapshotByChannel[rawChannel];
        const key = snap?.buildId
          ? `${snap.version || 'live'}+${snap.buildId}`
          : `sw-waiting:${worker.scriptURL || Date.now()}`;
        notifyChannel(rawChannel, worker, key);
      }
    });
  };

  const start = () => {
    if ('serviceWorker' in navigator) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker
        .register(isStandaloneBazarHost() ? '/bazar-sw.js' : '/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          activeReg = reg;
          if (reg.waiting && navigator.serviceWorker.controller) {
            announceWaitingWorker(reg.waiting);
          }
          reg.addEventListener('updatefound', () => {
            const next = reg.installing;
            if (!next) return;
            next.addEventListener('statechange', () => {
              if (next.state === 'installed' && navigator.serviceWorker.controller) {
                announceWaitingWorker(next);
              }
            });
          });
          if (resolveAppChannel() !== 'private') {
            void checkForUpdatesNow(true);
          }
        })
        .catch(() => {
          if (resolveAppChannel() !== 'private') {
            void checkForUpdatesNow(true);
          }
        });

      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        // Initial installation must not interrupt a merchant action or erase chat state.
        if (reloaded || !hadController || isStandaloneBazarHost()) return;
        reloaded = true;
        window.location.reload();
      });
    } else if (resolveAppChannel() !== 'private') {
      void checkForUpdatesNow(true);
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible' && resolveAppChannel() !== 'private') {
        void checkForUpdatesNow();
      }
    };
    window.addEventListener('focus', () => {
      if (resolveAppChannel() !== 'private') void checkForUpdatesNow();
    });
    window.addEventListener('online', () => {
      if (resolveAppChannel() !== 'private') void checkForUpdatesNow(true);
    });
    document.addEventListener('visibilitychange', onVisible);
    window.setInterval(() => {
      if (document.visibilityState === 'visible' && resolveAppChannel() !== 'private') {
        void checkForUpdatesNow();
      }
    }, POLL_INTERVAL_MS);
  };

  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
