import { describe, expect, it } from 'vitest';
import {
  CANVAS_W,
  MAX_OBJECTS,
  addObject,
  alignObjects,
  blankDoc,
  cartAdd,
  cartCount,
  cartSetQty,
  cartTotal,
  cleanSlug,
  commitHistory,
  createHistory,
  createFlowGroup,
  normalizeFlowGroups,
  normalizeDeviceRect,
  normalizeProductOptions,
  normalizeProductCategory,
  productSearchKey,
  productCartEntry,
  defaultDeviceRect,
  setDeviceLayout,
  demoDoc,
  duplicateObject,
  duplicatePage,
  MAX_PAGES,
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
  type TextoObj, BLOQUE_KINDS, BLOQUE_INFO, type BloqueObj } from './catalogModel';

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

// ---------- v3: alineación, cuadrícula, tipos nuevos y datos antiguos ----------
import { ICON_KEYS, ICON_PATHS, GRID, normalizeObject, snapGrid, snapMove } from './catalogModel';

describe('alineación inteligente', () => {
  const other = { x: 100, y: 200, w: 300, h: 100 };

  it('se pega al borde izquierdo de otro objeto', () => {
    const r = snapMove({ x: 103, y: 500, w: 50, h: 50 }, [other], { grid: false });
    expect(r.x).toBe(100);
    expect(r.guides.xs).toContain(100);
  });

  it('se pega al centro horizontal de la página', () => {
    const r = snapMove({ x: 497, y: 500, w: 200, h: 50 }, [], { grid: false });
    expect(r.x).toBe(500); // centro del objeto (597) se pega al centro de la página (600)
    expect(r.guides.xs).toContain(600);
  });

  it('no se pega si está lejos de cualquier referencia', () => {
    const r = snapMove({ x: 700, y: 700, w: 50, h: 50 }, [other], { grid: false });
    expect(r).toMatchObject({ x: 700, y: 700 });
    expect(r.guides).toEqual({ xs: [], ys: [] });
  });

  it('con imán activo ajusta a la cuadrícula si no hay alineación', () => {
    const r = snapMove({ x: 333, y: 517, w: 50, h: 50 }, [], { grid: true });
    expect(r.x % GRID).toBe(0);
    expect(r.y % GRID).toBe(0);
  });

  it('la alineación gana a la cuadrícula en el mismo eje', () => {
    const r = snapMove({ x: 103, y: 500, w: 50, h: 50 }, [other], { grid: true });
    expect(r.x).toBe(100);
  });

  it('snapGrid redondea a múltiplos y mantiene un tamaño mínimo', () => {
    expect(snapGrid({ x: 31, y: 49, w: 5, h: 81 })).toEqual({ x: 40, y: 40, w: GRID, h: 80 });
  });
});

describe('tipos nuevos y datos antiguos', () => {
  it('crea icono, emoji y menú hamburguesa con valores por defecto', () => {
    expect(makeObject('icono')).toMatchObject({ type: 'icono', icon: 'estrella' });
    expect(makeObject('emoji')).toMatchObject({ type: 'emoji' });
    const m = makeObject('hamburguesa');
    expect(m).toMatchObject({ type: 'hamburguesa', style: 'lineas', side: 'izquierda', anim: 'deslizar', links: [] });
  });

  it('todos los iconos tienen trazo', () => {
    for (const k of ICON_KEYS) expect(ICON_PATHS[k].length).toBeGreaterThan(5);
  });

  it('completa campos que faltan en un botón o carrito guardado antes de v3', () => {
    const b = normalizeObject({ id: 'b1', type: 'boton', x: 10, y: 10, w: 200, h: 60, label: 'Hola' } as never);
    expect(b).toMatchObject({ id: 'b1', label: 'Hola', anim: 'ninguna', accion: 'enlace' });
    const c = normalizeObject({ id: 'c1', type: 'carrito', x: 1, y: 1, w: 104, h: 104 } as never);
    expect(c).toMatchObject({ pos: 'br' });
    const f = normalizeObject({ id: 'f1', type: 'forma', x: 1, y: 1, w: 100, h: 100 } as never);
    expect(f).toMatchObject({ shape: 'rect' });
  });

  it('parseDoc acepta los tipos nuevos y descarta los desconocidos', () => {
    const d = blankDoc('Prueba');
    const withNew = addObject(d, d.homeId, makeObject('hamburguesa', { x: 10, y: 10 }));
    const raw = JSON.parse(JSON.stringify(withNew));
    raw.pages[0].objects.push({ id: 'x', type: 'desconocido', x: 1, y: 1, w: 1, h: 1 });
    const parsed = parseDoc(raw);
    expect(parsed).not.toBeNull();
    const types = parsed!.pages[0].objects.map((o) => o.type);
    expect(types).toContain('hamburguesa');
    expect(types).not.toContain('desconocido');
  });

  it('la demostración sigue siendo válida tras el cambio', () => {
    expect(parseDoc(JSON.parse(JSON.stringify(demoDoc('Demo'))))).not.toBeNull();
  });
});

describe('v4: ficha, escenas y botones', () => {
  it('convierte la animación «elevar» antigua en efecto al pasar el cursor', () => {
    const b = normalizeObject({ id: 'b2', type: 'boton', x: 1, y: 1, w: 200, h: 60, anim: 'elevar' } as never);
    expect(b).toMatchObject({ anim: 'ninguna', hover: 'elevar' });
  });

  it('descarta animaciones de botón desconocidas', () => {
    const b = normalizeObject({ id: 'b3', type: 'boton', x: 1, y: 1, w: 200, h: 60, anim: 'raro' } as never);
    expect(b).toMatchObject({ anim: 'ninguna' });
  });

  it('las escenas antiguas reciben transición por defecto', () => {
    const d = blankDoc('X');
    const raw = JSON.parse(JSON.stringify(d));
    delete raw.pages[0].transition;
    const parsed = parseDoc(raw);
    expect(parsed?.pages[0].transition).toBe('fundido');
  });

  it('guarda estilos de botón y descarta los que no tienen nombre', () => {
    const d = blankDoc('X');
    const raw = JSON.parse(JSON.stringify(d));
    raw.estilos = [{ name: 'Azul', bg: '#2563eb' }, { bg: 'sin nombre' }];
    expect(parseDoc(raw)?.estilos?.map((e) => e.name)).toEqual(['Azul']);
  });

  it('la ficha de producto se crea con sus textos por defecto', () => {
    expect(makeObject('detalle')).toMatchObject({ type: 'detalle', buttonLabel: 'Añadir al pedido', backLabel: '← Volver' });
  });
});

describe('v5: bloques y colores', () => {
  it('hay 20 bloques, cada uno con nombre y tamaño', () => {
    expect(BLOQUE_KINDS).toHaveLength(20);
    for (const k of BLOQUE_KINDS) {
      expect(BLOQUE_INFO[k].label.length).toBeGreaterThan(0);
      expect(BLOQUE_INFO[k].w).toBeGreaterThan(0);
      expect(BLOQUE_INFO[k].h).toBeGreaterThan(0);
    }
  });

  it('makeObject crea el bloque pedido con su tamaño', () => {
    const b = makeObject('bloque', { kind: 'precios', x: 10, y: 20 }) as BloqueObj;
    expect(b).toMatchObject({ type: 'bloque', kind: 'precios', x: 10, y: 20, w: BLOQUE_INFO.precios.w });
  });

  it('un tipo de bloque desconocido vuelve a «titulo»', () => {
    const b = normalizeObject({ id: 'b9', type: 'bloque', x: 1, y: 1, kind: 'raro' } as never);
    expect(b).toMatchObject({ kind: 'titulo' });
  });

  it('un producto blanco sobre blanco pasa a texto oscuro', () => {
    const p = normalizeObject({ id: 'p9', type: 'producto', x: 1, y: 1, bg: '#ffffff', color: '#ffffff' } as never);
    expect(p).toMatchObject({ color: '#111827' });
  });

  it('parseDoc conserva los bloques guardados', () => {
    const d = blankDoc('X');
    d.pages[0].objects.push(makeObject('bloque', { kind: 'banner', x: 0, y: 0 }));
    const parsed = parseDoc(JSON.parse(JSON.stringify(d)));
    expect(parsed?.pages[0].objects[0]).toMatchObject({ type: 'bloque', kind: 'banner' });
  });
});


describe('duplicar páginas', () => {
  it('genera ids nuevos y conserva enlaces externos, remapeando enlaces a la propia página', () => {
    const d = demoDoc('Tienda');
    const source = d.pages[0];
    const r = duplicatePage(d, source.id);
    expect(r.id).not.toBeNull();
    const copy = r.doc.pages.find(p => p.id === r.id)!;
    expect(copy.slug).not.toBe(source.slug);
    expect(copy.objects.map(o => o.id)).not.toEqual(source.objects.map(o => o.id));
    expect(r.doc.homeId).toBe(d.homeId);
    const nav = copy.objects.find(o => o.type === 'navbar');
    expect(nav?.type).toBe('navbar');
    if (nav?.type === 'navbar') {
      expect(nav.links[0].link).toEqual({ type: 'page', pageId: copy.id });
      expect(nav.links[1].link).toEqual({ type: 'page', pageId: d.pages[1].id });
      const original = source.objects.find(o => o.type === 'navbar');
      expect(original?.type === 'navbar' && nav.links[0].id).not.toBe(original?.type === 'navbar' && original.links[0].id);
    }
    expect(d.pages.length).toBe(2);
  });
  it('no cambia el documento si falta la página o se alcanza el máximo', () => {
    const d = blankDoc();
    expect(duplicatePage(d, 'no-existe')).toEqual({doc:d,id:null});
    const full = { ...d, pages: Array.from({length:MAX_PAGES}, (_,i) => ({...d.pages[0],id:`p${i}`})) };
    expect(duplicatePage(full, 'p0')).toEqual({doc:full,id:null});
  });
});


describe('capas y alineación múltiple', () => {
  const build = () => {
    const d = blankDoc();
    const p = d.pages[0];
    const a = { ...makeObject('texto'), id:'a', x:10, y:20, w:100, h:50 };
    const b = { ...makeObject('texto'), id:'b', x:250, y:120, w:150, h:50 };
    const c = { ...makeObject('texto'), id:'c', x:500, y:220, w:100, h:50 };
    return { ...d, pages:[{ ...p, objects:[a,b,c] }] };
  };
  it('alinea los bordes sin modificar otros objetos ni el documento original', () => {
    const d=build(); const r=alignObjects(d,d.homeId,['a','b'],'left');
    expect(r.pages[0].objects.map(o=>o.x)).toEqual([10,10,500]);
    expect(d.pages[0].objects[1].x).toBe(250);
  });
  it('distribuye espacios uniformes y necesita al menos tres objetos', () => {
    const d=build(); const r=alignObjects(d,d.homeId,['a','b','c'],'distribute-x');
    expect(r.pages[0].objects.map(o=>o.x)).toEqual([10,230,500]);
    expect(alignObjects(d,d.homeId,['a','b'],'distribute-x')).toBe(d);
  });
  it('excluye objetos bloqueados u ocultos', () => {
    const d=build(); d.pages[0].objects[1].locked=true;
    expect(alignObjects(d,d.homeId,['a','b'],'left')).toBe(d);
    d.pages[0].objects[1].locked=false; d.pages[0].objects[1].hidden=true;
    expect(alignObjects(d,d.homeId,['a','b'],'left')).toBe(d);
  });
  it('conserva oculto y bloqueado al leer un documento guardado', () => {
    const d=build(); d.pages[0].objects[0].hidden=true; d.pages[0].objects[0].locked=true;
    expect(parseDoc(JSON.parse(JSON.stringify(d)))?.pages[0].objects[0]).toMatchObject({hidden:true,locked:true});
  });
});


describe('ajustes de dispositivos', () => {
  it('conserva ajustes válidos al guardar y leer sin cambiar la geometría original', () => {
    const d=blankDoc();
    const o=makeObject('texto');
    o.responsive={mobile:{hidden:true},tablet:{width:50,order:'first'}};
    d.pages[0].objects=[o];
    const loaded=parseDoc(JSON.parse(JSON.stringify(d)))!;
    expect(loaded.pages[0].objects[0]).toMatchObject({x:o.x,y:o.y,w:o.w,h:o.h,responsive:o.responsive});
  });
  it('descarta valores no admitidos al leer catálogos externos', () => {
    const d=blankDoc();
    const o=makeObject('texto');
    d.pages[0].objects=[o];
    const raw=JSON.parse(JSON.stringify(d));
    raw.pages[0].objects[0].responsive={mobile:{hidden:'true',width:9999,order:'unknown'}};
    const parsed=parseDoc(raw)!;
    expect(parsed.pages[0].objects[0].responsive?.mobile).toEqual({});
  });
});


describe('contenedores inteligentes', () => {
  const fixture = () => {
    const d=blankDoc();
    d.pages[0].objects=[{...makeObject('texto'),id:'a'},{...makeObject('texto'),id:'b'},{...makeObject('fondo'),id:'f'}];
    return d;
  };
  it('crea grupo válido sin cambiar geometría ni permitir pertenencia doble', () => {
    const d=fixture();const r=createFlowGroup(d,d.homeId,['a','b']);
    expect(r.id).not.toBeNull();expect(r.doc.pages[0].flowGroups?.[0].objectIds).toEqual(['a','b']);
    expect(r.doc.pages[0].objects).toEqual(d.pages[0].objects);
    expect(createFlowGroup(r.doc,d.homeId,['a','b']).id).toBeNull();
    expect(createFlowGroup(d,d.homeId,['a','f']).id).toBeNull();
  });
  it('conserva grupos al guardar, remapea sus miembros al duplicar y los limpia al borrar', () => {
    const d=fixture(); const r=createFlowGroup(d,d.homeId,['a','b']);
    const loaded=parseDoc(JSON.parse(JSON.stringify(r.doc)))!;
    expect(loaded.pages[0].flowGroups?.[0].objectIds).toEqual(['a','b']);
    const cp=duplicatePage(loaded,d.homeId); const page=cp.doc.pages.find(p=>p.id===cp.id)!;
    expect(page.flowGroups?.[0].objectIds).toEqual(page.objects.slice(0,2).map(o=>o.id));
    expect(page.flowGroups?.[0].id).not.toBe(loaded.pages[0].flowGroups?.[0].id);
    const after=removeObject(loaded,d.homeId,'a');expect(after.pages[0].flowGroups).toEqual([]);
  });
  it('descarta referencias desconocidas y normaliza configuraciones inseguras', () => {
    const d=fixture(); const groups=normalizeFlowGroups([
      {id:'g1',name:'Grupo',objectIds:['a','b','no-existe','f','a'],direction:'mal',gap:999},
      {id:'g2',objectIds:['a','b'],direction:'row',gap:5},
    ],d.pages[0].objects);
    expect(groups).toEqual([{id:'g1',name:'Grupo',objectIds:['a','b'],direction:'column',gap:48}]);
  });
});


describe('base de geometría independiente por dispositivo', () => {
  it('rechaza valores incompletos o no finitos y limita el rectángulo al ancho del dispositivo', () => {
    expect(normalizeDeviceRect({ x: 0, y: 0, w: NaN, h: 100 }, 'mobile')).toBeUndefined();
    expect(normalizeDeviceRect({ x: 390, y: -8, w: 2000, h: 9999 }, 'mobile')).toEqual({ x: 0, y: 0, w: 390, h: 6000 });
    expect(normalizeDeviceRect({ x: 740, y: 100, w: 100, h: 80 }, 'tablet')).toEqual({ x: 668, y: 100, w: 100, h: 80 });
  });
  it('mantiene coordenadas móviles y tabletas separadas del escritorio al guardar y duplicar', () => {
    const d=blankDoc(); const o=makeObject('texto');
    const mobile={x:12,y:30,w:160,h:60}; const tablet={x:40,y:90,w:400,h:100};
    d.pages[0].objects=[{...o,responsive:{mobile:{rect:mobile},tablet:{rect:tablet}}}];
    d.pages[0].deviceLayout={mobile:'free',tablet:'free'};
    const loaded=parseDoc(JSON.parse(JSON.stringify(d)))!;
    expect(loaded.pages[0].objects[0].responsive?.mobile?.rect).toEqual(mobile);
    expect(loaded.pages[0].objects[0].responsive?.tablet?.rect).toEqual(tablet);
    expect(loaded.pages[0].objects[0].x).toBe(o.x);
    const cp=duplicatePage(loaded,d.homeId).doc.pages[1];
    expect(cp.deviceLayout).toEqual({mobile:'free',tablet:'free'});
    expect(cp.objects[0].responsive?.mobile?.rect).toEqual(mobile);
    expect(defaultDeviceRect(o,'mobile').w).toBeLessThanOrEqual(390);
  });
  it('descarta modos y geometrías inválidos sin activar lienzo libre', () => {
    const d=blankDoc();const raw=JSON.parse(JSON.stringify(d));
    raw.pages[0].deviceLayout={mobile:'invalid',tablet:'free',desktop:'free'};
    raw.pages[0].objects=[{...makeObject('texto'),responsive:{mobile:{rect:{x:0,y:0,w:'100',h:30}}}}];
    const loaded=parseDoc(raw)!;expect(loaded.pages[0].deviceLayout).toEqual({tablet:'free'});
    expect(loaded.pages[0].objects[0].responsive?.mobile?.rect).toBeUndefined();
  });
});


describe('activar y desactivar modo libre', () => {
  it('inicializa y conserva geometría independiente al volver a automático', () => {
    const doc=blankDoc(); const text=makeObject('texto'); const cart=makeObject('carrito');
    doc.pages[0].objects=[text,cart]; const page=doc.homeId;
    const a=setDeviceLayout(doc,page,'mobile',true);
    expect(a.pages[0].deviceLayout?.mobile).toBe('free');
    expect(a.pages[0].objects[0].responsive?.mobile?.rect).toEqual(defaultDeviceRect(text,'mobile'));
    expect(a.pages[0].objects[1].responsive).toBeUndefined();
    expect(doc.pages[0].objects[0].responsive).toBeUndefined();
    const b=setDeviceLayout(a,page,'mobile',false);
    const c=setDeviceLayout(b,page,'mobile',true);
    expect(b.pages[0].deviceLayout?.mobile).toBeUndefined();
    expect(c.pages[0].objects[0].responsive?.mobile?.rect).toEqual(a.pages[0].objects[0].responsive?.mobile?.rect);
    const added=addObject(c,page,makeObject('boton'));
    expect(added.pages[0].objects.at(-1)?.responsive?.mobile?.rect).toBeDefined();
    const dup=duplicateObject(added,page,added.pages[0].objects.at(-1)!.id);
    const original=added.pages[0].objects.at(-1)!.responsive!.mobile!.rect!;
    const copy=dup.doc.pages[0].objects.at(-1)!.responsive!.mobile!.rect!;
    expect(copy.y).toBe(original.y+12);
  });
});


describe('galería y oferta de producto', () => {
  it('mantiene los datos válidos y limita las fotos adicionales a cuatro', () => {
    const doc=blankDoc();const o=makeObject('producto');if(o.type!=='producto') throw Error('producto esperado');
    doc.pages[0].objects=[{...o,gallery:['https://example.com/a.png','javascript:alert(1)','https://example.com/b.png','https://example.com/c.png','https://example.com/d.png','https://example.com/e.png'],previousPrice:2000,badge:'oferta'}];
    const parsed=parseDoc(JSON.parse(JSON.stringify(doc)))!.pages[0].objects[0];
    expect(parsed.type).toBe('producto');if(parsed.type!=='producto') return;
    expect(parsed.gallery).toEqual(['https://example.com/a.png','https://example.com/b.png','https://example.com/c.png','https://example.com/d.png']);
    expect(parsed.previousPrice).toBe(2000);expect(parsed.badge).toBe('oferta');
    const copy=duplicateObject(parseDoc(JSON.parse(JSON.stringify(doc)))!,doc.homeId,parsed.id).doc.pages[0].objects.at(-1)!;
    expect(copy.type==='producto' && copy.gallery).toEqual(parsed.gallery);
  });
  it('descarta precio anterior y etiqueta inválidos y acepta productos antiguos', () => {
    const doc=blankDoc();const old=makeObject('producto');
    const raw=JSON.parse(JSON.stringify(doc));raw.pages[0].objects=[{...old,previousPrice:-5,badge:'inventado',gallery:['javascript:alert(1)']}];
    const p=parseDoc(raw)!.pages[0].objects[0];if(p.type!=='producto') throw Error('producto esperado');
    expect(p.previousPrice).toBeUndefined();expect(p.badge).toBeUndefined();expect(p.gallery).toEqual([]);
    raw.pages[0].objects=[old];expect(parseDoc(raw)!.pages[0].objects[0].type).toBe('producto');
  });
});


describe('tallas y colores del producto', () => {
  it('limita y normaliza opciones con compatibilidad de documentos antiguos', () => {
    expect(normalizeProductOptions([' S ', 's','M', '', 8, 'Rojo\nclaro'])).toEqual(['S','M','Rojo claro']);
    expect(normalizeProductOptions(Array.from({length:20},(_,i)=>`T${i}`))).toHaveLength(12);
    const doc=blankDoc();const old=makeObject('producto');doc.pages[0].objects=[old];
    const p=parseDoc(JSON.parse(JSON.stringify(doc)))!.pages[0].objects[0];
    if(p.type!=='producto') throw Error('producto');expect(p.sizes).toEqual([]);expect(p.colors).toEqual([]);
  });
  it('requiere selecciones válidas y separa combinaciones en el carrito y pedido', () => {
    const p=makeObject('producto');if(p.type!=='producto') throw Error('producto');
    p.name='Camiseta';p.price=600;p.sizes=['S','M'];p.colors=['Rojo','Azul'];
    expect(productCartEntry(p,'','')).toBeNull();expect(productCartEntry(p,'S','no')).toBeNull();
    const red=productCartEntry(p,'S','Rojo')!,blue=productCartEntry(p,'S','Azul')!;
    expect(red.id).not.toBe(blue.id);let cart=cartAdd([],red);cart=cartAdd(cart,blue);cart=cartAdd(cart,red);
    expect(cart).toHaveLength(2);expect(cart[0].qty).toBe(2);expect(cartTotal(cart)).toBe(1800);
    expect(orderText('Tienda',cart)).toContain('Talla: S, Color: Rojo');
    delete p.sizes;delete p.colors;expect(productCartEntry(p,'','')?.id).toBe(p.id);
  });
});


describe('búsqueda y categorías de producto', () => {
  it('ignora tildes, espacios y mayúsculas al comparar', () => {
    expect(productSearchKey('  CAMISÉTA   Básica ')).toBe('camiseta basica');
    expect(productSearchKey(undefined)).toBe('');
  });
  it('limita y limpia categorías, y las conserva al duplicar', () => {
    expect(normalizeProductCategory('  Ropa\n infantil  ')).toBe('Ropa infantil');
    expect(normalizeProductCategory('a'.repeat(80))).toHaveLength(40);
    const d=blankDoc();const obj=makeObject('producto');if(obj.type!=='producto')throw Error('producto');
    d.pages[0].objects=[{...obj,category:' Ropa  '}];d.pages[0].productFilters=true;
    const loaded=parseDoc(JSON.parse(JSON.stringify(d)))!;
    const parsed=loaded.pages[0].objects[0];if(parsed.type!=='producto')throw Error('producto');
    expect(parsed.category).toBe('Ropa');expect(loaded.pages[0].productFilters).toBe(true);
    const copied=duplicatePage(loaded,loaded.homeId).doc.pages[1];expect(copied.productFilters).toBe(true);
    expect(copied.objects[0].type==='producto' && copied.objects[0].category).toBe('Ropa');
  });
  it('los documentos antiguos y opciones inválidas no activan filtros', () => {
    const raw=JSON.parse(JSON.stringify(blankDoc()));raw.pages[0].productFilters='true';
    expect(parseDoc(raw)!.pages[0].productFilters).toBe(false);
    delete raw.pages[0].productFilters;expect(parseDoc(raw)!.pages[0].productFilters).toBe(false);
  });
});


describe('cuadrícula automática de productos', () => {
  it('permite una cuadrícula por página, pero copiar página conserva una cuadrícula', () => {
    const d=blankDoc();const grid=makeObject('cuadricula');
    const withGrid=addObject(d,d.homeId,grid);const again=addObject(withGrid,d.homeId,makeObject('cuadricula'));
    expect(again.pages[0].objects).toHaveLength(1);
    expect(duplicateObject(withGrid,d.homeId,grid.id).id).toBeNull();
    const copied=duplicatePage(withGrid,d.homeId).doc.pages[1];expect(copied.objects).toHaveLength(1);expect(copied.objects[0].type).toBe('cuadricula');expect(copied.objects[0].id).not.toBe(grid.id);
    expect(removeObject(withGrid,d.homeId,grid.id).pages[0].objects).toEqual([]);
  });
  it('valida columnas al importar y conserva productos de la página', () => {
    const d=blankDoc();const g=makeObject('cuadricula');const p=makeObject('producto');
    const raw=JSON.parse(JSON.stringify(d));raw.pages[0].objects=[{...g,columns:999},p];
    const parsed=parseDoc(raw)!.pages[0];const grid=parsed.objects[0];
    expect(grid.type==='cuadricula' && grid.columns).toBe(3);expect(parsed.objects[1].type).toBe('producto');
  });
});


describe('preguntas desplegables', () => {
  it('crea preguntas editables y conserva los datos al guardar y duplicar', () => {
    const d=blankDoc();const faq=makeObject('faq_lista');
    if(faq.type!=='faq_lista')throw Error('tipo incorrecto');expect(faq.items).toHaveLength(2);
    faq.items[0]={question:'¿Envían?',answer:'Sí, en 24 horas.'};
    const doc=addObject(d,d.homeId,faq);const loaded=parseDoc(JSON.parse(JSON.stringify(doc)))!;
    const parsed=loaded.pages[0].objects[0];if(parsed.type!=='faq_lista')throw Error('tipo incorrecto');
    expect(parsed.items[0]).toEqual({question:'¿Envían?',answer:'Sí, en 24 horas.'});
    const copy=duplicatePage(loaded,loaded.homeId).doc.pages[1].objects[0];
    expect(copy.type==='faq_lista' && copy.items).toEqual(parsed.items);expect(copy.id).not.toBe(parsed.id);
  });
  it('limita cantidad y longitud y descarta elementos malformados', () => {
    const d=blankDoc();const f=makeObject('faq_lista');const raw=JSON.parse(JSON.stringify(d));
    raw.pages[0].objects=[{...f,title:'t'.repeat(120),items:[null,{question:7,answer:'no'},...Array.from({length:15},()=>({question:'q'.repeat(200),answer:'a'.repeat(900)}))]}];
    const item=parseDoc(raw)!.pages[0].objects[0];if(item.type!=='faq_lista')throw Error('tipo incorrecto');
    expect(item.title.length).toBe(100);expect(item.items).toHaveLength(10);expect(item.items[0].question.length).toBe(160);expect(item.items[0].answer.length).toBe(800);
  });
});
