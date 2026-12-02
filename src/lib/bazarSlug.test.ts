import { describe, expect, it } from 'vitest';
import vectors from '../../tests/fixtures/slug-vectors.json';
import edgeSource from '../../supabase/functions/bazar-merchant/index.ts?raw';
import migration003 from '../../infra/bazar/migrations/20261203_003_registration_provisioning.sql?raw';
import { bazarSlugBase } from '../../supabase/functions/bazar-merchant/slug';
import { slugifyBazar } from './bazar';

const RESERVED = ['registro', 'acceder', 'login', 'panel', 'admin', 'tienda', 'bienvenida', 'ayuda', 'planes'];

describe('one slug algorithm for SPA, Edge Function and SQL (L-01)', () => {
  it.each(vectors as [string, string][])('%j -> %j', (input, expected) => {
    expect(bazarSlugBase(input)).toBe(expected);
    if (!RESERVED.includes(expected)) expect(slugifyBazar(input)).toBe(expected);
  });

  it('does not depend on the runtime locale (Turkish dotted/dotless i)', () => {
    expect(bazarSlugBase('ISTANBUL Iğdır')).toBe('istanbul-igd-r'); // dotless ı has no ASCII decomposition
    expect(bazarSlugBase('İ')).toBe('i');
  });

  it('the Edge Function and the SQL migration use the shared implementation', () => {
    expect(edgeSource).toContain("import { bazarSlugBase } from './slug.ts';");
    expect(edgeSource).toContain('const slugify = bazarSlugBase;');
    expect(edgeSource).not.toMatch(/\.toLowerCase\(\)\s*\.normalize\('NFD'\)/);
    expect(migration003).toContain('normalize(coalesce(p, \'\'), NFKD)');
    expect(migration003).not.toContain("translate(lower(");
  });

  it('reserved words keep their suffix in the SPA', () => {
    expect(slugifyBazar('Panel')).toBe('panel-tienda');
  });
});
