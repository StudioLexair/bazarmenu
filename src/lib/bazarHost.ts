// Utilidades de host para separar Bazar (bazar.ddns.net) de Studio Lexair (studiolexair.ddns.net)

export function isStandaloneBazarHost(hostname?: string): boolean {
  const h = (hostname ?? (typeof window !== 'undefined' ? window.location.hostname : ''))
    .trim()
    .toLowerCase();
  if (!h) return false;
  return (
    h === 'bazar.ddns.net' ||
    h === 'bazar-lexair.pages.dev' ||
    /^[a-z0-9-]+\.bazar-lexair\.pages\.dev$/.test(h) ||
    h.startsWith('bazar.')
  );
}

export function bazarPath(subpath = '/', hostname?: string): string {
  const raw = subpath.startsWith('/') ? subpath : `/${subpath}`;
  const clean =
    raw === '/bazar'
      ? '/'
      : raw.startsWith('/bazar/')
        ? raw.slice('/bazar'.length) || '/'
        : raw;

  if (isStandaloneBazarHost(hostname)) {
    return clean;
  }
  return clean === '/' ? '/bazar' : `/bazar${clean}`;
}
