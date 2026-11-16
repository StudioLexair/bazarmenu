import { describe, expect, it } from 'vitest';
import { USD_REFERENCE_CUP, availableCurrencies, formatReference, rateFor, toUsdReference } from './currency';
import { qrMatrix, qrPath } from './qr';
import { deviceFor, isInviteCode, normalizeInviteCode, pixelSnippet, isCollabList, PENDING_EVENTS_KEY, authMessage } from './collab';

describe('conversión referencial a USD', () => {
  it('convierte con la tasa de referencia y redondea a dólares enteros', () => {
    expect(toUsdReference(26000)).toBe(Math.round(26000 / USD_REFERENCE_CUP));
    expect(toUsdReference(781)).toBe(1);
  });
  it('formatea CUP con punto de miles y USD con su sufijo', () => {
    expect(formatReference(56000, 'CUP')).toBe('56.000 CUP');
    expect(formatReference(56000, 'USD')).toBe(`${Math.round(56000 / USD_REFERENCE_CUP)} USD`);
  });
});

describe('códigos de vinculación', () => {
  it('acepta el formato LEX-XXXX-XXXX sin importar espacios ni minúsculas', () => {
    expect(isInviteCode(' lex-1a2b-3C4D ')).toBe(true);
    expect(normalizeInviteCode(' lex-1a2b-3c4d ')).toBe('LEX-1A2B-3C4D');
  });
  it('rechaza formatos incorrectos', () => {
    expect(isInviteCode('LEX-1234')).toBe(false);
    expect(isInviteCode('ABC-1234-5678')).toBe(false);
    expect(isInviteCode('LEX-XXXX-XXXX')).toBe(false);
  });
});

describe('dispositivo', () => {
  it('clasifica por ancho de pantalla', () => {
    expect(deviceFor(390)).toBe('mobile');
    expect(deviceFor(900)).toBe('tablet');
    expect(deviceFor(1440)).toBe('desktop');
  });
});

describe('código QR propio', () => {
  it('genera una matriz cuadrada con datos oscuros', () => {
    const m = qrMatrix('https://studiolexair.ddns.net/');
    expect(m.size).toBeGreaterThan(20);
    expect(m.dark.length).toBe(m.size);
    expect(m.dark.flat().some(Boolean)).toBe(true);
  });
  it('el SVG tiene viewBox con margen de silencio y ruta no vacía', () => {
    const p = qrPath('https://studiolexair.ddns.net/');
    const size = qrMatrix('https://studiolexair.ddns.net/').size;
    expect(p.viewBox).toBe(`0 0 ${size + 4} ${size + 4}`);
    expect(p.d.startsWith('M')).toBe(true);
  });
});

describe('pixel de analíticas', () => {
  it('usa solo la clave publicable y el slug del proyecto', () => {
    const snippet = pixelSnippet('carimarshow');
    expect(snippet.startsWith('<script>')).toBe(true);
    expect(snippet).toContain('record_project_event');
    expect(snippet).toContain('carimarshow');
    expect(snippet).not.toMatch(/sb_secret|service_role/);
  });
});

describe('validación de datos del portal', () => {
  it('rechaza listas que no tienen la forma esperada', () => {
    expect(isCollabList([{ foo: 1 }])).toBe(false);
    expect(isCollabList([])).toBe(true);
    expect(PENDING_EVENTS_KEY).toBe('pending_events');
  });
});

describe('monedas CUP, USD y MLC', () => {
  it('convierte a MLC con la tasa indicada (CUP por MLC)', () => {
    expect(formatReference(34000, 'MLC', 850)).toBe('40 MLC');
    expect(formatReference(34000, 'MLC', 1000)).toBe('34 MLC');
  });
  it('sin tasa MLC muestra CUP en lugar de inventar una cifra', () => {
    expect(formatReference(34000, 'MLC', null)).toBe('34.000 CUP');
    expect(formatReference(34000, 'MLC')).toBe('34.000 CUP');
  });
  it('solo ofrece MLC cuando la tasa está configurada', () => {
    expect(availableCurrencies({ usd: 781, mlc: null })).toEqual(['CUP', 'USD']);
    expect(availableCurrencies({ usd: 781, mlc: 850 })).toEqual(['CUP', 'USD', 'MLC']);
  });
  it('traduce mensajes de Auth incluyendo Email not confirmed', () => {
    expect(authMessage('Email not confirmed')).toMatch(/Confirma tu correo/i);
    expect(authMessage('Invalid login credentials')).toMatch(/incorrectos/i);
  });

  it('devuelve la tasa de la moneda elegida', () => {
    const rates = { usd: 781, mlc: 850 };
    expect(rateFor('CUP', rates)).toBeUndefined();
    expect(rateFor('USD', rates)).toBe(781);
    expect(rateFor('MLC', rates)).toBe(850);
    expect(rateFor('MLC', { usd: 781, mlc: null })).toBeUndefined();
  });
});
