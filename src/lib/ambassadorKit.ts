// Generador en cliente de tarjetas verticales 9:16 (1080x1920 PNG) con QR para estados de WhatsApp, Telegram e Instagram.
import QRCode from 'qrcode';

export type StoryThemeId = 'negocios' | 'tienda' | 'sistemas';

export const STORY_THEMES: Array<{
  id: StoryThemeId;
  label: string;
  headline: string;
  subline: string;
  bg1: string;
  bg2: string;
  accent: string;
}> = [
  {
    id: 'negocios',
    label: 'Negocios',
    headline: 'Tu negocio merece su propia web',
    subline: 'Catálogo, pedidos por WhatsApp y diseño a medida sin plantillas genéricas.',
    bg1: '#0f172a',
    bg2: '#1e3a8a',
    accent: '#38bdf8',
  },
  {
    id: 'tienda',
    label: 'Tiendas',
    headline: 'Vende 24/7 desde un enlace limpio',
    subline: 'Precios en CUP/USD/MLC, carrito directo y panel para actualizar al instante.',
    bg1: '#064e3b',
    bg2: '#0f172a',
    accent: '#34d399',
  },
  {
    id: 'sistemas',
    label: 'Sistemas y Bots',
    headline: 'Automatiza atención, inventario y citas',
    subline: 'Webs + Bots inteligentes y control total desde tu teléfono.',
    bg1: '#312e81',
    bg2: '#0f172a',
    accent: '#a78bfa',
  },
];

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function drawAmbassadorStory(
  canvas: HTMLCanvasElement,
  opts: { code: string; link: string; themeId: StoryThemeId; minCupLabel?: string },
): void {
  const W = 1080;
  const H = 1920;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const theme = STORY_THEMES.find((t) => t.id === opts.themeId) ?? STORY_THEMES[0];

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, theme.bg1);
  grad.addColorStop(1, theme.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Halo suave superior
  ctx.fillStyle = `${theme.accent}22`;
  ctx.beginPath();
  ctx.arc(W * 0.8, H * 0.14, 340, 0, Math.PI * 2);
  ctx.fill();

  // Cabecera marca
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 40px system-ui, -apple-system, sans-serif';
  ctx.fillText('STUDIO LEXAIR', 88, 130);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(88, 152, 120, 6);

  // Titular grande
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 84px system-ui, -apple-system, sans-serif';
  let y = 320;
  for (const line of wrapLines(ctx, theme.headline, W - 176)) {
    ctx.fillText(line, 88, y);
    y += 102;
  }

  // Subtítulo
  ctx.fillStyle = 'rgba(241,245,249,0.88)';
  ctx.font = '500 42px system-ui, -apple-system, sans-serif';
  y += 28;
  for (const line of wrapLines(ctx, theme.subline, W - 176)) {
    ctx.fillText(line, 88, y);
    y += 58;
  }

  // Tarjeta blanca central con QR real
  const cardW = 680;
  const cardH = 740;
  const cardX = (W - cardW) / 2;
  const cardY = 820;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 42);
  ctx.fill();

  const { modules } = QRCode.create(opts.link, { errorCorrectionLevel: 'M' });
  const size = modules.size;
  const qrBox = 470;
  const cell = qrBox / size;
  const qrX = (W - qrBox) / 2;
  const qrY = cardY + 72;

  ctx.fillStyle = '#0f172a';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules.get(r, c)) {
        ctx.fillRect(qrX + c * cell, qrY + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }

  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.font = '800 36px system-ui, -apple-system, sans-serif';
  ctx.fillText('Escanea o toca mi enlace', W / 2, cardY + 610);
  ctx.fillStyle = '#0b5ed7';
  ctx.font = '700 32px monospace';
  ctx.fillText(`Código: ${opts.code}`, W / 2, cardY + 668);

  // Pie de la historia
  ctx.fillStyle = theme.accent;
  ctx.font = '700 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(opts.minCupLabel ? `Webs desde ${opts.minCupLabel}` : 'studiolexair.ddns.net', W / 2, 1690);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '500 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('studiolexair.ddns.net', W / 2, 1755);
  ctx.textAlign = 'left';
}
