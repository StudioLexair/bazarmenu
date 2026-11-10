import { describe, expect, it } from 'vitest';
import { isVerifiedListing, matchesSearch, normalizeSearch } from './directory';

const base = { title: 'Cafetería Ana', description: 'Pedidos por WhatsApp y carta digital', category: 'Catálogo Avanzado', tags: ['PWA', 'Pedidos'] };

describe('directorio verificado', () => {
  it('solo cuenta como verificado con listado, consentimiento y verificación', () => {
    const ok = { listed_in_directory: true, directory_consent_at: '2026-10-01T00:00:00Z', verified_at: '2026-10-02T00:00:00Z' };
    expect(isVerifiedListing(ok)).toBe(true);
    expect(isVerifiedListing({ ...ok, listed_in_directory: false })).toBe(false);
    expect(isVerifiedListing({ ...ok, directory_consent_at: null })).toBe(false);
    expect(isVerifiedListing({ ...ok, verified_at: null })).toBe(false);
    expect(isVerifiedListing({})).toBe(false);
  });
});

describe('búsqueda en vivo', () => {
  it('ignora tildes y mayúsculas', () => {
    expect(normalizeSearch('  CAFETERÍA ')).toBe('cafeteria');
    expect(matchesSearch(base, 'cafeteria')).toBe(true);
    expect(matchesSearch(base, 'CAFÉ')).toBe(true);
  });

  it('busca en nombre, descripción, tipo y etiquetas', () => {
    expect(matchesSearch(base, 'catalogo')).toBe(true);
    expect(matchesSearch(base, 'pwa')).toBe(true);
    expect(matchesSearch(base, 'whatsapp carta')).toBe(true);
  });

  it('exige todas las palabras y acepta cadena vacía', () => {
    expect(matchesSearch(base, '')).toBe(true);
    expect(matchesSearch(base, 'pwa tienda')).toBe(false);
    expect(matchesSearch(base, 'zapatos')).toBe(false);
  });
});
