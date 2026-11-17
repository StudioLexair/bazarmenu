// Función Cloudflare Pages para /r/:code — entrega tarjeta Open Graph limpia en WhatsApp/Telegram
// y redirige al visitante a StudioLexair conservando su código de embajador (?emb=...).
interface PagesEnv {
  ASSETS?: { fetch: (input: RequestInfo) => Promise<Response> };
}

function escapeHtml(raw: string): string {
  return raw.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch));
}

export async function onRequest(context: { params: { code?: string }; request: Request; env: PagesEnv }): Promise<Response> {
  const rawCode = String(context.params?.code ?? '').trim().toUpperCase();
  const valid = /^EMB-[A-HJ-NP-Z2-9]{6}$/.test(rawCode);
  const cleanCode = valid ? rawCode : '';
  const url = new URL(context.request.url);
  const target = cleanCode
    ? `${url.origin}/?emb=${encodeURIComponent(cleanCode)}#precios`
    : `${url.origin}/#precios`;

  const ua = (context.request.headers.get('user-agent') || '').toLowerCase();
  const isCrawler = /whatsapp|telegram|facebookexternalhit|facebot|twitterbot|slackbot|discordbot|linkedinbot|googlebot|bingbot/.test(ua);

  if (!isCrawler) {
    return Response.redirect(target, 302);
  }

  const title = cleanCode
    ? 'Te recomendaron Studio Lexair · Tu web o catálogo profesional'
    : 'Studio Lexair · Webs, catálogos interactivos y bots con IA';
  const desc = 'Páginas web únicas, catálogos listos para WhatsApp y sistemas de gestión desde 36.000 CUP. Mira demos en vivo antes de contratar.';
  const ogImg = `${url.origin}/og-image.jpg`;
  const safeTarget = escapeHtml(target);

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(desc)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Studio Lexair" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(desc)}" />
  <meta property="og:image" content="${escapeHtml(ogImg)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:url" content="${escapeHtml(url.toString())}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(desc)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImg)}" />
  <meta http-equiv="refresh" content="0;url=${safeTarget}" />
</head>
<body>
  <p>Abriendo <a href="${safeTarget}">Studio Lexair</a>…</p>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=300',
    },
  });
}
