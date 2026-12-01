// Edge Middleware anticlonación, antiarchivadores, separación de metadatos PWA e inyección SEO por ruta en Cloudflare Pages.
// Inyecta títulos, descripciones, canonical y JSON-LD desde el borde para /bazar y rutas principales (Googlebot y WhatsApp).

interface CfContext {
  request: Request;
  next: () => Promise<Response>;
}

const CLONER_UA_RE =
  /httrack|winhttrack|saveweb2zip|web2zip|webcopier|cyotek|webcopy|sitesucker|webzip|teleport|offline\s*explorer|website-downloader|site-ripper|ia_archiver|archive\.org_bot|wayback|scrapy|wget\/|libwww-perl|nikto|sqlmap|webreaper|pavuk|blackwidow|urlgrabber|getright|python-requests|python-urllib|aiohttp|axios\/|node-fetch|undici|go-http-client/i;

const ALLOWED_BOT_RE =
  /googlebot|google-inspectiontool|adsbot-google|bingbot|duckduckbot|applebot|yandexbot|whatsapp|telegrambot|facebookexternalhit|facebot|twitterbot|discordbot|slackbot|linkedinbot|studiolexair-verify|stockdesknative\/|dart\//i;

const BLOCKED_PATH_RE =
  /(?:^\/(?:\.git|\.env|\.vscode|src|supabase|node_modules)\b|\.map$|^\/(?:package(?:-lock)?\.json|tsconfig(?:\.[^.]+)?\.json|vite\.config\.[jt]s)$|^\/docs\/.*\.md$)/i;

const OPEN_MEDIA_PATH_RE = /^\/(?:portfolio\/|brand\/|ads\.js$|r\/|avs\/|downloads\/|stockdesk\/downloads\/|og-image\.jpg$|release-notes\.json$|stockdesk\/(?:platform\.webmanifest$|release-notes\.json$|panel-release-notes\.json$|app\/release-notes\.json$))/i;

const PRIVATE_CONSOLE_RE = /^\/(?:admin|embajadores\/panel|colaboradores\/panel|para|contrato)(?:\/|$)/i;
const STOCKDESK_PLATFORM_RE = /^\/stockdesk(?:\/panel(?:\/.*)?)?$/i;

interface RouteSeoMeta {
  title: string;
  description: string;
  canonical: string;
  jsonLd?: string;
}

const PUBLIC_SEO_ROUTES: Record<string, RouteSeoMeta> = {
  '/bazar': {
    title: 'Bazar Studio Lexair · Tiendas y catálogos activos en Cuba',
    description: 'Explora tiendas verificadas en Cuba o publica tu catálogo en Bazar Studio Lexair: 7 días gratis, luego 2.500 CUP/mes (descuentos en 3, 6 y 12 meses).',
    canonical: 'https://studiolexair.ddns.net/bazar',
    jsonLd: JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Bazar Studio Lexair',
      url: 'https://studiolexair.ddns.net/bazar',
      description: 'Directorio de tiendas y catálogos digitales en Cuba con pedidos directos por WhatsApp.',
      offers: {
        '@type': 'Offer',
        name: 'Suscripción Bazar Studio Lexair (7 días gratis)',
        priceCurrency: 'CUP',
        price: '2500',
      },
    }),
  },
  '/planes': {
    title: 'Soluciones y precios · Studio Lexair',
    description: 'Tres formas claras de empezar: Bazar (7 días gratis → 2.500 CUP/mes), Tienda Única + Bazar (inicial desde 12.000 CUP) o Pago Único a medida.',
    canonical: 'https://studiolexair.ddns.net/planes',
  },
  '/servicios': {
    title: 'Servicios · Studio Lexair',
    description: 'Tiendas interactivas, catálogos WhatsApp, bots IA 24/7 y sistemas de gestión e inventario para Cuba.',
    canonical: 'https://studiolexair.ddns.net/servicios',
  },
  '/portafolio': {
    title: 'Portafolio en vivo · Studio Lexair',
    description: 'Prueba Yole Shop, StockDesk, PequeModas-Juguetería y Meñi\'s Cake en vivo desde tu móvil o PC.',
    canonical: 'https://studiolexair.ddns.net/portafolio',
  },
  '/condiciones': {
    title: 'Condiciones · Studio Lexair',
    description: 'Propiedad de tu tienda y datos, pagos por fases, garantía técnica y reglas claras antes de empezar.',
    canonical: 'https://studiolexair.ddns.net/condiciones',
  },
};

function isBazarDomain(hostname: string): boolean {
  const h = hostname.trim().toLowerCase();
  return h === 'bazar.ddns.net' || h === 'bazar-lexair.pages.dev' || h.endsWith('.bazar-lexair.pages.dev');
}

function isAuthorizedOriginUrl(rawUrl: string): boolean {
  try {
    const h = new URL(rawUrl).hostname.toLowerCase();
    return (
      h === 'studiolexair.ddns.net' ||
      h === 'studiolexair.pages.dev' ||
      h.endsWith('.studiolexair.pages.dev') ||
      isBazarDomain(h)
    );
  } catch {
    return false;
  }
}

function escapeAttr(val: string): string {
  return val.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function patchHtmlForRoute(html: string, pathname: string, hostname = 'studiolexair.ddns.net'): string {
  if (isBazarDomain(hostname)) {
    const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
    const canonical = `https://bazar.ddns.net${normalized === '/' ? '/' : normalized}`;
    const title = 'Bazar Studio Lexair · Catálogos digitales y tiendas en línea';
    const desc =
      'Crea tu catálogo profesional en bazar.ddns.net/tu-marca con 700 BAZR + 7,000 BAZ iniciales, múltiples monedas y pedidos directos a WhatsApp.';
    return html
      .replace(/<title>[^<]*<\/title>/i, `<title>${escapeAttr(title)}</title>`)
      .replace(/<meta name="description" content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapeAttr(desc)}" />`)
      .replace(/<meta name="theme-color" content="[^"]*"\s*\/?>/i, '<meta name="theme-color" content="#0ea5e9" />')
      .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${escapeAttr(canonical)}" />`)
      .replace(/<link rel="icon"[^>]*href="[^"]*"\s*\/?>/i, '<link rel="icon" type="image/png" href="/brand/logo-bazar-192.png" />')
      .replace(/<link rel="apple-touch-icon"[^>]*href="[^"]*"\s*\/?>/i, '<link rel="apple-touch-icon" href="/brand/logo-bazar-192.png" />')
      .replace(/<meta property="og:site_name" content="[^"]*"\s*\/?>/i, '<meta property="og:site_name" content="Bazar Studio Lexair" />')
      .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapeAttr(title)}" />`)
      .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escapeAttr(desc)}" />`)
      .replace(/<meta property="og:url" content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${escapeAttr(canonical)}" />`)
      .replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${escapeAttr(title)}" />`);
  }

  if (STOCKDESK_PLATFORM_RE.test(pathname)) {
    const isPanel = pathname.toLowerCase().startsWith('/stockdesk/panel');
    const title = isPanel
      ? 'StockDesk Panel · Centro de control'
      : 'StockDesk · Inventario, Ventas y Control';
    return html
      .replace(/<title>[^<]*<\/title>/i, `<title>${title}</title>`)
      .replace(/<meta name="theme-color" content="[^"]*"\s*\/?>/i, '<meta name="theme-color" content="#ea580c" />')
      .replace(/<link rel="icon"[^>]*href="[^"]*"\s*\/?>/i, '<link rel="icon" type="image/png" href="/stockdesk/assets/icon-192.png" />')
      .replace(/<link rel="apple-touch-icon"[^>]*href="[^"]*"\s*\/?>/i, '<link rel="apple-touch-icon" href="/stockdesk/assets/icon-192.png" />')
      .replace(/<link rel="manifest"[^>]*href="[^"]*"\s*\/?>/i, '<link rel="manifest" href="/stockdesk/platform.webmanifest" />');
  }
  if (PRIVATE_CONSOLE_RE.test(pathname)) {
    return html.replace(/<link rel="manifest"[^>]*href="[^"]*"\s*\/?>\s*/i, '');
  }

  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
  const seo = normalized.startsWith('/bazar/') ? {
    ...PUBLIC_SEO_ROUTES['/bazar'],
    canonical: `https://studiolexair.ddns.net${normalized}`,
  } : PUBLIC_SEO_ROUTES[normalized];

  if (!seo) return html;

  let patched = html
    .replace(/<title>[^<]*<\/title>/i, `<title>${escapeAttr(seo.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapeAttr(seo.description)}" />`)
    .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${escapeAttr(seo.canonical)}" />`)
    .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapeAttr(seo.title)}" />`)
    .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escapeAttr(seo.description)}" />`)
    .replace(/<meta property="og:url" content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${escapeAttr(seo.canonical)}" />`)
    .replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${escapeAttr(seo.title)}" />`);

  if (seo.jsonLd) {
    patched = patched.replace(
      /<\/head>/i,
      `<script type="application/ld+json">${seo.jsonLd}</script>\n</head>`,
    );
  }
  return patched;
}

export async function onRequest(context: CfContext): Promise<Response> {
  const { request, next } = context;
  const url = new URL(request.url);
  const path = url.pathname;
  const ua = request.headers.get('user-agent') || '';

  // 1. Bloquear sondeos a rutas fuente, mapas de código o ficheros de configuración.
  if (BLOCKED_PATH_RE.test(path)) {
    return new Response('Acceso denegado.', {
      status: 403,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }

  // 2. Bloquear descargadores automáticos, clonadores web y archivadores (respetando buscadores, sociales, Deno y Flutter).
  if (CLONER_UA_RE.test(ua) && !ALLOWED_BOT_RE.test(ua)) {
    return new Response('Descarga masiva y clonación bloqueadas por StudioLexair.', {
      status: 403,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }

  // 3. Evitar que copias alojadas fuera carguen nuestros JS/CSS (/assets/*) o /stockdesk/app/* vía hotlink.
  if (!OPEN_MEDIA_PATH_RE.test(path) && (/^\/assets\//i.test(path) || /^\/stockdesk\/app\//i.test(path))) {
    const secFetchSite = (request.headers.get('sec-fetch-site') || '').toLowerCase();
    const referer = request.headers.get('referer') || '';
    const origin = request.headers.get('origin') || '';
    if (secFetchSite === 'cross-site' && ((referer && !isAuthorizedOriginUrl(referer)) || (origin && !isAuthorizedOriginUrl(origin)))) {
      return new Response('Recurso protegido contra uso externo.', {
        status: 403,
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
  }

  if (isBazarDomain(url.hostname) && path === '/robots.txt') {
    return new Response(
      'User-agent: *\nAllow: /\nDisallow: /panel\nDisallow: /acceder\nDisallow: /admin\n',
      {
        status: 200,
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' },
      },
    );
  }

  const res = await next();
  const headers = new Headers(res.headers);
  if (!headers.has('x-robots-tag')) {
    headers.set('x-robots-tag', 'noarchive');
  } else {
    const cur = headers.get('x-robots-tag') || '';
    if (!cur.includes('noarchive')) headers.set('x-robots-tag', `${cur}, noarchive`);
  }

  const ct = (headers.get('content-type') || '').toLowerCase();
  const normalizedPath = path.length > 1 ? path.replace(/\/+$/, '') : '/';
  const shouldPatchSeo =
    isBazarDomain(url.hostname) ||
    STOCKDESK_PLATFORM_RE.test(path) ||
    PRIVATE_CONSOLE_RE.test(path) ||
    normalizedPath.startsWith('/bazar') ||
    Boolean(PUBLIC_SEO_ROUTES[normalizedPath]);

  if (ct.includes('text/html') && shouldPatchSeo) {
    const originalHtml = await res.text();
    const patchedHtml = patchHtmlForRoute(originalHtml, path, url.hostname);
    headers.delete('content-length');
    return new Response(patchedHtml, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  }

  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}
