import { describe, expect, it } from 'vitest';
import { FORM_STEPS, STUDIO_EMAIL, buildFormText, mailtoLink, missingRequired } from './formText';

describe('formulario inicial', () => {
  it('tiene los 7 bloques del documento 06', () => {
    expect(FORM_STEPS).toHaveLength(7);
  });

  it('pide el nombre del negocio y el WhatsApp como obligatorios', () => {
    const faltan = missingRequired({});
    expect(faltan.some((l) => l.includes('Nombre exacto del negocio'))).toBe(true);
    expect(faltan.some((l) => l.includes('WhatsApp'))).toBe(true);
    const ok = missingRequired({ negocio: 'Taller Sol', whatsapp: '+53 5000 0000' });
    expect(ok).toHaveLength(0);
  });

  it('el texto final incluye respuestas y marca las que faltan', () => {
    const text = buildFormText({ negocio: 'Taller Sol', funciones: ['Recibir y organizar pedidos, encargos o solicitudes'] });
    expect(text).toContain('Taller Sol');
    expect(text).toContain('Recibir y organizar pedidos, encargos o solicitudes');
    expect(text).toContain('(sin responder)');
  });

  it('el texto del formulario no contiene cifras de precio en CUP', () => {
    expect(buildFormText({})).not.toMatch(/CUP/);
  });

  it('el correo va a la dirección del estudio con asunto y cuerpo codificados', () => {
    const link = mailtoLink({ negocio: 'Taller Sol' });
    expect(link.startsWith(`mailto:${STUDIO_EMAIL}?subject=`)).toBe(true);
    expect(decodeURIComponent(link)).toContain('Formulario inicial - Taller Sol');
  });
});
