// Manifiesto e iconos exclusivos de Bazar, incluidos panel y rutas privadas.
export function syncRoutePwaContext(_pathname?: string) {
  for (const [rel, href] of [['manifest','/bazar.webmanifest'],['icon','/brand/logo-bazar-192.png'],['apple-touch-icon','/brand/logo-bazar-192.png']]) {
    let link = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!link) { link = document.createElement('link'); link.rel = rel; document.head.appendChild(link); }
    link.setAttribute('href', href);
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0369a1');
}
