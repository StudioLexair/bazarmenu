// Edge Middleware anticlonación, antiarchivadores y separación de metadatos PWA por app en Cloudflare Pages.
// Sirve el manifiesto/logo propio de StockDesk en /stockdesk y /stockdesk/panel,
// y omite el manifiesto público en consolas privadas (/admin, /embajadores/panel, /colaboradores/panel).

interface CfContext {
  request: Request;
  next: () => Promise<Response>;
}

const CLONER_UA_RE =
  /httrack|winhttrack|saveweb2zip|web2zip|webcopier|cyotek|webcopy|sitesucker|webzip|teleport|offline\s*explorer|website-downloader|site-ripper|ia_archiver|archive\.org_bot|wayback|scrapy|wget\/|libwww-perl|nikto|sqlmap|webreaper|pavuk|blackwidow|urlgrabber|getright|python-requests|python-urllib|aiohttp|axios\/|node-fetch|undici|go-http-client/i;

const ALLOWED_BOT_RE =
  /googlebot|bingbot|whatsapp|telegrambot|facebookexternalhit|facebot|twitterbot|discordbot|slackbot|linkedinbot|studiolexair-verify|stockdesknative\/|dart\//i;

const BLOCKED_PATH_RE =
  /(?:^\/(?:\.git|\.env|\.vscode|src|supabase|node_modules)\b|\.map$|^\/(?:package(?:-lock)?\.json|tsconfig(?:\.[^.]+)?\.json|vite\.config\.[jt]s)$|^\/docs\/.*\.md$)/i;

const OPEN_MEDIA_PATH_RE = /^\/(?:portfolio\/|brand\/|ads\.js$|r\/|avs\/|downloads\/|stockdesk\/downloads\/|og-image\.jpg$|release-notes\.json$|stockdesk\/(?:platform\.webmanifest$|release-notes\.json$|panel-release-notes\.json$|app\/release-notes\.json$))/i;

const PRIVATE_CONSOLE_RE = /^\/(?:admin|embajadores\/panel|colaboradores\/panel|para|contrato)(?:\/|$)/i;
const STOCKDESK_PLATFORM_RE = /^\/stockdesk(?:\/panel(?:\/.*)?)?$/i;

function isAuthorizedOriginUrl(rawUrl: string): boolean {
  try {
    const h = new URL(rawUrl).hostname.toLowerCase();
    return h === 'studiolexair.ddns.net' || h === 'studiolexair.pages.dev' || h.endsWith('.studiolexair.pages.dev');
  } catch {
    return false;
  }
}

function patchHtmlForRoute(html: string, pathname: string): string {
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
  return html;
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

  const res = await next();
  const headers = new Headers(res.headers);
  if (!headers.has('x-robots-tag')) {
    headers.set('x-robots-tag', 'noarchive');
  } else {
    const cur = headers.get('x-robots-tag') || '';
    if (!cur.includes('noarchive')) headers.set('x-robots-tag', `${cur}, noarchive`);
  }

  const ct = (headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html') && (STOCKDESK_PLATFORM_RE.test(path) || PRIVATE_CONSOLE_RE.test(path))) {
    const originalHtml = await res.text();
    const patchedHtml = patchHtmlForRoute(originalHtml, path);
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
