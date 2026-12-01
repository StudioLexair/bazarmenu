// Protección anticlonación en tiempo de ejecución:
// impide ejecutar copias descargadas (SaveWeb2Zip, HTTrack, file://) o replicadas en otros dominios.

const OFFICIAL_ORIGIN = 'https://studiolexair.ddns.net';

export function isAuthorizedHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  if (host === 'studiolexair.ddns.net') return true;
  if (host === 'studiolexair.pages.dev') return true;
  if (/^[a-z0-9-]+\.studiolexair\.pages\.dev$/.test(host)) return true;
  if (host === 'bazar.ddns.net') return true;
  if (host === 'bazar-lexair.pages.dev') return true;
  return /^[a-z0-9-]+\.bazar-lexair\.pages\.dev$/.test(host);
}

export function hasClonerSignatures(htmlHead: string, baseHref?: string | null): boolean {
  const sample = htmlHead.slice(0, 2000);
  if (/mirrored from|httrack website copier|saveweb2zip|cyotek webcopy|sitesucker|teleport pro/i.test(sample)) {
    return true;
  }
  if (baseHref) {
    try {
      const parsed = new URL(baseHref, OFFICIAL_ORIGIN);
      if (!isAuthorizedHost(parsed.hostname)) return true;
    } catch {
      return true;
    }
  }
  return false;
}

export function isUnauthorizedFrame(isFramed: boolean, referrer: string): boolean {
  if (!isFramed) return false;
  if (!referrer) return false;
  try {
    const refHost = new URL(referrer).hostname;
    return !isAuthorizedHost(refHost);
  } catch {
    return true;
  }
}

export function evaluateRuntimeIntegrity(opts: {
  protocol: string;
  hostname: string;
  isFramed: boolean;
  referrer: string;
  htmlHead: string;
  baseHref?: string | null;
}): { ok: true } | { ok: false; reason: 'protocol' | 'host' | 'frame' | 'signature' } {
  if (opts.protocol !== 'https:') return { ok: false, reason: 'protocol' };
  if (!isAuthorizedHost(opts.hostname)) return { ok: false, reason: 'host' };
  if (isUnauthorizedFrame(opts.isFramed, opts.referrer)) return { ok: false, reason: 'frame' };
  if (hasClonerSignatures(opts.htmlHead, opts.baseHref)) return { ok: false, reason: 'signature' };
  return { ok: true };
}

function renderBlockedView(): void {
  try {
    localStorage.clear();
    sessionStorage.clear();
  } catch {
    /* sin almacenamiento */
  }
  if (typeof document === 'undefined' || !document.body) return;
  document.body.innerHTML = '';
  const box = document.createElement('main');
  box.setAttribute(
    'style',
    'min-height:100vh;display:grid;place-items:center;padding:24px;background:#0f172a;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;text-align:center;',
  );
  const card = document.createElement('section');
  card.setAttribute(
    'style',
    'max-width:480px;padding:28px;border-radius:16px;background:#1e293b;border:1px solid rgba(148,163,184,0.28);',
  );
  const h1 = document.createElement('h1');
  h1.textContent = 'Copia no autorizada';
  h1.setAttribute('style', 'margin:0 0 10px;font-size:1.35rem;');
  const p = document.createElement('p');
  p.textContent = 'Esta copia de la plataforma no está autorizada. Accede únicamente desde el dominio oficial (studiolexair.ddns.net o bazar.ddns.net).';
  p.setAttribute('style', 'margin:0 0 18px;color:#cbd5e1;line-height:1.5;');
  const link = document.createElement('a');
  const isBazar = typeof window !== 'undefined' && /bazar/i.test(window.location.hostname);
  link.href = isBazar ? 'https://bazar.ddns.net' : OFFICIAL_ORIGIN;
  link.textContent = isBazar ? 'Ir a bazar.ddns.net' : 'Ir a studiolexair.ddns.net';
  link.setAttribute(
    'style',
    'display:inline-block;padding:10px 18px;border-radius:10px;background:#2563eb;color:#fff;font-weight:700;text-decoration:none;',
  );
  card.append(h1, p, link);
  box.appendChild(card);
  document.body.appendChild(box);
}

export function enforceOriginLock(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true;
  if (import.meta.env.DEV || import.meta.env.MODE === 'test') return true;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return true;

  let isFramed = false;
  try {
    isFramed = window.top !== window.self;
  } catch {
    isFramed = true;
  }
  const baseEl = document.querySelector('base');
  const htmlHead = document.documentElement?.outerHTML?.slice(0, 2000) ?? '';
  const verdict = evaluateRuntimeIntegrity({
    protocol: window.location.protocol,
    hostname: window.location.hostname,
    isFramed,
    referrer: document.referrer || '',
    htmlHead,
    baseHref: baseEl?.getAttribute('href'),
  });

  if (!verdict.ok) {
    renderBlockedView();
    throw new Error(`StudioLexair anti-clone lock (${verdict.reason})`);
  }
  return true;
}
