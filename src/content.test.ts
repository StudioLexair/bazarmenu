import { describe, expect, it } from 'vitest';
import { BRAND, CANCELLATION, COMMUNITY_LINKS, COMPARISON_MANAGEMENT, COMPARISON_PUBLIC, EXTRA_COSTS, FAQ_ITEMS, PLANS, PORTFOLIO, PROCESS_STEPS, SERVICES, whatsappLink } from './content';

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const percent = (text: string) => Number(text.replace(/[^\d]/g, ''));

describe('contenido comercial (documentos oficiales)', () => {
  it('los planes no muestran cifras: el precio se indica como según alcance', () => {
    for (const plan of PLANS) {
      expect(plan.priceLabel).toBe('Precio según alcance');
    }
  });

  it('los porcentajes de pago de cada plan suman el 100 %', () => {
    for (const plan of PLANS) {
      expect(sum(plan.payments.map((p) => percent(p.share)))).toBe(100);
    }
  });

  it('el reparto de pagos es 40, 40 y 20 por ciento', () => {
    for (const plan of PLANS) {
      expect(plan.payments.map((p) => p.share)).toEqual(['40 %', '40 %', '20 %']);
    }
  });

  it('no quedan importes fijos en CUP en el contenido comercial', () => {
    const text = JSON.stringify({ PLANS, EXTRA_COSTS, FAQ_ITEMS, COMPARISON_PUBLIC, COMPARISON_MANAGEMENT });
    expect(text).not.toMatch(/CUP/);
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

  it('los costos adicionales se cotizan según lo solicitado, sin cifras fijas en CUP', () => {
    const text = EXTRA_COSTS.map((c) => c.item + ' ' + c.cost).join(' ');
    expect(text).toMatch(/Se cotiza/);
    expect(text).not.toMatch(/CUP/);
  });

  it('CarimarShow enlaza a la URL verificada y no se atribuye a Studio Lexair', () => {
    const cs = PORTFOLIO.find((p) => p.id === 'carimarshow');
    expect(cs?.url).toBe('https://carimarshow.vercel.app/');
    expect(cs?.note).toMatch(/no está confirmada|no están confirmadas/);
  });

  it('Stock Desk 2 es el proyecto destacado y enlaza a su web oficial', () => {
    expect(PORTFOLIO[0]?.id).toBe('stockdesk');
    const sd = PORTFOLIO.find((p) => p.id === 'stockdesk');
    expect(sd?.url).toBe('https://stockdesk-lexair.vercel.app/');
    expect(sd?.status).toMatch(/destacado/i);
    expect(sd?.image).toBe('/portfolio/stockdesk-desktop.webp');
  });

  it('enlaza el canal y la comunidad de WhatsApp con las URL exactas', () => {
    expect(COMMUNITY_LINKS.channel).toBe('https://whatsapp.com/channel/0029Vb9PaTD4SpkOE8b7pB22');
    expect(COMMUNITY_LINKS.community).toBe('https://chat.whatsapp.com/HhGol4z61wsERYx472Y3mz');
  });

  it('LexiAI enlaza a su página oficial y aparece en el portafolio', () => {
    const lx = PORTFOLIO.find((p) => p.id === 'lexiai');
    expect(lx?.url).toBe('https://lexiai-web-studio.vercel.app/');
    expect(lx?.title).toBe('LexiAI');
  });

  it('el enlace de WhatsApp usa el número documentado y codifica el mensaje', () => {
    expect(BRAND.whatsappDisplay).toBe('+53 52678747');
    const url = whatsappLink('Hola, ¿cuánto cuesta? 100%');
    expect(url.startsWith('https://wa.me/5352678747?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1])).toBe('Hola, ¿cuánto cuesta? 100%');
  });

  it('la cancelación no tiene devolución en ninguna fase del proyecto', () => {
    const cliente = CANCELLATION.find((c) => c.who.startsWith('El cliente'));
    expect(cliente?.result).toMatch(/No hay devolución/);
    expect(JSON.stringify(CANCELLATION)).not.toMatch(/70 %/);
  });

  it('ForgeAPK aparece en el portafolio con su página oficial y su captura', () => {
    const fa = PORTFOLIO.find((p) => p.id === 'forgeapk');
    expect(fa?.url).toBe('https://forgeapk.vercel.app/');
    expect(fa?.image).toBe('/portfolio/forgeapk-desktop.webp');
  });

  it('Cataloga aparece en el portafolio con su página oficial y su captura, sin cifras ni precios copiados', () => {
    const c = PORTFOLIO.find((p) => p.id === 'cataloga');
    expect(c?.url).toBe('https://getcataloga.vercel.app/');
    expect(c?.image).toBe('/portfolio/cataloga-desktop.webp');
    expect(JSON.stringify(c)).not.toMatch(/CUP|reseñas|\+38%/);
  });

  it("Meñi's Cake aparece en el portafolio sin precios copiados", () => {
    const m = PORTFOLIO.find((p) => p.id === 'menis-cake');
    expect(m?.url).toBe('https://menis-cake.vercel.app/');
    expect(m?.gallery.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(m)).not.toMatch(/CUP|\$\d/);
  });
});
