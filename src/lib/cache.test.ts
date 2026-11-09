import { beforeEach, describe, expect, it } from 'vitest';
import { cacheAge, readCache, writeCache } from './cache';

const isNumbers = (v: unknown): v is number[] => Array.isArray(v) && v.every((x) => typeof x === 'number');

beforeEach(() => localStorage.clear());

describe('caché local', () => {
  it('guarda y lee una entrada válida', () => {
    writeCache('web_plans', [1, 2, 3]);
    expect(readCache('web_plans', isNumbers)).toEqual([1, 2, 3]);
    expect(cacheAge('web_plans')).toBeLessThan(5000);
  });

  it('ignora entradas que no pasan la validación', () => {
    writeCache('web_plans', ['no', 'números']);
    expect(readCache('web_plans', isNumbers)).toBeNull();
  });

  it('ignora datos corruptos sin lanzar error', () => {
    localStorage.setItem('lexair:cache:v2:web_plans', '{roto');
    expect(readCache('web_plans', isNumbers)).toBeNull();
    expect(cacheAge('web_plans')).toBeNull();
  });

  it('sin almacenamiento devuelve null y no falla', () => {
    expect(readCache('clave-que-no-existe', isNumbers)).toBeNull();
  });
});
