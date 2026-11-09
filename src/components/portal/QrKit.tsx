import { useMemo, useRef, useState } from 'react';
import { qrPath } from '../../lib/qr';

function slugName(name: string): string {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'negocio';
}

/** Kit QR: vista SVG para pantalla y cartel PNG generado en <canvas> con el nombre del negocio. */
export function QrKit({ url, businessName }: { url: string; businessName: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qr = useMemo(() => qrPath(url), [url]);

  const downloadPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setBusy(true);
    setError(null);
    try {
      const { drawQrPoster, canvasBlob, saveBlob } = await import('../../lib/canvasCards');
      drawQrPoster(canvas, businessName, url);
      const blob = await canvasBlob(canvas, 'image/png');
      saveBlob(blob, `qr-${slugName(businessName)}.png`);
    } catch {
      setError('No pudimos generar el cartel. Prueba con otro navegador.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="qrkit">
      <div className="qrkit__preview">
        <svg viewBox={qr.viewBox} role="img" aria-label={`Código QR que abre ${url}`} shapeRendering="crispEdges">
          <rect x="-4" y="-4" width="1000" height="1000" fill="#fff" />
          <path d={qr.d} fill="#0b1120" />
        </svg>
      </div>
      <div className="qrkit__body">
        <p>Imprime este código o colócalo en tu local, tarjetas y redes. Cada escaneo cuenta en tus analíticas.</p>
        <code className="qrkit__url">{url.replace(/^https?:\/\//, '')}</code>
        <div className="portal-form__actions">
          <button className="btn btn--primary" type="button" onClick={() => void downloadPng()} disabled={busy}>
            {busy ? 'Generando…' : 'Descargar cartel PNG'}
          </button>
        </div>
        {error && <p className="portal-note portal-note--err" role="alert">{error}</p>}
        <canvas ref={canvasRef} hidden aria-hidden="true" />
      </div>
    </div>
  );
}
