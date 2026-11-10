// Sello viral para copiar en las webs de los clientes. Solo HTML y SVG propios, sin emojis.
import { SLUG_RE } from './referral';

export const SITE_URL = 'https://studiolexair.ddns.net';
export const SELLO_TEXTO = 'Tecnología y Diseño por StudioLexair · Crea la web de tu negocio aquí';

/** Enlace del sello para un proyecto. null si el slug no tiene un formato válido. */
export function selloUrl(slug: string): string | null {
  return SLUG_RE.test(slug) ? `${SITE_URL}/?from=${slug}` : null;
}

/** Bloque HTML listo para pegar. Estilos en línea para que funcione en cualquier web. */
export function selloHtml(slug: string): string | null {
  const url = selloUrl(slug);
  if (!url) return null;
  return [
    `<a href="${url}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;background:#061629;color:#e8f1fb;border:1px solid #12bdf4;font:600 13px/1.3 system-ui,sans-serif;text-decoration:none">`,
    `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.5l2.7 6 6.5.6-4.9 4.3 1.4 6.4L12 16.6 6.3 19.8l1.4-6.4L2.8 9.1l6.5-.6z" fill="#12bdf4"/></svg>`,
    `<span>${SELLO_TEXTO}</span>`,
    `</a>`,
  ].join('');
}
