const UPDATES_URL = 'https://ywrspyrplgwxkwdboaiz.supabase.co/functions/v1/app-updates';

function renderReleaseInfo() {
  fetch(`${UPDATES_URL}?app=lexairdownload`)
    .then((r) => (r.ok ? r.json() : null))
    .then((res) => {
      if (!res || !res.ok) return;
      const rel = res.latest || res;
      const version = rel.version || res.latest_version || '0.1.0-dev';
      const counter = document.getElementById('ld-interest-count');
      if (counter) {
        const ic = Number(rel.interest_count ?? 0);
        counter.textContent = ic > 0
          ? `${ic} personas esperando el lanzamiento · Versión planificada ${version}`
          : `Versión planificada ${version} · En desarrollo activo`;
      }
      const notes = document.getElementById('ld-changelog');
      if (notes && rel.changelog) {
        notes.textContent = Array.isArray(rel.changelog) ? rel.changelog.join(' · ') : String(rel.changelog);
      }
      if (rel.status_label === 'disponible' && rel.download_url && /^https:\/\//.test(rel.download_url)) {
        document.querySelectorAll('.download[data-file="Lexair-Download-Windows.zip"]').forEach((btn) => {
          btn.dataset.liveUrl = rel.download_url;
        });
      }
    })
    .catch(() => {});
}

renderReleaseInfo();

document.querySelectorAll('.download').forEach((button) =>
  button.addEventListener('click', async () => {
    const container = button.closest('.hero-grid > div, .link-box > div, .cta');
    const status = container.querySelector('.download-status');
    const liveUrl = button.dataset.liveUrl;
    const file = button.dataset.file;
    button.disabled = true;
    status.textContent = 'Comprobando disponibilidad…';
    try {
      if (liveUrl) {
        fetch(UPDATES_URL, {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ app_slug: 'lexairdownload', event: 'download' }),
        }).catch(() => {});
        const a = document.createElement('a');
        a.href = liveUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.append(a);
        a.click();
        a.remove();
        status.textContent = 'Descarga oficial abierta.';
        return;
      }
      const response = await fetch('downloads/' + encodeURIComponent(file), { cache: 'no-store' });
      if (!response.ok || response.type === 'opaque') throw new Error('No disponible');
      const data = await response.blob();
      if (!data.size || !['application/zip', 'application/octet-stream', 'application/x-zip-compressed'].some((type) => data.type.toLowerCase().startsWith(type))) {
        throw new Error('Archivo no disponible');
      }
      const objectUrl = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = file;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
      status.textContent = 'Descarga preparada. Revisa las descargas de tu navegador.';
    } catch (_) {
      status.textContent = 'La aplicación aún está en desarrollo y todavía no tiene ZIP publicado. Pulsa «Me interesa» abajo para registrar tu voto.';
    } finally {
      button.disabled = false;
    }
  }),
);

document.querySelectorAll('[data-interest="lexairdownload"]').forEach((btn) =>
  btn.addEventListener('click', async () => {
    const status = document.getElementById('ld-interest-status');
    try {
      if (sessionStorage.getItem('ld_interest_sent') === '1') {
        if (status) status.textContent = 'Tu interés ya quedó registrado en esta sesión.';
        return;
      }
      btn.disabled = true;
      const res = await fetch(UPDATES_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app_slug: 'lexairdownload', event: 'interest' }),
      });
      const json = await res.json().catch(() => null);
      sessionStorage.setItem('ld_interest_sent', '1');
      if (status) {
        const countText = json && typeof json.total === 'number' ? ` (${json.total} interesados)` : '';
        status.textContent = `¡Registrado! Priorizamos el lanzamiento según la demanda${countText}.`;
      }
      renderReleaseInfo();
    } catch {
      if (status) status.textContent = 'No pudimos registrar tu interés ahora mismo.';
    } finally {
      btn.disabled = false;
    }
  }),
);
