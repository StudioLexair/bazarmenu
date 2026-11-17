// Generador visual de informe mensual (PNG) para colaboradores dentro de /colaboradores/panel.
export interface MonthlyReportSpec {
  businessName: string;
  projectTitle: string;
  planName: string;
  views: number;
  whatsappClicks: number;
  mobilePct: number;
  phaseLabel: string;
  monthLabel: string;
}

export function drawMonthlyReportCard(canvas: HTMLCanvasElement, spec: MonthlyReportSpec): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = 1080;
  const h = 1080;
  canvas.width = w;
  canvas.height = h;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.arc(920, 140, 260, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#93c5fd';
  ctx.font = '700 26px system-ui, -apple-system, sans-serif';
  ctx.fillText('STUDIO LEXAIR · INFORME DE RENDIMIENTO', 84, 112);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 58px system-ui, -apple-system, sans-serif';
  ctx.fillText(spec.businessName.slice(0, 26), 84, 198);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${spec.projectTitle} · ${spec.planName} · ${spec.monthLabel}`, 84, 248);

  const cards: Array<[string, string, string]> = [
    ['VISITAS EN VIVO', String(spec.views), 'Personas explorando tu sitio'],
    ['CLICS A WHATSAPP', String(spec.whatsappClicks), 'Intentos directos de contacto'],
    ['TRÁFICO MÓVIL', `${spec.mobilePct}%`, 'Lectura desde teléfono'],
    ['FASE DEL PROYECTO', spec.phaseLabel, 'Seguimiento activo'],
  ];

  cards.forEach(([label, val, sub], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 84 + col * 468;
    const y = 328 + row * 280;
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.beginPath();
    ctx.roundRect(x, y, 444, 244, 26);
    ctx.fill();

    ctx.fillStyle = '#93c5fd';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(label, x + 36, y + 58);

    ctx.fillStyle = '#ffffff';
    ctx.font = i === 3 ? '700 34px system-ui, -apple-system, sans-serif' : '800 74px system-ui, -apple-system, sans-serif';
    ctx.fillText(val.slice(0, 22), x + 36, y + 148);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(sub, x + 36, y + 206);
  });

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('studiolexair.ddns.net · Panel de Colaboradores', 84, 984);
}

export function downloadMonthlyReport(spec: MonthlyReportSpec): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false);
  const canvas = document.createElement('canvas');
  drawMonthlyReportCard(canvas, spec);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) return resolve(false);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `informe-${spec.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'studiolexair'}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      resolve(true);
    }, 'image/png');
  });
}
