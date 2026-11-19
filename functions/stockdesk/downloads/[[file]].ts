// Descarga directa desde Studio Lexair (/stockdesk/downloads/<archivo>) para evitar abrir pestañas en GitHub.
// Solo transmite los binarios oficiales verificados de StockDesk v1.0.2 mediante streaming sin almacenar en memoria.

interface CfDownloadContext {
  params: { file?: string | string[] };
  request: Request;
}

const RELEASE_BASE = 'https://github.com/StudioLexair/stockdesk-releases/releases/download/v1.0.2';

const ALLOWED_ASSETS: Record<string, { contentType: string; upstreamPath: string }> = {
  'StockDesk-Setup-x64.exe': {
    contentType: 'application/vnd.microsoft.portable-executable',
    upstreamPath: `${RELEASE_BASE}/StockDesk-Setup-x64.exe`,
  },
  'StockDesk-Windows-x64.zip': {
    contentType: 'application/zip',
    upstreamPath: `${RELEASE_BASE}/StockDesk-Windows-x64.zip`,
  },
  'StockDesk-arm64.apk': {
    contentType: 'application/vnd.android.package-archive',
    upstreamPath: `${RELEASE_BASE}/StockDesk-arm64.apk`,
  },
};

export async function onRequest(context: CfDownloadContext): Promise<Response> {
  const { params, request } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Método no permitido.', { status: 405 });
  }

  const rawParam = Array.isArray(params.file) ? params.file.join('/') : String(params.file || '');
  const fileName = decodeURIComponent(rawParam).replace(/^\/+/, '').trim();
  const asset = ALLOWED_ASSETS[fileName];
  if (!asset) {
    return new Response('Archivo no encontrado.', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }

  const upstreamHeaders = new Headers({
    'user-agent': 'StudioLexair-Download-Stream/1.0',
    accept: 'application/octet-stream,*/*',
  });
  const range = request.headers.get('range');
  if (range) upstreamHeaders.set('range', range);

  const upstream = await fetch(asset.upstreamPath, {
    method: request.method,
    headers: upstreamHeaders,
    redirect: 'follow',
  });

  if (!upstream.ok && upstream.status !== 206) {
    return new Response('No se pudo iniciar la descarga en este momento.', {
      status: 502,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }

  const headers = new Headers();
  headers.set('content-type', asset.contentType);
  headers.set('content-disposition', `attachment; filename="${fileName}"`);
  headers.set('x-content-type-options', 'nosniff');
  headers.set('cache-control', 'public, max-age=3600');

  const len = upstream.headers.get('content-length');
  if (len) headers.set('content-length', len);
  const contentRange = upstream.headers.get('content-range');
  if (contentRange) headers.set('content-range', contentRange);
  const acceptRanges = upstream.headers.get('accept-ranges');
  if (acceptRanges) headers.set('accept-ranges', acceptRanges);

  return new Response(request.method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    headers,
  });
}
