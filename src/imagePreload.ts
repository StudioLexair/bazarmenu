import { PORTFOLIO } from './content';

// Carga las imágenes en segundo plano. Cuenta igual si una falla: no debe bloquear la web.
export function preloadImages(urls: readonly string[]): Promise<void> {
  return new Promise((resolve) => {
    let left = urls.length;
    if (left === 0) {
      resolve();
      return;
    }
    const settle = () => {
      left -= 1;
      if (left === 0) resolve();
    };
    for (const src of urls) {
      const img = new Image();
      img.onload = settle;
      img.onerror = settle;
      img.src = src;
    }
  });
}

// Todas las imágenes del sitio que se ven al navegar: logotipo, fondos de la portada y del portafolio.
export function siteImageUrls(): string[] {
  const urls = new Set<string>([
    '/brand/logo-square-256.webp',
    '/brand/hero-devices-1280.webp',
    '/brand/hero-devices-720.webp',
    '/brand/hero-devices-light-1280.webp',
    '/brand/hero-devices-light-720.webp',
  ]);
  for (const p of PORTFOLIO) {
    urls.add(p.image);
    for (const g of p.gallery) urls.add(g.src);
  }
  return [...urls];
}
