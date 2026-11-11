import { describe, expect, it } from 'vitest';
import {
  CANVAS_W,
  MAX_OBJECTS,
  addObject,
  blankDoc,
  cartAdd,
  cartCount,
  cartSetQty,
  cartTotal,
  cleanSlug,
  commitHistory,
  createHistory,
  demoDoc,
  duplicateObject,
  fitRect,
  formatMoney,
  homePage,
  makeObject,
  orderText,
  pageHeight,
  pageSlugFor,
  parseDoc,
  redoHistory,
  reorderLayer,
  resizeRect,
  removeObject,
  safeImage,
  safeUrl,
  slugProblem,
  suggestSlugs,
  undoHistory,
  unlinkPage,
  updateObject,
  type CatalogObj,
  type TextoObj,
} from './catalogModel';

describe('nombre del negocio como enlace', () => {
  it('quita tildes, pasa a minúsculas y cambia espacios por guion', () => {
    expect(cleanSlug('Pequeñas Modas')).toBe('pequenas-modas');
    expect(cleanSlug('Café El Sol')).toBe('cafe-el-sol');
    expect(cleanSlug('  Pequemodas!!  ')).toBe('pequemodas');
  });

  it('permite guion bajo y no deja guiones al inicio ni dobles', () => {
    expect(cleanSlug('pequemodas_')).toBe('pequemodas_');
    expect(cleanSlug('--a--b--')).toBe('a-b');
    expect(cleanSlug('___x')).toBe('x');
  });

  it('rechaza nombres cortos, reservados o con formato de token', () => {
    expect(slugProblem('ab')).toMatch(/al menos 3/);
    expect(slugProblem('admin')).toMatch(/reservado/);
    expect(slugProblem('s09-abc')).toMatch(/no está disponible/);
    expect(slugProblem('pequemodas')).toBeNull();
  });

  it('sugiere variantes con _ cuando el nombre está ocupado', () => {
    expect(suggestSlugs('pequemodas')).toEqual(['pequemodas_2', 'pequemodas_3', 'pequemodas_shop']);
  });

  it('nombre de página único dentro del documento', () => {
    expect(pageSlugFor('Catálogo', [])).toBe('catalogo');
    expect(pageSlugFor('Catálogo', ['catalogo'])).toBe('catalogo-2');
  });
});

describe('geometría', () => {
  it('mantiene el objeto dentro del lienzo y con tamaño mínimo', () => {
    expect(fitRect({ x: -50, y: -10, w: 5, h: 5 })).toEqual({ x: 0, y: 0, w: 40, h: 24 });
    expect(fitRect({ x: 1100, y: 0, w: 300, h: 100 })).toMatchObject({ x: CANVAS_W - 300, w: 300 });
  });

  it('redimensiona desde la esquina manteniendo la opuesta fija', () => {
    const start = { x: 100, y: 100, w: 200, h: 100 };
    expect(resizeRect(start, 'se', 50, 20)).toEqual({ x: 100, y: 100, w: 250, h: 120 });
    expect(resizeRect(start, 'nw', 30, 10)).toEqual({ x: 130, y: 110, w: 170, h: 90 });
    // Si se pasa del mínimo, la esquina opuesta no se mueve.
    const tiny = resizeRect(start, 'nw', 500, 0);
    expect(tiny.x + tiny.w).toBe(300);
    expect(tiny.w).toBe(40);
  });

  it('calcula la altura de la página según el objeto más bajo', () => {
    const doc = blankDoc();
    const page = doc.pages[0];
    expect(pageHeight(page)).toBe(900);
    const withBox = addObject(doc, page.id, { ...makeObject('forma'), y: 1200, h: 300 });
    expect(pageHeight(withBox.pages[0])).toBe(1580);
  });
});

describe('objetos y capas', () => {
  it('el fondo se coloca al fondo y los demás encima', () => {
    let doc = blankDoc();
    const pid = doc.pages[0].id;
    doc = addObject(doc, pid, makeObject('forma'));
    doc = addObject(doc, pid, makeObject('fondo'));
    expect(doc.pages[0].objects.map((o) => o.type)).toEqual(['fondo', 'forma']);
  });

  it('cambia capas: al frente, atrás y una posición', () => {
    let doc = blankDoc();
    const pid = doc.pages[0].id;
    const a = makeObject('forma');
    const b = makeObject('texto');
    const c = makeObject('boton');
    doc = addObject(addObject(addObject(doc, pid, a), pid, b), pid, c);
    doc = reorderLayer(doc, pid, a.id, 'front');
    expect(doc.pages[0].objects.map((o) => o.id)).toEqual([b.id, c.id, a.id]);
    doc = reorderLayer(doc, pid, a.id, 'back');
    expect(doc.pages[0].objects[0].id).toBe(a.id);
    doc = reorderLayer(doc, pid, a.id, 1);
    expect(doc.pages[0].objects[1].id).toBe(a.id);
  });

  it('duplica con id nuevo y desplazado; quita y actualiza', () => {
    let doc = blankDoc();
    const pid = doc.pages[0].id;
    const t = makeObject('texto') as TextoObj;
    doc = addObject(doc, pid, t);
    const dup = duplicateObject(doc, pid, t.id);
    expect(dup.id).toBeTruthy();
    expect(dup.id).not.toBe(t.id);
    expect(dup.doc.pages[0].objects).toHaveLength(2);
    doc = updateObject(dup.doc, pid, t.id, { text: 'Hola' } as Partial<CatalogObj>);
    expect((doc.pages[0].objects[0] as TextoObj).text).toBe('Hola');
    doc = removeObject(doc, pid, t.id);
    expect(doc.pages[0].objects).toHaveLength(1);
  });

  it('no supera el límite de objetos por página', () => {
    let doc = blankDoc();
    const pid = doc.pages[0].id;
    for (let i = 0; i < MAX_OBJECTS + 5; i++) doc = addObject(doc, pid, makeObject('forma'));
    expect(doc.pages[0].objects).toHaveLength(MAX_OBJECTS);
  });
});

describe('demostración y documento en blanco', () => {
  it('la demostración tiene inicio y catálogo con enlaces entre páginas', () => {
    const doc = demoDoc('Pequemodas');
    expect(doc.pages).toHaveLength(2);
    const home = homePage(doc);
    const btn = home.objects.find((o) => o.type === 'boton') as { link: { type: string; pageId?: string } };
    expect(btn.link.type).toBe('page');
    expect(doc.pages.some((p) => p.id === btn.link.pageId)).toBe(true);
    expect(home.objects.filter((o) => o.type === 'producto')).toHaveLength(3);
    expect(home.objects.some((o) => o.type === 'carrito')).toBe(true);
  });

  it('el documento en blanco no trae objetos', () => {
    expect(blankDoc('X').pages[0].objects).toEqual([]);
  });
});

describe('borrar páginas', () => {
  it('quita los enlaces que apuntaban a la página borrada', () => {
    const doc = demoDoc('X');
    const shop = doc.pages[1];
    const cleaned = unlinkPage(doc, shop.id);
    expect(cleaned.pages).toHaveLength(1);
    const btn = cleaned.pages[0].objects.find((o) => o.type === 'boton') as { link: { type: string } };
    expect(btn.link.type).toBe('none');
    const nav = cleaned.pages[0].objects.find((o) => o.type === 'navbar') as { links: { link: { type: string } }[] };
    expect(nav.links.map((l) => l.link.type)).toEqual(['page', 'none']);
  });
});

describe('historial', () => {
  it('deshace y rehace', () => {
    let h = createHistory('a');
    h = commitHistory(h, 'b');
    h = commitHistory(h, 'c');
    h = undoHistory(h);
    expect(h.present).toBe('b');
    h = redoHistory(h);
    expect(h.present).toBe('c');
    h = commitHistory(undoHistory(h), 'd');
    expect(h.future).toEqual([]);
  });
});

describe('carrito', () => {
  it('suma, cambia cantidades y calcula el total', () => {
    let items = cartAdd([], { id: 'a', name: 'Gorra', price: 600, currency: 'CUP' });
    items = cartAdd(items, { id: 'a', name: 'Gorra', price: 600, currency: 'CUP' });
    items = cartAdd(items, { id: 'b', name: 'Bolso', price: 950, currency: 'CUP' });
    expect(cartCount(items)).toBe(3);
    expect(cartTotal(items)).toBe(2150);
    items = cartSetQty(items, 'b', 0);
    expect(items).toHaveLength(1);
  });

  it('formatea dinero con puntos de miles y el texto del pedido', () => {
    expect(formatMoney(1200, 'CUP')).toBe('1.200 CUP');
    const text = orderText('Pequemodas', [{ id: 'a', name: 'Gorra', price: 600, currency: 'CUP', qty: 2 }]);
    expect(text).toContain('Pedido para Pequemodas');
    expect(text).toContain('Total: 1.200 CUP');
  });
});

describe('seguridad de enlaces e imágenes', () => {
  it('solo acepta http(s), correo y teléfono', () => {
    expect(safeUrl('https://wa.me/5350000000')).toBe('https://wa.me/5350000000');
    expect(safeUrl('mailto:a@b.co')).toBe('mailto:a@b.co');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('/relativo')).toBeNull();
    expect(safeUrl('data:text/html,hola')).toBeNull();
  });

  it('solo acepta imágenes en línea o https', () => {
    expect(safeImage('data:image/png;base64,iVBORw0KGgo=')).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(safeImage('data:image/svg+xml;base64,PHN2Zz4=')).toBe('');
    expect(safeImage('https://ejemplo.com/a.jpg')).toBe('https://ejemplo.com/a.jpg');
    expect(safeImage('javascript:1')).toBe('');
  });
});

describe('lectura de documentos guardados', () => {
  it('rechaza formatos viejos y acepta el v2', () => {
    expect(parseDoc({ brand: { name: 'x' } })).toBeNull();
    expect(parseDoc(demoDoc('X'))?.name).toBe('X');
  });

  it('quita teléfonos con letras y objetos sin posición', () => {
    const doc = demoDoc('X');
    const raw = JSON.parse(JSON.stringify({ ...doc, whatsapp: '+53 (5) 000-0000' }));
    raw.pages[0].objects.push({ type: 'texto' });
    const parsed = parseDoc(raw);
    expect(parsed?.whatsapp).toBe('5350000000');
    expect(parsed?.pages[0].objects.every((o) => Number.isFinite(o.x))).toBe(true);
  });
});
