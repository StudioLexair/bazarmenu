import { describe, expect, it } from 'vitest';
import { BRAND, COMPARISON_ROWS, PLANS, PORTFOLIO, SERVICES, whatsappLink } from './content';

describe('contenido comercial', () => {
  it('mantiene los precios de la guía visual', () => {
    expect(PLANS.find((p) => p.id === 'basico')?.price).toBe('7.500 CUP');
    expect(PLANS.find((p) => p.id === 'premium')?.price).toBe('12.000 CUP');
  });

  it('el plan Premium incluye todo lo del Básico', () => {
    const basico = PLANS.find((p) => p.id === 'basico')!;
    const premium = PLANS.find((p) => p.id === 'premium')!;
    expect(premium.features[0]).toBe('Todo lo del Plan Básico');
    expect(basico.features.length).toBeGreaterThan(0);
  });

  it('la tabla comparativa tiene filas con valores booleanos', () => {
    expect(COMPARISON_ROWS.length).toBeGreaterThan(0);
    for (const row of COMPARISON_ROWS) {
      expect(typeof row.basico).toBe('boolean');
      expect(typeof row.premium).toBe('boolean');
    }
  });

  it('tiene nueve servicios documentados con descripción y beneficios', () => {
    expect(SERVICES).toHaveLength(9);
    for (const s of SERVICES) {
      expect(s.description.length).toBeGreaterThan(5);
      expect(s.benefits.length).toBeGreaterThan(0);
    }
  });

  it('CarimarShow enlaza a la URL verificada y no se atribuye a Studio Lexair', () => {
    const cs = PORTFOLIO.find((p) => p.id === 'carimarshow');
    expect(cs?.url).toBe('https://carimarshow.vercel.app/');
    expect(cs?.note).toMatch(/no están confirmadas/);
  });

  it('el enlace de WhatsApp codifica el mensaje correctamente', () => {
    const url = whatsappLink('Hola, ¿cuánto cuesta? 100%');
    expect(url.startsWith(`https://wa.me/${BRAND.whatsappNumber}?text=`)).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1])).toBe('Hola, ¿cuánto cuesta? 100%');
  });
});
