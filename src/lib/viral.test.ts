import { describe, expect, it } from 'vitest';
import { SELLO_TEXTO, selloHtml, selloUrl } from './viral';

describe('sello viral', () => {
  it('apunta a la web con el parámetro from del proyecto', () => {
    expect(selloUrl('cafeteria-ana')).toBe('https://studiolexair.ddns.net/?from=cafeteria-ana');
  });

  it('no genera HTML para un slug inválido', () => {
    expect(selloHtml('<script>')).toBeNull();
    expect(selloUrl('X')).toBeNull();
  });

  it('el bloque HTML es un enlace seguro con el texto oficial y sin emojis', () => {
    const html = selloHtml('cafeteria-ana') ?? '';
    expect(html.startsWith('<a href="https://studiolexair.ddns.net/?from=cafeteria-ana"')).toBe(true);
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain(SELLO_TEXTO);
    expect(html).toContain('<svg');
    expect(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(html)).toBe(false);
  });
});
