import { describe, expect, it } from 'vitest';
import { FALLBACK_PLANS, effectivePlanPriceCup, formatCup, planLink, planMessage } from './data/repo';
import { LANDING_RUBROS, GENERIC_LINK } from './landing';

const IN_PROMO_MS = new Date('2026-12-01T12:00:00Z').getTime();
const AFTER_JAN1_MS = new Date('2027-01-02T05:00:00Z').getTime();

describe('planes de respaldo', () => {
  it('tiene cuatro planes con precios oficiales y 20 % DTO activo hasta el 1 de enero', () => {
    expect(FALLBACK_PLANS.map((p) => formatCup(p.price_cup))).toEqual(['36.000 CUP', '45.000 CUP', '54.000 CUP', '68.500 CUP']);
    expect(FALLBACK_PLANS.map((p) => formatCup(effectivePlanPriceCup(p, IN_PROMO_MS).finalCup))).toEqual([
      '28.800 CUP', '36.000 CUP', '43.200 CUP', '54.800 CUP',
    ]);
    expect(FALLBACK_PLANS.map((p) => formatCup(effectivePlanPriceCup(p, AFTER_JAN1_MS).finalCup))).toEqual([
      '36.000 CUP', '45.000 CUP', '54.000 CUP', '68.500 CUP',
    ]);
    expect(FALLBACK_PLANS.filter((p) => p.badge).map((p) => p.position)).toEqual([2]);
  });

  it('cada plan tiene como máximo tres puntos cortos', () => {
    for (const plan of FALLBACK_PLANS) expect(plan.points.length).toBeLessThanOrEqual(3);
  });

  it('el mensaje de cada plan incluye número, nombre, precio con descuento vigente y revierte tras el 1 de enero', () => {
    expect(planMessage(FALLBACK_PLANS[1], undefined, IN_PROMO_MS)).toBe(
      'Hola Yolexis, me interesa el PLAN 2 - Web Avanzada de 36.000 CUP (20% DTO hasta el 1 de enero, antes 45.000 CUP · pago único) para mi negocio',
    );
    expect(planMessage(FALLBACK_PLANS[1], undefined, AFTER_JAN1_MS)).toBe(
      'Hola Yolexis, me interesa el PLAN 2 - Web Avanzada de 45.000 CUP (pago único) para mi negocio',
    );
  });

  it('cada botón abre WhatsApp con su mensaje', () => {
    for (const plan of FALLBACK_PLANS) {
      const url = new URL(planLink(plan));
      expect(url.origin + url.pathname).toBe('https://wa.me/5352678747');
      expect(url.searchParams.get('text')).toBe(planMessage(plan));
    }
  });
});

describe('textos de la portada', () => {
  it('el enlace general abre WhatsApp', () => {
    expect(GENERIC_LINK.startsWith('https://wa.me/5352678747')).toBe(true);
  });
  it('los rubros no usan emojis ni símbolos decorativos', () => {
    const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/u;
    for (const r of LANDING_RUBROS) expect(emoji.test(r.title)).toBe(false);
  });
});
