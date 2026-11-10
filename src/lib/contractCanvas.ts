// Comprobante del contrato firmado en PNG (1080 x 1500). Se dibuja en <canvas>; el texto nunca se interpreta como HTML.
import type { ContractView } from './contracts';
import { shortHash } from './contracts';
import { groupThousands } from './currency';

const W = 1080;
const H = 1500;
const INK = '#0b1f3a';
const MUTED = '#4b5b73';

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export interface ComprobanteOptions {
  signatureImage?: HTMLImageElement | null;
  signedAtLabel: string;
  signatureHash: string;
  signerName: string;
}

export function drawComprobante(canvas: HTMLCanvasElement, c: ContractView, opts: ComprobanteOptions): void {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const grad = ctx.createLinearGradient(0, 0, W, 220);
  grad.addColorStop(0, '#38bdf8');
  grad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 220);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 58px system-ui, sans-serif';
  ctx.fillText('Comprobante de acuerdo', 80, 115);
  ctx.font = '400 34px system-ui, sans-serif';
  ctx.fillText(`Studio Lexair · ${c.contractNumber}`, 80, 170);

  let y = 290;
  const field = (label: string, value: string) => {
    ctx.fillStyle = MUTED;
    ctx.font = '400 28px system-ui, sans-serif';
    ctx.fillText(label, 80, y);
    ctx.fillStyle = INK;
    ctx.font = '600 34px system-ui, sans-serif';
    for (const line of wrap(ctx, value, W - 160)) {
      y += 42;
      ctx.fillText(line, 80, y);
    }
    y += 60;
  };
  field('Cliente', c.clientName);
  field('Plan', c.planName);
  field('Total', `${groupThousands(c.totalCup)} CUP`);
  field('Anticipo', `${groupThousands(c.advanceCup)} CUP`);

  ctx.fillStyle = MUTED;
  ctx.font = '400 28px system-ui, sans-serif';
  ctx.fillText('Alcance', 80, y);
  y += 46;
  ctx.fillStyle = INK;
  ctx.font = '400 30px system-ui, sans-serif';
  for (const item of c.scope.slice(0, 12)) {
    for (const [i, line] of wrap(ctx, `• ${item}`, W - 160).entries()) {
      ctx.fillText(i === 0 ? line : `   ${line}`, 80, y);
      y += 40;
    }
  }
  y += 30;

  ctx.fillStyle = MUTED;
  ctx.font = '400 28px system-ui, sans-serif';
  ctx.fillText('Firma', 80, y);
  if (opts.signatureImage) {
    const w = 480;
    const h = Math.round((opts.signatureImage.height / opts.signatureImage.width) * w);
    ctx.drawImage(opts.signatureImage, 80, y + 16, w, Math.min(h, 200));
  }
  y += 240;
  ctx.fillStyle = INK;
  ctx.font = '600 32px system-ui, sans-serif';
  ctx.fillText(opts.signerName, 80, y);
  ctx.fillStyle = MUTED;
  ctx.font = '400 26px system-ui, sans-serif';
  ctx.fillText(`Firmado el ${opts.signedAtLabel}`, 80, y + 40);
  ctx.fillText(`Huella del documento: ${shortHash(opts.signatureHash)}`, 80, y + 80);
  ctx.fillText(`Contrato ${c.contractNumber}`, 80, y + 120);

  // Sello de verificación (mismo diseño que la página).
  const cx = W - 200;
  const cy = H - 220;
  ctx.beginPath();
  ctx.arc(cx, cy, 150, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, 68, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('VERIFICADO', cx, cy - 12);
  ctx.font = '400 20px system-ui, sans-serif';
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText(shortHash(opts.signatureHash), cx, cy + 22);
  ctx.textAlign = 'left';
}
