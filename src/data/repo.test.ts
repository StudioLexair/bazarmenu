import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/supabase', () => ({ getSupabase: () => null, SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: '' }));

import {
  FALLBACK_PLANS,
  FALLBACK_PROJECTS,
  PROJECT_CATEGORIES,
  configuratorLink,
  formatCup,
  isPlanList,
  isProjectList,
  loadPlans,
  loadProjects,
  planLink,
  planMessage,
  projectLink,
} from './repo';

describe('proyectos de respaldo', () => {
  it('conserva los diez proyectos actuales con slugs únicos', () => {
    expect(FALLBACK_PROJECTS.length).toBe(10);
    expect(new Set(FALLBACK_PROJECTS.map((p) => p.slug)).size).toBe(10);
    expect(FALLBACK_PROJECTS.map((p) => p.title)).toEqual(expect.arrayContaining(['AVS · Segundo Espacio en Android', 'StockDesk', 'CarimarShow', 'LexiAI', 'ForgeAPK', 'Cataloga', "Meñi's Cake", 'PequeModas-Juguetería', 'Lexair Download', 'Yole Shop · Tienda Online para Cuba']));
  });

  it('usa solo categorías válidas y enlaces https', () => {
    for (const p of FALLBACK_PROJECTS) {
      expect(PROJECT_CATEGORIES).toContain(p.category);
      expect(p.project_url.startsWith('https://')).toBe(true);
    }
  });

  it('marca como no embebibles los sitios que bloquean los iframes', () => {
    const blocked = FALLBACK_PROJECTS.filter((p) => !p.embeddable).map((p) => p.slug).sort();
    expect(blocked).toEqual(['forgeapk']);
    const sd = FALLBACK_PROJECTS.find((p) => p.slug === 'stockdesk')!;
    expect(sd.embeddable).toBe(true);
    expect(sd.project_url).toBe('https://studiolexair.ddns.net/stockdesk');
  });

  it('sin base de datos devuelve el respaldo', async () => {
    const projects = await loadProjects();
    expect(projects.source).toBe('respaldo');
    expect(projects.data).toEqual(FALLBACK_PROJECTS);
    const plans = await loadPlans();
    expect(plans.source).toBe('respaldo');
    expect(plans.data).toEqual(FALLBACK_PLANS);
  });

  it('valida las listas que llegan de la caché o de la red', () => {
    expect(isProjectList(FALLBACK_PROJECTS)).toBe(true);
    expect(isProjectList([])).toBe(false);
    expect(isProjectList([{ nombre: 'x' }])).toBe(false);
    expect(isPlanList(FALLBACK_PLANS)).toBe(true);
    expect(isPlanList(FALLBACK_PLANS.slice(0, 3))).toBe(false);
  });
});

describe('formato y enlaces', () => {
  it('formatea los precios en CUP con punto de miles', () => {
    expect(formatCup(56000)).toBe('56.000 CUP');
    expect(formatCup(1000)).toBe('1.000 CUP');
    expect(formatCup(999)).toBe('999 CUP');
  });

  it('el mensaje de plan usa número, nombre y precio con o sin descuento vigente', () => {
    const avanzada = FALLBACK_PLANS.find((p) => p.code === 'avanzada')!;
    const inPromo = new Date('2026-12-01T12:00:00Z').getTime();
    const expired = new Date('2027-01-02T05:00:00Z').getTime();
    expect(planMessage(avanzada, undefined, inPromo)).toBe(
      'Hola Yolexis, me interesa el PLAN 2 - Web Avanzada de 36.000 CUP (20% DTO hasta el 1 de enero, antes 45.000 CUP · pago único) para mi negocio',
    );
    expect(planMessage(avanzada, undefined, expired)).toBe(
      'Hola Yolexis, me interesa el PLAN 2 - Web Avanzada de 45.000 CUP (pago único) para mi negocio',
    );
    const url = new URL(planLink(avanzada));
    expect(url.searchParams.get('text')).toBe(planMessage(avanzada));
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
