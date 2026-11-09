// Código QR propio: la matriz de módulos la calcula la librería «qrcode» y aquí se dibuja
// como SVG (o en un canvas) sin imágenes externas.
import QRCode from 'qrcode';

export interface QrMatrix {
  size: number;
  dark: boolean[][];
}

export function qrMatrix(text: string): QrMatrix {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const size = modules.size;
  const dark: boolean[][] = [];
  for (let y = 0; y < size; y += 1) {
    const row: boolean[] = [];
    for (let x = 0; x < size; x += 1) row.push(Boolean(modules.get(x, y)));
    dark.push(row);
  }
  return { size, dark };
}

/** Ruta SVG de los módulos oscuros (con margen de silencio de 2 módulos). */
export function qrPath(text: string): { viewBox: string; d: string } {
  const { size, dark } = qrMatrix(text);
  const quiet = 2;
  const total = size + quiet * 2;
  let d = '';
  dark.forEach((row, y) =>
    row.forEach((on, x) => {
      if (on) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    }),
  );
  return { viewBox: `0 0 ${total} ${total}`, d };
}
