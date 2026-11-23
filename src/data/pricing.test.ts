import { describe, expect, it } from 'vitest';
import { CYCLES, PLAN_PRICING, cuotaYearTotal, pricingProblems } from './pricing';
import { FALLBACK_PLANS, planLink, planMessage } from './repo';

describe('precios aprobados', () => {
  it('pago único de los cuatro planes', () => {
    expect(FALLBACK_PLANS.map((p) => p.price_cup)).toEqual([36000, 45000, 54000, 68500]);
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

  it('el mensaje de WhatsApp refleja la modalidad elegida y el 20 % DTO hasta el 1 de enero', () => {
    const basica = FALLBACK_PLANS[0];
    const inPromo = new Date('2026-12-01T12:00:00Z').getTime();
    const expired = new Date('2027-01-02T05:00:00Z').getTime();
    expect(planMessage(basica, undefined, inPromo)).toBe(
      'Hola Yolexis, me interesa el PLAN 1 - Web Básica de 28.800 CUP (20% DTO hasta el 1 de enero, antes 36.000 CUP · pago único) para mi negocio',
    );
    expect(planMessage(basica, { mode: 'cuotas', cycle: 'trimestral' }, inPromo)).toBe(
      'Hola Yolexis, me interesa el PLAN 1 - Web Básica con pago inicial de 9.600 CUP (20% DTO hasta el 1 de enero, antes 12.000 CUP) y cuota cada 3 meses de 3.500 CUP (renovación de hosting y dominio) para mi negocio',
    );
    expect(planMessage(basica, undefined, expired)).toBe(
      'Hola Yolexis, me interesa el PLAN 1 - Web Básica de 36.000 CUP (pago único) para mi negocio',
    );
    expect(planMessage(basica, { mode: 'cuotas', cycle: 'trimestral' }, expired)).toBe(
      'Hola Yolexis, me interesa el PLAN 1 - Web Básica con pago inicial de 12.000 CUP y cuota cada 3 meses de 3.500 CUP (renovación de hosting y dominio) para mi negocio',
    );
    expect(planLink(basica, { mode: 'cuotas', cycle: 'anual' })).toContain('wa.me');
  });
});
