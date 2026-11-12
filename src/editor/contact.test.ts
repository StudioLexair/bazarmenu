import { describe, expect, it } from 'vitest';
import { contactEmailHref, contactMapHref, contactPhoneHref } from './contact';
import { addObject, blankDoc, duplicatePage, makeObject, parseDoc } from './catalogModel';

describe('enlaces seguros de ficha de contacto', () => {
  it('acepta teléfonos razonables y no acepta URL o caracteres inesperados', () => {
    expect(contactPhoneHref('+34 600 123 456')).toBe('tel:+34600123456');
    expect(contactPhoneHref('(973) 555-1234')).toBe('tel:9735551234');
    for (const bad of ['', '123', '++123456', 'tel:123456', '12345#9', '1'.repeat(16)]) expect(contactPhoneHref(bad)).toBeNull();
  });
  it('codifica el correo e impide inyección de cabeceras y parámetros', () => {
    expect(contactEmailHref('ventas+web@example.com')).toBe('mailto:ventas%2Bweb@example.com');
    expect(contactEmailHref('a&b@example.com')).toBe('mailto:a%26b@example.com');
    for(const bad of ['hola', 'a..b@example.com', 'a@example.com?subject=x', 'a@example.com\nBcc:x@example.com', 'x@-example.com', 'javascript:foo@example.com']) expect(contactEmailHref(bad)).toBeNull();
  });
  it('construye un enlace de mapa fijo y codifica direcciones', () => {
    expect(contactMapHref('Calle A & B 5')).toBe('https://www.google.com/maps/search/?api=1&query=Calle%20A%20%26%20B%205');
    expect(contactMapHref('')).toBeNull();expect(contactMapHref('Calle\nmaliciosa')).toBeNull();
  });
  it('conserva el contenido al guardar y duplicar, y sanea datos inválidos', () => {
    const d=blankDoc();const o=makeObject('contacto');if(o.type!=='contacto')throw Error('tipo');
    o.address='Calle 7';o.phone='+34 600 123 456';o.email='hola@example.com';
    const loaded=parseDoc(JSON.parse(JSON.stringify(addObject(d,d.homeId,o))))!;
    const copy=duplicatePage(loaded,d.homeId).doc.pages[1].objects[0];
    expect(copy.type==='contacto'&&copy.phone).toBe(o.phone);expect(copy.id).not.toBe(o.id);
    const raw=JSON.parse(JSON.stringify(loaded));raw.pages[0].objects[0].email={danger:'x'};raw.pages[0].objects[0].address='A\nB';
    const item=parseDoc(raw)!.pages[0].objects[0];if(item.type!=='contacto')throw Error('tipo');expect(item.email).toBe('');expect(item.address).toBe('A B');
  });
});
