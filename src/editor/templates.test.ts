import { describe, expect, it } from 'vitest';
import { TEMPLATES, templateDoc } from './templates';
import { docChars, MAX_DOC_CHARS, parseDoc, safeImage } from './catalogModel';
describe('plantillas permanentes', () => {
 it('contiene 12 rutas únicas, documentos válidos e identificadores estables', () => {
  expect(TEMPLATES).toHaveLength(12); expect(new Set(TEMPLATES.map(t=>t.slug)).size).toBe(12);
  for (const t of TEMPLATES) {
   const a=templateDoc(t.slug)!;const b=templateDoc(t.slug)!;
   expect(parseDoc(a)).not.toBeNull();expect(docChars(a)).toBeLessThan(MAX_DOC_CHARS);
   expect(a.pages.map(p=>p.id)).toEqual(b.pages.map(p=>p.id));
   expect(a.pages.flatMap(p=>p.objects.map(o=>o.id))).toEqual(b.pages.flatMap(p=>p.objects.map(o=>o.id)));
   expect(a.pages[0].objects.filter(o=>o.type==='producto')).toHaveLength(3);
   expect(a.pages[0].productFilters).toBe(true);
   expect(a.pages[0].objects.some(o=>o.type==='horario')).toBe(true);
   expect(a.whatsapp).toBe('');
  }
  expect(templateDoc('no-existe')).toBeNull();
 });
 it('acepta solo imágenes locales de plantillas con ruta restringida', () => {
  expect(safeImage('/plantillas/ropa.jpg')).toBe('/plantillas/ropa.jpg');
  expect(safeImage('/plantillas/../secret.jpg')).toBe('');expect(safeImage('//evil.test/x.jpg')).toBe('');expect(safeImage('/plantillas/ropa.jpg?x=1')).toBe('');
 });
});
