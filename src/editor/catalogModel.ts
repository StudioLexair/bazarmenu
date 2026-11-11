// Modelo del catálogo (lienzo libre, v2). Lo usan el editor, la vista previa y la página pública.
// Las posiciones y tamaños van en «unidades de diseño» (lienzo de CANVAS_W de ancho) y se escalan al ancho de pantalla.
// Sin IA: todo lo coloca y lo cambia la persona.

export const CANVAS_W = 1200;
export const MIN_W = 40;
export const MIN_H = 24;
export const MAX_PAGES = 12;
export const MAX_OBJECTS = 150;
export const MAX_NAV_LINKS = 8;
export const MAX_DOC_CHARS = 950_000; // la función acepta hasta 1 000 000 caracteres (con imágenes)
export const DOC_VERSION = 2 as const;
export const DRAFT_KEY = 'lx_catalogo_v2';
export const TTL_MS = 24 * 60 * 60 * 1000;
export const HISTORY_LIMIT = 100;

export type Align = 'left' | 'center' | 'right';
export type Fit = 'cover' | 'contain';
export type FontKey = 'sans' | 'serif' | 'mono' | 'bold' | 'hand';
export const FONTS: Record<FontKey, { label: string; css: string }> = {
  sans: { label: 'Moderna', css: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  serif: { label: 'Clásica', css: 'Georgia, "Times New Roman", serif' },
  mono: { label: 'Código', css: 'ui-monospace, Consolas, monospace' },
  bold: { label: 'Gruesa', css: '"Arial Black", Impact, sans-serif' },
  hand: { label: 'Manuscrita', css: '"Segoe Script", "Brush Script MT", cursive' },
};

export type Link = { type: 'none' } | { type: 'page'; pageId: string } | { type: 'url'; url: string };

type Base = { id: string; x: number; y: number; w: number; h: number };
export type FondoObj = Base & { type: 'fondo'; color: string; image: string; fit: Fit; overlay: number };
export type TextoObj = Base & { type: 'texto'; text: string; font: FontKey; size: number; bold: boolean; italic: boolean; color: string; align: Align };
export type ImagenObj = Base & { type: 'imagen'; src: string; fit: Fit; radius: number; link: Link };
export type BotonObj = Base & { type: 'boton'; label: string; bg: string; color: string; radius: number; size: number; link: Link };
export type NavItem = { id: string; label: string; link: Link };
export type NavObj = Base & { type: 'navbar'; brand: string; bg: string; color: string; links: NavItem[] };
export type FormaObj = Base & { type: 'forma'; fill: string; radius: number };
export type ProductoObj = Base & { type: 'producto'; name: string; price: number; currency: string; note: string; image: string; bg: string; color: string; accent: string };
export type CarritoObj = Base & { type: 'carrito'; bg: string; color: string };
export type CatalogObj = FondoObj | TextoObj | ImagenObj | BotonObj | NavObj | FormaObj | ProductoObj | CarritoObj;
export type ObjType = CatalogObj['type'];

export type Page = { id: string; name: string; slug: string; bg: string; height: number; objects: CatalogObj[] };
export type CatalogDoc = { v: typeof DOC_VERSION; name: string; whatsapp: string; homeId: string; pages: Page[] };

export const OBJECT_LABELS: Record<ObjType, string> = {
  fondo: 'Fondo',
  texto: 'Texto',
  imagen: 'Imagen',
  boton: 'Botón',
  navbar: 'Menú',
  forma: 'Forma',
  producto: 'Producto',
  carrito: 'Carrito',
};

export const PALETTE = ['#2563eb', '#0ea5b7', '#16a34a', '#f59e0b', '#ef4444', '#8b5cf6', '#db2777', '#111827', '#ffffff'];

// ---------- Identificadores y nombres ----------

export function newId(prefix = 'o'): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** Nombre de enlace: minúsculas, sin tildes, espacios a guion. Permite _ y -. */
export function cleanSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/_{2,}/g, '_')
    .replace(/^[-_]+/, '')
    .replace(/-+$/, '')
    .slice(0, 40);
}

/** Motivo por el que un nombre no sirve (null si sirve). Solo mira el formato; la disponibilidad la comprueba el servidor. */
export function slugProblem(slug: string): string | null {
  if (slug.length < 3) return 'Usa al menos 3 letras o números.';
  if (!/^[a-z0-9]/.test(slug)) return 'Empieza con una letra o un número.';
  if (/^s\d{2}-/.test(slug)) return 'Ese nombre no está disponible. Prueba otro.';
  if (RESERVED_SLUGS.has(slug)) return 'Ese nombre está reservado. Prueba otro.';
  return null;
}

export const RESERVED_SLUGS = new Set([
  'admin', 'api', 'editor', 'catalogo', 'colaboradores', 'embajadores', 'login', 'registro', 'planes',
  'servicios', 'proceso', 'contacto', 'preguntas', 'condiciones', 'resumen', 'portafolio', 'inicio',
  'studiolexair', 'lexair', 'soporte', 'ayuda', 'admin-panel', 'www', 'mail', 'static', 'assets',
]);

/** Sugerencias si el nombre ya está en uso: añadir _ o un número. */
export function suggestSlugs(slug: string): string[] {
  const base = slug.slice(0, 34);
  return [`${base}_2`, `${base}_3`, `${base}_shop`];
}

/** Nombre de página para enlaces internos (sin tildes ni espacios). */
export function pageSlugFor(name: string, taken: string[]): string {
  const base = cleanSlug(name).replace(/_/g, '-') || 'pagina';
  let s = base;
  let n = 2;
  while (taken.includes(s)) s = `${base}-${n++}`;
  return s;
}

// ---------- Objetos nuevos ----------

export function makeObject(type: ObjType, opts: { x?: number; y?: number; bizName?: string } = {}): CatalogObj {
  const id = newId();
  const x = opts.x ?? 0;
  const y = opts.y ?? 0;
  switch (type) {
    case 'fondo':
      return { id, type, x: 0, y: 0, w: CANVAS_W, h: 720, color: '#ffffff', image: '', fit: 'cover', overlay: 0 };
    case 'texto':
      return { id, type, x, y, w: 520, h: 120, text: 'Escribe aquí', font: 'sans', size: 56, bold: true, italic: false, color: '#111827', align: 'left' };
    case 'imagen':
      return { id, type, x, y, w: 420, h: 300, src: '', fit: 'cover', radius: 16, link: { type: 'none' } };
    case 'boton':
      return { id, type, x, y, w: 300, h: 80, label: 'Botón', bg: '#2563eb', color: '#ffffff', radius: 999, size: 30, link: { type: 'none' } };
    case 'navbar':
      return { id, type, x: 0, y: 0, w: CANVAS_W, h: 96, brand: opts.bizName || 'Mi negocio', bg: '#ffffff', color: '#111827', links: [] };
    case 'forma':
      return { id, type, x, y, w: 320, h: 200, fill: '#dbeafe', radius: 24 };
    case 'producto':
      return { id, type, x, y, w: 320, h: 440, name: 'Producto', price: 0, currency: 'CUP', note: '', image: '', bg: '#ffffff', color: '#111827', accent: '#2563eb' };
    case 'carrito':
      return { id, type, x, y, w: 104, h: 104, bg: '#2563eb', color: '#ffffff' };
  }
}

/** Ubicación por defecto de un objeto nuevo: centro horizontal, debajo de lo que ya hay. */
export function defaultSpot(page: Page, type: ObjType): { x: number; y: number } {
  const probe = makeObject(type);
  const bottom = page.objects.reduce((m, o) => (o.type === 'fondo' ? m : Math.max(m, o.y + o.h)), 0);
  return { x: Math.round((CANVAS_W - probe.w) / 2), y: bottom ? bottom + 40 : 120 };
}

// ---------- Páginas y documentos ----------

export function makePage(name: string, taken: string[]): Page {
  return { id: newId('p'), name, slug: pageSlugFor(name, taken), bg: '#ffffff', height: 900, objects: [] };
}

/** Documento en blanco: una sola página vacía (lienzo blanco). */
export function blankDoc(name = 'Mi negocio'): CatalogDoc {
  const home = makePage('Inicio', []);
  return { v: DOC_VERSION, name, whatsapp: '', homeId: home.id, pages: [home] };
}

/** Catálogo de demostración: inicio con menú, portada, productos, botón a otra página y carrito. */
export function demoDoc(name = 'Pequemodas'): CatalogDoc {
  const home = makePage('Inicio', []);
  const shop = makePage('Catálogo', [home.slug]);
  const products: ProductoObj[] = [
    { ...(makeObject('producto') as ProductoObj), name: 'Camiseta básica', price: 1200, note: 'Algodón, varias tallas', x: 120, y: 700, accent: '#2563eb' },
    { ...(makeObject('producto') as ProductoObj), name: 'Gorra', price: 600, note: 'Ajustable', x: 470, y: 700, accent: '#0ea5b7' },
    { ...(makeObject('producto') as ProductoObj), name: 'Bolso de tela', price: 950, note: 'Reforzado', x: 820, y: 700, accent: '#f59e0b' },
  ];
  const nav = makeObject('navbar', { bizName: name }) as NavObj;
  nav.links = [
    { id: newId('l'), label: 'Inicio', link: { type: 'page', pageId: home.id } },
    { id: newId('l'), label: 'Catálogo', link: { type: 'page', pageId: shop.id } },
  ];
  const hero = makeObject('texto', { x: 120, y: 200 }) as TextoObj;
  Object.assign(hero, { text: `${name}, en línea`, size: 72, w: 900, h: 110 });
  const sub = makeObject('texto', { x: 120, y: 330 }) as TextoObj;
  Object.assign(sub, { text: 'Catálogo, pedidos y atención por WhatsApp desde un mismo lugar.', size: 30, bold: false, color: '#475569', w: 900, h: 60 });
  const btn = makeObject('boton', { x: 120, y: 430 }) as BotonObj;
  Object.assign(btn, { label: 'Ver catálogo', link: { type: 'page', pageId: shop.id } });
  const band = makeObject('forma', { x: 0, y: 0 }) as FormaObj;
  Object.assign(band, { x: 0, y: 0, w: CANVAS_W, h: 640, fill: '#eef4ff', radius: 0 });
  const bg = makeObject('fondo') as FondoObj;
  const cart = makeObject('carrito', { x: 1040, y: 130 }) as CarritoObj;
  home.objects = [bg, band, nav, hero, sub, btn, ...products, cart];

  // Pestaña «Catálogo»: mismo menú, tarjetas y carrito; botón para volver al inicio.
  const nav2 = { ...nav, id: newId('o'), links: nav.links.map((l) => ({ ...l, id: newId('l') })) } as NavObj;
  nav2.links[0] = { ...nav2.links[0], link: { type: 'page', pageId: home.id } };
  nav2.links[1] = { ...nav2.links[1], link: { type: 'page', pageId: shop.id } };
  const title = makeObject('texto', { x: 120, y: 160 }) as TextoObj;
  Object.assign(title, { text: 'Catálogo', size: 60, w: 900, h: 90 });
  const back = makeObject('boton', { x: 120, y: 280 }) as BotonObj;
  Object.assign(back, { label: 'Volver al inicio', bg: '#111827', link: { type: 'page', pageId: home.id } });
  const shopProducts = products.map((p, i) => ({ ...p, id: newId('o'), x: 120 + (i % 3) * 350, y: 400 + Math.floor(i / 3) * 480 }));
  const cart2 = makeObject('carrito', { x: 1040, y: 130 }) as CarritoObj;
  shop.objects = [makeObject('fondo'), nav2, title, back, ...shopProducts, cart2];
  shop.height = 1300;
  return { v: DOC_VERSION, name, whatsapp: '', homeId: home.id, pages: [home, shop] };
}

export function findPage(doc: CatalogDoc, pageId: string): Page | undefined {
  return doc.pages.find((p) => p.id === pageId);
}

export function homePage(doc: CatalogDoc): Page {
  return findPage(doc, doc.homeId) ?? doc.pages[0];
}

/** Altura real de la página: la configurada o la del objeto más bajo (lo que quede debajo sigue visible). */
export function pageHeight(page: Page): number {
  const bottom = page.objects.reduce((m, o) => Math.max(m, o.y + o.h), 0);
  return Math.max(page.height, bottom + 80);
}

// ---------- Cambios inmutables ----------

export function updatePage(doc: CatalogDoc, pageId: string, fn: (p: Page) => Page): CatalogDoc {
  return { ...doc, pages: doc.pages.map((p) => (p.id === pageId ? fn(p) : p)) };
}

export function updateObject(doc: CatalogDoc, pageId: string, objId: string, patch: Partial<CatalogObj>): CatalogDoc {
  return updatePage(doc, pageId, (p) => ({
    ...p,
    objects: p.objects.map((o) => (o.id === objId ? ({ ...o, ...patch } as CatalogObj) : o)),
  }));
}

export function addObject(doc: CatalogDoc, pageId: string, obj: CatalogObj): CatalogDoc {
  return updatePage(doc, pageId, (p) => {
    if (p.objects.length >= MAX_OBJECTS) return p;
    // El fondo va al fondo (debajo de todo); el resto, encima.
    const objects = obj.type === 'fondo' ? [obj, ...p.objects] : [...p.objects, obj];
    return { ...p, objects };
  });
}

export function removeObject(doc: CatalogDoc, pageId: string, objId: string): CatalogDoc {
  return updatePage(doc, pageId, (p) => ({ ...p, objects: p.objects.filter((o) => o.id !== objId) }));
}

export function duplicateObject(doc: CatalogDoc, pageId: string, objId: string): { doc: CatalogDoc; id: string | null } {
  const page = findPage(doc, pageId);
  const src = page?.objects.find((o) => o.id === objId);
  if (!page || !src || page.objects.length >= MAX_OBJECTS) return { doc, id: null };
  const copy = { ...src, id: newId(), x: Math.min(CANVAS_W - src.w, src.x + 24), y: src.y + 24 } as CatalogObj;
  if (copy.type === 'navbar') copy.links = copy.links.map((l) => ({ ...l, id: newId('l') }));
  if (copy.type === 'fondo') return { doc: updatePage(doc, pageId, (p) => ({ ...p, objects: [copy, ...p.objects] })), id: copy.id };
  return { doc: updatePage(doc, pageId, (p) => ({ ...p, objects: [...p.objects, copy] })), id: copy.id };
}

/** Orden de capas: dir -1 baja una posición (más atrás), +1 sube, 'front' y 'back' al extremo. */
export function reorderLayer(doc: CatalogDoc, pageId: string, objId: string, dir: -1 | 1 | 'front' | 'back'): CatalogDoc {
  return updatePage(doc, pageId, (p) => {
    const list = [...p.objects];
    const i = list.findIndex((o) => o.id === objId);
    if (i < 0) return p;
    const [item] = list.splice(i, 1);
    let j: number;
    if (dir === 'front') j = list.length;
    else if (dir === 'back') j = 0;
    else j = Math.min(list.length, Math.max(0, i + dir));
    list.splice(j, 0, item);
    return { ...p, objects: list };
  });
}

/** Mantiene el objeto dentro del lienzo y con tamaño mínimo. */
export function fitRect(o: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } {
  const w = Math.min(CANVAS_W, Math.max(MIN_W, Math.round(o.w)));
  const h = Math.max(MIN_H, Math.round(o.h));
  const x = Math.min(CANVAS_W - w, Math.max(0, Math.round(o.x)));
  const y = Math.max(0, Math.round(o.y));
  return { x, y, w, h };
}

export type Handle = 'nw' | 'ne' | 'sw' | 'se';

/** Redimensiona desde una esquina manteniendo la esquina opuesta fija. */
export function resizeRect(
  start: { x: number; y: number; w: number; h: number },
  handle: Handle,
  dx: number,
  dy: number,
): { x: number; y: number; w: number; h: number } {
  let { x, y, w, h } = start;
  if (handle.includes('e')) w = start.w + dx;
  if (handle.includes('w')) {
    x = start.x + dx;
    w = start.w - dx;
  }
  if (handle.includes('s')) h = start.h + dy;
  if (handle.includes('n')) {
    y = start.y + dy;
    h = start.h - dy;
  }
  // Mínimos: si se pasa, la esquina fija no se mueve.
  if (w < MIN_W) {
    if (handle.includes('w')) x = start.x + start.w - MIN_W;
    w = MIN_W;
  }
  if (h < MIN_H) {
    if (handle.includes('n')) y = start.y + start.h - MIN_H;
    h = MIN_H;
  }
  return fitRect({ x, y, w, h });
}

// ---------- Enlaces, texto y dinero ----------

/** Solo se aceptan enlaces http(s), correo, teléfono o WhatsApp. Lo demás se descarta. */
export function safeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v || v.length > 500) return null;
  if (/^(https?:\/\/|mailto:|tel:)/i.test(v)) {
    try {
      const u = new URL(v);
      if (!/^(https?:|mailto:|tel:)$/i.test(u.protocol)) return null;
      return u.href;
    } catch {
      return null;
    }
  }
  return null;
}

/** Imagen en línea: solo data URL de imagen o https. Sin scripts ni SVG. */
export function safeImage(src: string): string {
  if (typeof src !== 'string') return '';
  if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src)) return src;
  if (/^https:\/\/[^\s"'<>]+$/.test(src)) return src;
  return '';
}

export function formatMoney(amount: number, currency: string): string {
  const n = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${n.toLocaleString('de-DE')} ${currency || ''}`.trim();
}

/** Lee la validez del JSON guardado o recibido. Devuelve null si no es un catálogo v2 usable. */
export function parseDoc(raw: unknown): CatalogDoc | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<CatalogDoc>;
  if (d.v !== DOC_VERSION || typeof d.name !== 'string' || !Array.isArray(d.pages) || d.pages.length === 0) return null;
  const pages = d.pages
    .filter((p): p is Page => !!p && typeof p.id === 'string' && Array.isArray(p.objects))
    .slice(0, MAX_PAGES)
    .map((p) => ({
      ...p,
      name: String(p.name ?? 'Página'),
      slug: String(p.slug ?? 'pagina'),
      bg: typeof p.bg === 'string' ? p.bg : '#ffffff',
      height: Number.isFinite(p.height) ? p.height : 900,
      objects: p.objects.filter((o) => o && typeof o.type === 'string' && Number.isFinite(o.x) && Number.isFinite(o.y)).slice(0, MAX_OBJECTS),
    }));
  if (!pages.length) return null;
  const homeId = pages.some((p) => p.id === d.homeId) ? (d.homeId as string) : pages[0].id;
  return { v: DOC_VERSION, name: d.name, whatsapp: String(d.whatsapp ?? '').replace(/\D/g, '').slice(0, 20), homeId, pages };
}

export function docChars(doc: CatalogDoc): number {
  return JSON.stringify(doc).length;
}

// ---------- Carrito (vista pública) ----------

export type CartItem = { id: string; name: string; price: number; currency: string; qty: number };

export function cartAdd(items: CartItem[], p: Omit<CartItem, 'qty'>): CartItem[] {
  const hit = items.find((i) => i.id === p.id);
  if (hit) return items.map((i) => (i.id === p.id ? { ...i, qty: Math.min(99, i.qty + 1) } : i));
  return [...items, { ...p, qty: 1 }];
}

export function cartSetQty(items: CartItem[], id: string, qty: number): CartItem[] {
  return items.map((i) => (i.id === id ? { ...i, qty: Math.max(0, Math.min(99, qty)) } : i)).filter((i) => i.qty > 0);
}

export function cartTotal(items: CartItem[]): number {
  return items.reduce((s, i) => s + i.price * i.qty, 0);
}

export function cartCount(items: CartItem[]): number {
  return items.reduce((s, i) => s + i.qty, 0);
}

/** Texto del pedido para WhatsApp o para copiar. */
export function orderText(bizName: string, items: CartItem[]): string {
  const lines = items.map((i) => `• ${i.qty} x ${i.name} — ${formatMoney(i.price * i.qty, i.currency)}`);
  const cur = items[0]?.currency ?? '';
  return [`Pedido para ${bizName}`, ...lines, `Total: ${formatMoney(cartTotal(items), cur)}`].join('\n');
}

// ---------- Historial (deshacer / rehacer) ----------

export type History<T> = { past: T[]; present: T; future: T[] };
export function createHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] };
}
/** Cambio confirmado: entra en el historial. */
export function commitHistory<T>(h: History<T>, next: T): History<T> {
  if (next === h.present) return h;
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [] };
}
/** Cambio en curso (arrastrar, escribir): no entra en el historial hasta confirmarlo. */
export function liveHistory<T>(h: History<T>, next: T): History<T> {
  return { ...h, present: next };
}
export function undoHistory<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}
export function redoHistory<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  const [next, ...rest] = h.future;
  return { past: [...h.past, h.present], present: next, future: rest };
}

// ---------- Borrador local (24 h) ----------

type Stored = { savedAt: number; doc: CatalogDoc };

export function loadDraftDoc(storage: Pick<Storage, 'getItem' | 'removeItem'>, now = Date.now()): CatalogDoc | null {
  try {
    const raw = storage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Stored;
    if (!s || typeof s.savedAt !== 'number' || now - s.savedAt > TTL_MS) {
      storage.removeItem(DRAFT_KEY);
      return null;
    }
    return parseDoc(s.doc);
  } catch {
    return null;
  }
}

export function saveDraftDoc(storage: Pick<Storage, 'setItem'>, doc: CatalogDoc, now = Date.now()): void {
  try {
    storage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: now, doc } satisfies Stored));
  } catch {
    // Almacenamiento lleno o bloqueado: se edita igual.
  }
}

/** Quita los enlaces que apuntan a una página. Se usa al borrar esa página. */
export function unlinkPage(doc: CatalogDoc, pageId: string): CatalogDoc {
  const fix = (l: Link): Link => (l.type === 'page' && l.pageId === pageId ? { type: 'none' } : l);
  return {
    ...doc,
    pages: doc.pages
      .filter((p) => p.id !== pageId)
      .map((p) => ({
        ...p,
        objects: p.objects.map((o) => {
          if (o.type === 'boton' || o.type === 'imagen') return { ...o, link: fix(o.link) } as CatalogObj;
          if (o.type === 'navbar') return { ...o, links: o.links.map((l) => ({ ...l, link: fix(l.link) })) } as CatalogObj;
          return o;
        }),
      })),
  };
}
