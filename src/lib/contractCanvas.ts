// Comprobante del contrato firmado en PNG (1080 x 1500+ px). Se dibuja en <canvas>; el texto nunca se interpreta como HTML.
import type { ContractView } from './contracts';
import { shortHash } from './contracts';
import { groupThousands } from './currency';

const W = 1080;
const BASE_H = 1500;
const INK = '#0b1f3a';
const MUTED = '#4b5b73';
const LINE = '#cbd5e1';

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

/** Trazo caligráfico vectorial de la firma oficial de la marca (Studio Lexair). */
function drawBrandSignature(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Letra inicial estilizada ("Y / L")
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(22, 54);
  ctx.bezierCurveTo(30, 26, 46, 18, 56, 44);
  ctx.bezierCurveTo(64, 64, 72, 24, 88, 16);
  ctx.bezierCurveTo(98, 12, 92, 66, 76, 98);
  ctx.bezierCurveTo(64, 122, 46, 126, 52, 102);
  ctx.bezierCurveTo(58, 82, 96, 62, 134, 52);
  ctx.stroke();

  // Cuerpo fluido de la rúbrica ("Studio Lexair")
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(132, 54);
  ctx.bezierCurveTo(146, 36, 158, 66, 174, 48);
  ctx.bezierCurveTo(188, 32, 196, 66, 214, 46);
  ctx.bezierCurveTo(228, 30, 238, 22, 248, 38);
  ctx.bezierCurveTo(256, 52, 242, 66, 262, 54);
  ctx.bezierCurveTo(278, 44, 294, 40, 316, 48);
  ctx.bezierCurveTo(336, 56, 354, 40, 374, 44);
  ctx.stroke();

  // Rúbrica inferior de cierre
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(64, 84);
  ctx.bezierCurveTo(156, 72, 268, 68, 382, 74);
  ctx.stroke();

  ctx.restore();
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export interface ComprobanteOptions {
  signatureImage?: HTMLImageElement | null;
  brandLogoImage?: HTMLImageElement | null;
  brandSignatureImage?: HTMLImageElement | null;
  signedAtLabel: string;
  signatureHash: string;
  signerName: string;
}

export function drawComprobante(canvas: HTMLCanvasElement, c: ContractView, opts: ComprobanteOptions): void {
  canvas.width = W;
  canvas.height = BASE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Calcular líneas de alcance primero para garantizar que nunca se solapen las firmas con textos largos.
  ctx.font = '400 30px system-ui, sans-serif';
  const scopeLines: Array<{ text: string; indent: boolean }> = [];
  for (const item of c.scope.slice(0, 12)) {
    for (const [i, line] of wrap(ctx, `• ${item}`, W - 160).entries()) {
      scopeLines.push({ text: i === 0 ? line : `   ${line}`, indent: i > 0 });
    }
  }

  const measureFieldsEnd = () => {
    let cursor = 290;
    const advanceField = (value: string) => {
      ctx.font = '600 34px system-ui, sans-serif';
      const lines = wrap(ctx, value, W - 160);
      cursor += lines.length * 42 + 60;
    };
    advanceField(c.clientName);
    advanceField(c.planName);
    advanceField(`${groupThousands(c.totalCup)} CUP`);
    advanceField(`${groupThousands(c.advanceCup)} CUP`);
    cursor += 46 + scopeLines.length * 40 + 36;
    return cursor;
  };

  const fieldsEnd = measureFieldsEnd();
  const minSignatureAreaH = 490;
  const totalH = Math.max(BASE_H, fieldsEnd + minSignatureAreaH);
  if (totalH !== BASE_H) {
    canvas.height = totalH;
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, totalH);

  const grad = ctx.createLinearGradient(0, 0, W, 220);
  grad.addColorStop(0, '#061629');
  grad.addColorStop(1, '#0b335c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 220);

  // Emblema de Studio Lexair en la cabecera (imagen si cargó o monograma SL limpio).
  const badgeSize = 112;
  const badgeX = W - 80 - badgeSize;
  const badgeY = 54;
  drawRoundedRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fill();
  if (opts.brandLogoImage && opts.brandLogoImage.width > 0) {
    ctx.save();
    drawRoundedRect(ctx, badgeX + 10, badgeY + 10, badgeSize - 20, badgeSize - 20, 16);
    ctx.clip();
    ctx.drawImage(opts.brandLogoImage, badgeX + 10, badgeY + 10, badgeSize - 20, badgeSize - 20);
    ctx.restore();
  } else {
    ctx.fillStyle = '#1d4ed8';
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SL', badgeX + badgeSize / 2, badgeY + 71);
    ctx.textAlign = 'left';
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 56px system-ui, sans-serif';
  ctx.fillText('Comprobante de acuerdo', 80, 110);
  ctx.font = '400 32px system-ui, sans-serif';
  ctx.fillText(`Studio Lexair · ${c.contractNumber}`, 80, 166);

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
  for (const s of scopeLines) {
    ctx.fillText(s.text, 80, y);
    y += 40;
  }
  y += 28;

  // Separador previo a la zona de firmas.
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(80, y);
  ctx.lineTo(W - 80, y);
  ctx.stroke();
  y += 42;

  const colW = 430;
  const leftX = 80;
  const rightX = W - 80 - colW;
  const boxY = y + 20;
  const boxH = 148;
  const baselineY = boxY + boxH - 18;

  // Columna izquierda: Firma del cliente
  ctx.fillStyle = MUTED;
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText('Firma del cliente', leftX, y);

  if (opts.signatureImage && opts.signatureImage.width > 0 && opts.signatureImage.height > 0) {
    const maxW = colW - 24;
    const maxH = boxH - 34;
    const ratio = Math.min(maxW / opts.signatureImage.width, maxH / opts.signatureImage.height);
    const drawW = Math.round(opts.signatureImage.width * ratio);
    const drawH = Math.round(opts.signatureImage.height * ratio);
    const drawX = leftX + Math.round((colW - drawW) / 2);
    const drawY = baselineY - drawH - 6;
    ctx.drawImage(opts.signatureImage, drawX, drawY, drawW, drawH);
  }

  // Columna derecha: Firma oficial de la marca (Studio Lexair)
  ctx.fillStyle = MUTED;
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText('Firma de la marca', rightX, y);

  if (opts.brandSignatureImage && opts.brandSignatureImage.width > 0 && opts.brandSignatureImage.height > 0) {
    const maxW = colW - 24;
    const maxH = boxH - 34;
    const ratio = Math.min(maxW / opts.brandSignatureImage.width, maxH / opts.brandSignatureImage.height);
    const drawW = Math.round(opts.brandSignatureImage.width * ratio);
    const drawH = Math.round(opts.brandSignatureImage.height * ratio);
    const drawX = rightX + Math.round((colW - drawW) / 2);
    const drawY = baselineY - drawH - 6;
    ctx.drawImage(opts.brandSignatureImage, drawX, drawY, drawW, drawH);
  } else {
    drawBrandSignature(ctx, rightX + 14, boxY + 6);
  }

  // Líneas base alineadas para ambas firmas
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftX, baselineY);
  ctx.lineTo(leftX + colW, baselineY);
  ctx.moveTo(rightX, baselineY);
  ctx.lineTo(rightX + colW, baselineY);
  ctx.stroke();

  const metaY = baselineY + 38;
  ctx.fillStyle = INK;
  ctx.font = '600 28px system-ui, sans-serif';
  ctx.fillText(opts.signerName, leftX, metaY);
  ctx.fillText('Yolexis · Studio Lexair', rightX, metaY);

  ctx.fillStyle = MUTED;
  ctx.font = '400 23px system-ui, sans-serif';
  ctx.fillText(`Firmado el ${opts.signedAtLabel}`, leftX, metaY + 34);
  ctx.fillText(`Huella: ${shortHash(opts.signatureHash)}`, leftX, metaY + 66);

  ctx.fillText('Representante autorizado de la marca', rightX, metaY + 34);
  ctx.fillText(`Acuerdo ${c.contractNumber}`, rightX, metaY + 66);

  // Sello circular de verificación en la esquina inferior derecha sin solapar texto.
  const sealR = 104;
  const cx = W - 80 - sealR;
  const cy = totalH - 44 - sealR;

  ctx.beginPath();
  ctx.arc(cx, cy, sealR, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, sealR - 12, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('STUDIO LEXAIR', cx, cy - 18);
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('VERIFICADO', cx, cy + 10);
  ctx.font = '400 17px system-ui, sans-serif';
  ctx.fillStyle = '#bae6fd';
  ctx.fillText(shortHash(opts.signatureHash), cx, cy + 36);
  ctx.textAlign = 'left';

  // Pie de verificación a la izquierda del sello
  const footY = totalH - 96;
  ctx.fillStyle = MUTED;
  ctx.font = '400 22px system-ui, sans-serif';
  ctx.fillText('Comprobante digital de acuerdo comercial emitido por Studio Lexair.', 80, footY);
  ctx.fillText(`Documento ${c.contractNumber} · Huella ${shortHash(opts.signatureHash)}`, 80, footY + 32);
}
