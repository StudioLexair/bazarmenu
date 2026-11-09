import { describe, expect, it } from 'vitest';
import { LANDING_PLANS, planLink, planMessage } from './landing';

describe('landing: planes y WhatsApp', () => {
  it('tiene cuatro planes con los precios del brief', () => {
    expect(LANDING_PLANS.map((p) => p.price)).toEqual(['26.000 CUP', '34.000 CUP', '46.000 CUP', '56.000 CUP']);
    expect(LANDING_PLANS.filter((p) => p.featured).map((p) => p.number)).toEqual([2]);
  });

  it('el mensaje de cada plan incluye número, nombre y precio', () => {
    expect(planMessage(LANDING_PLANS[1])).toBe('Hola Yolexis, me interesa el PLAN 2 - Web Avanzada de 34.000 CUP para mi negocio');
  });

  it('cada botón abre WhatsApp con su mensaje', () => {
    for (const plan of LANDING_PLANS) {
      const url = new URL(planLink(plan));
      expect(url.origin + url.pathname).toBe('https://wa.me/5352678747');
      expect(url.searchParams.get('text')).toBe(planMessage(plan));
    }
  });
});
