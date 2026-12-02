// Utilidades de host para la plataforma independiente Bazar (bazarmenu.pages.dev / bazarmenu.ddns.net)

export const BAZAR_PRIMARY_URL = import.meta.env.VITE_BAZAR_PRIMARY_URL || 'https://bazarmenu.pages.dev';

export function isStandaloneBazarHost(hostname?: string): boolean {
  const h = (hostname ?? (typeof window !== 'undefined' ? window.location.hostname : ''))
    .trim()
    .toLowerCase();
  if (!h) return false;
  return (
    h === 'bazarmenu.ddns.net' ||
    h === 'bazar.ddns.net' ||
    h === 'bazar-menu-oficial.pages.dev' ||
    /^[a-z0-9-]+\.bazar-menu-oficial\.pages\.dev$/.test(h) ||
    h === 'bazarmenu.pages.dev' ||
    /^[a-z0-9-]+\.bazarmenu\.pages\.dev$/.test(h)
  );
}

export function bazarPath(subpath = '/'): string {
  const raw = subpath.startsWith('/') ? subpath : `/${subpath}`;
  if (raw === '/bazar') return '/';
  if (raw.startsWith('/bazar/')) return raw.slice('/bazar'.length) || '/';
  return raw;
}

export function bazarExternalUrl(subpath = '/', hostname?: string): string {
  const clean = bazarPath(subpath);
  if (isStandaloneBazarHost(hostname)) return clean;
  return clean === '/' ? BAZAR_PRIMARY_URL : `${BAZAR_PRIMARY_URL}${clean}`;
}
