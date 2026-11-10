import { describe, expect, it } from 'vitest';
import { DEMO_PRODUCTOS, DOLOR_OPCIONES, aplicarAccion, calcularRetorno, diagnostico, precioVisible } from './tools';

describe('diagnóstico en 3 toques', () => {
  it('cada dolor recomienda un plan distinto y con nivel creciente', () => {
    expect(DOLOR_OPCIONES.map((d) => d.plan)).toEqual(['basica', 'avanzada', 'bots', 'sistema']);
    expect(DOLOR_OPCIONES.map((d) => d.nivel)).toEqual([1, 2, 3, 4]);
  });

  it('el puntaje sale del dolor, no del tipo de negocio', () => {
    expect(diagnostico('gastronomia', 'control', 'unico').puntaje).toBe(100);
    expect(diagnostico('empresa', 'control', 'unico').puntaje).toBe(100);
    expect(diagnostico('tienda', 'presencia', 'cuotas').puntaje).toBe(25);
  });

  it('la modalidad de pago sigue la tercera respuesta', () => {
    expect(diagnostico('servicios', 'bot', 'unico')).toMatchObject({ plan: 'bots', mode: 'unico' });
    expect(diagnostico('servicios', 'bot', 'cuotas')).toMatchObject({ plan: 'bots', mode: 'cuotas' });
  });
});

describe('simulador doble espejo', () => {
  const pizza = DEMO_PRODUCTOS[0];

  it('subir y bajar el precio en pasos de 50 CUP y nunca por debajo de 50', () => {
    expect(aplicarAccion(pizza, 'subir').precio).toBe(700);
    expect(aplicarAccion({ ...pizza, precio: 50 }, 'bajar').precio).toBe(50);
  });

  it('alterna disponibilidad y oferta', () => {
    expect(aplicarAccion(pizza, 'alternar-stock').disponible).toBe(false);
    expect(aplicarAccion(pizza, 'alternar-oferta').oferta).toBe(true);
  });

  it('la oferta aplica 10 % redondeado a 50 CUP', () => {
    expect(precioVisible({ ...pizza, oferta: true })).toBe(600);
    expect(precioVisible(pizza)).toBe(650);
  });
});

describe('calculadora de retorno', () => {
  it('calcula horas, consultas y ventas con los supuestos', () => {
    const r = calcularRetorno({ consultasDia: 20, ticketCUP: 800, minutosPorConsulta: 3, porcentajeNocturno: 30, tasaCierre: 20 });
    expect(r).toEqual({ horasMes: 30, consultasNocturnasMes: 180, ventasNocturnasMes: 36, ingresoNocturnoCUP: 28800 });
  });

  it('ignora valores negativos, vacíos o absurdos', () => {
    const r = calcularRetorno({ consultasDia: -5, ticketCUP: Number.NaN, minutosPorConsulta: 3, porcentajeNocturno: 500, tasaCierre: 20 });
    expect(r.horasMes).toBe(0);
    expect(r.ingresoNocturnoCUP).toBe(0);
    expect(r.consultasNocturnasMes).toBe(0);
  });
});
