import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAN_PRICING, CYCLES } from '../data/pricing';
import {
  isValidFolio, normalizeFolio, quoteAmountLines, quoteTimeLeft, validateQuoteForm, quoteWhatsappMessage, type QuoteRecord,
} from './quotes';
import { quoteCardRows } from './quoteCard';

const base: QuoteRecord = {
  folio: 'COT-2026-ABCDEF', plan_name: 'Web con Bots', payment_mode: 'unico', cycle: null,
  total_cup: 56000, first_payment_cup: null, periodic_cup: null, expires_at: '2026-10-20T12:00:00Z',
};

describe('folio', () => {
  it('acepta el formato COT-AAAA-XXXXXX sin letras ambiguas', () => {
    expect(isValidFolio('COT-2026-ABCDEF')).toBe(true);
    expect(isValidFolio(' cot-2026-abcdef ')).toBe(true);
    expect(isValidFolio('COT-2026-ABC0EF')).toBe(false); // 0 no se usa
    expect(isValidFolio('COT-2026-ABCIEF')).toBe(false); // I no se usa
    expect(isValidFolio('COT-26-ABCDEF')).toBe(false);
  });

  it('normaliza mayúsculas y espacios', () => {
    expect(normalizeFolio('cot-2026 abc def')).toBe('COT-2026-ABCDEF');
    expect(normalizeFolio('COT2026ABCDEF')).toBe('COT-2026-ABCDEF');
    expect(normalizeFolio('COT-20')).toBe('COT-20');
  });
});

describe('validación del formulario', () => {
  const ok = { name: 'Ana Pérez', phone: '+53 5267 8747', planCode: 'bots', mode: 'unico' as const, cycle: 'mensual' as const };

  it('acepta datos correctos', () => {
    expect(validateQuoteForm(ok)).toEqual({});
  });

  it('marca nombre corto, teléfono sin dígitos suficientes y plan vacío', () => {
    const errors = validateQuoteForm({ ...ok, name: 'A', phone: '<b>', planCode: '' });
    expect(errors.name).toBeTruthy();
    expect(errors.phone).toBeTruthy();
    expect(errors.planCode).toBeTruthy();
  });
});

describe('vigencia', () => {
  const exp = '2026-10-20T12:00:00Z';
  it('calcula días y horas restantes', () => {
    const now = new Date('2026-10-13T06:00:00Z').getTime();
    expect(quoteTimeLeft(exp, now)).toEqual({ expired: false, days: 7, hours: 6 });
  });

  it('marca vencida cuando la fecha ya pasó', () => {
    expect(quoteTimeLeft(exp, new Date('2026-10-21T00:00:00Z').getTime()).expired).toBe(true);
    expect(quoteTimeLeft('no es fecha').expired).toBe(true);
  });
});

describe('montos', () => {
  it('pago único muestra un solo total', () => {
    expect(quoteAmountLines(base)).toEqual([{ label: 'Pago único', value: '56.000 CUP' }]);
  });

  it('pago inicial + cuota muestra inicial y cuota del ciclo', () => {
    const q: QuoteRecord = { ...base, payment_mode: 'cuotas', cycle: 'mensual', total_cup: 24000, first_payment_cup: 24000, periodic_cup: 1900 };
    const lines = quoteAmountLines(q);
    expect(lines[0]).toEqual({ label: 'Pago inicial', value: '24.000 CUP' });
    expect(lines[1].value).toBe('1.900 CUP');
    expect(lines[1].label).toContain('al mes');
  });

  it('la imagen usa las mismas filas', () => {
    const q: QuoteRecord = { ...base, payment_mode: 'cuotas', cycle: 'anual', total_cup: 32000, first_payment_cup: 32000, periodic_cup: 27000 };
    const rows = quoteCardRows(q).map((r) => r.label);
    expect(rows).toContain('Plan');
    expect(rows).toContain('Válida hasta');
    expect(rows.length).toBe(5);
  });

  it('el mensaje de WhatsApp incluye el folio', () => {
    expect(quoteWhatsappMessage(base)).toContain('COT-2026-ABCDEF');
  });
});

describe('coherencia con la base de datos', () => {
  // Los pagos iniciales y cuotas del SQL (quote_terms) deben coincidir con src/data/pricing.ts.
  const sql = readFileSync(join(process.cwd(), 'supabase/migration_herramientas.sql'), 'utf-8');

  it('cada plan y ciclo aparece con el mismo importe en la migración', () => {
    for (const [code, p] of Object.entries(PLAN_PRICING)) {
      const row = sql.match(new RegExp(`\\('${code}',\\s*(\\d+),\\s*(\\d+),\\s*(\\d+),\\s*(\\d+),\\s*(\\d+)\\)`));
      expect(row, `plan ${code}`).not.toBeNull();
      expect(Number(row![1])).toBe(p.inicial);
      const [mes, trimestre, semestre, anio] = [row![2], row![3], row![4], row![5]].map(Number);
      expect(mes).toBe(p.cuota.mensual);
      expect(trimestre).toBe(p.cuota.trimestral);
      expect(semestre).toBe(p.cuota.semestral);
      expect(anio).toBe(p.cuota.anual);
    }
    expect(CYCLES.map((c) => c.id)).toEqual(['mensual', 'trimestral', 'semestral', 'anual']);
  });
});
