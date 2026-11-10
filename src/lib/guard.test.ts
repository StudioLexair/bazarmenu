import { beforeEach, describe, expect, it } from 'vitest';
import { TIME_TRAP_MS, checkRate, formatWait, looksAutomated, registerAttempt, safeUrl, sanitizeText } from './guard';

describe('sanitizeText', () => {
  it('quita etiquetas HTML completas y conserva el texto normal', () => {
    expect(sanitizeText('Hola <b>mundo</b>')).toBe('Hola mundo');
    expect(sanitizeText('<img src=x onerror=alert(1)>precio')).toBe('precio');
  });
  it('conserva símbolos sueltos como < y >', () => {
    expect(sanitizeText('precio < 5 y > 2')).toBe('precio < 5 y > 2');
  });
  it('quita caracteres de control y recorta la longitud', () => {
    expect(sanitizeText('ab\u0000c\u0007d', 10)).toBe('abcd');
    expect(sanitizeText('x'.repeat(50), 10)).toHaveLength(10);
  });
  it('acepta solo texto', () => {
    expect(sanitizeText(undefined)).toBe('');
    expect(sanitizeText(42)).toBe('');
  });
});

describe('safeUrl', () => {
  it('acepta https, http, mailto, tel y rutas internas', () => {
    expect(safeUrl('https://studiolexair-web.vercel.app/')).toBe('https://studiolexair-web.vercel.app/');
    expect(safeUrl('mailto:studio.lexair@gmail.com')).toBe('mailto:studio.lexair@gmail.com');
    expect(safeUrl('tel:+5352000000')).toBe('tel:+5352000000');
    expect(safeUrl('/planes')).toBe('/planes');
  });
  it('rechaza javascript:, data: y rutas de protocolo relativo', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('');
    expect(safeUrl(' JavaScript:alert(1)')).toBe('');
    expect(safeUrl('data:text/html,<script>1</script>')).toBe('');
    expect(safeUrl('//evil.example')).toBe('');
    expect(safeUrl('')).toBe('');
  });
});

describe('looksAutomated', () => {
  it('marca como automático un campo trampa lleno', () => {
    expect(looksAutomated({ honeypot: 'spam', startedAt: 0, now: 999_999 })).toBe(true);
  });
  it('marca como automático un envío demasiado rápido', () => {
    const now = 100_000;
    expect(looksAutomated({ honeypot: '', startedAt: now - (TIME_TRAP_MS - 1), now })).toBe(true);
    expect(looksAutomated({ honeypot: '', startedAt: now - TIME_TRAP_MS, now })).toBe(false);
  });
  it('deja pasar a una persona normal', () => {
    const now = 100_000;
    expect(looksAutomated({ honeypot: '', startedAt: now - 30_000, now })).toBe(false);
    expect(looksAutomated({ startedAt: undefined, now })).toBe(false);
  });
});

describe('límites locales', () => {
  beforeEach(() => localStorage.clear());

  it('permite hasta el máximo y bloquea después', () => {
    const t0 = 1_000_000;
    const win = 5 * 60_000;
    for (let i = 0; i < 3; i++) {
      expect(checkRate('k', 3, win, t0 + i).allowed).toBe(true);
      registerAttempt('k', win, t0 + i);
    }
    const blocked = checkRate('k', 3, win, t0 + 10);
    expect(blocked.allowed).toBe(false);
    // Vuelve a estar disponible cuando caduca el intento más antiguo.
    expect(blocked.retryInMs).toBe(win - 10);
  });

  it('libera el hueco al caducar la ventana', () => {
    const t0 = 1_000_000;
    const win = 60_000;
    registerAttempt('j', win, t0);
    registerAttempt('j', win, t0 + 1);
    expect(checkRate('j', 2, win, t0 + 2).allowed).toBe(false);
    expect(checkRate('j', 2, win, t0 + win + 1).allowed).toBe(true);
  });

  it('ignora datos corruptos en localStorage', () => {
    localStorage.setItem('rl:c', '{roto');
    expect(checkRate('c', 3, 1000).allowed).toBe(true);
  });

  it('formatea la espera en minutos', () => {
    expect(formatWait(1)).toBe('1 minuto');
    expect(formatWait(4 * 60_000 + 1)).toBe('5 minutos');
  });
});
