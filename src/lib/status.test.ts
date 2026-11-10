import { describe, expect, it, vi } from 'vitest';
import { indicadores, medirBase, type MedicionEstado } from './status';

const sana: MedicionEstado = { https: true, manifest: true, swRegistrado: true, cacheListas: true, baseMs: 180 };

describe('indicadores del estado', () => {
  it('todo bien: los cuatro indicadores están en ok', () => {
    expect(indicadores(sana).map((i) => i.nivel)).toEqual(['ok', 'ok', 'ok', 'ok']);
  });

  it('sin base o sin manifiesto se marca como error, con el texto real', () => {
    const r = indicadores({ ...sana, manifest: false, baseMs: null });
    expect(r.find((i) => i.id === 'pwa')).toMatchObject({ nivel: 'error', valor: 'Falta el manifiesto' });
    expect(r.find((i) => i.id === 'base')).toMatchObject({ nivel: 'error', valor: 'No respondió desde este navegador' });
  });

  it('sin copia offline la función aparece como pendiente, no como activa', () => {
    const r = indicadores({ ...sana, cacheListas: false });
    expect(r.find((i) => i.id === 'offline')?.nivel).toBe('aviso');
  });

  it('una base lenta (más de 2 s) aparece como aviso', () => {
    expect(indicadores({ ...sana, baseMs: 2500 }).find((i) => i.id === 'base')?.nivel).toBe('aviso');
  });
});

describe('medición de la base', () => {
  it('devuelve el tiempo cuando responde con código menor que 500', async () => {
    const f = vi.fn().mockResolvedValue({ status: 200 }) as unknown as typeof fetch;
    const ms = await medirBase('https://ejemplo.test/rest/v1/', 'clave', 4000, f);
    expect(ms).not.toBeNull();
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].headers).toEqual({ apikey: 'clave' });
  });

  it('devuelve null si hay error de red o un 5xx', async () => {
    const red = vi.fn().mockRejectedValue(new Error('sin red')) as unknown as typeof fetch;
    expect(await medirBase('https://x.test', 'k', 4000, red)).toBeNull();
    const caido = vi.fn().mockResolvedValue({ status: 503 }) as unknown as typeof fetch;
    expect(await medirBase('https://x.test', 'k', 4000, caido)).toBeNull();
  });
});
