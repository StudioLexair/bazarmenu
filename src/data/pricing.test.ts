import { describe, expect, it } from 'vitest';
import { CYCLES, PLAN_PRICING, cuotaYearTotal, pricingProblems } from './pricing';
import { FALLBACK_PLANS, planLink, planMessage } from './repo';

describe('precios aprobados', () => {
  it('pago único de los cuatro planes', () => {
    expect(FALLBACK_PLANS.map((p) => p.price_cup)).toEqual([36000, 44000, 56000, 68000]);
  });

  it('pago inicial y cuotas por ciclo', () => {
    expect(PLAN_PRICING.basica).toEqual({ unico: 36000, inicial: 12000, cuota: { mensual: 1250, trimestral: 3500, semestral: 6750, anual: 13000 } });
    expect(PLAN_PRICING.avanzada.inicial).toBe(16000);
    expect(PLAN_PRICING.bots.cuota.anual).toBe(20000);
    expect(PLAN_PRICING.sistema.inicial).toBe(32000);
  });

  it('todas las reglas de coherencia se cumplen', () => {
    expect(pricingProblems()).toEqual([]);
  });

  it('el total anual de cada cuota queda por debajo de 12 mensualidades', () => {
    for (const code of Object.keys(PLAN_PRICING)) {
      const mensual12 = (cuotaYearTotal(code, 'mensual') ?? 0);
      for (const c of CYCLES) {
        expect(cuotaYearTotal(code, c.id)).toBeLessThanOrEqual(mensual12);
      }
    }
  });

  it('el mensaje de WhatsApp refleja la modalidad elegida', () => {
    const basica = FALLBACK_PLANS[0];
    expect(planMessage(basica)).toBe('Hola Yolexis, me interesa el PLAN 1 - Web Básica de 36.000 CUP (pago único) para mi negocio');
    expect(planMessage(basica, { mode: 'cuotas', cycle: 'trimestral' })).toBe(
      'Hola Yolexis, me interesa el PLAN 1 - Web Básica con pago inicial de 12.000 CUP y cuota cada 3 meses de 3.500 CUP (renovación de hosting y dominio) para mi negocio',
    );
    expect(planLink(basica, { mode: 'cuotas', cycle: 'anual' })).toContain('wa.me');
  });
});
