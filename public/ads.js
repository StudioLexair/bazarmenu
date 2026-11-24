// Script universal ligero para mostrar anuncios de StudioLexair Ads en proyectos externos y páginas estáticas.
// Uso: <script src="https://studiolexair.ddns.net/ads.js" data-project="pequemodas" defer></script>
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__lexairAdsLoaded) return;
  window.__lexairAdsLoaded = true;

  var SB_URL = 'https://ywrspyrplgwxkwdboaiz.supabase.co';
  var SB_KEY = 'sb_publishable_wX4mqmMp8mb0C_mc0YwbJw_vprpzMXr';
  var FEED_URL = SB_URL + '/functions/v1/ads-feed';
  var DISMISS_PREFIX = 'lexair_ad_dismiss_';
  var SEEN_PREFIX = 'lexair_ad_seen_';
  var CLICKED_PREFIX = 'lexair_ad_clicked_';
  var SESSION_PREFIX = 'lexair_ad_views_';
  var VISITOR_KEY = 'lexair_vid';

  var currentScript = document.currentScript || document.querySelector('script[src*="/ads.js"]');
  var explicitSlug = currentScript ? (currentScript.getAttribute('data-project') || '').trim().toLowerCase() : '';

  function getVisitorId() {
    try {
      var existing = localStorage.getItem(VISITOR_KEY);
      if (existing && existing.length >= 6) return existing;
      var next = (window.crypto && typeof window.crypto.randomUUID === 'function')
        ? 'v-' + window.crypto.randomUUID()
        : 'v-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem(VISITOR_KEY, next);
      return next;
    } catch (_) {
      return 'v-anon';
    }
  }

  function inferProjectSlug() {
    if (explicitSlug) return explicitSlug;
    var host = (window.location.hostname || '').toLowerCase();
    var path = (window.location.pathname || '/').toLowerCase();
    if (host.indexOf('pequemodas') !== -1) return 'pequemodas';
    if (host.indexOf('yoleshop') !== -1 || host.indexOf('yole-shop') !== -1) return 'yole-shop';
    if (host.indexOf('cataloga') !== -1) return 'cataloga';
    if (host.indexOf('stockdesk') !== -1) return 'stockdesk';
    if (host.indexOf('carimarshow') !== -1) return 'carimarshow';
    if (host.indexOf('lexiai') !== -1) return 'lexiai';
    if (host.indexOf('forgeapk') !== -1) return 'forgeapk';
    if (host.indexOf('menis-cake') !== -1) return 'menis-cake';
    if (path.indexOf('/avs') === 0) return 'avs';
    if (path.indexOf('/stockdesk') === 0) return 'stockdesk';
    if (path.indexOf('/lexairdownload') === 0) return 'lexairdownload';
    return 'studiolexair';
  }

  function safeUrl(url) {
    if (!url || typeof url !== 'string') return false;
    var t = url.trim();
    return t.indexOf('https://') === 0 || (t.indexOf('/') === 0 && t.indexOf('//') !== 0);
  }

  function pathExcluded(pathname, excludes) {
    var norm = (pathname || '/').toLowerCase();
    var list = Array.isArray(excludes) && excludes.length ? excludes : ['/admin', '/editor', '/contrato', '/checkout', '/pago'];
    for (var i = 0; i < list.length; i++) {
      var p = String(list[i] || '').trim().toLowerCase();
      if (p && norm.indexOf(p) === 0) return true;
    }
    return false;
  }

  function isOnCooldown(ad) {
    var id = ad.id;
    var hours = Math.max(1, Number(ad.cooldown_hours) || 24);
    var mode = ad.frequency_mode || 'cooldown';
    var now = Date.now();
    try {
      if (localStorage.getItem(CLICKED_PREFIX + id) === '1') return true;
      var raw = localStorage.getItem(DISMISS_PREFIX + id);
      if (raw) {
        if (mode === 'once') return true;
        var until = Number(raw);
        if (Number.isFinite(until) && Math.min(until, now + hours * 3600000) > now) return true;
        localStorage.removeItem(DISMISS_PREFIX + id);
      }
      var seen = localStorage.getItem(SEEN_PREFIX + id);
      if (seen) {
        if (mode === 'once') return true;
        if (mode === 'cooldown') {
          var seenAt = Number(seen);
          if (Number.isFinite(seenAt) && seenAt + hours * 3600000 > now) return true;
        }
      }
    } catch (_) {}
    return false;
  }

  function markSeen(id) {
    try { localStorage.setItem(SEEN_PREFIX + id, String(Date.now())); } catch (_) {}
  }

  function markClicked(id) {
    try { localStorage.setItem(CLICKED_PREFIX + id, '1'); } catch (_) {}
  }

  function markDismissed(id, hours) {
    try {
      localStorage.setItem(DISMISS_PREFIX + id, String(Date.now() + Math.max(1, Number(hours) || 24) * 3600000));
    } catch (_) {}
  }

  function getViews(id) {
    try { return Number(sessionStorage.getItem(SESSION_PREFIX + id) || '0') || 0; } catch (_) { return 0; }
  }

  function incViews(id) {
    try { sessionStorage.setItem(SESSION_PREFIX + id, String(getViews(id) + 1)); } catch (_) {}
  }

  function withinWindow(ad) {
    var now = Date.now();
    if (!ad || !ad.active) return false;
    if (ad.starts_at && Date.parse(ad.starts_at) > now) return false;
    if (ad.ends_at && Date.parse(ad.ends_at) <= now) return false;
    return true;
  }

  function matchesProject(ad, slug) {
    if (ad.target_mode === 'all') return true;
    if (!Array.isArray(ad.target_projects)) return false;
    var aliases = (slug === 'stock-desk' || slug === 'stockdesk') ? ['stock-desk', 'stockdesk'] : [slug];
    for (var i = 0; i < ad.target_projects.length; i++) {
      var target = String(ad.target_projects[i]).trim().toLowerCase();
      if (aliases.indexOf(target) !== -1) return true;
    }
    return false;
  }

  function track(adId, eventName, slug) {
    var payload = JSON.stringify({
      ad_id: adId,
      event: eventName,
      visitor_id: getVisitorId(),
      project: slug,
      source: 'ads.js',
    });
    try {
      fetch(FEED_URL, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', apikey: SB_KEY },
        body: payload,
      }).catch(function () {});
    } catch (_) {
      try {
        if (navigator.sendBeacon) navigator.sendBeacon(FEED_URL, payload);
      } catch (__) {}
    }
  }

  function isTypingInForm() {
    var el = document.activeElement;
    if (!el) return false;
    var tag = (el.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  var SHARED_CSS = [
    ':host { all: initial; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }',
    '.lx-box { box-sizing: border-box; color: #0f172a; background: #ffffff; border: 1px solid rgba(15,23,42,0.12); box-shadow: 0 18px 42px rgba(15,23,42,0.16); border-radius: 16px; overflow: hidden; transition: opacity 220ms ease, transform 220ms ease; }',
    '.lx-corner { position: fixed; z-index: 2147483000; width: min(336px, calc(100vw - 24px)); }',
    '.lx-pos-bottom-right { right: 16px; bottom: 78px; }',
    '.lx-pos-bottom-left { left: 16px; bottom: 18px; }',
    '.lx-media { position: relative; background: #0f172a; aspect-ratio: 16 / 9; overflow: hidden; }',
    '.lx-media img, .lx-media video { width: 100%; height: 100%; object-fit: cover; display: block; }',
    '.lx-close { position: absolute; top: 8px; right: 8px; width: 28px; height: 28px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.28); background: rgba(15,23,42,0.72); color: #ffffff; cursor: pointer; font-size: 16px; line-height: 1; display: grid; place-items: center; }',
    '.lx-close:hover { background: #0f172a; }',
    '.lx-mute { position: absolute; bottom: 8px; right: 8px; padding: 3px 8px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.28); background: rgba(15,23,42,0.72); color: #ffffff; cursor: pointer; font-size: 11px; font-weight: 600; }',
    '.lx-badge { position: absolute; top: 8px; left: 8px; padding: 2px 8px; border-radius: 999px; background: #0b5ed7; color: #ffffff; font-size: 11px; font-weight: 700; letter-spacing: 0.02em; }',
    '.lx-body { padding: 12px 14px; display: grid; gap: 6px; }',
    '.lx-title { margin: 0; font-size: 15px; font-weight: 700; line-height: 1.25; color: #0f172a; }',
    '.lx-sub { margin: 0; font-size: 13px; line-height: 1.4; color: #475569; }',
    '.lx-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 4px; }',
    '.lx-cta { display: inline-flex; align-items: center; justify-content: center; padding: 8px 14px; border-radius: 10px; background: #0b5ed7; color: #ffffff; font-size: 13px; font-weight: 700; text-decoration: none; }',
    '.lx-cta:hover { background: #094bb0; }',
    '.lx-sponsor { font-size: 11px; color: #64748b; }',
    '.lx-banner { position: fixed; left: 12px; right: 12px; z-index: 2147483000; max-width: 980px; margin: 0 auto; display: flex; align-items: center; gap: 12px; padding: 8px 12px; border-radius: 14px; }',
    '.lx-banner.lx-pos-top { top: 12px; }',
    '.lx-banner.lx-pos-bottom { bottom: 14px; }',
    '.lx-banner-thumb { width: 52px; height: 42px; border-radius: 9px; overflow: hidden; flex: 0 0 auto; background: #0f172a; }',
    '.lx-banner-thumb img, .lx-banner-thumb video { width: 100%; height: 100%; object-fit: cover; display: block; }',
    '.lx-banner-text { flex: 1 1 auto; min-width: 0; }',
    '.lx-banner-text .lx-title { font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
    '.lx-banner-text .lx-sub { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
    '.lx-banner .lx-close { position: static; flex: 0 0 auto; background: #f1f5f9; color: #334155; border-color: rgba(15,23,42,0.12); }',
    '.lx-inline { width: 100%; max-width: 960px; margin: 20px auto; display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 0; }',
    '.lx-inline .lx-media { aspect-ratio: auto; min-height: 126px; }',
    '.lx-modal-wrap { position: fixed; inset: 0; z-index: 2147483001; background: rgba(15,23,42,0.55); backdrop-filter: blur(3px); display: grid; place-items: center; padding: 16px; }',
    '.lx-modal { width: min(460px, 100%); }',
    '@media (max-width: 600px) { .lx-inline { grid-template-columns: 1fr; } .lx-banner { flex-wrap: wrap; } .lx-corner { left: 12px; right: 12px; width: auto; bottom: 72px; } }',
    '@media (prefers-reduced-motion: reduce) { .lx-box { transition: none; } }',
  ].join('\n');

  function createMediaEl(ad) {
    var wrap = document.createElement('div');
    wrap.className = 'lx-media';
    if (ad.badge) {
      var b = document.createElement('span');
      b.className = 'lx-badge';
      b.textContent = ad.badge;
      wrap.appendChild(b);
    }
    if (ad.media_type === 'video') {
      var v = document.createElement('video');
      v.src = ad.media_url;
      if (ad.poster_url && safeUrl(ad.poster_url)) v.poster = ad.poster_url;
      v.autoplay = true;
      v.loop = true;
      v.muted = ad.muted !== false;
      v.playsInline = true;
      v.setAttribute('playsinline', '');
      v.preload = 'metadata';
      wrap.appendChild(v);

      var muteBtn = document.createElement('button');
      muteBtn.type = 'button';
      muteBtn.className = 'lx-mute';
      muteBtn.textContent = v.muted ? 'Activar audio' : 'Silenciar';
      muteBtn.onclick = function (e) {
        e.preventDefault();
        e.stopPropagation();
        v.muted = !v.muted;
        muteBtn.textContent = v.muted ? 'Activar audio' : 'Silenciar';
      };
      wrap.appendChild(muteBtn);
    } else {
      var img = document.createElement('img');
      img.src = ad.media_url;
      img.alt = ad.title;
      img.loading = 'lazy';
      wrap.appendChild(img);
    }
    return wrap;
  }

  function renderAd(ad, isInline, slug) {
    var host = document.createElement('div');
    host.id = isInline ? 'lexair-ad-inline-host' : 'lexair-ad-float-host';
    var shadow = host.attachShadow({ mode: 'open' });

    var style = document.createElement('style');
    style.textContent = SHARED_CSS;
    shadow.appendChild(style);

    var dismissed = false;
    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      markDismissed(ad.id, ad.cooldown_hours);
      host.remove();
    }

    var box = document.createElement('div');
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'lx-close';
    closeBtn.setAttribute('aria-label', 'Cerrar anuncio');
    closeBtn.textContent = '×';
    closeBtn.onclick = dismiss;

    var cta = document.createElement('a');
    cta.className = 'lx-cta';
    cta.href = ad.target_url;
    cta.textContent = ad.cta_label || 'Ver más';
    if (ad.target_url.indexOf('https://') === 0) {
      cta.target = '_blank';
      cta.rel = 'noopener noreferrer';
    }
    cta.onclick = function () {
      markClicked(ad.id);
      track(ad.id, 'click', slug);
    };

    if (ad.placement === 'banner') {
      box.className = 'lx-box lx-banner ' + (ad.position === 'top' ? 'lx-pos-top' : 'lx-pos-bottom');
      var thumb = document.createElement('div');
      thumb.className = 'lx-banner-thumb';
      if (ad.media_type === 'video') {
        var tv = document.createElement('video');
        tv.src = ad.media_url;
        tv.autoplay = true;
        tv.loop = true;
        tv.muted = true;
        tv.playsInline = true;
        thumb.appendChild(tv);
      } else {
        var ti = document.createElement('img');
        ti.src = ad.media_url;
        ti.alt = '';
        thumb.appendChild(ti);
      }
      var textWrap = document.createElement('div');
      textWrap.className = 'lx-banner-text';
      var tTitle = document.createElement('p');
      tTitle.className = 'lx-title';
      tTitle.textContent = (ad.badge ? ad.badge + ' · ' : '') + ad.title;
      textWrap.appendChild(tTitle);
      if (ad.subtitle) {
        var tSub = document.createElement('p');
        tSub.className = 'lx-sub';
        tSub.textContent = ad.subtitle;
        textWrap.appendChild(tSub);
      }
      box.appendChild(thumb);
      box.appendChild(textWrap);
      box.appendChild(cta);
      box.appendChild(closeBtn);
      shadow.appendChild(box);
      document.body.appendChild(host);
    } else if (ad.placement === 'modal') {
      var wrap = document.createElement('div');
      wrap.className = 'lx-modal-wrap';
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-label', ad.title);
      wrap.onclick = function (e) { if (e.target === wrap) dismiss(); };
      box.className = 'lx-box lx-modal';
      var media = createMediaEl(ad);
      media.appendChild(closeBtn);
      var body = document.createElement('div');
      body.className = 'lx-body';
      var h = document.createElement('p');
      h.className = 'lx-title';
      h.textContent = ad.title;
      body.appendChild(h);
      if (ad.subtitle) {
        var p = document.createElement('p');
        p.className = 'lx-sub';
        p.textContent = ad.subtitle;
        body.appendChild(p);
      }
      var foot = document.createElement('div');
      foot.className = 'lx-foot';
      foot.appendChild(cta);
      var sp = document.createElement('span');
      sp.className = 'lx-sponsor';
      sp.textContent = 'Studio Lexair';
      foot.appendChild(sp);
      body.appendChild(foot);
      box.appendChild(media);
      box.appendChild(body);
      wrap.appendChild(box);
      shadow.appendChild(wrap);
      document.body.appendChild(host);
      window.addEventListener('keydown', function onEsc(ev) {
        if (ev.key === 'Escape') {
          window.removeEventListener('keydown', onEsc);
          dismiss();
        }
      });
    } else if (ad.placement === 'inline') {
      box.className = 'lx-box lx-inline';
      var imedia = createMediaEl(ad);
      imedia.appendChild(closeBtn);
      var ibody = document.createElement('div');
      ibody.className = 'lx-body';
      var ih = document.createElement('p');
      ih.className = 'lx-title';
      ih.textContent = ad.title;
      ibody.appendChild(ih);
      if (ad.subtitle) {
        var ip = document.createElement('p');
        ip.className = 'lx-sub';
        ip.textContent = ad.subtitle;
        ibody.appendChild(ip);
      }
      var ifoot = document.createElement('div');
      ifoot.className = 'lx-foot';
      ifoot.appendChild(cta);
      var isp = document.createElement('span');
      isp.className = 'lx-sponsor';
      isp.textContent = 'Studio Lexair';
      ifoot.appendChild(isp);
      ibody.appendChild(ifoot);
      box.appendChild(imedia);
      box.appendChild(ibody);
      shadow.appendChild(box);
      var slot = document.querySelector('[data-lexair-ad-slot="inline"]');
      if (slot) {
        slot.appendChild(host);
      } else {
        var footer = document.querySelector('footer');
        if (footer && footer.parentNode) footer.parentNode.insertBefore(host, footer);
        else document.body.appendChild(host);
      }
    } else {
      var posClass = ad.position === 'bottom-left' ? 'lx-pos-bottom-left' : 'lx-pos-bottom-right';
      box.className = 'lx-box lx-corner ' + posClass;
      var cmedia = createMediaEl(ad);
      cmedia.appendChild(closeBtn);
      var cbody = document.createElement('div');
      cbody.className = 'lx-body';
      var ch = document.createElement('p');
      ch.className = 'lx-title';
      ch.textContent = ad.title;
      cbody.appendChild(ch);
      if (ad.subtitle) {
        var cp = document.createElement('p');
        cp.className = 'lx-sub';
        cp.textContent = ad.subtitle;
        cbody.appendChild(cp);
      }
      var cfoot = document.createElement('div');
      cfoot.className = 'lx-foot';
      cfoot.appendChild(cta);
      var csp = document.createElement('span');
      csp.className = 'lx-sponsor';
      csp.textContent = 'Studio Lexair';
      cfoot.appendChild(csp);
      cbody.appendChild(cfoot);
      box.appendChild(cmedia);
      box.appendChild(cbody);
      shadow.appendChild(box);
      document.body.appendChild(host);
    }

    incViews(ad.id);
    markSeen(ad.id);
    track(ad.id, 'impression', slug);
    if (ad.auto_hide_seconds > 0) {
      window.setTimeout(function () {
        if (!dismissed) host.remove();
      }, ad.auto_hide_seconds * 1000);
    }
  }

  function scheduleAd(ad, isInline, slug) {
    var delayMs = Math.max(0, Number(ad.delay_seconds) || 0) * 1000;
    function launch() {
      if (isTypingInForm()) {
        window.setTimeout(launch, 3000);
        return;
      }
      renderAd(ad, isInline, slug);
    }
    if (delayMs === 0) launch();
    else window.setTimeout(launch, delayMs);
  }

  function processRows(rows, slug, path) {
    if (!Array.isArray(rows) || !rows.length) return;
    var eligible = [];
    for (var i = 0; i < rows.length; i++) {
      var ad = rows[i];
      if (
        safeUrl(ad.media_url) &&
        safeUrl(ad.target_url) &&
        withinWindow(ad) &&
        matchesProject(ad, slug) &&
        !pathExcluded(path, ad.exclude_paths) &&
        !isOnCooldown(ad) &&
        getViews(ad.id) < (ad.max_views_per_session || 1)
      ) {
        eligible.push(ad);
      }
    }
    var floating = null;
    var inline = null;
    for (var j = 0; j < eligible.length; j++) {
      if (eligible[j].placement === 'inline' && !inline) inline = eligible[j];
      if (eligible[j].placement !== 'inline' && !floating) floating = eligible[j];
    }
    if (floating) scheduleAd(floating, false, slug);
    if (inline) scheduleAd(inline, true, slug);
  }

  function getQaPreview() {
    try {
      var m = /[?&]ad_preview=([0-9a-f-]{36})/i.exec(window.location.search || '');
      return m ? m[1] : '';
    } catch (_) {
      return '';
    }
  }

  function detectDevice() {
    var ua = (navigator.userAgent || '').toLowerCase();
    if (ua.indexOf('android') !== -1) return 'android';
    if (/iphone|ipad|ipod|mobile/.test(ua)) return 'mobile';
    if (ua.indexOf('windows') !== -1) return 'windows';
    return 'desktop';
  }

  function boot() {
    var slug = inferProjectSlug();
    var path = window.location.pathname || '/';
    var visitor = getVisitorId();
    var preview = getQaPreview();
    var dev = detectDevice();
    var lang = (document.documentElement.lang || navigator.language || 'es').slice(0, 2).toLowerCase() || 'es';
    var url = FEED_URL + '?project=' + encodeURIComponent(slug) + '&visitor=' + encodeURIComponent(visitor) + '&path=' + encodeURIComponent(path) + '&device=' + encodeURIComponent(dev) + '&lang=' + encodeURIComponent(lang) + '&source=adsjs';
    if (preview) url += '&preview=' + encodeURIComponent(preview);

    fetch(url, { headers: { apikey: SB_KEY } })
      .then(function (r) {
        if (!r.ok) throw new Error('feed');
        return r.json();
      })
      .then(function (res) {
        if (res && res.preview && Array.isArray(res.ads) && res.ads.length) {
          var pAd = res.ads[0];
          renderAd(pAd, pAd.placement === 'inline', slug);
          return;
        }
        processRows(res && Array.isArray(res.ads) ? res.ads : [], slug, path);
      })
      .catch(function () {
        fetch(SB_URL + '/rest/v1/web_ads?active=eq.true&order=priority.desc,created_at.desc', {
          headers: { apikey: SB_KEY },
        })
          .then(function (r) { return r.ok ? r.json() : []; })
          .then(function (rows) { processRows(rows, slug, path); })
          .catch(function () {});
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
