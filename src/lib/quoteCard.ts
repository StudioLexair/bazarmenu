// Imagen oficial de la cotización (1080x1350 PNG) dibujada en <canvas>, con sello vectorial propio.
import { BRAND } from '../content';
import { formatQuoteDate, quoteAmountLines, type QuoteRecord } from './quotes';

export const QUOTE_CARD_SIZE = { width: 1080, height: 1350 } as const;

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

/** Filas de texto de la imagen (separadas del dibujo para poder probarlas). */
export function quoteCardRows(q: QuoteRecord): Array<{ label: string; value: string }> {
  return [
    { label: 'Plan', value: q.plan_name },
    { label: 'Modalidad', value: q.payment_mode === 'unico' ? 'Pago único' : 'Pago inicial + cuotas' },
    ...quoteAmountLines(q),
    { label: 'Válida hasta', value: formatQuoteDate(q.expires_at) },
  ];
}

// Sello: estrella de 6 puntas dentro de un círculo. Solo trazos propios.
function drawSeal(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#0a2140';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#12bdf4';
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const radius = i % 2 === 0 ? r * 0.62 : r * 0.34;
    const a = (Math.PI / 6) * i - Math.PI / 2;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#12bdf4';
  ctx.fill();
  ctx.restore();
}

/** Dibuja la cotización en el canvas dado. */
export function drawQuoteCard(canvas: HTMLCanvasElement, q: QuoteRecord): void {
  const { width: W, height: H } = QUOTE_CARD_SIZE;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#061629');
  bg.addColorStop(1, '#0d2a52');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#12bdf4';
  ctx.font = `700 34px ${FONT}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('STUDIO LEXAIR', 90, 130);

  ctx.fillStyle = '#e8f1fb';
  ctx.font = `800 76px ${FONT}`;
  ctx.fillText('Cotización oficial', 90, 250);

  // Folio
  ctx.fillStyle = '#0b1f3a';
  roundRect(ctx, 90, 300, W - 180, 150, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(18, 189, 244, 0.45)';
  ctx.lineWidth = 3;
  roundRect(ctx, 90, 300, W - 180, 150, 22);
  ctx.stroke();
  ctx.fillStyle = '#9fb3c9';
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText('FOLIO', 130, 345);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 62px ${FONT}`;
  ctx.fillText(q.folio, 130, 418);

  // Datos y montos
  let y = 540;
  for (const row of quoteCardRows(q)) {
    ctx.fillStyle = '#9fb3c9';
    ctx.font = `600 30px ${FONT}`;
    ctx.fillText(row.label, 90, y);
    ctx.fillStyle = '#e8f1fb';
    ctx.font = `700 40px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(row.value, W - 90, y);
    ctx.textAlign = 'left';
    y += 96;
    ctx.strokeStyle = 'rgba(18, 189, 244, 0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(90, y - 52);
    ctx.lineTo(W - 90, y - 52);
    ctx.stroke();
  }

  drawSeal(ctx, W - 170, 1120, 92);

  ctx.fillStyle = '#9fb3c9';
  ctx.font = `500 28px ${FONT}`;
  ctx.fillText('Precio congelado durante 7 días. Confirma tu folio por WhatsApp.', 90, 1230);
  ctx.fillStyle = '#12bdf4';
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(`${BRAND.whatsappDisplay} · studiolexair.ddns.net`, 90, 1290);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
