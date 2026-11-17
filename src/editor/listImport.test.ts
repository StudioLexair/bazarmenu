import { describe, expect, it } from 'vitest';
import { parseCatalogTextImport } from './listImport';

describe('importador rápido de lista para el editor', () => {
  it('interpreta líneas separadas por guion, barra vertical y CSV con precios CUP', () => {
    const raw = [
      'Nombre - Precio - Categoría',
      'Vestido floral - 2500 - Ropa',
      'Zapatillas urbanas | 6800 CUP | Calzado | Blanco',
      'Café expreso, 200, Bebidas',
      '• Tarta de queso - 1500 - Dulces',
    ].join('\n');

    const parsed = parseCatalogTextImport(raw);
    expect(parsed).toHaveLength(4);
    expect(parsed[0]).toEqual({ name: 'Vestido floral', price: 2500, category: 'Ropa', desc: '' });
    expect(parsed[1]).toEqual({ name: 'Zapatillas urbanas', price: 6800, category: 'Calzado', desc: 'Blanco' });
    expect(parsed[2]).toEqual({ name: 'Café expreso', price: 200, category: 'Bebidas', desc: '' });
    expect(parsed[3]).toEqual({ name: 'Tarta de queso', price: 1500, category: 'Dulces', desc: '' });
  });

  it('limita a 40 elementos y omite líneas vacías o demasiado cortas', () => {
    const many = Array.from({ length: 50 }, (_, i) => `Producto ${i + 1} - ${100 + i}`).join('\n');
    const parsed = parseCatalogTextImport(`\n\nX\n${many}`);
    expect(parsed.length).toBeLessThanOrEqual(40);
  });
});
