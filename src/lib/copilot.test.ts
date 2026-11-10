import { describe, expect, it } from 'vitest';
import { cleanName, colorFrom, initialState, nameFrom, respond, rubroFrom, summaryOf } from './copilot';

describe('interpretación', () => {
  it('reconoce colores por palabra y por hexadecimal', () => {
    expect(colorFrom('cámbialo a azul')).toBe('#2563eb');
    expect(colorFrom('pon #ABCDEF')).toBe('#abcdef');
    expect(colorFrom('hola')).toBeNull();
  });
  it('reconoce el tipo de negocio sin acentos', () => {
    expect(rubroFrom('es una pizzería')).toBe('restaurante');
    expect(rubroFrom('soy peluquero')).toBe('belleza');
    expect(rubroFrom('vendo ropa')).toBe('tienda');
    expect(rubroFrom('nada')).toBeNull();
  });
  it('extrae nombres tras frases clave', () => {
    expect(nameFrom('se llama Mi Tienda.')).toBe('Mi Tienda');
    expect(nameFrom('mi negocio es Café Sol')).toBe('Café Sol');
    expect(cleanName('<b>x</b>')).toBe('bx/b');
  });
});

describe('flujo', () => {
  it('cambia el color y el tipo de negocio', () => {
    const r = respond('cámbialo a azul y es una pizzería', initialState());
    expect(r.state.color).toBe('#2563eb');
    expect(r.state.rubro).toBe('restaurante');
    expect(r.action).toBeNull();
  });
  it('pide el nombre antes de pedir el teléfono', () => {
    const a = respond('quiero este diseño', initialState());
    expect(a.state.step).toBe('nombre');
    const b = respond('Café Sol', a.state);
    expect(b.state.business).toBe('Café Sol');
    const c = respond('quiero este diseño', b.state);
    expect(c.state.step).toBe('telefono');
  });
  it('valida el teléfono y solo entonces envía', () => {
    const base = { ...initialState(), business: 'Mi Tienda', step: 'telefono' as const };
    expect(respond('1234', base).action).toBeNull();
    const ok = respond('5 267 8747', base);
    expect(ok.action).toBe('send');
    expect(ok.state.phone).toBe('52678747');
    expect(ok.state.step).toBe('listo');
  });
  it('genera un resumen legible sin datos vacíos', () => {
    const txt = summaryOf({ ...initialState(), business: 'Mi Tienda' });
    expect(txt).toContain('Negocio: Mi Tienda');
    expect(txt).not.toContain('WhatsApp');
  });
});
