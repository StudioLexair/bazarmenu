import { beforeEach, describe, expect, it } from 'vitest';
import { REFERRAL_KEY, REFERRAL_TTL_MS, parseFrom, readReferral, storeReferral } from './referral';

const DAY = 24 * 60 * 60 * 1000;

beforeEach(() => localStorage.clear());

describe('parseFrom', () => {
  it('acepta un slug válido en minúsculas y lo normaliza', () => {
    expect(parseFrom('?from=CafeterIa-Ana')).toBe('cafeteria-ana');
    expect(parseFrom('?x=1&from=tienda-01')).toBe('tienda-01');
  });

  it('rechaza valores que no son slugs', () => {
    expect(parseFrom('')).toBeNull();
    expect(parseFrom('?from=')).toBeNull();
    expect(parseFrom('?from=<script>')).toBeNull();
    expect(parseFrom('?from=javascript:alert(1)')).toBeNull();
    expect(parseFrom('?from=a')).toBeNull(); // mínimo 2 caracteres
    expect(parseFrom('?from=' + 'a'.repeat(61))).toBeNull();
  });
});

describe('origen guardado', () => {
  it('guarda y lee un origen vigente', () => {
    expect(storeReferral('cafeteria-ana', 1000)).toBe(true);
    expect(readReferral(2000)).toBe('cafeteria-ana');
  });

  it('gana el primer origen válido (primer contacto)', () => {
    storeReferral('primero', 1000);
    expect(storeReferral('segundo', 2000)).toBe(false);
    expect(readReferral(3000)).toBe('primero');
  });

  it('caduca a los 30 días y se borra', () => {
    storeReferral('viejo', 0);
    expect(readReferral(REFERRAL_TTL_MS - 1)).toBe('viejo');
    expect(readReferral(REFERRAL_TTL_MS + DAY)).toBeNull();
    expect(localStorage.getItem(REFERRAL_KEY)).toBeNull();
    expect(storeReferral('nuevo', REFERRAL_TTL_MS + DAY)).toBe(true);
  });

  it('ignora datos corruptos o con formato incorrecto', () => {
    localStorage.setItem(REFERRAL_KEY, '{no json');
    expect(readReferral()).toBeNull();
    localStorage.setItem(REFERRAL_KEY, JSON.stringify({ slug: '<b>', at: Date.now() }));
    expect(readReferral()).toBeNull();
    expect(storeReferral('Mal Formado!', 1000)).toBe(false);
  });
});
