// Exportación segura a CSV (con BOM UTF-8 y protección contra inyección de fórmulas en Excel) y JSON.

function safeCsvCell(value: unknown): string {
  let s = value === null || value === undefined ? '' : Array.isArray(value) ? value.join(' | ') : String(value);
  s = s.replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(rows: Record<string, unknown>[], columns?: { key: string; label: string }[]): string {
  if (rows.length === 0 && (!columns || columns.length === 0)) return '';
  const cols = columns ?? Object.keys(rows[0] ?? {}).map((k) => ({ key: k, label: k }));
  const header = cols.map((c) => safeCsvCell(c.label)).join(',');
  const lines = rows.map((row) => cols.map((c) => safeCsvCell(row[c.key])).join(','));
  return `\uFEFF${[header, ...lines].join('\r\n')}`;
}

export function triggerDownload(filename: string, content: string, mime: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsv(filename: string, rows: Record<string, unknown>[], columns?: { key: string; label: string }[]): void {
  triggerDownload(filename, toCsv(rows, columns), 'text/csv;charset=utf-8');
}

export function exportJson(filename: string, data: unknown): void {
  triggerDownload(filename, JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
}
