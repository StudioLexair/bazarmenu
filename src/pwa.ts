// Registro del service worker, detección rápida de actualizaciones e instalación PWA controlada por modal.
// Captura `beforeinstallprompt` globalmente para mostrar un modal limpio (sin banners pegajosos sobre la cabecera)
// y permite volver a abrir la instalación en cualquier momento tras cerrarlo.

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface InstallSnapshot {
  canPrompt: boolean;
  installed: boolean;
  modalOpen: boolean;
  platformHint: 'ios' | 'android' | 'desktop';
}

export interface ReleaseNotesSnapshot {
  version?: string;
  buildId?: string;
  releasedAt?: string;
  title?: string;
  description?: string;
  features?: string[];
}

export interface UpdateCheckResult {
  status: 'available' | 'uptodate' | 'error';
  version?: string;
  buildId?: string;
  notes?: ReleaseNotesSnapshot;
  source?: 'release-notes' | 'service-worker' | 'local';
}

const DISMISSED_KEY = 'lexair_update_dismissed';
const INSTALL_DISMISSED_KEY = 'lexair_install_dismissed';
const CHECK_MIN_INTERVAL_MS = 10_000;
const POLL_INTERVAL_MS = 30_000;

type Listener = () => void;
const listeners = new Set<Listener>();
const installListeners = new Set<Listener>();
let waitingWorker: ServiceWorker | null = null;
let activeReg: ServiceWorkerRegistration | null = null;
let updateNotifiedForKey: string | null = null;
let latestReleaseSnapshot: ReleaseNotesSnapshot | null = null;
let lastCheckAt = 0;

let deferredInstallPrompt: InstallPromptEvent | null = null;
let appInstalled = false;
let installModalOpen = false;
let installAutoTriggered = false;
let installEventsBound = false;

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

function wasInstallDismissedThisSession(): boolean {
  try {
    return sessionStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function emitInstall() {
  installListeners.forEach((fn) => fn());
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
    if (!installAutoTriggered && !wasInstallDismissedThisSession()) {
      installAutoTriggered = true;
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

export function getInstallSnapshot(): InstallSnapshot {
  return {
    canPrompt: Boolean(deferredInstallPrompt),
    installed: appInstalled || isStandaloneMode(),
    modalOpen: installModalOpen,
    platformHint: detectInstallPlatform(),
  };
}

export function subscribeInstall(fn: Listener): () => void {
  bindInstallListeners();
  installListeners.add(fn);
  return () => installListeners.delete(fn);
}

export function openInstallModal() {
  bindInstallListeners();
  installModalOpen = true;
  emitInstall();
}

export function dismissInstallModal() {
  try {
    sessionStorage.setItem(INSTALL_DISMISSED_KEY, '1');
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

function currentEmbeddedVersion(): string {
  try {
    return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__.trim() : '';
  } catch {
    return '';
  }
}

function currentEmbeddedBuildId(): string {
  try {
    return typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__.trim() : '';
  } catch {
    return '';
  }
}

function getDismissedVersion(): string {
  try {
    return sessionStorage.getItem(DISMISSED_KEY) || '';
  } catch {
    return '';
  }
}

export function subscribeUpdate(fn: Listener): () => void {
  listeners.add(fn);
  if (waitingWorker || updateNotifiedForKey) fn();
  return () => listeners.delete(fn);
}

export function getLatestReleaseSnapshot(): ReleaseNotesSnapshot | null {
  return latestReleaseSnapshot;
}

export function hasPendingUpdate(): boolean {
  return Boolean(waitingWorker || updateNotifiedForKey);
}

function notify(worker: ServiceWorker | null, versionKey?: string, force = false) {
  if (worker) waitingWorker = worker;
  const key = versionKey || (worker ? `sw-waiting:${worker.scriptURL || 'sw'}` : '');
  if (!key) return;
  if (!force && getDismissedVersion() === key) return;
  if (!force && updateNotifiedForKey === key) return;
  updateNotifiedForKey = key;
  listeners.forEach((fn) => fn());
}

export function openUpdateModal() {
  try {
    sessionStorage.removeItem(DISMISSED_KEY);
  } catch {
    /* modo privado */
  }
  const key = latestReleaseSnapshot?.buildId
    ? `${latestReleaseSnapshot.version || 'live'}+${latestReleaseSnapshot.buildId}`
    : latestReleaseSnapshot?.version || updateNotifiedForKey || 'manual-open';
  notify(waitingWorker || activeReg?.waiting || null, key, true);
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
    title: typeof data.title === 'string' ? data.title.trim() : undefined,
    description: typeof data.description === 'string' ? data.description.trim() : undefined,
    features: features.length > 0 ? features : undefined,
  };
}

async function checkReleaseVersion(forceModal = false): Promise<UpdateCheckResult> {
  const embeddedVer = currentEmbeddedVersion();
  const embeddedBuild = currentEmbeddedBuildId();
  if (typeof fetch !== 'function') {
    return { status: 'uptodate', version: embeddedVer || undefined, buildId: embeddedBuild || undefined, source: 'local' };
  }
  try {
    const res = await fetch(`/release-notes.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return { status: 'error' };
    const snap = normalizeReleasePayload(await res.json());
    if (!snap) return { status: 'error' };
    latestReleaseSnapshot = snap;

    const liveVer = snap.version || '';
    const liveBuild = snap.buildId || '';
    const versionChanged = Boolean(liveVer && embeddedVer && embeddedVer !== 'dev' && liveVer !== embeddedVer);
    const buildChanged = Boolean(liveBuild && embeddedBuild && embeddedBuild !== 'local' && liveBuild !== embeddedBuild);
    const workerWaiting = Boolean(waitingWorker || activeReg?.waiting);

    if (versionChanged || buildChanged || workerWaiting) {
      const updateKey = liveBuild ? `${liveVer || 'live'}+${liveBuild}` : liveVer || 'sw-waiting';
      activeReg?.update().catch(() => undefined);
      notify(activeReg?.waiting ?? waitingWorker, updateKey, forceModal);
      return {
        status: 'available',
        version: liveVer || embeddedVer || undefined,
        buildId: liveBuild || embeddedBuild || undefined,
        notes: snap,
        source: workerWaiting && !versionChanged && !buildChanged ? 'service-worker' : 'release-notes',
      };
    }

    return {
      status: 'uptodate',
      version: liveVer || embeddedVer || undefined,
      buildId: liveBuild || embeddedBuild || undefined,
      notes: snap,
      source: 'release-notes',
    };
  } catch {
    if (waitingWorker || activeReg?.waiting) {
      return { status: 'available', version: embeddedVer || undefined, source: 'service-worker' };
    }
    return { status: 'error' };
  }
}

export async function checkForUpdatesNow(force = false): Promise<UpdateCheckResult> {
  const embeddedVer = currentEmbeddedVersion();
  if (!import.meta.env.PROD && !force) {
    return { status: 'uptodate', version: embeddedVer || undefined, source: 'local' };
  }
  const now = Date.now();
  if (!force && now - lastCheckAt < CHECK_MIN_INTERVAL_MS) {
    if (hasPendingUpdate()) {
      return {
        status: 'available',
        version: latestReleaseSnapshot?.version || embeddedVer || undefined,
        buildId: latestReleaseSnapshot?.buildId,
        notes: latestReleaseSnapshot || undefined,
      };
    }
    return {
      status: 'uptodate',
      version: latestReleaseSnapshot?.version || embeddedVer || undefined,
      notes: latestReleaseSnapshot || undefined,
      source: 'local',
    };
  }
  lastCheckAt = now;
  activeReg?.update().catch(() => undefined);
  return checkReleaseVersion(false);
}

export function applyUpdate() {
  try {
    sessionStorage.removeItem(DISMISSED_KEY);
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
    void checkReleaseVersion(false).then((result) => {
      if (result.status !== 'available') {
        const key = latestReleaseSnapshot?.buildId
          ? `${latestReleaseSnapshot.version || 'live'}+${latestReleaseSnapshot.buildId}`
          : `sw-waiting:${worker.scriptURL || Date.now()}`;
        notify(worker, key);
      }
    });
  };

  const start = () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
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
          void checkForUpdatesNow(true);
        })
        .catch(() => {
          void checkForUpdatesNow(true);
        });

      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloaded) return;
        reloaded = true;
        window.location.reload();
      });
    } else {
      void checkForUpdatesNow(true);
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') void checkForUpdatesNow();
    };
    window.addEventListener('focus', () => void checkForUpdatesNow());
    window.addEventListener('online', () => void checkForUpdatesNow(true));
    document.addEventListener('visibilitychange', onVisible);
    window.setInterval(() => {
      if (document.visibilityState === 'visible') void checkForUpdatesNow();
    }, POLL_INTERVAL_MS);
  };

  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
