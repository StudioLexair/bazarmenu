import { describe, expect, it } from 'vitest';
import { CYCLES, PLAN_PRICING, cuotaYearTotal, pricingProblems } from './pricing';
import { BAZAR_PRICING } from './solutions';
import { FALLBACK_PLANS, planLink, planMessage } from './repo';

describe('precios aprobados', () => {
  it('pago único de referencia de los cuatro alcances', () => {
    expect(FALLBACK_PLANS.map((p) => p.price_cup)).toEqual([36000, 45000, 54000, 68500]);
  });

  it('pago inicial (~3x menor para Tienda Única + Bazar) y cuotas por ciclo', () => {
    expect(PLAN_PRICING.basica).toEqual({ unico: 36000, inicial: 12000, cuota: { mensual: 1250, trimestral: 3500, semestral: 6750, anual: 13000 } });
    expect(PLAN_PRICING.avanzada.inicial).toBe(15000);
    expect(PLAN_PRICING.bots.inicial).toBe(18000);
    expect(PLAN_PRICING.bots.cuota.anual).toBe(20000);
    expect(PLAN_PRICING.sistema.inicial).toBe(22800);
  });

  it('tarifas del Bazar (7 días gratis → 2.500 CUP/mes con ahorro por ciclos)', () => {
    expect(BAZAR_PRICING.trialDays).toBe(7);
    expect(BAZAR_PRICING.monthlyCup).toBe(2500);
    expect(BAZAR_PRICING.cycles.map((c) => c.totalCup)).toEqual([2500, 6750, 12500, 22500]);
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

  it('el mensaje de WhatsApp refleja la modalidad elegida sin promos vencidas', () => {
    const basica = FALLBACK_PLANS[0];
    expect(planMessage(basica)).toBe(
      'Hola Yolexis, me interesa el PLAN 1 - Web Básica de 36.000 CUP (pago único) para mi negocio',
    );
    expect(planMessage(basica, { mode: 'cuotas', cycle: 'trimestral' })).toBe(
      'Hola Yolexis, me interesa el PLAN 1 - Web Básica con pago inicial de 12.000 CUP y cuota cada 3 meses de 3.500 CUP (renovación de hosting y dominio) para mi negocio',
    );
    expect(planLink(basica, { mode: 'cuotas', cycle: 'anual' })).toContain('wa.me');
  });
});
