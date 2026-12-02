export const BAZAR_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif';
export type ImageStage = 'Leyendo imagen' | 'Ajustando resolución' | 'Optimizando formato' | 'Preparando vista previa';
export type ImageOptions = { maxSide?: number; maxChars?: number; signal?: AbortSignal; onStage?: (stage: ImageStage) => void };
export type OptimizedImage = { url: string; originalBytes: number; bytes: number; width: number; height: number; type: string; savedPercent: number; unchanged: boolean };
const check = (signal?: AbortSignal) => { if (signal?.aborted) throw new DOMException('Proceso cancelado', 'AbortError'); };
const tick = () => new Promise<void>(r => setTimeout(r, 0));
function dataUrl(blob: Blob, signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const abort = () => reader.abort();
    const finish = () => signal?.removeEventListener('abort', abort);
    reader.onload = () => { finish(); resolve(String(reader.result)); };
    reader.onerror = () => { finish(); reject(new Error('No pudimos leer la imagen. Vuelve a intentarlo.')); };
    reader.onabort = () => { finish(); reject(new DOMException('Proceso cancelado', 'AbortError')); };
    check(signal); signal?.addEventListener('abort', abort, { once: true }); reader.readAsDataURL(blob);
  });
}
async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch { /* Safari and format-specific decoder fallback. */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.decoding = 'async'; img.src = url;
    await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error('No pudimos abrir esta imagen. Exporta una copia JPG, PNG, WebP o AVIF.')); });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch (error) { URL.revokeObjectURL(url); throw error; }
}
function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('El navegador no pudo convertir la imagen. Reintenta o elige otra foto.')), type, quality));
}

/** Bounded asynchronous browser encoding. Never upscales; never exceeds the existing database data-URL budget. */
export async function optimizeBazarImage(file: File, { maxSide = 1400, maxChars = 260000, signal, onStage }: ImageOptions = {}): Promise<OptimizedImage> {
  if (!/^image\/(jpeg|png|webp|avif)$/i.test(file.type)) throw new Error(file.type === 'image/gif' ? 'Usa una foto JPG, PNG, WebP o AVIF. No convertimos GIF porque perdería la animación.' : 'Formato no compatible. Exporta la foto como JPG, PNG, WebP o AVIF (HEIC y SVG no se admiten).');
  if (!file.size) throw new Error('El archivo está vacío. Selecciona otra imagen.');
  if (file.size > 25 * 1024 * 1024) throw new Error('La imagen supera 25 MB. Exporta una copia más pequeña y vuelve a seleccionarla.');
  if (!Number.isFinite(maxSide) || maxSide < 64 || !Number.isFinite(maxChars) || maxChars < 1024) throw new Error('Configuración de imagen no válida.');
  const stage = async (s: ImageStage) => { check(signal); onStage?.(s); await tick(); check(signal); };
  await stage('Leyendo imagen');
  const headerBlob = file.slice(0, 65536);
  const header = new Uint8Array(await (typeof headerBlob.arrayBuffer === 'function' ? headerBlob.arrayBuffer() : new Promise<ArrayBuffer>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result as ArrayBuffer); reader.onerror = () => reject(new Error('No pudimos leer la cabecera de la imagen.')); reader.readAsArrayBuffer(headerBlob); })));
  const ascii = (offset: number, length: number) => String.fromCharCode(...header.slice(offset, offset + length));
  const animatedWebp = ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP' && ascii(12, 4) === 'VP8X' && !!(header[20] & 2);
  let animatedPng = false;
  if (ascii(1, 3) === 'PNG') {
    const view = new DataView(header.buffer);
    for (let offset = 8; offset + 12 <= header.length;) {
      const kind = ascii(offset + 4, 4);
      if (kind === 'acTL') { animatedPng = true; break; }
      if (kind === 'IDAT' || kind === 'IEND') break;
      offset += 12 + view.getUint32(offset);
    }
  }
  const animatedAvif = ascii(4, 4) === 'ftyp' && ascii(8, 64).includes('avis');
  if (animatedWebp || animatedPng || animatedAvif) throw new Error('Esta imagen es animada. Selecciona una foto estática para no perder la animación al optimizar.');
  check(signal);
  const image = await decode(file);
  const canvas = document.createElement('canvas');
  try {
    check(signal);
    if (!image.width || !image.height || image.width * image.height > 60000000) throw new Error('La resolución es demasiado grande. Exporta una copia de hasta 60 megapíxeles.');
    const byteBudget = Math.floor((maxChars - 64) * 3 / 4);
    // Leave already-small images byte-identical: no generational loss, no larger output.
    let best: Blob | null = file.size <= byteBudget && Math.max(image.width, image.height) <= maxSide ? file : null;
    let width = image.width, height = image.height;
    if (!best) {
      const context = canvas.getContext('2d', { alpha: true });
      if (!context) throw new Error('Tu navegador no permite procesar imágenes. Prueba con un navegador actualizado.');
      await stage('Ajustando resolución');
      let lastDimensions = '';
      for (const ratio of [1, .85, .7, .55, .4]) {
        check(signal);
        const scale = Math.min(1, maxSide * ratio / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
        const dimensions = `${canvas.width}x${canvas.height}`;
        if (dimensions === lastDimensions) continue;
        lastDimensions = dimensions;
        context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high';
        context.drawImage(image.source, 0, 0, canvas.width, canvas.height);
        await stage('Optimizando formato');
        for (const quality of [.94, .88, .82]) {
          check(signal);
          const candidate = await encode(canvas, 'image/webp', quality);
          check(signal);
          // Unsupported WebP falls back to PNG: keep alpha, never silently flatten logos onto black/JPEG.
          if (candidate.size <= byteBudget) { best = candidate; width = canvas.width; height = canvas.height; break; }
          if (candidate.type !== 'image/webp') break;
        }
        if (best) break;
      }
    }
    if (best && file.size <= byteBudget && best.size >= file.size) { best = file; width = image.width; height = image.height; }
    if (!best) throw new Error('No pudimos reducir esta imagen manteniendo una calidad adecuada. Recórtala o elige otra foto.');
    await stage('Preparando vista previa');
    const url = await dataUrl(best, signal); check(signal);
    if (url.length > maxChars) throw new Error('La imagen aún es demasiado pesada. Prueba con otra foto.');
    return { url, originalBytes: file.size, bytes: best.size, width, height, type: best.type, savedPercent: Math.max(0, Math.round((1 - best.size / file.size) * 100)), unchanged: best === file };
  } finally { image.close(); canvas.width = 0; canvas.height = 0; }
}

/** Backwards-compatible API for existing integrations. */
export async function compressBazarImage(file: File, maxSide = 900, maxChars = 280000): Promise<string> {
  return (await optimizeBazarImage(file, { maxSide, maxChars })).url;
}

export const BAZAR_THUMB_MAX_CHARS = 20000;
const THUMB_PATTERN = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;

/** Server-compatible thumbnail check (same rule as the bazar_products_thumb_url_check constraint). */
export function isValidBazarThumb(url: string): boolean {
  return url.length <= BAZAR_THUMB_MAX_CHARS && THUMB_PATTERN.test(url);
}

/**
 * Small list thumbnail derived from an existing product image (data URL or same-origin URL).
 * Returns null when this browser cannot decode/encode it; the caller keeps the full image as fallback.
 */
export async function makeBazarThumbnail(source: string, maxSide = 320): Promise<string | null> {
  if (!source || typeof document === 'undefined') return null;
  const img = new Image();
  img.decoding = 'async';
  img.src = source;
  const loaded = await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), 8000);
    img.onload = () => { clearTimeout(timer); resolve(true); };
    img.onerror = () => { clearTimeout(timer); resolve(false); };
  });
  if (!loaded || !img.naturalWidth || !img.naturalHeight) return null;
  const canvas = document.createElement('canvas');
  try {
    const context = canvas.getContext('2d');
    if (!context) return null;
    for (const side of [maxSide, 240, 180]) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high';
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const [type, quality] of [['image/webp', .72], ['image/webp', .55], ['image/jpeg', .6]] as const) {
        const url = canvas.toDataURL(type, quality);
        if (isValidBazarThumb(url)) return url;
      }
    }
    return null;
  } finally { canvas.width = 0; canvas.height = 0; }
}
