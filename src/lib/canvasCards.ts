// Imágenes generadas en el navegador con <canvas>: tarjeta de planes (para WhatsApp) y cartel QR.
// No usan imágenes externas ni emojis: todo se dibuja con formas y texto.
import { effectiveInstallmentCup, effectivePlanPriceCup, type RepoPlan } from '../data/repo';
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

export const PLANS_CARD_SIZE = { width: 1080 } as const;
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

/** Carga una imagen para dibujarla en canvas (mismo origen). */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
    img.src = src;
  });
}

const CARD_W = 1080;
const CARD_M = 60;     // margen de seguridad interior (px lógicos)
const CARD_PAD = 44;   // padding interior de cada plan
const CARD_GAP = 28;   // separación entre planes
const INNER_W = CARD_W - CARD_M * 2 - CARD_PAD * 2;
const F = {
  label: '700 24px system-ui, sans-serif',
  name: '800 46px system-ui, sans-serif',
  price: '800 58px system-ui, sans-serif',
  small: '400 26px system-ui, sans-serif',
  body: '700 36px system-ui, sans-serif',
  caption: '400 24px system-ui, sans-serif',
};

/**
 * Tarjeta vertical de planes (1080 px lógicos de ancho, escalada por devicePixelRatio entre 1 y 2).
 * Dos pasadas: se mide todo el contenido con las mismas fuentes y luego se dibuja. La altura del lienzo
 * se calcula con esa medida, así que ningún texto se corta ni se monta.
 */
export function drawPlansCard(
  canvas: HTMLCanvasElement,
  plans: RepoPlan[],
  currency: Currency,
  features: { site: string; whatsapp: string },
  rate?: number,
  option: PaymentOption = DEFAULT_OPTION,
  logo?: CanvasImageSource | null,
): void {
  const scale = Math.min(2, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
  const scratch = document.createElement('canvas').getContext('2d');
  if (!scratch) return;
  const money = (v: number) => formatReference(v, currency, rate);

  /** Líneas de texto de un plan: [fuente, color, texto, separación]. Se usan igual al medir y al dibujar. */
  const planRows = (ctx: CanvasRenderingContext2D, plan: RepoPlan): Array<{ font: string; color: string; text: string; gap: number; check?: boolean }> => {
    const rows: Array<{ font: string; color: string; text: string; gap: number; check?: boolean }> = [];
    const add = (font: string, color: string, text: string, gap: number) => rows.push({ font, color, text, gap });
    const wrapped = (font: string, color: string, text: string, gap: number, lineGap = 36, width = INNER_W) => {
      ctx.font = font;
      wrap(ctx, text, width).forEach((l, i) => add(font, color, l, i === 0 ? gap : lineGap));
    };
    add(F.label, COLORS.muted, `PLAN ${plan.position}`, 26);
    wrapped(F.name, COLORS.text, plan.name, 58, 56);
    // Mismos importes que la web: pago único = precio de la base de datos (price_cup);
    // pago inicial + cuota = importes de data/pricing.ts para el periodo elegido.
    const pr = PLAN_PRICING[plan.code];
    const eff = effectivePlanPriceCup(plan);
    if (option.mode === 'cuotas' && pr) {
      const cycle = CYCLES.find((c) => c.id === option.cycle) ?? CYCLES[0];
      const effInicial = effectiveInstallmentCup(plan, pr.inicial);
      add(F.caption, COLORS.muted, eff.hasDiscount ? `Pago inicial (${plan.discount_label ?? `-${eff.discountPct}%`})` : 'Pago inicial', 40);
      add(F.price, COLORS.cyan, money(eff.hasDiscount ? effInicial : pr.inicial), 66);
      if (eff.hasDiscount && effInicial < pr.inicial) {
        add(F.caption, COLORS.muted, `Antes ${money(pr.inicial)}`, 32);
      }
      wrapped(F.small, COLORS.muted, `Luego, cuota ${cycle.phrase} de ${money(pr.cuota[cycle.id])} para renovar hosting y dominio.`, 40);
    } else {
      add(F.caption, COLORS.muted, eff.hasDiscount ? `Pago único (${plan.discount_label ?? `-${eff.discountPct}%`})` : 'Pago único', 40);
      add(F.price, COLORS.cyan, money(eff.finalCup), 66);
      if (eff.hasDiscount) {
        add(F.caption, COLORS.muted, `Antes ${money(eff.baseCup)} · Ahorras ${money(eff.savingCup)}`, 32);
      }
    }
    wrapped(F.small, COLORS.muted, plan.subtitle, 44);
    for (const point of plan.points) {
      ctx.font = F.small;
      wrap(ctx, point, INNER_W - 44).forEach((l, i) => rows.push({ font: F.small, color: COLORS.text, text: l, gap: i === 0 ? 46 : 36, check: i === 0 }));
    }
    return rows;
  };

  /** Altura de un plan: última línea + padding inferior. */
  const planHeight = (ctx: CanvasRenderingContext2D, plan: RepoPlan): number =>
    CARD_PAD + planRows(ctx, plan).reduce((h, r) => h + r.gap, 0) + CARD_PAD;

  const headerHeight = (ctx: CanvasRenderingContext2D): number => {
    ctx.font = '400 28px system-ui, sans-serif';
    const subtitle = currency === 'CUP'
      ? 'Precios en CUP. Referencia en USD y MLC para pagos desde el extranjero.'
      : `Referencia en ${currency} (aprox.). El precio oficial es en CUP.`;
    return 56 + 110 + 46 + 60 + 30 + wrap(ctx, subtitle, CARD_W - CARD_M * 2).length * 40 + 50;
  };
  const footerHeight = (32 + 14 + 8) * 2 + (24 + 14 + 8) + 40;

  const measure = (ctx: CanvasRenderingContext2D): number =>
    headerHeight(ctx) + 10 + plans.reduce((h, p) => h + planHeight(ctx, p) + CARD_GAP, 0) + footerHeight;

  const totalH = Math.max(900, Math.ceil(measure(scratch)));
  canvas.width = Math.round(CARD_W * scale);
  canvas.height = Math.round(totalH * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  // Fondo degradado oscuro de #070B14 a #0F172A.
  const bg = ctx.createLinearGradient(0, 0, CARD_W, totalH);
  bg.addColorStop(0, '#070B14');
  bg.addColorStop(1, '#0F172A');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, totalH);

  // Cabecera: logo centrado (o monograma si no carga), título y subtítulo.
  const logoSize = 110;
  const logoY = 56;
  if (logo) {
    ctx.save();
    roundRect(ctx, CARD_W / 2 - logoSize / 2, logoY, logoSize, logoSize, 26);
    ctx.clip();
    ctx.drawImage(logo, CARD_W / 2 - logoSize / 2, logoY, logoSize, logoSize);
    ctx.restore();
  } else {
    const g = ctx.createLinearGradient(CARD_W / 2 - 55, logoY, CARD_W / 2 + 55, logoY + logoSize);
    g.addColorStop(0, COLORS.cyan);
    g.addColorStop(1, COLORS.violet);
    ctx.fillStyle = g;
    roundRect(ctx, CARD_W / 2 - logoSize / 2, logoY, logoSize, logoSize, 26);
    ctx.fill();
    ctx.fillStyle = COLORS.bg1;
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SL', CARD_W / 2, logoY + 68);
  }
  ctx.textAlign = 'center';
  let y = logoY + logoSize + 46 + 60;
  ctx.font = '800 60px system-ui, sans-serif';
  ctx.fillStyle = COLORS.text;
  ctx.fillText('Planes de página web', CARD_W / 2, y);
  y += 30;
  ctx.font = '400 28px system-ui, sans-serif';
  const subtitle = currency === 'CUP'
    ? 'Precios en CUP. Referencia en USD y MLC para pagos desde el extranjero.'
    : `Referencia en ${currency} (aprox.). El precio oficial es en CUP.`;
  ctx.fillStyle = COLORS.muted;
  for (const l of wrap(ctx, subtitle, CARD_W - CARD_M * 2)) {
    y += 40;
    ctx.fillText(l, CARD_W / 2, y);
  }
  ctx.textAlign = 'left';
  y += 50;

  // Planes: primero el fondo de la tarjeta (medido), luego el texto encima.
  y += 10;
  for (const plan of plans) {
    const h = planHeight(ctx, plan);
    const featured = Boolean(plan.badge);
    ctx.fillStyle = COLORS.card;
    roundRect(ctx, CARD_M, y, CARD_W - CARD_M * 2, h, 36);
    ctx.fill();
    ctx.strokeStyle = featured ? COLORS.violet : COLORS.line;
    ctx.lineWidth = featured ? 4 : 2;
    ctx.stroke();
    const bar = ctx.createLinearGradient(CARD_M, y, CARD_M, y + h);
    bar.addColorStop(0, COLORS.cyan);
    bar.addColorStop(1, COLORS.violet);
    ctx.fillStyle = bar;
    roundRect(ctx, CARD_M, y + 30, 12, h - 60, 6);
    ctx.fill();
    if (featured && plan.badge) {
      ctx.font = '700 24px system-ui, sans-serif';
      const bw = ctx.measureText(plan.badge).width + 40;
      ctx.fillStyle = COLORS.violet;
      roundRect(ctx, CARD_W - CARD_M - 30 - bw, y + 26, bw, 46, 23);
      ctx.fill();
      ctx.fillStyle = COLORS.bg1;
      ctx.fillText(plan.badge, CARD_W - CARD_M - 30 - bw + 20, y + 57);
    }
    let cursor = y + CARD_PAD;
    for (const row of planRows(ctx, plan)) {
      cursor += row.gap;
      ctx.font = row.font;
      if (row.check) check(ctx, CARD_M + CARD_PAD, cursor - 22, 22);
      ctx.fillStyle = row.color;
      ctx.fillText(row.text, CARD_M + CARD_PAD + (row.check !== undefined ? 44 : 0), cursor);
    }
    y += h + CARD_GAP;
  }

  // Pie: contacto, siempre dentro del margen de seguridad.
  y += 10;
  const footerLines: Array<[string, string, number]> = [
    [features.site, COLORS.text, 32],
    [features.whatsapp, COLORS.cyan, 32],
    ['Yolexis · Desarrollo a medida, se cotiza por escrito según el caso.', COLORS.muted, 24],
  ];
  for (const [text, color, size] of footerLines) {
    y += size + 14;
    ctx.font = `${size >= 32 ? '700' : '400'} ${size}px system-ui, sans-serif`;
    ctx.fillStyle = color;
    ctx.fillText(text, CARD_M, y);
    y += 8;
  }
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

