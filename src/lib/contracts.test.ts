import { describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => ({ getSupabase: () => null, SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: '' }));

import {
  CANCELLATION_NOTE, advanceFor, contractError, contractLink, contractShareUrl, defaultWarranty, isContractId,
  isValidSignature, normalizePhone, parsePhases, parseScope, shortHash,
} from './contracts';

const PNG = 'data:image/png;base64,' + 'A'.repeat(260);

describe('reglas del contrato', () => {
  it('el anticipo por defecto es el 50 % del total, redondeado', () => {
    expect(advanceFor(36000)).toBe(18000);
    expect(advanceFor(44001)).toBe(22001);
  });

  it('acepta solo una firma PNG en base64 de tamaño razonable', () => {
    expect(isValidSignature(PNG)).toBe(true);
    expect(isValidSignature('<script>alert(1)</script>')).toBe(false);
    expect(isValidSignature('data:image/svg+xml;base64,' + 'A'.repeat(260))).toBe(false);
    expect(isValidSignature('data:image/png;base64,' + 'A'.repeat(300000))).toBe(false);
  });

  it('valida el identificador del contrato antes de consultarlo', () => {
    expect(isContractId('123e4567-e89b-42d3-a456-426614174000')).toBe(true);
    expect(isContractId('../../admin')).toBe(false);
    expect(isContractId('')).toBe(false);
  });

  it('construye el enlace público del contrato', () => {
    expect(contractLink('https://studiolexair-web.vercel.app/', 'abc')).toBe('https://studiolexair-web.vercel.app/contrato/abc');
  });

  it('muestra la huella corta del hash o «sin firma»', () => {
    expect(shortHash('abcdef0123456789')).toBe('ABCDEF012345');
    expect(shortHash(null)).toBe('SIN FIRMA');
  });
});

describe('alcance, fases y teléfono', () => {
  it('el alcance es una línea por punto y descarta las vacías', () => {
    expect(parseScope('Diseño\n\n  Tienda en línea  \n')).toEqual(['Diseño', 'Tienda en línea']);
  });

  it('las fases usan el formato «Nombre | días»', () => {
    expect(parsePhases('Diseño | 5\nDesarrollo | 10')).toEqual([{ name: 'Diseño', days: 5 }, { name: 'Desarrollo', days: 10 }]);
    expect(parsePhases('')).toEqual([]);
    expect(parsePhases('Diseño')).toBeNull();
    expect(parsePhases('Diseño | cinco')).toBeNull();
    expect(parsePhases('Diseño | 5 | extra')).toBeNull();
  });

  it('normaliza el teléfono: 8 dígitos cubanos reciben el prefijo 53', () => {
    expect(normalizePhone('5267 8747')).toBe('5352678747');
    expect(normalizePhone('+53 5267-8747')).toBe('5352678747');
    expect(normalizePhone('+1 305 555 0100')).toBe('13055550100');
    expect(normalizePhone('abc')).toBeNull();
    expect(normalizePhone('12')).toBeNull();
  });

  it('el enlace de WhatsApp codifica el mensaje', () => {
    const url = contractShareUrl('5352678747', 'Contrato ACU-2026-ABCD: https://x.test/contrato/1');
    expect(url.startsWith('https://wa.me/5352678747?text=')).toBe(true);
    expect(decodeURIComponent(url.split('text=')[1])).toContain('ACU-2026-ABCD');
  });
});

describe('garantía y cancelación', () => {
  it('la garantía por defecto remite a las condiciones publicadas y no fija un porcentaje de devolución', () => {
    const text = defaultWarranty();
    expect(text).toContain(CANCELLATION_NOTE);
    expect(text).toContain('Cambios y cancelación');
    expect(text).not.toMatch(/100\s?%/);
    expect(text.length).toBeLessThanOrEqual(1000);
  });
});

describe('mensajes de error', () => {
  it('traduce los códigos de la base de datos al español', () => {
    expect(contractError(new Error('ya_firmado'))).toBe('Este contrato ya está firmado.');
    expect(contractError(new Error('contenido_cambiado'))).toMatch(/Recarga la página/);
    expect(contractError(new Error('contrato_no_encontrado'))).toMatch(/no existe/);
  });

  it('un error desconocido no muestra detalles técnicos', () => {
    expect(contractError(new Error('relation "x" does not exist'))).toMatch(/Revisa tu conexión/);
  });
});
