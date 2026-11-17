// Importador rápido desde texto de WhatsApp o CSV («Nombre - Precio - Categoría») hacia tarjetas de producto del editor.
export interface ImportedProductItem {
  name: string;
  price: number;
  category: string;
  desc: string;
}

export function parseCatalogTextImport(raw: string): ImportedProductItem[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 40);

  const out: ImportedProductItem[] = [];
  for (const line of lines) {
    // Ignorar encabezados CSV obvios
    if (/^(nombre|producto|item)\s*[,;|–—-]/i.test(line)) continue;

    // Soportar separadores: " - ", " | ", ";", "," o tabulador
    const parts = line.includes('|')
      ? line.split('|')
      : line.includes(';')
        ? line.split(';')
        : line.includes('\t')
          ? line.split('\t')
          : /\s[-–—]\s/.test(line)
            ? line.split(/\s[-–—]\s/)
            : line.split(',');

    const cleaned = parts.map((p) => p.trim()).filter(Boolean);
    if (!cleaned.length) continue;

    const name = cleaned[0].replace(/^[-•*\d.)\s]+/, '').trim().slice(0, 60);
    if (name.length < 2) continue;

    let price = 0;
    let category = '';
    let desc = '';

    for (let i = 1; i < cleaned.length; i++) {
      const part = cleaned[i];
      const numMatch = part.match(/\d[\d.,\s]*/);
      if (price === 0 && numMatch && /^[\s$CUPcupMLCmlcUSDusd€]*\d/.test(part)) {
        const digits = Number(numMatch[0].replace(/[^\d]/g, ''));
        if (Number.isFinite(digits) && digits > 0) {
          price = digits;
          continue;
        }
      }
      if (!category) {
        category = part.slice(0, 32);
      } else {
        desc = desc ? `${desc} · ${part}` : part;
      }
    }

    out.push({
      name,
      price,
      category: category || 'General',
      desc: desc.slice(0, 120),
    });
  }
  return out;
}
