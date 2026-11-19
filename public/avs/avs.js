(function () {
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem('avs-theme'); } catch (e) {}
  if (saved === 'light' || saved === 'dark') {
    root.setAttribute('data-theme', saved);
  }
  var toggle = document.getElementById('themeToggle');
  if (toggle) {
    toggle.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('avs-theme', next); } catch (e) {}
    });
  }

  var UPDATES_URL = 'https://ywrspyrplgwxkwdboaiz.supabase.co/functions/v1/app-updates';

  // Guarda anti-degradación: lo publicado en esta página manda. Si el backend
  // devuelve una versión más antigua que la incrustada, se ignora por completo.
  var EMBEDDED_VERSION = '2.1.0';
  function semverCmp(a, b) {
    var pa = String(a).split('.').map(function (x) { return parseInt(x, 10) || 0; });
    var pb = String(b).split('.').map(function (x) { return parseInt(x, 10) || 0; });
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
      var d = (pa[i] || 0) - (pb[i] || 0);
      if (d !== 0) return d;
    }
    return 0;
  }

  fetch(UPDATES_URL + '?app=avs')
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (res) {
      if (!res || !res.ok) return;
      var rel = res.latest || res;
      var verBadge = document.getElementById('avs-ver-badge');
      var verText = document.getElementById('avs-ver-text');
      var sizeText = document.getElementById('avs-size-text');
      var changelog = document.getElementById('avs-changelog');
      var sha = document.getElementById('avs-sha256');
      var dlCount = document.getElementById('avs-dl-count');
      var version = rel.version || res.latest_version;
      if (version && semverCmp(version, EMBEDDED_VERSION) < 0) return;
      if (verBadge && version) verBadge.textContent = 'v' + version;
      if (verText && version) verText.textContent = version;
      if (sizeText && rel.file_size_label) sizeText.textContent = rel.file_size_label;
      if (changelog && rel.changelog) {
        changelog.textContent = Array.isArray(rel.changelog) ? rel.changelog.join(' · ') : String(rel.changelog);
      }
      if (sha && rel.sha256) sha.textContent = rel.sha256;
      if (dlCount && typeof rel.downloads_count === 'number' && rel.downloads_count > 0) {
        dlCount.textContent = ' · ' + rel.downloads_count + ' descargas';
      }
      if (rel.download_url && /^https:\/\/|^\/downloads\//.test(rel.download_url)) {
        document.querySelectorAll('a[href*="AVS-"]').forEach(function (a) {
          a.setAttribute('href', rel.download_url);
        });
      }
    })
    .catch(function () {});

  var copyShaBtn = document.getElementById('copyShaBtn');
  if (copyShaBtn) {
    copyShaBtn.addEventListener('click', function () {
      var shaEl = document.getElementById('avs-sha256');
      if (!shaEl) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shaEl.textContent || '').then(function () {
          copyShaBtn.textContent = 'SHA-256 copiado';
          setTimeout(function () { copyShaBtn.textContent = 'Copiar SHA-256'; }, 2000);
        }).catch(function () {});
      }
    });
  }

  document.querySelectorAll('a[download]').forEach(function (link) {
    link.addEventListener('click', function () {
      try {
        fetch(UPDATES_URL, {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ app_slug: 'avs', event: 'download' }),
        }).catch(function () {});
      } catch (_) {}
    });
  });
})();
