// Blindaje visual y anticlonación para Lexair Download (misma política que Studio Lexair).
(function initLexairDownloadGuard() {
  const host = (window.location.hostname || '').toLowerCase();
  const allowed =
    window.location.protocol === 'https:' &&
    (host === 'studiolexair.ddns.net' ||
      host === 'studiolexair.pages.dev' ||
      /^[a-z0-9-]+\.studiolexair\.pages\.dev$/.test(host));
  if (!allowed && host !== 'localhost' && host !== '127.0.0.1') {
    document.body.innerHTML =
      '<main style="min-height:100vh;display:grid;place-items:center;background:#0b0a12;color:#f9f8ff;font-family:sans-serif;text-align:center;padding:24px"><div><h1>Copia no autorizada</h1><p>Accede desde <a style="color:#a895ff" href="https://studiolexair.ddns.net/lexairdownload/">studiolexair.ddns.net/lexairdownload/</a></p></div></main>';
    return;
  }

  const free = 'input, textarea, select, [contenteditable="true"], [data-copiable]';
  const isFree = (t) => t instanceof Element && t.closest(free) !== null;
  document.addEventListener('contextmenu', (e) => { if (!isFree(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', (e) => { if (!isFree(e.target)) e.preventDefault(); });
  document.addEventListener('selectstart', (e) => { if (!isFree(e.target)) e.preventDefault(); });
  document.addEventListener('copy', (e) => { if (!isFree(e.target) && !isFree(document.activeElement)) e.preventDefault(); });
  document.addEventListener('cut', (e) => { if (!isFree(e.target) && !isFree(document.activeElement)) e.preventDefault(); });
  document.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    const k = (e.key || '').toLowerCase();
    if (e.key === 'F12' || (mod && (k === 'u' || k === 's')) || (mod && e.shiftKey && (k === 'i' || k === 'j' || k === 'c'))) {
      e.preventDefault();
    }
  });
})();
