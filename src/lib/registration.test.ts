import { describe, expect, it } from 'vitest';
import { canSubmitSignup, isCubanMobile, mobileDigits, passwordMatch, passwordProblem, validateSignup, type SignupInput } from './registration';

const valid: SignupInput = { name: 'Ana Pérez', email: 'ana@correo.cu', phone: '52678747', password: 'clave1234', confirm: 'clave1234', terms: true };

describe('teléfono cubano', () => {
  it('extrae los 8 dígitos de distintos formatos', () => {
    expect(mobileDigits('5 267 8747')).toBe('52678747');
    expect(mobileDigits('+53 52678747')).toBe('52678747');
    expect(mobileDigits('0053 52678747')).toBe('52678747');
    expect(mobileDigits('5267874799')).toBe('52678747');
  });
  it('exige 8 dígitos que empiecen por 5', () => {
    expect(isCubanMobile('52678747')).toBe(true);
    expect(isCubanMobile('12678747')).toBe(false);
    expect(isCubanMobile('5267874')).toBe(false);
  });
});

describe('contraseña', () => {
  it('pide 8 caracteres con letras y números', () => {
    expect(passwordProblem('abc123')).toMatch(/al menos 8/);
    expect(passwordProblem('solotexto')).toMatch(/letras y números/);
    expect(passwordProblem('clave1234')).toBeNull();
  });
  it('compara la confirmación en tiempo real', () => {
    expect(passwordMatch('clave1234', '')).toBe('empty');
    expect(passwordMatch('clave1234', 'clave1235')).toBe('mismatch');
    expect(passwordMatch('clave1234', 'clave1234')).toBe('match');
  });
});

describe('registro', () => {
  it('acepta un registro completo', () => {
    expect(validateSignup(valid)).toEqual({});
    expect(canSubmitSignup(valid)).toBe(true);
  });
  it('bloquea sin términos, con contraseñas distintas o teléfono incorrecto', () => {
    expect(canSubmitSignup({ ...valid, terms: false })).toBe(false);
    expect(validateSignup({ ...valid, confirm: 'otra1234' }).confirm).toBeTruthy();
    expect(validateSignup({ ...valid, phone: '1234' }).phone).toBeTruthy();
    expect(validateSignup({ ...valid, name: 'Al' }).name).toBeTruthy();
    expect(validateSignup({ ...valid, email: 'mal' }).email).toBeTruthy();
  });
});
