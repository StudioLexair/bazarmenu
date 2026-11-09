import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/supabase', () => ({ getSupabase: () => null, SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: '' }));

import {
  FALLBACK_PROJECTS,
  PROJECT_CATEGORIES,
  configuratorLink,
  formatCup,
  loadProjects,
  projectLink,
  saveLead,
  validateLead,
} from './repo';

describe('proyectos de respaldo', () => {
  it('conserva los seis proyectos actuales con slugs únicos', () => {
    expect(FALLBACK_PROJECTS.length).toBe(6);
    expect(new Set(FALLBACK_PROJECTS.map((p) => p.slug)).size).toBe(6);
    expect(FALLBACK_PROJECTS.map((p) => p.title)).toEqual(expect.arrayContaining(['Stock Desk', 'CarimarShow', 'LexiAI', 'ForgeAPK', 'Cataloga', "Meñi's Cake"]));
  });

  it('usa solo categorías válidas y enlaces https', () => {
    for (const p of FALLBACK_PROJECTS) {
      expect(PROJECT_CATEGORIES).toContain(p.category);
      expect(p.project_url.startsWith('https://')).toBe(true);
    }
  });

  it('marca como no embebibles los sitios que bloquean los iframes', () => {
    const blocked = FALLBACK_PROJECTS.filter((p) => !p.embeddable).map((p) => p.slug).sort();
    expect(blocked).toEqual(['forgeapk', 'stock-desk']);
  });

  it('sin base de datos devuelve el respaldo', async () => {
    const r = await loadProjects();
    expect(r.source).toBe('respaldo');
    expect(r.data).toEqual(FALLBACK_PROJECTS);
  });
});

describe('formato y enlaces', () => {
  it('formatea los precios en CUP con punto de miles', () => {
    expect(formatCup(56000)).toBe('56.000 CUP');
    expect(formatCup(1000)).toBe('1.000 CUP');
    expect(formatCup(999)).toBe('999 CUP');
  });

  it('el enlace de proyecto abre WhatsApp con el nombre del proyecto', () => {
    const url = new URL(projectLink({ title: 'Cataloga' }));
    expect(url.origin + url.pathname).toBe('https://wa.me/5352678747');
    expect(url.searchParams.get('text')).toContain('Cataloga');
  });

  it('la solicitud del configurador incluye módulos, número e idea', () => {
    const url = new URL(configuratorLink(['PWA Instalable', 'Inventario y Ventas'], '+53 5555555', 'Una tienda'));
    const text = url.searchParams.get('text') ?? '';
    expect(text).toContain('PWA Instalable, Inventario y Ventas');
    expect(text).toContain('+53 5555555');
    expect(text).toContain('Una tienda');
  });
});

describe('validación de prospectos', () => {
  it('acepta un prospecto válido', () => {
    expect(validateLead({ source: 'plan', phone: '+53 52678747', email: 'a@b.co' })).toBeNull();
  });
  it('rechaza un número sin formato', () => {
    expect(validateLead({ source: 'configurador', phone: 'hola' })).toBe('Revisa el número de WhatsApp.');
  });
  it('rechaza un correo incorrecto', () => {
    expect(validateLead({ source: 'plan', email: 'no-es-correo' })).toBe('Revisa el correo electrónico.');
  });
  it('sin base de datos no guarda y devuelve false', async () => {
    expect(await saveLead({ source: 'plan', plan_code: 'basica' })).toBe(false);
  });
});
