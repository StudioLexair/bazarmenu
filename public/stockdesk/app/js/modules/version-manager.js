/* Stock Desk POS · Gestor Unificado de Versiones y Lanzamientos
 * Sincroniza /versions.json (con respaldo /stockdesk/app/release-notes.json) para:
 * 1) Detectar actualizaciones del punto de venta web (/stockdesk/app/) por versión o buildId y recargar caché limpiamente.
 * 2) Detectar lanzamientos nativos (Windows x64 / Android ARM64) superiores a window.StockDeskNative.version.
 */
(function () {
  var DEFAULT_POS_VERSION = '2026.11.20-sd-pos-v1.0.4';
  var DISMISS_WEB_KEY = 'sd_pos_dismissed_ver';
  var DISMISS_NATIVE_KEY = 'sd_native_dismissed_ver';
  var CHECK_MIN_MS = 12000;
  var POLL_MS = 60000;

  function escapeHtml(text) {
    return String(text || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function cubeSvg(size) {
    var s = Number(size) || 44;
    return (
      '<svg viewBox="0 0 64 64" width="' + s + '" height="' + s + '" aria-hidden="true" style="display:block;flex:none;border-radius:' + Math.round(s * 0.27) + 'px;box-shadow:0 8px 20px rgba(234,88,12,0.22)">' +
      '  <defs>' +
      '    <linearGradient id="sdvm-bg" x1="0%" y1="0%" x2="100%" y2="100%">' +
      '      <stop offset="0%" stop-color="#fb923c" />' +
      '      <stop offset="100%" stop-color="#ea580c" />' +
      '    </linearGradient>' +
      '  </defs>' +
      '  <rect width="64" height="64" rx="16" fill="url(#sdvm-bg)" />' +
      '  <path d="M32 14L49 23.5V41.5L32 51L15 41.5V23.5L32 14Z" fill="rgba(255,255,255,0.2)" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round" />' +
      '  <path d="M15 23.5L32 33L49 23.5M32 33V51" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />' +
      '  <path d="M23.5 18.7L40.5 28.2" stroke="#fed7aa" stroke-width="2" stroke-linecap="round" />' +
      '</svg>'
    );
  }

  function parseSemver(v) {
    var m = String(v || '').trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)/);
    if (!m) return null;
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  }

  function compareSemver(a, b) {
    var pa = parseSemver(a);
    var pb = parseSemver(b);
    if (!pa || !pb) return 0;
    for (var i = 0; i < 3; i++) {
      if (pa[i] !== pb[i]) return pa[i] - pb[i];
    }
    return 0;
  }

  function getEmbeddedPosVersion() {
    return (typeof window.__SD_POS_VERSION__ === 'string' && window.__SD_POS_VERSION__.trim()) || DEFAULT_POS_VERSION;
  }

  function getEmbeddedPosBuildId() {
    var val = typeof window.__SD_POS_BUILD_ID__ === 'string' ? window.__SD_POS_BUILD_ID__.trim() : '';
    return val && val !== '__SD_POS_BUILD_ID__' ? val : '';
  }

  function getNativeInfo() {
    var nat = window.StockDeskNative;
    if (!nat || !nat.isNativeContainer) return null;
    var platform = String(nat.platform || '').toLowerCase();
    var version = String(nat.version || '').trim();
    if (!platform || !version) return null;
    return { platform: platform, version: version };
  }

  var state = {
    lastCheckAt: 0,
    remoteManifest: null,
    waitingWorker: null,
    registration: null,
    promptShown: false,
    webUpdateAvailable: false,
    nativeUpdateAvailable: false,
  };

  function renderFeatureList(features) {
    if (!Array.isArray(features) || features.length === 0) return '';
    return (
      '<ul style="margin:0;padding:0;list-style:none;display:grid;gap:6px;font-size:13px;color:#1e293b">' +
      features.slice(0, 4).map(function (item) {
        return '<li style="display:flex;align-items:flex-start;gap:8px"><span style="color:#ea580c;font-weight:800">✓</span><span>' + escapeHtml(item) + '</span></li>';
      }).join('') +
      '</ul>'
    );
  }

  function clearPosCachesAndReload(worker) {
    if (worker) {
      try { worker.postMessage({ type: 'SKIP_WAITING' }); } catch (_) {}
    }
    if ('caches' in window) {
      caches.keys().then(function (keys) {
        return Promise.all(
          keys
            .filter(function (k) { return k.indexOf('stockdesk-pos-') === 0 || k.indexOf('studio-lexair-') === 0; })
            .map(function (k) { return caches.delete(k); })
        );
      }).finally(function () {
        location.reload();
      });
    } else {
      setTimeout(function () { location.reload(); }, 400);
    }
  }

  function showPosUpdateBanner(worker, releaseInfo) {
    if (state.promptShown || document.getElementById('sd-sw-update-modal')) return;
    state.promptShown = true;
    var title = (releaseInfo && releaseInfo.title) || 'Stock Desk POS tiene mejoras';
    var desc = (releaseInfo && releaseInfo.description) || 'Hay una nueva versión lista para tu punto de venta. Tus ventas, inventario y sesión se mantienen intactos.';
    var version = (releaseInfo && releaseInfo.version) || '';
    var dismissKey = releaseInfo && releaseInfo.buildId ? (version + '+' + releaseInfo.buildId) : version;

    var box = document.createElement('div');
    box.id = 'sd-sw-update-modal';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Actualización disponible de Stock Desk');
    box.style.cssText = 'position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:16px;background:rgba(15,23,42,0.62);backdrop-filter:blur(8px);';
    box.innerHTML =
      '<div style="width:min(100%,440px);background:#ffffff;color:#0f172a;border-radius:22px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 28px 80px rgba(15,23,42,0.32);font-family:Inter,system-ui,sans-serif">' +
      '  <div style="padding:20px 22px 16px;background:linear-gradient(135deg,#fff7ed,#ffffff);border-bottom:1px solid #fed7aa;display:flex;align-items:center;gap:12px">' +
      cubeSvg(44) +
      '    <div style="min-width:0;flex:1"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#ea580c">Actualización · Stock Desk POS</span>' + (version ? '<span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:#ffedd5;color:#c2410c">' + escapeHtml(version) + '</span>' : '') + '</div><div style="font-size:18px;font-weight:700;line-height:1.2;margin-top:2px">' + escapeHtml(title) + '</div></div>' +
      '  </div>' +
      '  <div style="padding:18px 22px 20px;display:grid;gap:12px">' +
      '    <p style="margin:0;font-size:14px;color:#475569;line-height:1.5">' + escapeHtml(desc) + '</p>' +
      renderFeatureList(releaseInfo && releaseInfo.features) +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '      <button id="sd-sw-apply" type="button" style="flex:1 1 160px;min-height:42px;border:0;border-radius:12px;background:linear-gradient(135deg,#f97316,#ea580c);color:#fff;font-weight:700;font-size:14px;cursor:pointer;padding:0 16px">Actualizar ahora</button>' +
      '      <button id="sd-sw-later" type="button" style="min-height:42px;border:1px solid #cbd5e1;border-radius:12px;background:#fff;color:#475569;font-weight:600;font-size:14px;cursor:pointer;padding:0 16px">Ahora no</button>' +
      '    </div>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(box);
    document.getElementById('sd-sw-apply').addEventListener('click', function () {
      try { if (dismissKey) sessionStorage.setItem(DISMISS_WEB_KEY, dismissKey); } catch (_) {}
      clearPosCachesAndReload(worker || state.waitingWorker);
    });
    document.getElementById('sd-sw-later').addEventListener('click', function () {
      try { if (dismissKey) sessionStorage.setItem(DISMISS_WEB_KEY, dismissKey); } catch (_) {}
      state.promptShown = false;
      box.remove();
    });
  }

  function showNativeUpdateModal(nativeInfo, remoteNative) {
    if (state.promptShown || document.getElementById('sd-native-update-modal')) return;
    state.promptShown = true;
    var remoteVer = String((remoteNative && remoteNative.version) || '');
    var label = nativeInfo.platform === 'windows' ? 'Windows (PC)' : 'Android';
    var downloadUrl = (remoteNative && remoteNative.downloadUrl) || (nativeInfo.platform === 'windows' ? '/stockdesk/downloads/StockDesk-Setup-x64.exe' : '/stockdesk/downloads/StockDesk-arm64.apk');
    var portableUrl = nativeInfo.platform === 'windows' && remoteNative && remoteNative.portableUrl ? remoteNative.portableUrl : '';
    var title = (remoteNative && remoteNative.title) || ('Nueva app Stock Desk ' + remoteVer + ' para ' + label);
    var desc = (remoteNative && remoteNative.description) || ('Tu equipo usa v' + nativeInfo.version + ' y ya está disponible v' + remoteVer + ' con mejoras de seguridad y sincronización.');

    var box = document.createElement('div');
    box.id = 'sd-native-update-modal';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Actualización disponible de la app nativa');
    box.style.cssText = 'position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:16px;background:rgba(15,23,42,0.62);backdrop-filter:blur(8px);';
    box.innerHTML =
      '<div style="width:min(100%,450px);background:#ffffff;color:#0f172a;border-radius:22px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 28px 80px rgba(15,23,42,0.32);font-family:Inter,system-ui,sans-serif">' +
      '  <div style="padding:20px 22px 16px;background:linear-gradient(135deg,#fff7ed,#ffffff);border-bottom:1px solid #fed7aa;display:flex;align-items:center;gap:12px">' +
      cubeSvg(44) +
      '    <div style="min-width:0;flex:1"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#ea580c">App nativa · ' + escapeHtml(label) + '</span><span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:#ffedd5;color:#c2410c">v' + escapeHtml(nativeInfo.version) + ' → v' + escapeHtml(remoteVer) + '</span></div><div style="font-size:18px;font-weight:700;line-height:1.2;margin-top:2px">' + escapeHtml(title) + '</div></div>' +
      '  </div>' +
      '  <div style="padding:18px 22px 20px;display:grid;gap:12px">' +
      '    <p style="margin:0;font-size:14px;color:#475569;line-height:1.5">' + escapeHtml(desc) + '</p>' +
      renderFeatureList(remoteNative && remoteNative.features) +
      '    <div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '      <a id="sd-native-download" href="' + escapeHtml(downloadUrl) + '" style="flex:1 1 180px;min-height:42px;border:0;border-radius:12px;background:linear-gradient(135deg,#f97316,#ea580c);color:#fff;font-weight:700;font-size:14px;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;padding:0 16px">Descargar v' + escapeHtml(remoteVer) + '</a>' +
      (portableUrl ? '<a href="' + escapeHtml(portableUrl) + '" style="min-height:42px;border:1px solid #fed7aa;border-radius:12px;background:#fff7ed;color:#c2410c;font-weight:700;font-size:13px;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;padding:0 12px">.zip portátil</a>' : '') +
      '      <button id="sd-native-later" type="button" style="min-height:42px;border:1px solid #cbd5e1;border-radius:12px;background:#fff;color:#475569;font-weight:600;font-size:14px;cursor:pointer;padding:0 16px">Más tarde</button>' +
      '    </div>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(box);
    document.getElementById('sd-native-later').addEventListener('click', function () {
      try { if (remoteVer) sessionStorage.setItem(DISMISS_NATIVE_KEY, remoteVer); } catch (_) {}
      state.promptShown = false;
      box.remove();
    });
  }

  async function fetchManifest() {
    try {
      var res = await fetch('/versions.json?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        var data = await res.json();
        if (data && data.channels) return data;
      }
    } catch (_) {}
    try {
      var res2 = await fetch('/stockdesk/app/release-notes.json?t=' + Date.now(), { cache: 'no-store' });
      if (res2.ok) {
        var posOnly = await res2.json();
        if (posOnly && posOnly.version) {
          return { channels: { 'stockdesk-pos': posOnly } };
        }
      }
    } catch (_) {}
    return null;
  }

  async function checkNow(opts) {
    var force = Boolean(opts && opts.force);
    var now = Date.now();
    if (!force && now - state.lastCheckAt < CHECK_MIN_MS) {
      return getState();
    }
    state.lastCheckAt = now;

    if (state.registration && typeof state.registration.update === 'function') {
      try { state.registration.update().catch(function () {}); } catch (_) {}
    }

    var manifest = await fetchManifest();
    if (!manifest || !manifest.channels) {
      if (state.registration && state.registration.waiting && navigator.serviceWorker && navigator.serviceWorker.controller) {
        state.waitingWorker = state.registration.waiting;
        state.webUpdateAvailable = true;
        showPosUpdateBanner(state.waitingWorker, null);
      }
      return getState();
    }
    state.remoteManifest = manifest;

    var posRemote = manifest.channels['stockdesk-pos'];
    var embVer = getEmbeddedPosVersion();
    var embBuild = getEmbeddedPosBuildId();
    var waiting = (state.registration && state.registration.waiting) || state.waitingWorker || null;
    var hasSwController = Boolean(navigator.serviceWorker && navigator.serviceWorker.controller);

    if (posRemote && posRemote.version) {
      var verChanged = Boolean(embVer && posRemote.version !== embVer);
      var buildChanged = Boolean(embBuild && posRemote.buildId && posRemote.buildId !== embBuild);
      var hasWaiting = Boolean(waiting && hasSwController);
      var webKey = posRemote.buildId ? (posRemote.version + '+' + posRemote.buildId) : posRemote.version;
      var dismissedWeb = '';
      try { dismissedWeb = sessionStorage.getItem(DISMISS_WEB_KEY) || ''; } catch (_) {}

      state.webUpdateAvailable = verChanged || buildChanged || hasWaiting;
      if (state.webUpdateAvailable && (force || dismissedWeb !== webKey)) {
        showPosUpdateBanner(waiting, posRemote);
        return getState();
      }
    } else if (waiting && hasSwController) {
      state.webUpdateAvailable = true;
      if (force) showPosUpdateBanner(waiting, null);
      return getState();
    }

    var nativeInfo = getNativeInfo();
    if (nativeInfo) {
      var nativeChannel = nativeInfo.platform === 'windows' ? 'stockdesk-windows' : (nativeInfo.platform === 'android' ? 'stockdesk-android' : '');
      var remoteNative = nativeChannel ? manifest.channels[nativeChannel] : null;
      if (remoteNative && remoteNative.version && compareSemver(remoteNative.version, nativeInfo.version) > 0) {
        state.nativeUpdateAvailable = true;
        var dismissedNative = '';
        try { dismissedNative = sessionStorage.getItem(DISMISS_NATIVE_KEY) || ''; } catch (_) {}
        if (force || dismissedNative !== String(remoteNative.version)) {
          showNativeUpdateModal(nativeInfo, remoteNative);
        }
      } else {
        state.nativeUpdateAvailable = false;
      }
    }

    return getState();
  }

  function getState() {
    var nat = getNativeInfo();
    return {
      posVersion: getEmbeddedPosVersion(),
      posBuildId: getEmbeddedPosBuildId(),
      nativePlatform: nat ? nat.platform : null,
      nativeVersion: nat ? nat.version : null,
      webUpdateAvailable: state.webUpdateAvailable,
      nativeUpdateAvailable: state.nativeUpdateAvailable,
      remoteManifest: state.remoteManifest,
    };
  }

  function initServiceWorker() {
    if (!('serviceWorker' in navigator) || location.protocol !== 'https:') {
      setTimeout(function () { checkNow({ force: false }); }, 1600);
      return;
    }

    var refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (refreshing) return;
      refreshing = true;
      location.reload();
    });

    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then(function (reg) {
      state.registration = reg;
      if (reg.waiting && navigator.serviceWorker.controller) {
        state.waitingWorker = reg.waiting;
      }
      reg.addEventListener('updatefound', function () {
        var next = reg.installing;
        if (!next) return;
        next.addEventListener('statechange', function () {
          if (next.state === 'installed' && navigator.serviceWorker.controller) {
            state.waitingWorker = next;
            checkNow({ force: false });
          }
        });
      });
      checkNow({ force: false });
    }).catch(function () {
      checkNow({ force: false });
    });
  }

  window.addEventListener('online', function () { checkNow({ force: false }); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') checkNow({ force: false });
  });
  setInterval(function () {
    if (document.visibilityState === 'visible') checkNow({ force: false });
  }, POLL_MS);

  window.StockDeskVersionManager = {
    cubeSvg: cubeSvg,
    compareSemver: compareSemver,
    checkNow: checkNow,
    openManualCheck: function () { return checkNow({ force: true }); },
    applyWebUpdate: clearPosCachesAndReload,
    getState: getState,
  };

  if (document.readyState === 'complete') {
    initServiceWorker();
  } else {
    window.addEventListener('load', initServiceWorker, { once: true });
  }
})();
