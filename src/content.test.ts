import { describe, expect, it } from 'vitest';
import {
  CANCELLATION, FAQ_ITEMS, OWNERSHIP, PAYMENT_SPLIT, PROCESS_STEPS, STAR_SERVICES, WARRANTY, BRAND, whatsappLink,
} from './content';
import { FALLBACK_PLANS, FALLBACK_PROJECTS, PLAN_FEATURES, formatCup } from './data/repo';
import { LANDING_RECURRING } from './landing';

const ALL_COPY = JSON.stringify({
  content: { STAR_SERVICES, PROCESS_STEPS, FAQ_ITEMS, OWNERSHIP, WARRANTY, CANCELLATION },
  plans: FALLBACK_PLANS,
  features: PLAN_FEATURES,
  projects: FALLBACK_PROJECTS,
  recurring: LANDING_RECURRING,
});

describe('planes oficiales', () => {
  it('hay cuatro planes con los precios oficiales en CUP', () => {
    expect(FALLBACK_PLANS.map((p) => p.price_cup)).toEqual([36000, 45000, 54000, 68500]);
    expect(FALLBACK_PLANS.map((p) => formatCup(p.price_cup))).toEqual(['36.000 CUP', '45.000 CUP', '54.000 CUP', '68.500 CUP']);
  });

  it('el plan Web Avanzada es el único destacado como Más elegida', () => {
    expect(FALLBACK_PLANS.filter((p) => p.badge === 'Más elegida').map((p) => p.code)).toEqual(['avanzada']);
  });

  it('cada plan tiene como máximo tres puntos cortos', () => {
    for (const p of FALLBACK_PLANS) expect(p.points.length).toBeLessThanOrEqual(3);
  });

  it('la comparativa tiene una fila por función y un estado para cada plan', () => {
    expect(PLAN_FEATURES.length).toBeGreaterThanOrEqual(6);
    for (const row of PLAN_FEATURES) {
      expect(Object.keys(row.states).sort()).toEqual(['avanzada', 'basica', 'bots', 'sistema']);
    }
  });

  it('el panel y la base de datos solo vienen completos en el plan de sistema', () => {
    const panel = PLAN_FEATURES.find((r) => r.label.startsWith('Panel privado'))!;
    const db = PLAN_FEATURES.find((r) => r.label.startsWith('Base de datos'))!;
    for (const row of [panel, db]) {
      expect(row.states.sistema).toBe('si');
      expect(row.states.basica).toBe('no');
    }
  });
});

describe('servicios y proceso', () => {
  it('hay cuatro servicios estrella con textos cortos', () => {
    expect(STAR_SERVICES.length).toBe(4);
    expect(new Set(STAR_SERVICES.map((s) => s.id)).size).toBe(4);
    for (const s of STAR_SERVICES) expect(s.bullets.length).toBeLessThanOrEqual(3);
  });

  it('el proceso tiene cuatro fases y los pagos suman 100 %', () => {
    expect(PROCESS_STEPS.length).toBe(4);
    expect(PAYMENT_SPLIT.reduce((s, p) => s + p.share, 0)).toBe(100);
  });
});

describe('preguntas frecuentes', () => {
  it('explica precios, escalado, exclusividad, conexiones lentas y propiedad', () => {
    const text = FAQ_ITEMS.map((i) => `${i.q} ${i.a}`).join(' ');
    expect(text).toMatch(/plantilla/);
    expect(text).toMatch(/conexi[oó]n(es)? lenta/);
    expect(text).toMatch(/Al pago final/);
    expect(FAQ_ITEMS.some((i) => /subir de nivel/.test(i.q))).toBe(true);
  });

  it('la cancelación no tiene devolución en ninguna fase del cliente', () => {
    expect(CANCELLATION[0].result).toMatch(/No hay devolución/);
  });
});

describe('textos de la web', () => {
  it('no quedan referencias a los planes antiguos ni a precios por alcance', () => {
    expect(ALL_COPY).not.toMatch(/Básico|Premium|Precio según alcance|dos planes|Dos planes/);
  });

  it('no hay emojis ni símbolos pictográficos en el contenido', () => {
    expect(ALL_COPY).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('las cuotas y ciclos cubren Bazar y Tienda Única sin ser obligatorias en Pago Único', () => {
    expect(LANDING_RECURRING).toMatch(/2\.500 CUP/);
    expect(LANDING_RECURRING).toMatch(/Pago Único/);
  });

  it('el WhatsApp de contacto es el documentado y codifica el mensaje', () => {
    expect(BRAND.whatsappDisplay).toBe('+53 52678747');
    expect(whatsappLink('Hola, ¿cuánto cuesta? 100%')).toBe('https://wa.me/5352678747?text=Hola%2C%20%C2%BFcu%C3%A1nto%20cuesta%3F%20100%25');
  });

  it('la garantía y la propiedad (tienda tuya, sin entrega de código fuente) son explícitas', () => {
    expect(WARRANTY.covers).toMatch(/sin costo/);
    expect(OWNERSHIP[0].text).toMatch(/sin entrega de código fuente/);
    expect(OWNERSHIP[1].text).toMatch(/Studio Lexair/);
  });
});
