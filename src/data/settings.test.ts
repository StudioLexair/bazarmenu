import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/supabase', () => ({ getSupabase: () => null, SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: '' }));

import { isRate, loadUsdRate, RATE_MAX, RATE_MIN } from './settings';
import { USD_REFERENCE_CUP } from '../lib/currency';
import { formatReference } from '../lib/currency';

describe('tasa de referencia', () => {
  it('acepta solo enteros dentro del rango', () => {
    expect(isRate(781)).toBe(true);
    expect(isRate(RATE_MIN)).toBe(true);
    expect(isRate(RATE_MAX)).toBe(true);
    expect(isRate(99)).toBe(false);
    expect(isRate(5001)).toBe(false);
    expect(isRate(781.5)).toBe(false);
    expect(isRate('781')).toBe(false);
    expect(isRate(null)).toBe(false);
  });

  it('sin base de datos usa la tasa de respaldo', async () => {
    const r = await loadUsdRate();
    expect(r).toEqual({ data: USD_REFERENCE_CUP, source: 'respaldo' });
  });

  it('el precio en USD cambia con la tasa guardada', () => {
    expect(formatReference(34000, 'USD')).toBe('44 USD');
    expect(formatReference(34000, 'USD', 900)).toBe('38 USD');
  });
});
