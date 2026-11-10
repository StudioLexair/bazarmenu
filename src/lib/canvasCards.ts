// Imágenes generadas en el navegador con <canvas>: tarjeta de planes (para WhatsApp) y cartel QR.
// No usan imágenes externas ni emojis: todo se dibuja con formas y texto.
import type { RepoPlan } from '../data/repo';
import { formatReference, type Currency } from './currency';
import { qrMatrix } from './qr';
import { CYCLES, DEFAULT_OPTION, PLAN_PRICING, type PaymentOption } from '../data/pricing';

const COLORS = {
  bg1: '#061629',
  bg2: '#0b1f3a',
  text: '#e8f1fb',
  muted: '#9fb3c9',
  cyan: '#12bdf4',
  violet: '#a78bfa',
  card: '#0f2748',
  line: '#1b3a5c',
};

export const PLANS_CARD_SIZE = { width: 1080, height: 1920 } as const;
export const QR_POSTER_SIZE = { width: 1080, height: 1350 } as const;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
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

function check(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.save();
  ctx.strokeStyle = COLORS.cyan;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.55);
  ctx.lineTo(x + size * 0.35, y + size * 0.9);
  ctx.lineTo(x + size, y + size * 0.1);
  ctx.stroke();
  ctx.restore();
}

/** Dibuja la tarjeta vertical de los cuatro planes. */
export function drawPlansCard(canvas: HTMLCanvasElement, plans: RepoPlan[], currency: Currency, features: { site: string; whatsapp: string }, rate?: number, option: PaymentOption = DEFAULT_OPTION): void {
  const { width, height } = PLANS_CARD_SIZE;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, COLORS.bg1);
  bg.addColorStop(1, COLORS.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = COLORS.cyan;
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.fillText('STUDIO LEXAIR', 80, 110);
  ctx.fillStyle = COLORS.text;
  ctx.font = '800 84px system-ui, sans-serif';
  ctx.fillText('Planes de página web', 80, 230);
  ctx.fillStyle = COLORS.muted;
  ctx.font = '400 32px system-ui, sans-serif';
  const subtitle = currency === 'CUP'
    ? 'Precios en CUP. Referencia en USD y MLC para pagos desde el extranjero.'
    : `Referencia en ${currency} (aprox.). El precio oficial es en CUP.`;
  ctx.fillText(subtitle, 80, 290);

  let y = 350;
  const cardH = 340;
  for (const plan of plans) {
    const featured = Boolean(plan.badge);
    ctx.fillStyle = COLORS.card;
    roundRect(ctx, 60, y, width - 120, cardH, 36);
    ctx.fill();
    ctx.strokeStyle = featured ? COLORS.violet : COLORS.line;
    ctx.lineWidth = featured ? 4 : 2;
    ctx.stroke();

    const bar = ctx.createLinearGradient(60, y, 60, y + cardH);
    bar.addColorStop(0, COLORS.cyan);
    bar.addColorStop(1, COLORS.violet);
    ctx.fillStyle = bar;
    roundRect(ctx, 60, y + 30, 12, cardH - 60, 6);
    ctx.fill();

    const left = 110;
    const maxW = width - 240;
    ctx.fillStyle = COLORS.muted;
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText(`PLAN ${plan.position}`, left, y + 60);

    ctx.fillStyle = COLORS.text;
    ctx.font = '800 44px system-ui, sans-serif';
    const nameLines = wrap(ctx, plan.name, maxW);
    nameLines.forEach((line, i) => ctx.fillText(line, left, y + 110 + i * 52));
    let cursor = y + 110 + (nameLines.length - 1) * 52;

    if (featured && plan.badge) {
      ctx.font = '700 24px system-ui, sans-serif';
      const bw = ctx.measureText(plan.badge).width + 40;
      ctx.fillStyle = COLORS.violet;
      roundRect(ctx, width - 60 - 40 - bw, y + 34, bw, 46, 23);
      ctx.fill();
      ctx.fillStyle = COLORS.bg1;
      ctx.fillText(plan.badge, width - 60 - 20 - bw + 20, y + 65);
    }

    ctx.fillStyle = COLORS.cyan;
    ctx.font = '800 66px system-ui, sans-serif';
    cursor += 92;
    const pr = PLAN_PRICING[plan.code];
    const cycle = CYCLES.find((c) => c.id === option.cycle) ?? CYCLES[0];
    if (option.mode === 'cuotas' && pr) {
      ctx.fillText(`Inicial ${formatReference(pr.inicial, currency, rate)}`, left, cursor);
      ctx.fillStyle = COLORS.text;
      ctx.font = '400 30px system-ui, sans-serif';
      cursor += 40;
      ctx.fillText(`Cuota ${cycle.phrase}: ${formatReference(pr.cuota[cycle.id], currency, rate)} (hosting y dominio)`, left, cursor);
      ctx.fillStyle = COLORS.muted;
      cursor += 6;
    } else {
      ctx.fillText(formatReference(plan.price_cup, currency, rate), left, cursor);
    }

    ctx.fillStyle = COLORS.muted;
    ctx.font = '400 28px system-ui, sans-serif';
    cursor += 44;
    ctx.fillText(plan.subtitle, left, cursor);

    ctx.fillStyle = COLORS.text;
    ctx.font = '400 28px system-ui, sans-serif';
    for (const point of plan.points.slice(0, 3)) {
      cursor += 42;
      check(ctx, left, cursor - 22, 22);
      ctx.fillText(point, left + 40, cursor);
    }
    y += cardH + 22;
  }

  ctx.fillStyle = COLORS.text;
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.fillText(features.site, 80, height - 130);
  ctx.fillStyle = COLORS.cyan;
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.fillText(features.whatsapp, 80, height - 80);
  ctx.fillStyle = COLORS.muted;
  ctx.font = '400 26px system-ui, sans-serif';
  ctx.fillText('Desarrollo a medida: se cotiza por escrito según el caso.', 80, height - 40);
}

/** Cartel con código QR para imprimir o compartir (fondo claro para impresión). */
export function drawQrPoster(canvas: HTMLCanvasElement, businessName: string, url: string): void {
  const { width, height } = QR_POSTER_SIZE;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#0868d7';
  ctx.fillRect(0, 0, width, 18);

  ctx.fillStyle = '#0b1120';
  ctx.font = '800 72px system-ui, sans-serif';
  const nameLines = wrap(ctx, businessName || 'Tu negocio', width - 160);
  nameLines.slice(0, 2).forEach((line, i) => {
    const w = ctx.measureText(line).width;
    ctx.fillText(line, (width - w) / 2, 150 + i * 84);
  });
  const top = 150 + Math.min(nameLines.length, 2) * 84 + 40;

  const { size, dark } = qrMatrix(url);
  const quiet = 4;
  const side = 640;
  const cell = side / (size + quiet * 2);
  const qx = (width - side) / 2;
  const qy = top;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qx - 20, qy - 20, side + 40, side + 40);
  ctx.strokeStyle = '#c9d9ea';
  ctx.lineWidth = 2;
  ctx.strokeRect(qx - 20, qy - 20, side + 40, side + 40);
  ctx.fillStyle = '#0b1120';
  dark.forEach((row, y) =>
    row.forEach((on, x) => {
      if (on) ctx.fillRect(qx + (x + quiet) * cell, qy + (y + quiet) * cell, cell + 0.5, cell + 0.5);
    }),
  );

  ctx.fillStyle = '#0b1120';
  ctx.font = '700 46px system-ui, sans-serif';
  const caption = 'Escanea y visita nuestra web';
  ctx.fillText(caption, (width - ctx.measureText(caption).width) / 2, qy + side + 130);
  ctx.fillStyle = '#0868d7';
  ctx.font = '600 36px system-ui, sans-serif';
  const shown = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  ctx.fillText(shown, (width - ctx.measureText(shown).width) / 2, qy + side + 200);
  ctx.fillStyle = '#4b5b6e';
  ctx.font = '400 28px system-ui, sans-serif';
  const credit = 'Creado con Studio Lexair';
  ctx.fillText(credit, (width - ctx.measureText(credit).width) / 2, height - 60);
}

export function canvasBlob(canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No se pudo generar la imagen'))), type, quality);
  });
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

