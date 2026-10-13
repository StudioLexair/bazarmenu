import { describe, expect, it } from 'vitest';
import { buildWhatsappMessage, validateContact } from './components/ContactForm';

const base = { name: 'Ana', email: '', phone: '', message: 'Quiero una web para mi negocio.' };

describe('validateContact', () => {
  it('acepta datos mínimos válidos', () => {
    expect(validateContact(base)).toEqual({});
  });

  it('exige nombre y mensaje', () => {
    const errors = validateContact({ ...base, name: ' ', message: 'corto' });
    expect(errors.name).toBeDefined();
    expect(errors.message).toBeDefined();
  });

  it('valida el formato del correo solo si se escribe', () => {
    expect(validateContact({ ...base, email: 'no-es-correo' }).email).toBeDefined();
    expect(validateContact({ ...base, email: 'ana@ejemplo.com' }).email).toBeUndefined();
    expect(validateContact({ ...base, email: '' }).email).toBeUndefined();
  });

  it('valida el teléfono solo si se escribe', () => {
    expect(validateContact({ ...base, phone: 'abc' }).phone).toBeDefined();
    expect(validateContact({ ...base, phone: '+53 52678747' }).phone).toBeUndefined();
  });
});

describe('buildWhatsappMessage', () => {
  it('incluye solo los datos rellenados', () => {
    const text = buildWhatsappMessage(base);
    expect(text).toContain('Nombre: Ana');
    expect(text).not.toContain('Correo:');
    expect(text).toContain('Quiero una web para mi negocio.');
  });
});
