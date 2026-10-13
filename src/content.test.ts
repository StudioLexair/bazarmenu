import { describe, expect, it } from 'vitest';
import { BRAND, COMPARISON_PUBLIC, COMPARISON_MANAGEMENT, EXTRA_COSTS, FAQ_ITEMS, PLANS, PORTFOLIO, PROCESS_STEPS, SERVICES, whatsappLink } from './content';

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const amount = (text: string) => Number(text.replace(/[^\d]/g, ''));

describe('contenido comercial (documentos oficiales)', () => {
  it('mantiene los precios de los documentos 01 y 02', () => {
    expect(PLANS.find((p) => p.id === 'basico')?.price).toBe('7.500 CUP');
    expect(PLANS.find((p) => p.id === 'premium')?.price).toBe('12.000 CUP');
  });

  it('los pagos de cada plan suman exactamente el precio', () => {
    for (const plan of PLANS) {
      expect(sum(plan.payments.map((p) => amount(p.amount)))).toBe(plan.priceValue);
    }
  });

  it('el porcentaje de cada pago es 40, 40 y 20', () => {
    for (const plan of PLANS) {
      expect(plan.payments.map((p) => p.share)).toEqual(['40 %', '40 %', '20 %']);
    }
  });

  it('el Básico tiene 6 secciones y 60 fichas; el Premium, 10 secciones y 300 fichas', () => {
    const basico = PLANS.find((p) => p.id === 'basico')!;
    const premium = PLANS.find((p) => p.id === 'premium')!;
    expect(basico.included.join(' ')).toMatch(/hasta 6 secciones/);
    expect(basico.included.join(' ')).toMatch(/hasta 60 fichas/);
    expect(premium.included.join(' ')).toMatch(/hasta 10 secciones/);
    expect(premium.included.join(' ')).toMatch(/hasta 300 fichas/);
  });

  it('el panel del Premium tiene 8 módulos y el Básico no incluye panel', () => {
    const premium = PLANS.find((p) => p.id === 'premium')!;
    const basico = PLANS.find((p) => p.id === 'basico')!;
    expect(premium.included.join(' ')).toMatch(/8 módulos/);
    expect(basico.notIncluded.join(' ')).toMatch(/Panel de administración/);
  });

  it('la tabla de comparación de gestión es coherente con el plan Básico', () => {
    const panel = COMPARISON_MANAGEMENT.find((r) => r.feature === 'Panel de administración');
    expect(panel).toEqual({ feature: 'Panel de administración', basico: 'No incluido', premium: 'Sí, 8 módulos' });
    expect(COMPARISON_PUBLIC.length).toBeGreaterThan(0);
  });

  it('hay 8 servicios y 4 fases documentadas', () => {
    expect(SERVICES).toHaveLength(8);
    expect(PROCESS_STEPS).toHaveLength(4);
    expect(PROCESS_STEPS[0].title).toBe('Análisis y definición');
  });

  it('las FAQ no mencionan publicación en tiendas como posibilidad', () => {
    const faq = FAQ_ITEMS.find((f) => f.q.includes('Play Store'));
    expect(faq?.a).toMatch(/^No\./);
  });

  it('los costos adicionales incluyen la ampliación y el mantenimiento documentados', () => {
    const text = EXTRA_COSTS.map((c) => c.item + ' ' + c.cost).join(' ');
    expect(text).toMatch(/1\.000 CUP al mes/);
    expect(text).toMatch(/800 CUP/);
  });

  it('CarimarShow enlaza a la URL verificada y no se atribuye a Studio Lexair', () => {
    const cs = PORTFOLIO.find((p) => p.id === 'carimarshow');
    expect(cs?.url).toBe('https://carimarshow.vercel.app/');
    expect(cs?.note).toMatch(/no está confirmada|no están confirmadas/);
  });

  it('el enlace de WhatsApp usa el número documentado y codifica el mensaje', () => {
    expect(BRAND.whatsappDisplay).toBe('+53 52678747');
    const url = whatsappLink('Hola, ¿cuánto cuesta? 100%');
    expect(url.startsWith('https://wa.me/5352678747?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1])).toBe('Hola, ¿cuánto cuesta? 100%');
  });
});
