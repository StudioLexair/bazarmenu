import { describe, expect, it } from 'vitest';
import { FALLBACK_PLANS, effectivePlanPriceCup, formatCup, planLink, planMessage } from './data/repo';
import { LANDING_RUBROS, GENERIC_LINK } from './landing';

describe('planes de respaldo', () => {
  it('tiene cuatro alcances de referencia claros en CUP sin promo falsa', () => {
    expect(FALLBACK_PLANS.map((p) => formatCup(p.price_cup))).toEqual(['36.000 CUP', '45.000 CUP', '54.000 CUP', '68.500 CUP']);
    expect(FALLBACK_PLANS.map((p) => formatCup(effectivePlanPriceCup(p).finalCup))).toEqual([
      '36.000 CUP', '45.000 CUP', '54.000 CUP', '68.500 CUP',
    ]);
    expect(FALLBACK_PLANS.filter((p) => p.badge).map((p) => p.position)).toEqual([2]);
  });

  it('cada alcance tiene como máximo tres puntos cortos', () => {
    for (const plan of FALLBACK_PLANS) expect(plan.points.length).toBeLessThanOrEqual(3);
  });

  it('el mensaje incluye número, nombre y precio exacto', () => {
    expect(planMessage(FALLBACK_PLANS[1])).toBe(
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
