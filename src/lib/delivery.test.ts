import { describe, expect, it } from 'vitest';
import { FALLBACK_ZONES, PICKUP_ID, buildOrderText, deliveryFee, whatsappOrderUrl, zoneLabel } from './delivery';

const playa = FALLBACK_ZONES.find((z) => z.municipality === 'Playa')!;

describe('mensajería por municipio', () => {
  it('cada zona tiene un id estable y sin acentos', () => {
    expect(playa.id).toBe('playa|todo-el-municipio');
    expect(FALLBACK_ZONES.find((z) => z.municipality === 'Plaza de la Revolución')!.id).toBe('plaza-de-la-revolucion|todo-el-municipio');
    expect(new Set(FALLBACK_ZONES.map((z) => z.id)).size).toBe(FALLBACK_ZONES.length);
  });

  it('el costo sale de la zona elegida; recoger en el local cuesta 0', () => {
    expect(deliveryFee(FALLBACK_ZONES, playa.id)).toBe(500);
    expect(deliveryFee(FALLBACK_ZONES, PICKUP_ID)).toBe(0);
    expect(deliveryFee(FALLBACK_ZONES, 'zona-inventada')).toBe(0);
  });

  it('la etiqueta muestra municipio y tarifa', () => {
    expect(zoneLabel(playa)).toBe('Playa (500 CUP)');
    expect(zoneLabel(FALLBACK_ZONES[FALLBACK_ZONES.length - 1])).toBe('Otra provincia, Envío a provincia (1.500 CUP)');
  });
});

describe('texto final del pedido', () => {
  const base = {
    lines: [{ name: 'Pizza', qty: 2, lineCup: 700 }],
    subtotalCup: 700,
    delivery: { label: 'Playa', feeCup: 500 },
    reference: 'Frente al parque',
  };

  it('incluye productos, zona de entrega, referencia y total con envío', () => {
    const text = buildOrderText(base);
    expect(text).toContain('- Pizza x2 = 700 CUP');
    expect(text).toContain('Entrega: Playa (500 CUP)');
    expect(text).toContain('Referencia de entrega: Frente al parque');
    expect(text).toContain('Total: 1.200 CUP');
  });

  it('con recogida no añade envío ni referencia', () => {
    const text = buildOrderText({ ...base, delivery: null, reference: '' });
    expect(text).toContain('Entrega: Recoger en el local (sin envío)');
    expect(text).not.toContain('Referencia de entrega');
    expect(text).toContain('Total: 700 CUP');
  });

  it('sanea la referencia: quita etiquetas y caracteres de control', () => {
    const text = buildOrderText({ ...base, reference: '<img src=x onerror=alert(1)>Casa azul\u0007' });
    expect(text).not.toContain('<img');
    expect(text).not.toContain('\u0007');
    expect(text).toContain('Referencia de entrega: Casa azul');
  });

  it('limita la referencia a 200 caracteres', () => {
    const text = buildOrderText({ ...base, reference: 'a'.repeat(500) });
    expect(text.split('\n').find((l) => l.startsWith('Referencia'))!.length).toBeLessThanOrEqual('Referencia de entrega: '.length + 200);
  });

  it('el enlace de WhatsApp codifica el texto', () => {
    const url = whatsappOrderUrl('https://wa.me/5352678747', 'Total: 1.200 CUP');
    expect(url.startsWith('https://wa.me/5352678747?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1])).toBe('Total: 1.200 CUP');
  });
});
