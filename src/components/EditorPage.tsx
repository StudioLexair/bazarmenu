// Editor del catálogo «Diseña tu web»: lienzo libre (arrastrar, redimensionar, capas, páginas, enlaces).
// Pantalla propia que se abre en otra pestaña. Todo lo coloca la persona; el borrador queda en su navegador (24 h).
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type PointerEvent, type ReactNode } from 'react';
import { whatsappLink } from '../content';
import { setRobots } from '../lib/pageMeta';
import { submitLead } from '../lib/leads';
import '../editor/catalog.css';
import { CatalogRender } from '../editor/CatalogRender';
import { findTemplate, templateDoc } from '../editor/templates';
import { useCatalogDevice } from '../editor/useCatalogDevice';
import { WEEKDAYS, isValidZone } from '../editor/businessHours';
import { contactPhoneHref, contactEmailHref } from '../editor/contact';
import { CartDrawer, useCart } from '../editor/CatalogCart';
import { FinishDialog } from '../editor/CatalogLinkPanel';
import { parseCatalogTextImport } from '../editor/listImport';
import {
  BTN_ACTION_LABELS,
  BTN_ANIM_LABELS,
  CANVAS_W,
  DEVICE_CANVAS_WIDTH,
  defaultDeviceRect,
  normalizeDeviceRect,
  setDeviceLayout,
  HOVER_LABELS,
  MAX_STYLES,
  SHADOW_LABELS,
  TRANSITION_LABELS,
  FONTS,
  ICON_KEYS,
  ICON_PATHS,
  MAX_NAV_LINKS,
  MAX_PAGES,
  MAX_FAQ_ITEMS,
  MAX_PRODUCT_GALLERY_IMAGES,
  normalizeProductOptions,
  MENU_ANIM_LABELS,
  MENU_SIDE_LABELS,
  MENU_STYLE_LABELS,
  OBJECT_LABELS,
  PALETTE,
  SHAPE_LABELS,
  addObject,
  alignObjects,
  type AlignAction,
  blankDoc,
  cleanSlug,
  commitHistory,
  createHistory,
  createFlowGroup,
  normalizeFlowGroups,
  defaultSpot,
  demoDoc,
  duplicateObject,
  duplicatePage,
  findPage,
  fitRect,
  homePage,
  liveHistory,
  loadDraftDoc,
  makeObject,
  makePage,
  newId,
  pageHeight,
  redoHistory,
  removeObject,
  reorderLayer,
  resizeRect,
  saveDraftDoc,
  snapGrid,
  snapMove,
  undoHistory,
  unlinkPage,
  updateObject,
  updatePage,
  type Align,
  type BtnAction,
  type BtnAnim,
  type BtnHover,
  type BtnShadow,
  type CatalogDoc,
  type IconKey,
  type IconSide,
  type ProductoObj,
  type Transition,
  type ButtonStyle,
  type CatalogObj,
  type Corner,
  type Fit,
  type FontKey,
  type FormaShape,
  type Guides,
  type Handle,
  type History,
  type Link,
  type MenuAnim,
  type MenuSide,
  type MenuStyle,
  type ObjType,
  type Page,
  type ResponsiveDevice,
  type ResponsiveSettings,
  BLOQUE_KINDS,
  BLOQUE_INFO,
  type BloqueKind,
} from '../editor/catalogModel';

type Tab = 'add' | 'pages' | 'props' | 'layers' | 'biz';
type Drag = {
  kind: 'move' | 'resize';
  id: string;
  pageId: string;
  handle?: Handle;
  sx: number;
  sy: number;
  orig: { x: number; y: number; w: number; h: number };
  group?: { id: string; x: number; y: number; w: number; h: number }[];
  scale: number;
  start: CatalogDoc;
  moved: boolean;
};

const TYPES: ObjType[] = ['fondo', 'texto', 'imagen', 'boton', 'navbar', 'hamburguesa', 'forma', 'producto', 'cuadricula', 'faq_lista', 'horario', 'contacto', 'detalle', 'carrito', 'icono', 'emoji'];
const CORNERS: [Corner, string][] = [['tl', 'Arriba izquierda'], ['tr', 'Arriba derecha'], ['bl', 'Abajo izquierda'], ['br', 'Abajo derecha']];
const EMOJIS = ['🛍️', '⭐', '🔥', '✅', '🎁', '🚚', '💬', '📍', '☕', '👗', '👟', '💎', '🌟', '🎉', '💸', '❤️', '🏷️', '📦', '🧴', '🍰'];
// Iconos en SVG (no emoji: algunos sistemas no tienen esos glifos).
const SVG = (d: string) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d={d} />
  </svg>
);
const ICON: Record<ObjType, ReactNode> = {
  fondo: SVG('M3 3h18v18H3z'),
  texto: SVG('M5 5h14M12 5v14M9 19h6'),
  imagen: SVG('M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M9 9.5a1.5 1.5 0 1 0 0-.01'),
  boton: SVG('M3 9a6 6 0 0 1 6-6h6a6 6 0 0 1 0 12H9a6 6 0 0 1-6-6z'),
  navbar: SVG('M3 6h18M3 12h18M3 18h18'),
  hamburguesa: SVG('M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'),
  forma: SVG('M12 3l9 9-9 9-9-9z'),
  producto: SVG('M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2'),
  cuadricula: SVG('M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z'),
  faq_lista: SVG('M4 5h16v11H8l-4 4zM9 9a3 3 0 1 1 4 2.8V14M12 17h.01'),
  horario: SVG(ICON_PATHS.reloj),
  contacto: SVG(ICON_PATHS.telefono),
  carrito: SVG('M3 4h2l2.2 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 8H7'),
  icono: SVG(ICON_PATHS.estrella),
  emoji: SVG('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.5 10h.01M15.5 10h.01M8.5 14.5a4 4 0 0 0 7 0'),
  detalle: SVG('M4 4h16v16H4zM4 15l5-5 4 4 3-3 4 4M14 8h.01'),
  bloque: SVG('M4 6h16M4 12h10M4 18h7'),
};
const HINT: Record<ObjType, string> = {
  bloque: 'Títulos, listas, precios, banners y más',
  fondo: 'Color o imagen de fondo',
  texto: 'Títulos y párrafos',
  imagen: 'Foto o logo',
  boton: 'Acción y animación',
  navbar: 'Menú superior',
  hamburguesa: 'Menú que se despliega',
  forma: 'Cuadrado, círculo, estrella…',
  producto: 'Tarjeta; al tocarla abre la ficha',
  cuadricula: 'Organiza los productos de esta página',
  faq_lista: 'Preguntas y respuestas que se abren al tocar',
  horario: 'Días y horas con estado abierto o cerrado',
  contacto: 'Dirección, teléfono y correo con enlaces',
  detalle: 'Ficha que muestra el producto tocado',
  carrito: 'Fijo en la pantalla',
  icono: 'Icono SVG de color',
  emoji: 'Emoji o símbolo',
};
const DRAG_TYPE = 'application/x-cx-type';
const IMG_MAX_CHARS = 380_000;

function initialDoc(): CatalogDoc {
  try {
    return loadDraftDoc(window.localStorage) ?? demoDoc('Mi negocio');
  } catch {
    return demoDoc('Mi negocio');
  }
}


/** Lee una imagen, la reduce y la guarda como WEBP (o JPEG) en línea. Así el catálogo cabe en la base. */
async function fileToDataUrl(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Sube una imagen PNG, JPG o WEBP.');
  const bmp = await createImageBitmap(file).catch(() => {
    throw new Error('No pudimos leer esa imagen. Prueba con otra.');
  });
  const encode = (maxSide: number, q: number): string => {
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Tu navegador no pudo procesar la imagen.');
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const webp = c.toDataURL('image/webp', q);
    return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', q);
  };
  let url = encode(1000, 0.84);
  if (url.length > IMG_MAX_CHARS) url = encode(800, 0.72);
  if (url.length > IMG_MAX_CHARS) throw new Error('La imagen sigue siendo muy grande. Elige otra más pequeña.');
  return url;
}

export function EditorPage() {
  const [hist, setHist] = useState<History<CatalogDoc>>(() => createHistory(initialDoc()));
  const doc = hist.present;
  const [pageId, setPageId] = useState<string>(() => doc.homeId);
  const page: Page = findPage(doc, pageId) ?? homePage(doc);
  const [selId, setSelId] = useState<string | null>(null);
  const [multiIds, setMultiIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 900);
  const [tab, setTab] = useState<Tab>('add');
  const [testing, setTesting] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'auto' | 'mobile' | 'tablet' | 'desktop'>('auto');
  const [finishing, setFinishing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [importingList, setImportingList] = useState(false);
  const [importText, setImportText] = useState('');
  const [pendingTemplate, setPendingTemplate] = useState(() => new URLSearchParams(window.location.search).get('plantilla') ?? '');
  const [toast, setToast] = useState('');
  // Cuadrícula visible, imán a la cuadrícula, guías de alineación mientras se arrastra y vista previa del menú.
  const [grid, setGrid] = useState(false);
  const [snapOn, setSnapOn] = useState(true);
  const [guides, setGuides] = useState<Guides | null>(null);
  const [menuPreviewId, setMenuPreviewId] = useState<string | null>(null);
  // Ficha de producto (vista de prueba): producto abierto y escena desde la que se abrió.
  const [productId, setProductId] = useState<string | null>(null);
  const returnRef = useRef<string | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const sessionRef = useRef<CatalogDoc | null>(null);
  const device = useCatalogDevice();
  const mobile = device !== 'desktop';
  const previewMode = previewDevice === 'auto' ? device : previewDevice;
  const cart = useCart('editor-prueba');
  const selected = selId ? page.objects.find((o) => o.id === selId) : undefined;

  useEffect(() => { setMultiIds([]); }, [page.id]);

  useEffect(() => {
    setRobots('noindex, nofollow');
    document.title = 'Diseña tu web · Studio Lexair';
  }, []);

  useEffect(() => {
    try {
      saveDraftDoc(window.localStorage, doc);
    } catch {
      // Sin almacenamiento: se edita igual.
    }
  }, [doc]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Cambios: «commit» entra en el historial; «change» es provisional (arrastrar, escribir) hasta «settle».
  const commit = (next: CatalogDoc) => setHist((h) => commitHistory(h, next));
  const change = (next: CatalogDoc) => {
    if (!sessionRef.current) sessionRef.current = doc;
    setHist((h) => liveHistory(h, next));
  };
  const settle = () => {
    const start = sessionRef.current;
    sessionRef.current = null;
    if (!start) return;
    setHist((h) => (h.present === start ? h : commitHistory({ ...h, present: start }, h.present)));
  };

  const select = (id: string | null) => {
    if (id !== selId) setMenuPreviewId(null);
    setSelId(id);
    if (id) setTab('props');
  };

  // Atajos: Supr borra, flechas mueven (Mayús = 10), Ctrl+Z/Y deshacer/rehacer, Ctrl+D duplicar, Esc quita la selección.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); setHist((h) => undoHistory(h)); return; }
        if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); setHist((h) => redoHistory(h)); return; }
        if (k === 'd' && selId) { e.preventDefault(); duplicateSel(); return; }
        return;
      }
      if (e.key === 'Escape') {
        setSelId(null);
        setMultiIds([]);
        setEditingId(null);
        return;
      }
      if (!selId || page.objects.find((o) => o.id === selId)?.locked) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSel();
        return;
      }
      const step = e.shiftKey ? 10 : 1;
      const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const mv = d[e.key];
      if (mv) {
        e.preventDefault();
        const o = page.objects.find((x) => x.id === selId);
        if (!o) return;
        const r = fitRect({ x: o.x + mv[0], y: o.y + mv[1], w: o.w, h: o.h });
        commit(updateObject(doc, page.id, selId, r));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selId, doc, page.id]);

  // ---- Acciones sobre objetos ----
  const addType = (type: ObjType, at?: { x: number; y: number }, kind?: BloqueKind) => {
    if (type === 'cuadricula' && page.objects.some((o) => o.type === 'cuadricula')) return flash('Ya hay una cuadrícula en esta página.');
    const spot = at ?? defaultSpot(page, type);
    const obj = makeObject(type, { x: spot.x, y: spot.y, bizName: doc.name, kind });
    if (type === 'bloque' && !at) obj.x = Math.max(0, Math.round((CANVAS_W - obj.w) / 2));
    if (obj.type === 'horario') {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (isValidZone(zone)) obj.timeZone = zone;
    }
    if (type === 'navbar') {
      const nav = obj as Extract<CatalogObj, { type: 'navbar' }>;
      nav.links = doc.pages.slice(0, MAX_NAV_LINKS).map((p) => ({ id: newId('l'), label: p.name, link: { type: 'page', pageId: p.id } }));
      nav.y = 0;
    }
    if (type === 'carrito') {
      obj.x = CANVAS_W - obj.w - 48;
      obj.y = 140;
    }
    if (type !== 'fondo') {
      const f = fitRect(obj);
      Object.assign(obj, f);
    }
    if (page.objects.length >= 150) return flash('Esta página ya tiene el máximo de objetos.');
    commit(addObject(doc, page.id, obj));
    select(obj.id);
  };

  const deleteSel = () => {
    if (!selId) return;
    commit(removeObject(doc, page.id, selId));
    setSelId(null);
  };

  const duplicateSel = () => {
    if (!selId) return;
    const r = duplicateObject(doc, page.id, selId);
    if (r.id) {
      commit(r.doc);
      select(r.id);
    } else if (selected?.type === 'cuadricula') flash('Solo se permite una cuadrícula por página.');
  };

  const layer = (dir: -1 | 1 | 'front' | 'back') => {
    if (!selId) return;
    commit(reorderLayer(doc, page.id, selId, dir));
  };

  const flash = (msg: string) => setToast(msg);

  // ---- Pantalla: arrastrar y redimensionar ----
  const startDrag = (d: Omit<Drag, 'scale' | 'start' | 'moved' | 'pageId'>, e: PointerEvent<HTMLElement>) => {
    const el = pageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = { ...d, pageId: page.id, scale: CANVAS_W / rect.width, start: doc, moved: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Sin captura: el arrastre sigue por los eventos de la página.
    }
  };

  const onObjDown = (id: string, e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || editingId === id) return;
    e.stopPropagation();
    const o = page.objects.find((x) => x.id === id);
    if (!o || o.locked) return;
    const eligible = (item: CatalogObj) => !item.locked && !item.hidden && item.type !== 'fondo' && item.type !== 'carrito';
    if (e.shiftKey && eligible(o)) {
      const previous = page.objects.find((item) => item.id === selId && eligible(item));
      const initial = multiIds.length ? multiIds : previous ? [previous.id] : [];
      setMultiIds(initial.includes(id) ? initial.filter((itemId) => itemId !== id) : [...initial, id]);
      setSelId(null);
      setEditingId(null);
      setTab('layers');
      return;
    }
    const group = multiIds.includes(id) ? page.objects.filter((item) => multiIds.includes(item.id) && eligible(item)) : [];
    if (group.length >= 2) {
      setSelId(null);
      startDrag({ kind: 'move', id, sx: e.clientX, sy: e.clientY,
        orig: { x: o.x, y: o.y, w: o.w, h: o.h }, group: group.map(({ id: itemId, x, y, w, h }) => ({ id: itemId, x, y, w, h })) }, e);
      return;
    }
    setMultiIds([]);
    const firstTouch = e.pointerType === 'touch' && selId !== id;
    select(id);
    if (firstTouch) return; // en táctil, el primer toque solo selecciona; el segundo arrastra
    startDrag({ kind: 'move', id, sx: e.clientX, sy: e.clientY, orig: { x: o.x, y: o.y, w: o.w, h: o.h } }, e);
  };

  const onHandleDown = (h: Handle, e: PointerEvent<HTMLDivElement>) => {
    if (!selected || selected.locked) return;
    e.stopPropagation();
    startDrag({ kind: 'resize', id: selected.id, handle: h, sx: e.clientX, sy: e.clientY, orig: { x: selected.x, y: selected.y, w: selected.w, h: selected.h } }, e);
  };

  const onPageMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.sx) * d.scale;
    const dy = (e.clientY - d.sy) * d.scale;
    if (dx === 0 && dy === 0) return;
    d.moved = true;
    if (d.group && d.group.length >= 2 && d.kind === 'move') {
      const ids = new Set(d.group.map((item) => item.id));
      const minX = Math.min(...d.group.map((item) => item.x));
      const maxX = Math.max(...d.group.map((item) => item.x + item.w));
      const minY = Math.min(...d.group.map((item) => item.y));
      const f = fitRect({ ...d.orig, x: d.orig.x + dx, y: d.orig.y + dy });
      const others = page.objects.filter((item) => !ids.has(item.id) && !item.hidden && item.type !== 'fondo');
      const snapped = snapMove(f, others, { grid: snapOn });
      const moveX = Math.round(Math.max(-minX, Math.min(CANVAS_W - maxX, snapped.x - d.orig.x)));
      const moveY = Math.round(Math.max(-minY, snapped.y - d.orig.y));
      const unclamped = moveX === snapped.x - d.orig.x && moveY === snapped.y - d.orig.y;
      setGuides(unclamped && (snapped.guides.xs.length || snapped.guides.ys.length) ? snapped.guides : null);
      const originals = new Map(d.group.map((item) => [item.id, item]));
      change(updatePage(d.start, d.pageId, (p) => ({ ...p, objects: p.objects.map((item) => {
        const initial = originals.get(item.id);
        return initial ? { ...item, x: initial.x + moveX, y: initial.y + moveY } : item;
      }) })));
      return;
    }
    let r: { x: number; y: number; w: number; h: number };
    if (d.kind === 'move') {
      // Alineación inteligente con los demás objetos (sin el fondo) y, si el imán está activo, cuadrícula.
      const f = fitRect({ x: d.orig.x + dx, y: d.orig.y + dy, w: d.orig.w, h: d.orig.h });
      const others = page.objects.filter((o) => o.id !== d.id && o.type !== 'fondo');
      const s = snapMove(f, others, { grid: snapOn });
      r = fitRect({ ...f, x: s.x, y: s.y });
      setGuides(s.guides.xs.length || s.guides.ys.length ? s.guides : null);
    } else {
      const rr = resizeRect(d.orig, d.handle as Handle, dx, dy);
      r = snapOn ? fitRect(snapGrid(rr)) : rr;
    }
    change(updateObject(doc, d.pageId, d.id, r));
  };

  const onPageUp = () => {
    setGuides(null);
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    if (d.moved) settle();
    else sessionRef.current = null;
  };

  const onPageDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('cx-stage')) {
      select(null);
      setMultiIds([]);
      setEditingId(null);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const [typePart, kindPart] = e.dataTransfer.getData(DRAG_TYPE).split(':');
    const type = typePart as ObjType;
    const kind = kindPart as BloqueKind | undefined;
    if (!(TYPES.includes(type) || type === 'bloque') || !pageRef.current) return;
    const rect = pageRef.current.getBoundingClientRect();
    const scale = CANVAS_W / rect.width;
    const probe = makeObject(type, { kind });
    addType(type, {
      x: Math.round((e.clientX - rect.left) * scale - probe.w / 2),
      y: Math.round((e.clientY - rect.top) * scale - probe.h / 2),
    }, kind);
  };

  // ---- Texto en el lienzo ----
  const onDouble = (id: string) => {
    const o = page.objects.find((x) => x.id === id);
    if (o?.type === 'texto' && !o.locked) {
      select(id);
      setEditingId(id);
    }
  };

  const onTextCommit = (id: string, text: string) => {
    setEditingId(null);
    const clean = text.replace(/\n+$/, '');
    const o = page.objects.find((x) => x.id === id);
    if (!o || o.type !== 'texto' || o.text === clean) return;
    commit(updateObject(doc, page.id, id, { text: clean }));
  };

  // ---- Páginas ----
  const addPage = () => {
    if (doc.pages.length >= MAX_PAGES) return flash(`Puedes tener hasta ${MAX_PAGES} páginas.`);
    const p = makePage(`Página ${doc.pages.length + 1}`, doc.pages.map((x) => x.slug));
    commit({ ...doc, pages: [...doc.pages, p] });
    setPageId(p.id);
    setSelId(null);
  };

  const copyPage = (id: string) => {
    const result = duplicatePage(doc, id);
    if (!result.id) return flash('No se puede duplicar: máximo de páginas alcanzado.');
    commit(result.doc);
    setPageId(result.id);
    setSelId(null);
    flash('Página duplicada.');
  };

  const deletePage = (id: string) => {
    if (id === doc.homeId || doc.pages.length <= 1) return;
    const target = doc.pages.find((p) => p.id === id);
    if (!window.confirm(`¿Borrar la página «${target?.name ?? ''}»? Sus objetos se pierden y los botones que apuntaban a ella dejan de enlazar.`)) return;
    commit(unlinkPage(doc, id));
    if (pageId === id) setPageId(doc.homeId);
  };

  const clearAll = () => {
    const fresh = blankDoc(doc.name);
    commit({ ...fresh, whatsapp: doc.whatsapp });
    setPageId(fresh.homeId);
    setSelId(null);
    setConfirmClear(false);
    flash('Lienzo en blanco. Arrastra un Fondo para empezar.');
  };

  const loadDemo = () => {
    const d = demoDoc(doc.name);
    commit({ ...d, whatsapp: doc.whatsapp });
    setPageId(d.homeId);
    setSelId(null);
    flash('Catálogo de demostración cargado.');
  };

  const closeTemplatePrompt = () => {
    setPendingTemplate('');
    const url = new URL(window.location.href); url.searchParams.delete('plantilla');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  };
  const acceptTemplate = () => {
    const copy = templateDoc(pendingTemplate);
    if (!copy) { closeTemplatePrompt(); return; }
    commit(copy); setPageId(copy.homeId); setSelId(null); setMultiIds([]); setEditingId(null); setTesting(false);
    closeTemplatePrompt(); flash('Plantilla cargada. Personaliza los datos de ejemplo.');
  };
  const undo = () => setHist((h) => undoHistory(h));
  const redo = () => setHist((h) => redoHistory(h));

  // Cambios sobre el objeto seleccionado
  const patch = (p: Partial<CatalogObj>) => selected && change(updateObject(doc, page.id, selected.id, p));
  const patchNow = (p: Partial<CatalogObj>) => selected && commit(updateObject(doc, page.id, selected.id, p));

  const canDeletePage = page.id !== doc.homeId && doc.pages.length > 1;

  // Estilos de botón guardados en el documento (se reutilizan en otros botones).
  const saveStyle = (name: string) => {
    if (!selected || selected.type !== 'boton') return;
    const st: ButtonStyle = {
      name,
      bg: selected.bg,
      color: selected.color,
      radius: selected.radius,
      size: selected.size,
      borderColor: selected.borderColor,
      borderWidth: selected.borderWidth,
      shadow: selected.shadow,
      icon: selected.icon,
      iconSide: selected.iconSide,
      hover: selected.hover,
      anim: selected.anim,
    };
    commit({ ...doc, estilos: [...(doc.estilos ?? []), st].slice(-MAX_STYLES) });
    flash(`Estilo «${name}» guardado.`);
  };
  const deleteStyle = (i: number) => commit({ ...doc, estilos: (doc.estilos ?? []).filter((_, k) => k !== i) });
  const applyStyle = (st: ButtonStyle) => {
    if (!selected || selected.type !== 'boton') return;
    const { name: _name, ...rest } = st;
    patchNow(rest);
  };

  return (
    <div className="cxe" data-panel={panelOpen ? 'open' : 'closed'}>
      <header className="cxe-top">
        <button
          type="button"
          className="cxe-burger"
          aria-expanded={panelOpen}
          aria-controls="cxe-panel"
          onClick={() => setPanelOpen((v) => !v)}
          title={panelOpen ? 'Ocultar panel' : 'Mostrar panel'}
        >
          <span /><span /><span />
          <b>{panelOpen ? 'Ocultar' : 'Panel'}</b>
        </button>
        <strong className="cxe-brand">Diseña tu web</strong>
        <label className="cxe-pagesel">
          <span className="cxe-sr">Página</span>
          <select value={page.id} onChange={(e) => { setPageId(e.target.value); setSelId(null); setEditingId(null); }} aria-label="Página que editas">
            {doc.pages.map((p) => (
              <option key={p.id} value={p.id}>{p.name}{p.id === doc.homeId ? ' (inicio)' : ''}</option>
            ))}
          </select>
        </label>
        <div className="cxe-tools">
          <button type="button" className={`cxe-toggle${grid ? ' is-on' : ''}`} aria-pressed={grid} onClick={() => setGrid((v) => !v)} title="Mostrar u ocultar la cuadrícula">
            Cuadrícula {grid ? 'visible' : 'oculta'}
          </button>
          <button type="button" className={`cxe-toggle${snapOn ? ' is-on' : ''}`} aria-pressed={snapOn} onClick={() => setSnapOn((v) => !v)} title="Imán: ajusta a la cuadrícula al mover y redimensionar. Las guías de alineación funcionan siempre.">
            Ajustar: {snapOn ? 'cuadrícula' : 'libre'}
          </button>
          <button type="button" className="cxe-undo" onClick={undo} disabled={!hist.past.length} aria-label="Deshacer" title="Deshacer (Ctrl+Z)">↶</button>
          <button type="button" className="cxe-undo" onClick={redo} disabled={!hist.future.length} aria-label="Rehacer" title="Rehacer (Ctrl+Y)">↷</button>
          <button type="button" className={testing ? 'is-on' : ''} onClick={() => { setTesting((v) => !v); setSelId(null); setEditingId(null); }} aria-pressed={testing}>
            {testing ? 'Editar' : 'Probar'}
          </button>
          <button
            type="button"
            className={testing && previewDevice === 'mobile' ? 'is-on' : ''}
            onClick={() => {
              if (testing && previewDevice === 'mobile') {
                setTesting(false);
                setPreviewDevice('auto');
              } else {
                setTesting(true);
                setPreviewDevice('mobile');
                setSelId(null);
                setEditingId(null);
              }
            }}
          >
            Móvil 390 px
          </button>
          <button type="button" onClick={() => setImportingList(true)}>Importar lista</button>
          <a href="/catalogo/plantilla" target="_blank" rel="noopener noreferrer">Plantillas</a>
          <button type="button" onClick={() => setConfirmClear(true)}>Eliminar todo</button>
          <button type="button" className="cxe-primary" onClick={() => setFinishing(true)}>Finalizar</button>
        </div>
      </header>

      {importingList && (
        <div className="cxe-confirm" role="dialog" aria-modal="true" aria-label="Importar lista de productos">
          <p><strong>Importar lista rápida (CSV o WhatsApp)</strong> — Pega una línea por producto: <code>Nombre - Precio - Categoría</code></p>
          <textarea
            rows={5}
            style={{ width: '100%', maxWidth: 560, fontFamily: 'inherit', padding: 8, borderRadius: 8 }}
            placeholder={'Camisa lino - 2400 - Ropa\nZapatillas urbanas - 6800 - Calzado'}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
          />
          <div className="cxe-row">
            <button
              type="button"
              className="cxe-primary"
              onClick={() => {
                const items = parseCatalogTextImport(importText);
                if (!items.length) return flash('No detectamos productos válidos. Usa «Nombre - Precio - Categoría».');
                let nextDoc = doc;
                let inserted = 0;
                const startY = defaultSpot(page, 'producto').y;
                for (let i = 0; i < items.length; i++) {
                  const curPage = findPage(nextDoc, page.id) ?? page;
                  if (curPage.objects.length >= 150) break;
                  const col = i % 3;
                  const row = Math.floor(i / 3);
                  const base = makeObject('producto', { x: 48 + col * 372, y: startY + row * 410, bizName: doc.name }) as ProductoObj;
                  const filled: ProductoObj = {
                    ...base,
                    name: items[i].name,
                    price: items[i].price,
                    category: items[i].category,
                    note: items[i].desc || base.note,
                  };
                  nextDoc = addObject(nextDoc, page.id, { ...filled, ...fitRect(filled) });
                  inserted += 1;
                }
                if (inserted > 0) {
                  commit(nextDoc);
                  setImportText('');
                  setImportingList(false);
                  flash(`${inserted} producto(s) añadidos al lienzo.`);
                } else {
                  flash('La página alcanzó el límite de 150 objetos.');
                }
              }}
            >
              Crear tarjetas ({parseCatalogTextImport(importText).length})
            </button>
            <button type="button" onClick={() => setImportingList(false)}>Cancelar</button>
          </div>
        </div>
      )}

      {pendingTemplate && <div className="cxe-confirm" role="alertdialog" aria-label="Cargar plantilla">
        {findTemplate(pendingTemplate) ? <><p>¿Cargar «{findTemplate(pendingTemplate)?.category}»? Se reemplazará el borrador actual en este navegador. Puedes deshacer la carga mientras permanezcas en el editor. La plantilla original no cambia.</p><div className="cxe-row"><button type="button" className="cxe-primary" onClick={acceptTemplate}>Sí, cargar copia</button><button type="button" onClick={closeTemplatePrompt}>Cancelar</button></div></> : <><p>No encontramos esa plantilla. Tu borrador no se modificó.</p><button type="button" onClick={closeTemplatePrompt}>Cerrar</button></>}
      </div>}
      {confirmClear && (
        <div className="cxe-confirm" role="alertdialog" aria-label="Confirmar">
          <p>¿Quitar todo y empezar desde cero? El catálogo de demostración se quita. Tu nombre de negocio se conserva.</p>
          <div className="cxe-row">
            <button type="button" className="cxe-danger" onClick={clearAll}>Sí, empezar en blanco</button>
            <button type="button" onClick={loadDemo}>Cargar demostración</button>
            <button type="button" onClick={() => setConfirmClear(false)}>Cancelar</button>
          </div>
        </div>
      )}

      <div className="cxe-body">
        <aside id="cxe-panel" className="cxe-panel" aria-label="Herramientas">
          <nav className="cxe-tabs" role="tablist">
            {([
              ['add', 'Añadir'],
              ['pages', 'Páginas'],
              ['props', selected ? 'Objeto' : 'Página'],
              ['layers', 'Capas'],
              ['biz', 'Negocio'],
            ] as [Tab, string][]).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </nav>

          <div className="cxe-pane" role="tabpanel">
            {tab === 'add' && (
              <div>
                <p className="cxe-hint">Arrastra un elemento al lienzo, o tócalo para añadirlo al final de la página.</p>
                <div className="cxe-grid">
                  {TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      className="cxe-tile"
                      data-reorder=""
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(DRAG_TYPE, t);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => addType(t)}
                      aria-label={`Añadir ${OBJECT_LABELS[t]}`}
                    >
                      <span className="cxe-ico" aria-hidden="true">{ICON[t]}</span>
                      <strong>{OBJECT_LABELS[t]}</strong>
                      <small>{HINT[t]}</small>
                    </button>
                  ))}
                </div>
                <h4 className="cxe-sub">Bloques</h4>
                <p className="cxe-hint">Veinte plantillas listas. Puedes cambiar el tipo de un bloque desde su panel.</p>
                <div className="cxe-grid">
                  {BLOQUE_KINDS.map((k) => (
                    <button
                      key={k}
                      type="button"
                      className="cxe-tile"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(DRAG_TYPE, `bloque:${k}`);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => addType('bloque', undefined, k)}
                      aria-label={`Añadir bloque: ${BLOQUE_INFO[k].label}`}
                    >
                      <span className="cxe-ico" aria-hidden="true">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={ICON_PATHS[BLOQUE_INFO[k].icon]} /></svg>
                      </span>
                      <strong>{BLOQUE_INFO[k].label}</strong>
                      <small>{BLOQUE_INFO[k].hint}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tab === 'pages' && (
              <div className="cxe-stack">
                <p className="cxe-hint">Cada página es una pestaña del catálogo. Un botón o el menú puede llevar a cualquiera de ellas.</p>
                <ul className="cxe-pages">
                  {doc.pages.map((p) => (
                    <li key={p.id} className={p.id === page.id ? 'is-on' : ''}>
                      <input
                        value={p.name}
                        aria-label="Nombre de la página"
                        maxLength={40}
                        onChange={(e) => change(updatePage(doc, p.id, (x) => ({ ...x, name: e.target.value })))}
                        onBlur={settle}
                        onFocus={() => { sessionRef.current = sessionRef.current ?? doc; }}
                      />
                      <label className="cxe-field">
                        <span>Etiqueta de la escena (para los enlaces)</span>
                        <input
                          value={p.slug}
                          maxLength={40}
                          aria-label="Etiqueta de la escena"
                          onChange={(e) => {
                            const v = cleanSlug(e.target.value);
                            if (!v) return;
                            if (doc.pages.some((x) => x.id !== p.id && x.slug === v)) return flash(`La etiqueta «${v}» ya la usa otra escena.`);
                            commit(updatePage(doc, p.id, (x) => ({ ...x, slug: v })));
                          }}
                        />
                      </label>
                      <Field label="Transición al entrar">
                        <select value={p.transition} onChange={(e) => commit(updatePage(doc, p.id, (x) => ({ ...x, transition: e.target.value as Transition })))}>
                          {(Object.keys(TRANSITION_LABELS) as Transition[]).map((k) => <option key={k} value={k}>{TRANSITION_LABELS[k]}</option>)}
                        </select>
                      </Field>
                      <div className="cxe-row">
                        <button type="button" onClick={() => { setPageId(p.id); setSelId(null); }}>Abrir</button>
                        <button type="button" onClick={() => copyPage(p.id)} disabled={doc.pages.length >= MAX_PAGES} aria-label={`Duplicar página ${p.name}`}>Duplicar</button>
                        {p.id === doc.homeId ? <span className="cxe-tag">Inicio</span> : <button type="button" onClick={() => commit({ ...doc, homeId: p.id })}>Hacer inicio</button>}
                        {p.id !== doc.homeId && <button type="button" className="cxe-danger" disabled={doc.pages.length <= 1} onClick={() => deletePage(p.id)}>Borrar</button>}
                      </div>
                    </li>
                  ))}
                </ul>
                <button type="button" className="cxe-primary" onClick={addPage} disabled={doc.pages.length >= MAX_PAGES}>+ Nueva página</button>
                {!canDeletePage && <p className="cxe-hint">La página de inicio no se puede borrar; puedes cambiarla con «Hacer inicio».</p>}
              </div>
            )}

            {tab === 'props' && (
              selected
                ? <ObjectProps o={selected} page={page} doc={doc} patch={patch} patchNow={patchNow} settle={settle} onLayer={layer} onDuplicate={duplicateSel} onDelete={deleteSel} flash={flash} menuPreviewing={menuPreviewId === selected.id} onPreviewMenu={(on) => setMenuPreviewId(on ? selected.id : null)} onSaveStyle={saveStyle} onDeleteStyle={deleteStyle} onApplyStyle={applyStyle} />
                : <PageProps page={page} doc={doc} commit={commit} change={change} settle={settle} grid={grid} setGrid={setGrid} snapOn={snapOn} setSnapOn={setSnapOn} />
            )}

            {tab === 'layers' && (
              <div className="cxe-stack">
                <p className="cxe-hint">Las capas de arriba se dibujan delante. Marca dos o más o usa Mayús + clic; arrastra para moverlas juntas. Tres permiten distribuir. El fondo y el carrito fijo no se mueven con estas acciones.</p>
                <div className="cxe-layer-actions" aria-label="Alinear y distribuir">
                  {([
                    ['left', 'Izquierda'], ['center', 'Centro'], ['right', 'Derecha'],
                    ['top', 'Arriba'], ['middle', 'Medio'], ['bottom', 'Abajo'],
                    ['distribute-x', 'Distribuir horizontal'], ['distribute-y', 'Distribuir vertical'],
                  ] as [AlignAction, string][]).map(([action, label]) => (
                    <button key={action} type="button" disabled={testing || multiIds.length < (action.startsWith('distribute') ? 3 : 2)}
                      onClick={() => commit(alignObjects(doc, page.id, multiIds, action))}>{label}</button>
                  ))}
                </div>
                <div className="cxe-flow-group">
                  <strong>Contenedores inteligentes</strong>
                  <p className="cxe-hint">Selecciona objetos y crea una fila adaptable o columna para móvil y tableta. El escritorio conserva sus posiciones. Cada objeto puede pertenecer a un solo contenedor.</p>
                  <button type="button" disabled={testing || multiIds.length < 2} onClick={() => {
                    const result = createFlowGroup(doc, page.id, multiIds);
                    if (!result.id) return flash('Selecciona al menos dos objetos libres, visibles y desbloqueados.');
                    commit(result.doc); setMultiIds([]); flash('Contenedor creado.');
                  }}>Crear contenedor con selección</button>
                  {normalizeFlowGroups(page.flowGroups, page.objects).map((group) => (
                    <div className="cxe-flow-group" key={group.id}>
                      <strong>{group.name}</strong>
                      <small>{group.objectIds.length} objetos</small>
                      <Field label={`Distribución de ${group.name}`}>
                        <select disabled={testing} value={group.direction} onChange={(e) => commit(updatePage(doc, page.id, (p) => ({ ...p, flowGroups: (p.flowGroups ?? []).map((g) => g.id === group.id ? { ...g, direction: e.target.value as 'row' | 'column' } : g) })))}>
                          <option value="column">Columna</option><option value="row">Fila adaptable</option>
                        </select>
                      </Field>
                      <Field label={`Separación de ${group.name}`}>
                        <select disabled={testing} value={group.gap} onChange={(e) => commit(updatePage(doc, page.id, (p) => ({ ...p, flowGroups: (p.flowGroups ?? []).map((g) => g.id === group.id ? { ...g, gap: Number(e.target.value) } : g) })))}>
                          {[0, 8, 12, 16, 24, 32, 48].map((n) => <option key={n} value={n}>{n} px</option>)}
                        </select>
                      </Field>
                      <button type="button" disabled={testing} onClick={() => commit(updatePage(doc, page.id, (p) => ({ ...p, flowGroups: (p.flowGroups ?? []).filter((g) => g.id !== group.id) })))}>Quitar {group.name}</button>
                    </div>
                  ))}
                </div>
                <ul className="cxe-layer-list" aria-label="Lista de capas">
                  {[...page.objects].reverse().map((o) => {
                    const label = `${OBJECT_LABELS[o.type]} ${page.objects.findIndex((x) => x.id === o.id) + 1}`;
                    const selectable = !o.locked && !o.hidden && o.type !== 'fondo' && o.type !== 'carrito';
                    return <li key={o.id} className="cxe-layer-item">
                      <label><input type="checkbox" aria-label={`Seleccionar ${label}`} checked={multiIds.includes(o.id)} disabled={testing || !selectable}
                        onChange={(e) => { setSelId(null); setEditingId(null); setMultiIds((ids) => e.target.checked ? [...ids, o.id] : ids.filter((id) => id !== o.id)); }} /> <strong>{label}</strong></label>
                      <div className="cxe-row">
                        <button type="button" disabled={testing || !!o.hidden || !!o.locked} aria-label={`Editar ${label}`} onClick={() => select(o.id)}>Editar</button>
                        <button type="button" disabled={testing} aria-label={`${o.locked ? 'Desbloquear' : 'Bloquear'} ${label}`} onClick={() => {
                          commit(updateObject(doc, page.id, o.id, { locked: !o.locked }));
                          setMultiIds((ids) => ids.filter((id) => id !== o.id));
                          if (selId === o.id) { setSelId(null); setEditingId(null); }
                        }}>{o.locked ? 'Desbloquear' : 'Bloquear'}</button>
                        {o.type !== 'carrito' && <button type="button" disabled={testing} aria-label={`${o.hidden ? 'Mostrar' : 'Ocultar'} ${label}`} onClick={() => {
                          commit(updateObject(doc, page.id, o.id, { hidden: !o.hidden }));
                          setMultiIds((ids) => ids.filter((id) => id !== o.id));
                          if (selId === o.id) { setSelId(null); setEditingId(null); }
                        }}>{o.hidden ? 'Mostrar' : 'Ocultar'}</button>}
                        <button type="button" disabled={testing || page.objects.at(-1)?.id === o.id} aria-label={`Subir capa ${label}`} onClick={() => commit(reorderLayer(doc, page.id, o.id, 1))}>↑</button>
                        <button type="button" disabled={testing || page.objects[0]?.id === o.id} aria-label={`Bajar capa ${label}`} onClick={() => commit(reorderLayer(doc, page.id, o.id, -1))}>↓</button>
                      </div>
                    </li>;
                  })}
                </ul>
              </div>
            )}

            {tab === 'biz' && (
              <div className="cxe-stack">
                <label className="cxe-field">
                  <span>Nombre del negocio</span>
                  <input
                    value={doc.name}
                    maxLength={60}
                    onChange={(e) => change({ ...doc, name: e.target.value })}
                    onBlur={settle}
                    onFocus={() => { sessionRef.current = sessionRef.current ?? doc; }}
                  />
                </label>
                <p className="cxe-hint">Tu enlace será <strong>/catalogo/{(doc.name || 'mi-negocio').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '')}</strong>. Si otro negocio ya usa ese nombre, al finalizar te pediremos otro.</p>
                <label className="cxe-field">
                  <span>WhatsApp para pedidos (opcional)</span>
                  <input
                    inputMode="tel"
                    placeholder="Ej. 5350000000"
                    value={doc.whatsapp}
                    onChange={(e) => change({ ...doc, whatsapp: e.target.value.replace(/\D/g, '').slice(0, 20) })}
                    onBlur={settle}
                    onFocus={() => { sessionRef.current = sessionRef.current ?? doc; }}
                  />
                  <small className="cxe-hint">Con código de país y sin +. Si lo dejas vacío, el cliente copia el pedido.</small>
                </label>
                <div className="cxe-stack" style={{ paddingTop: 8 }}>
                  <button
                    type="button"
                    className="cxe-primary"
                    onClick={() => {
                      const slug = cleanSlug(doc.name) || 'mi-negocio';
                      void submitLead({
                        source: 'editor',
                        business: doc.name || slug,
                        catalog_slug: slug,
                        message: `Solicitud directa desde /editor (${doc.name || slug})`,
                      });
                      window.open(
                        whatsappLink(`Hola Studio Lexair, quiero publicar mi catálogo (${doc.name || slug}) de forma permanente con ruta /${slug}.`),
                        '_blank',
                        'noopener,noreferrer',
                      );
                      flash('Solicitud registrada y abierta en WhatsApp.');
                    }}
                  >
                    Solicitar esta web exacta a Studio Lexair
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>

        <main className="cxe-canvas" aria-label="Lienzo">
          {testing ? (
            <div className="cxe-testwrap">
              <p className="cxe-hint">Modo prueba: los botones, el menú y el carrito funcionan. El tamaño se ajusta al espacio disponible.</p>
              <div className="cxe-preview-devices" role="group" aria-label="Dispositivo de vista previa">
                {([['auto', 'Automático'], ['mobile', 'Móvil'], ['tablet', 'Tableta'], ['desktop', 'Escritorio']] as const).map(([id, label]) => (
                  <button key={id} type="button" className={previewDevice === id ? 'is-on' : ''} aria-pressed={previewDevice === id} onClick={() => setPreviewDevice(id)}>{label}</button>
                ))}
              </div>
              <div className="cxe-preview-frame" style={{ maxWidth: previewDevice === 'mobile' ? 390 : previewDevice === 'tablet' ? 768 : 1200 }}>
              <CatalogRender
                key={page.id}
                page={page}
                mode="view"
                flow={previewMode !== 'desktop'}
                flowDevice={previewMode === 'desktop' ? undefined : previewMode}
                cart={{ count: cart.count, add: cart.add, open: () => cart.setOpen(true) }}
                goPage={(id) => setPageId(id)}
                product={productId ? ((doc.pages.flatMap((x) => x.objects).find((o) => o.type === 'producto' && o.id === productId) as ProductoObj | undefined) ?? null) : null}
                onOpenProduct={(id) => {
                  const dp = doc.pages.find((x) => x.objects.some((o) => o.type === 'detalle'));
                  if (!dp) return flash('Añade una «Ficha de producto» en alguna escena para ver los productos.');
                  returnRef.current = page.id;
                  setProductId(id);
                  setPageId(dp.id);
                }}
                goBack={() => {
                  const back = returnRef.current;
                  setPageId(back && findPage(doc, back) ? back : doc.homeId);
                }}
                homeId={doc.homeId}
                whatsapp={doc.whatsapp}
                bizName={doc.name}
              />
              </div>
              <CartDrawer cart={cart} bizName={doc.name} whatsapp={doc.whatsapp} />
            </div>
          ) : (
            <div
              className="cxe-scroll"
              onClick={(e) => { if (e.target === e.currentTarget) select(null); }}
              onPointerMove={onPageMove}
              onPointerUp={onPageUp}
              onPointerCancel={onPageUp}
            >
              <CatalogRender
                page={page}
                mode="edit"
                pageRef={pageRef}
                selectedId={selId}
                selectedIds={multiIds}
                editingId={editingId}
                grid={grid}
                guides={guides ?? undefined}
                menuOpenId={menuPreviewId}
                onObjPointerDown={onObjDown}
                onObjDoubleClick={onDouble}
                onTextCommit={onTextCommit}
                onHandlePointerDown={onHandleDown}
                onPagePointerDown={onPageDown}
                onPageDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault(); }}
                onPageDrop={onDrop}
                bizName={doc.name}
              />
            </div>
          )}
          {!testing && selected && mobile && !panelOpen && (
            <button type="button" className="cxe-fab" onClick={() => { setPanelOpen(true); setTab('props'); }}>
              Editar {OBJECT_LABELS[selected.type].toLowerCase()}
            </button>
          )}
        </main>
      </div>

      {toast && <div className="cxe-toast" role="status">{toast}</div>}

      {finishing && <FinishDialog doc={doc} onClose={() => setFinishing(false)} />}
    </div>
  );
}

// ---------- Propiedades de página ----------

function PageProps({
  page,
  doc,
  commit,
  change,
  settle,
  grid,
  setGrid,
  snapOn,
  setSnapOn,
}: {
  page: Page;
  doc: CatalogDoc;
  commit: (d: CatalogDoc) => void;
  change: (d: CatalogDoc) => void;
  settle: () => void;
  grid: boolean;
  setGrid: (v: boolean) => void;
  snapOn: boolean;
  setSnapOn: (v: boolean) => void;
}) {
  const h = pageHeight(page);
  return (
    <div className="cxe-stack">
      <p className="cxe-hint">Toca un objeto del lienzo para editarlo. Aquí cambias la página «{page.name}».</p>
      <div className="cxe-row">
        <ToggleBtn on={grid} onClick={() => setGrid(!grid)} label="Ver cuadrícula" />
        <ToggleBtn on={snapOn} onClick={() => setSnapOn(!snapOn)} label="Imán a cuadrícula" />
      </div>
      <small className="cxe-hint">El imán ajusta los objetos a la cuadrícula. Las guías rojas de alineación aparecen siempre al mover.</small>
      <Field label="Color de la página">
        <ColorField value={page.bg} onChange={(v) => change(updatePage(doc, page.id, (p) => ({ ...p, bg: v })))} onDone={settle} />
      </Field>
      <NumField
        label="Altura de la página (diseño)"
        value={page.height}
        min={400}
        max={6000}
        step={50}
        onChange={(v) => change(updatePage(doc, page.id, (p) => ({ ...p, height: v })))}
        onDone={settle}
      />
      <small className="cxe-hint">Altura usada: {Math.round(h)}. Crece sola si colocas objetos más abajo.</small>
      <fieldset className="cxe-responsive-settings">
        <legend>Buscar productos</legend>
        <label><input type="checkbox" checked={page.productFilters === true} onChange={(e) => commit(updatePage(doc, page.id, (p) => ({ ...p, productFilters: e.target.checked })))} /> Activar buscador y categorías en esta página</label>
        <small className="cxe-hint">Se muestra encima de la página al probar o publicar. Busca por nombre entre productos visibles de esta página; asigna una categoría a cada producto. En escritorio o modo libre pueden quedar espacios al filtrar.</small>
      </fieldset>
      <fieldset className="cxe-responsive-settings">
        <legend>Diseño por dispositivo</legend>
        <p className="cxe-hint">El modo libre usa posiciones y tamaños independientes, editables en las propiedades de cada objeto. Revisa el resultado en «Probar». En modo automático se aplican los contenedores; en modo libre quedan guardados pero no actúan. El escritorio no cambia.</p>
        {(['mobile', 'tablet'] as ResponsiveDevice[]).map((device) => {
          const label = device === 'mobile' ? 'móvil' : 'tableta';
          return <Field key={device} label={`Diseño en ${label}`}>
            <select value={page.deviceLayout?.[device] === 'free' ? 'free' : 'auto'} onChange={(e) => commit(setDeviceLayout(doc, page.id, device, e.target.value === 'free'))}>
              <option value="auto">Automático</option><option value="free">Libre</option>
            </select>
          </Field>;
        })}
      </fieldset>
    </div>
  );
}

// ---------- Propiedades de objeto ----------

function ObjectProps({
  o,
  page,
  doc,
  patch,
  patchNow,
  settle,
  onLayer,
  onDuplicate,
  onDelete,
  flash,
  menuPreviewing,
  onPreviewMenu,
  onSaveStyle,
  onDeleteStyle,
  onApplyStyle,
}: {
  o: CatalogObj;
  page: Page;
  doc: CatalogDoc;
  patch: (p: Partial<CatalogObj>) => void;
  patchNow: (p: Partial<CatalogObj>) => void;
  settle: () => void;
  onLayer: (d: -1 | 1 | 'front' | 'back') => void;
  onDuplicate: () => void;
  onDelete: () => void;
  flash: (m: string) => void;
  menuPreviewing: boolean;
  onPreviewMenu: (on: boolean) => void;
  onSaveStyle: (name: string) => void;
  onDeleteStyle: (i: number) => void;
  onApplyStyle: (st: ButtonStyle) => void;
}) {
  const pages = doc.pages;
  const [styleName, setStyleName] = useState('');
  const geo = (
    <fieldset className="cxe-geo">
      <legend>Posición y tamaño</legend>
      <NumField label="X" value={Math.round(o.x)} min={0} max={CANVAS_W} onChange={(v) => patch(fitRect({ ...o, x: v }))} onDone={settle} />
      <NumField label="Y" value={Math.round(o.y)} min={0} max={6000} onChange={(v) => patch(fitRect({ ...o, y: v }))} onDone={settle} />
      <NumField label="Ancho" value={Math.round(o.w)} min={40} max={CANVAS_W} onChange={(v) => patch(fitRect({ ...o, w: v }))} onDone={settle} />
      <NumField label="Alto" value={Math.round(o.h)} min={24} max={6000} onChange={(v) => patch(fitRect({ ...o, h: v }))} onDone={settle} />
    </fieldset>
  );

  let body: ReactNode = null;
  switch (o.type) {
    case 'fondo':
      body = (
        <>
          <Field label="Color de fondo">
            <ColorField value={o.color} onChange={(v) => patch({ color: v })} onDone={settle} />
          </Field>
          <ImageField label="Imagen de fondo" value={o.image} onChange={(v) => patchNow({ image: v })} onError={flash} />
          <Field label="Ajuste de la imagen">
            <FitSelect value={o.fit} onChange={(v) => patchNow({ fit: v })} />
          </Field>
          <Range label="Oscurecer (%)" value={o.overlay} min={0} max={80} onChange={(v) => patch({ overlay: v })} onDone={settle} />
        </>
      );
      break;
    case 'texto':
      body = (
        <>
          <Field label="Texto">
            <textarea
              rows={3}
              value={o.text}
              onChange={(e) => patch({ text: e.target.value })}
              onBlur={settle}
            />
          </Field>
          <Field label="Tipo de letra">
            <select value={o.font} onChange={(e) => patchNow({ font: e.target.value as FontKey })}>
              {(Object.keys(FONTS) as FontKey[]).map((k) => <option key={k} value={k}>{FONTS[k].label}</option>)}
            </select>
          </Field>
          <NumField label="Tamaño" value={o.size} min={8} max={240} onChange={(v) => patch({ size: v })} onDone={settle} />
          <div className="cxe-row">
            <ToggleBtn on={o.bold} onClick={() => patchNow({ bold: !o.bold })} label="Negrita" />
            <ToggleBtn on={o.italic} onClick={() => patchNow({ italic: !o.italic })} label="Cursiva" />
          </div>
          <Field label="Alineación">
            <div className="cxe-seg">
              {(['left', 'center', 'right'] as Align[]).map((a) => (
                <button key={a} type="button" className={o.align === a ? 'is-on' : ''} onClick={() => patchNow({ align: a })}>
                  {a === 'left' ? 'Izquierda' : a === 'center' ? 'Centro' : 'Derecha'}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Color del texto">
            <ColorField value={o.color} onChange={(v) => patch({ color: v })} onDone={settle} />
          </Field>
        </>
      );
      break;
    case 'imagen':
      body = (
        <>
          <ImageField label="Imagen" value={o.src} onChange={(v) => patchNow({ src: v })} onError={flash} />
          <Field label="Ajuste">
            <FitSelect value={o.fit} onChange={(v) => patchNow({ fit: v })} />
          </Field>
          <Range label="Esquinas redondeadas" value={Math.round(o.radius)} min={0} max={200} onChange={(v) => patch({ radius: v })} onDone={settle} />
          <LinkField label="Al tocar la imagen" link={o.link} pages={pages} onChange={(l) => patchNow({ link: l })} onDone={settle} />
        </>
      );
      break;
    case 'boton':
      body = (
        <>
          <Field label="Texto del botón">
            <input value={o.label} maxLength={40} onChange={(e) => patch({ label: e.target.value })} onBlur={settle} />
          </Field>
          <Field label="Color del botón">
            <ColorField value={o.bg} onChange={(v) => patch({ bg: v })} onDone={settle} />
          </Field>
          <Field label="Color del texto">
            <ColorField value={o.color} onChange={(v) => patch({ color: v })} onDone={settle} />
          </Field>
          <NumField label="Tamaño de letra" value={o.size} min={8} max={120} onChange={(v) => patch({ size: v })} onDone={settle} />
          <Range label="Esquinas" value={Math.round(o.radius)} min={0} max={200} onChange={(v) => patch({ radius: v })} onDone={settle} />
          <Field label="Al tocar">
            <select value={o.accion ?? 'enlace'} onChange={(e) => patchNow({ accion: e.target.value as BtnAction })}>
              {(Object.keys(BTN_ACTION_LABELS) as BtnAction[]).map((k) => <option key={k} value={k}>{BTN_ACTION_LABELS[k]}</option>)}
            </select>
          </Field>
          {(o.accion ?? 'enlace') === 'enlace' && <LinkField label="Ir a" link={o.link} pages={pages} onChange={(l) => patchNow({ link: l })} onDone={settle} />}
          <Field label="Animación">
            <select value={o.anim ?? 'ninguna'} onChange={(e) => patchNow({ anim: e.target.value as BtnAnim })}>
              {(Object.keys(BTN_ANIM_LABELS) as BtnAnim[]).map((k) => <option key={k} value={k}>{BTN_ANIM_LABELS[k]}</option>)}
            </select>
          </Field>
          <Field label="Efecto al pasar el cursor">
            <select value={o.hover ?? 'ninguno'} onChange={(e) => patchNow({ hover: e.target.value as BtnHover })}>
              {(Object.keys(HOVER_LABELS) as BtnHover[]).map((k) => <option key={k} value={k}>{HOVER_LABELS[k]}</option>)}
            </select>
          </Field>
          <Range label="Grosor del borde" value={o.borderWidth ?? 0} min={0} max={20} onChange={(v) => patch({ borderWidth: v })} onDone={settle} />
          <Field label="Color del borde">
            <ColorField value={o.borderColor ?? '#1d4ed8'} onChange={(v) => patch({ borderColor: v })} onDone={settle} />
          </Field>
          <Field label="Sombra">
            <select value={o.shadow ?? 'ninguna'} onChange={(e) => patchNow({ shadow: e.target.value as BtnShadow })}>
              {(Object.keys(SHADOW_LABELS) as BtnShadow[]).map((k) => <option key={k} value={k}>{SHADOW_LABELS[k]}</option>)}
            </select>
          </Field>
          <Field label="Icono">
            <div className="cxe-row">
              <select value={o.icon ?? ''} onChange={(e) => patchNow({ icon: e.target.value as IconKey | '' })} aria-label="Icono del botón">
                <option value="">Sin icono</option>
                {ICON_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
              <select value={o.iconSide ?? 'izquierda'} onChange={(e) => patchNow({ iconSide: e.target.value as IconSide })} aria-label="Lado del icono">
                <option value="izquierda">A la izquierda</option>
                <option value="derecha">A la derecha</option>
              </select>
            </div>
          </Field>
          <Field label="Acción al tocar">
            <select value={o.accion ?? 'enlace'} onChange={(e) => patchNow({ accion: e.target.value as BtnAction })} aria-label="Acción al tocar">
              {(Object.keys(BTN_ACTION_LABELS) as BtnAction[]).map((k) => <option key={k} value={k}>{BTN_ACTION_LABELS[k]}</option>)}
            </select>
          </Field>
          <Field label="Estilos guardados">
            <div className="cxe-estilos">
              {(doc.estilos ?? []).length === 0 && <small className="cxe-hint">Guarda el aspecto de este botón para usarlo en otros.</small>}
              {(doc.estilos ?? []).map((st, i) => (
                <div key={`${st.name}${i}`} className="cxe-row">
                  <button type="button" onClick={() => onApplyStyle(st)}>Aplicar «{st.name}»</button>
                  <button type="button" className="cxe-danger" onClick={() => onDeleteStyle(i)} aria-label={`Quitar estilo ${st.name}`}>Quitar</button>
                </div>
              ))}
              <div className="cxe-row">
                <input value={styleName} maxLength={30} placeholder="Nombre del estilo" aria-label="Nombre del estilo" onChange={(e) => setStyleName(e.target.value)} />
                <button type="button" disabled={(doc.estilos ?? []).length >= MAX_STYLES} onClick={() => { onSaveStyle(styleName.trim() || 'Mi estilo'); setStyleName(''); }}>Guardar estilo</button>
              </div>
            </div>
          </Field>
        </>
      );
      break;
    case 'navbar':
      body = (
        <>
          <Field label="Nombre del negocio en el menú">
            <input value={o.brand} maxLength={60} onChange={(e) => patch({ brand: e.target.value })} onBlur={settle} />
          </Field>
          <Field label="Color de fondo">
            <ColorField value={o.bg} onChange={(v) => patch({ bg: v })} onDone={settle} />
          </Field>
          <Field label="Color del texto">
            <ColorField value={o.color} onChange={(v) => patch({ color: v })} onDone={settle} />
          </Field>
          <div className="cxe-stack">
            <span className="cxe-label">Enlaces del menú</span>
            {o.links.map((l, i) => (
              <div key={l.id} className="cxe-linkrow">
                <input
                  value={l.label}
                  maxLength={30}
                  aria-label={`Texto del enlace ${i + 1}`}
                  onChange={(e) => patch({ links: o.links.map((x) => (x.id === l.id ? { ...x, label: e.target.value } : x)) })}
                  onBlur={settle}
                />
                <LinkSelect
                  link={l.link}
                  pages={pages}
                  onChange={(lk) => patchNow({ links: o.links.map((x) => (x.id === l.id ? { ...x, link: lk } : x)) })}
                />
                <div className="cxe-row">
                  <button type="button" onClick={() => i > 0 && patchNow({ links: swap(o.links, i, i - 1) })} disabled={i === 0} aria-label="Subir enlace">↑</button>
                  <button type="button" onClick={() => i < o.links.length - 1 && patchNow({ links: swap(o.links, i, i + 1) })} disabled={i === o.links.length - 1} aria-label="Bajar enlace">↓</button>
                  <button type="button" className="cxe-danger" onClick={() => patchNow({ links: o.links.filter((x) => x.id !== l.id) })} aria-label="Quitar enlace">Quitar</button>
                </div>
              </div>
            ))}
            <button
              type="button"
              disabled={o.links.length >= MAX_NAV_LINKS}
              onClick={() => patchNow({ links: [...o.links, { id: newId('l'), label: 'Enlace', link: { type: 'none' } }] })}
            >
              + Añadir enlace
            </button>
          </div>
        </>
      );
      break;
    case 'forma':
      body = (
        <>
          <Field label="Color">
            <ColorField value={o.fill} onChange={(v) => patch({ fill: v })} onDone={settle} />
          </Field>
          <Field label="Figura">
            <select value={o.shape ?? 'rect'} onChange={(e) => patchNow({ shape: e.target.value as FormaShape })}>
              {(Object.keys(SHAPE_LABELS) as (keyof typeof SHAPE_LABELS)[]).map((k) => <option key={k} value={k}>{SHAPE_LABELS[k]}</option>)}
            </select>
          </Field>
          <Range label="Esquinas (solo rectángulo)" value={Math.round(o.radius)} min={0} max={300} onChange={(v) => patch({ radius: v })} onDone={settle} />
        </>
      );
      break;
    case 'contacto':
      body = (
        <>
          <Field label="Título de contacto"><input value={o.title} maxLength={100} onChange={(e) => patch({ title: e.target.value })} onBlur={settle} /></Field>
          <Field label="Dirección de contacto"><input value={o.address} maxLength={200} placeholder="Dirección del negocio" onChange={(e) => patch({ address: e.target.value })} onBlur={settle} /></Field>
          <Field label="Teléfono de contacto"><input type="tel" value={o.phone} maxLength={40} placeholder="Ejemplo: +34 600 123 456" onChange={(e) => patch({ phone: e.target.value })} onBlur={settle} /></Field>
          {o.phone.trim() && !contactPhoneHref(o.phone) && <small role="alert">Indica un teléfono válido con entre 5 y 15 dígitos.</small>}
          <Field label="Correo de contacto"><input type="email" value={o.email} maxLength={254} placeholder="nombre@ejemplo.com" onChange={(e) => patch({ email: e.target.value })} onBlur={settle} /></Field>
          {o.email.trim() && !contactEmailHref(o.email) && <small role="alert">Indica un correo válido para habilitar su enlace.</small>}
          <p className="cxe-hint">El enlace de mapa abre Google Maps solo si el visitante lo pulsa. Teléfono y correo abren las aplicaciones del dispositivo. No se envía ni almacena ningún formulario.</p>
          <Field label="Color de fondo"><ColorField value={o.bg} onChange={(v) => patch({ bg: v })} onDone={settle} /></Field>
          <Field label="Color del texto"><ColorField value={o.color} onChange={(v) => patch({ color: v })} onDone={settle} /></Field>
          <Field label="Color de acento"><ColorField value={o.accent} onChange={(v) => patch({ accent: v })} onDone={settle} /></Field>
          <p className="cxe-hint">En escritorio y modo libre la ficha puede desplazarse dentro de su caja; en modo automático crece con el contenido.</p>
        </>
      );
      break;
    case 'horario':
      body = (
        <>
          <Field label="Título del horario"><input value={o.title} maxLength={100} onChange={(e) => patch({ title: e.target.value })} onBlur={settle} /></Field>
          <TimeZoneField key={o.id} value={o.timeZone} id={o.id} onCommit={(timeZone) => patchNow({ timeZone })} onError={flash} />
          <p className="cxe-hint">Confirma la zona horaria del negocio. Una franja por día; si el cierre es anterior a la apertura, termina al día siguiente. Horas iguales no son válidas. No contempla festivos ni cierres especiales.</p>
          {o.days.map((day, index) => <div className="cxe-flow-group" key={WEEKDAYS[index]}>
            <label><input type="checkbox" aria-label={`Abrir ${WEEKDAYS[index]}`} checked={day.enabled} onChange={(e) => patchNow({ days: o.days.map((d, i) => i === index ? { ...d, enabled: e.target.checked } : d) })} /> {WEEKDAYS[index]}</label>
            {day.enabled && <div className="cxe-row">
              <Field label={`Apertura ${WEEKDAYS[index]}`}><input type="time" value={day.start} onChange={(e) => patch({ days: o.days.map((d, i) => i === index ? { ...d, start: e.target.value } : d) })} onBlur={settle} /></Field>
              <Field label={`Cierre ${WEEKDAYS[index]}`}><input type="time" value={day.end} onChange={(e) => patch({ days: o.days.map((d, i) => i === index ? { ...d, end: e.target.value } : d) })} onBlur={settle} /></Field>
            </div>}
            {day.enabled && (!day.start || !day.end || day.start === day.end) && <small role="alert">Indica horas de apertura y cierre diferentes.</small>}
          </div>)}
          <Field label="Color de fondo"><ColorField value={o.bg} onChange={(v) => patch({ bg: v })} onDone={settle} /></Field>
          <Field label="Color del texto"><ColorField value={o.color} onChange={(v) => patch({ color: v })} onDone={settle} /></Field>
          <Field label="Color de acento"><ColorField value={o.accent} onChange={(v) => patch({ accent: v })} onDone={settle} /></Field>
        </>
      );
      break;
    case 'faq_lista':
      body = (
        <>
          <Field label="Título de preguntas"><input value={o.title} maxLength={100} onChange={(e) => patch({ title: e.target.value })} onBlur={settle} /></Field>
          <p className="cxe-hint">Añade hasta {MAX_FAQ_ITEMS} preguntas. En «Probar» se abren al tocar o con teclado.</p>
          {o.items.map((item, index) => <div className="cxe-flow-group" key={index}>
            <strong>Pregunta {index + 1}</strong>
            <Field label={`Pregunta ${index + 1}`}><input value={item.question} maxLength={160} onChange={(e) => patch({ items: o.items.map((v, i) => i === index ? { ...v, question: e.target.value } : v) })} onBlur={settle} /></Field>
            <Field label={`Respuesta ${index + 1}`}><textarea aria-label={`Respuesta ${index + 1}`} rows={3} value={item.answer} maxLength={800} onChange={(e) => patch({ items: o.items.map((v, i) => i === index ? { ...v, answer: e.target.value } : v) })} onBlur={settle} /></Field>
            <button type="button" onClick={() => patchNow({ items: o.items.filter((_, i) => i !== index) })}>Quitar pregunta {index + 1}</button>
          </div>)}
          <button type="button" disabled={o.items.length >= MAX_FAQ_ITEMS} onClick={() => patchNow({ items: [...o.items, { question: 'Nueva pregunta', answer: 'Escribe la respuesta.' }] })}>Añadir pregunta</button>
          <Field label="Color de fondo"><ColorField value={o.bg} onChange={(v) => patch({ bg: v })} onDone={settle} /></Field>
          <Field label="Color del texto"><ColorField value={o.color} onChange={(v) => patch({ color: v })} onDone={settle} /></Field>
          <Field label="Color de acento"><ColorField value={o.accent} onChange={(v) => patch({ accent: v })} onDone={settle} /></Field>
          <p className="cxe-hint">En escritorio y modo libre el contenido puede desplazarse dentro de su caja. En móvil automático crece con las respuestas.</p>
        </>
      );
      break;
    case 'cuadricula':
      body = (
        <>
          <p className="cxe-hint">En «Probar» organiza los productos visibles de esta página y sustituye sus tarjetas individuales. Los productos siguen editándose por separado. Si ocultas o quitas la cuadrícula, vuelven a mostrarse sus tarjetas. Solo una cuadrícula por página.</p>
          <Field label="Columnas en escritorio">
            <select value={o.columns} onChange={(e) => patchNow({ columns: Number(e.target.value) as 2 | 3 | 4 })}>
              {[2, 3, 4].map((n) => <option key={n} value={n}>{n} columnas</option>)}
            </select>
          </Field>
          <small className="cxe-hint">En móviles y tabletas las columnas se adaptan al ancho disponible. En escritorio o modo libre, si hay muchos productos, la cuadrícula se desplaza dentro de su caja.</small>
        </>
      );
      break;
    case 'producto':
      body = (
        <>
          <Field label="Nombre del producto">
            <input value={o.name} maxLength={60} onChange={(e) => patch({ name: e.target.value })} onBlur={settle} />
          </Field>
          <Field label="Descripción corta">
            <input value={o.note} maxLength={80} onChange={(e) => patch({ note: e.target.value })} onBlur={settle} />
          </Field>
          <Field label="Categoría del producto">
            <input value={o.category ?? ''} maxLength={40} placeholder="Por ejemplo: Ropa" onChange={(e) => patch({ category: e.target.value })} onBlur={settle} />
          </Field>
          <div className="cxe-row">
            <NumField label="Precio" value={o.price} min={0} max={99_999_999} onChange={(v) => patch({ price: v })} onDone={settle} />
            <Field label="Moneda">
              <input value={o.currency} maxLength={8} onChange={(e) => patch({ currency: e.target.value })} onBlur={settle} />
            </Field>
          </div>
          <OptionsField key={`${o.id}-sizes`} label="Tallas disponibles" values={o.sizes ?? []} onCommit={(sizes) => patchNow({ sizes })} />
          <OptionsField key={`${o.id}-colors`} label="Colores disponibles" values={o.colors ?? []} onCommit={(colors) => patchNow({ colors })} />
          <small className="cxe-hint">Escribe una opción por línea, hasta 12. Si hay opciones, el cliente debe elegirlas antes de añadir al carrito. No controlan existencias ni modifican el precio.</small>
          <Field label="Precio anterior (opcional)">
            <input type="number" aria-label="Precio anterior (opcional)" min={0} max={99_999_999} value={o.previousPrice ?? ''} onChange={(e) => {
              const value = e.target.value; const number = Number(value);
              patch({ previousPrice: value && Number.isFinite(number) ? Math.min(99_999_999, Math.max(0, Math.round(number))) : undefined });
            }} onBlur={settle} />
          </Field>
          <small className="cxe-hint">Solo se muestra tachado si es mayor que el precio actual. El carrito usa el precio actual.</small>
          <Field label="Etiqueta del producto">
            <select value={o.badge ?? 'ninguna'} onChange={(e) => patchNow({ badge: e.target.value === 'ninguna' ? undefined : e.target.value as 'nuevo' | 'oferta' })}>
              <option value="ninguna">Ninguna</option><option value="nuevo">Nuevo</option><option value="oferta">Oferta</option>
            </select>
          </Field>
          <ImageField label="Foto del producto" value={o.image} onChange={(v) => patchNow({ image: v })} onError={flash} />
          <div className="cxe-responsive-settings">
            <strong>Galería de producto</strong>
            <small className="cxe-hint">Hasta cuatro fotos adicionales; aparecen en la ficha de producto. Se guardan dentro del catálogo y cuentan para su límite de tamaño.</small>
            {(o.gallery ?? []).map((image, index) => <div className="cxe-row" key={index}>
              <img src={image} alt={`Foto adicional ${index + 1}`} style={{ width: 60, height: 60, objectFit: 'cover', borderRadius: 6 }} />
              <button type="button" onClick={() => patchNow({ gallery: (o.gallery ?? []).filter((_, i) => i !== index) })}>Quitar foto adicional {index + 1}</button>
            </div>)}
            {(o.gallery?.length ?? 0) < MAX_PRODUCT_GALLERY_IMAGES && <ImageField label="Añadir foto a la galería" value="" onChange={(v) => { if (v) patchNow({ gallery: [...(o.gallery ?? []), v] }); }} onError={flash} />}
          </div>
          <Field label="Color de la tarjeta">
            <ColorField value={o.bg} onChange={(v) => patch({ bg: v })} onDone={settle} />
          </Field>
          <Field label="Color de acento (precio y botón)">
            <ColorField value={o.accent} onChange={(v) => patch({ accent: v })} onDone={settle} />
          </Field>
        </>
      );
      break;
    case 'carrito':
      body = (
        <>
          <Field label="Color del botón">
            <ColorField value={o.bg} onChange={(v) => patch({ bg: v })} onDone={settle} />
          </Field>
          <Field label="Color del icono">
            <ColorField value={o.color} onChange={(v) => patch({ color: v })} onDone={settle} />
          </Field>
          <Field label="Posición fija en la pantalla">
            <div className="cxe-seg">
              {CORNERS.map(([k, label]) => (
                <button key={k} type="button" className={(o.pos ?? 'br') === k ? 'is-on' : ''} onClick={() => patchNow({ pos: k })}>{label}</button>
              ))}
            </div>
          </Field>
          <p className="cxe-hint">El carrito se queda fijo en la pantalla al hacer scroll. En el lienzo lo ves donde lo dejes.</p>
        </>
      );
      break;
    case 'detalle':
      body = (
        <>
          <Field label="Color de fondo">
            <ColorField value={o.bg} onChange={(v) => patch({ bg: v })} onDone={settle} />
          </Field>
          <Field label="Color del texto">
            <ColorField value={o.color} onChange={(v) => patch({ color: v })} onDone={settle} />
          </Field>
          <Field label="Color de acento (precio y botón)">
            <ColorField value={o.accent} onChange={(v) => patch({ accent: v })} onDone={settle} />
          </Field>
          <Field label="Texto del botón">
            <input value={o.buttonLabel} maxLength={30} onChange={(e) => patch({ buttonLabel: e.target.value })} onBlur={settle} />
          </Field>
          <Field label="Texto para volver">
            <input value={o.backLabel} maxLength={30} onChange={(e) => patch({ backLabel: e.target.value })} onBlur={settle} />
          </Field>
          <p className="cxe-hint">Una sola ficha sirve para todos los productos: al tocar uno, el cliente la ve con ese producto. En el editor se muestra un ejemplo.</p>
        </>
      );
      break;
    case 'icono':
      body = (
        <>
          <Field label="Icono">
            <div className="cxe-iconpick">
              {ICON_KEYS.map((k) => (
                <button key={k} type="button" className={o.icon === k ? 'is-on' : ''} aria-label={`Icono ${k}`} title={k} onClick={() => patchNow({ icon: k })}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={ICON_PATHS[k]} />
                  </svg>
                </button>
              ))}
            </div>
          </Field>
          <Field label="Color">
            <ColorField value={o.color} onChange={(v) => patch({ color: v })} onDone={settle} />
          </Field>
        </>
      );
      break;
    case 'emoji':
      body = (
        <>
          <Field label="Emoji o símbolo">
            <input value={o.glyph} maxLength={8} onChange={(e) => patch({ glyph: e.target.value.slice(0, 8) })} onBlur={settle} />
          </Field>
          <div className="cxe-emojis" aria-label="Emojis rápidos">
            {EMOJIS.map((g) => (
              <button key={g} type="button" onClick={() => patchNow({ glyph: g })} aria-label={`Usar ${g}`}>{g}</button>
            ))}
          </div>
        </>
      );
      break;
    case 'bloque': {
      const info = BLOQUE_INFO[o.kind];
      body = (
        <>
          <Field label="Tipo de bloque">
            <select value={o.kind} onChange={(e) => patchNow({ kind: e.target.value as BloqueKind })}>
              {BLOQUE_KINDS.map((k) => (
                <option key={k} value={k}>{BLOQUE_INFO[k].label}</option>
              ))}
            </select>
          </Field>
          <Field label="Título">
            <input value={o.titulo} onChange={(e) => patch({ titulo: e.target.value })} onBlur={settle} />
          </Field>
          {info.ayuda && (
            <Field label={info.ayuda}>
              <textarea rows={4} value={o.texto} onChange={(e) => patch({ texto: e.target.value })} onBlur={settle} />
            </Field>
          )}
          <Field label="Color de fondo">
            <ColorField value={o.bg} onChange={(v) => patch({ bg: v })} onDone={settle} />
          </Field>
          <Field label="Color del texto">
            <ColorField value={o.color} onChange={(v) => patch({ color: v })} onDone={settle} />
          </Field>
          <Field label="Color de acento">
            <ColorField value={o.accent} onChange={(v) => patch({ accent: v })} onDone={settle} />
          </Field>
          {info.enlace && <LinkField label="Al tocar" link={o.link} pages={pages} onChange={(l) => patchNow({ link: l })} onDone={settle} />}
        </>
      );
      break;
    }
    case 'hamburguesa':
      body = (
        <>
          <Field label="Icono del botón">
            <div className="cxe-seg">
              {(Object.keys(MENU_STYLE_LABELS) as MenuStyle[]).map((k) => (
                <button key={k} type="button" className={o.style === k ? 'is-on' : ''} onClick={() => patchNow({ style: k })}>{MENU_STYLE_LABELS[k]}</button>
              ))}
            </div>
          </Field>
          <Field label="Color del icono">
            <ColorField value={o.color} onChange={(v) => patch({ color: v })} onDone={settle} />
          </Field>
          <Field label="Fondo del botón">
            <ColorField value={o.bg} onChange={(v) => patch({ bg: v })} onDone={settle} />
          </Field>
          <Range label="Esquinas del botón" value={Math.round(o.radius)} min={0} max={200} onChange={(v) => patch({ radius: v })} onDone={settle} />
          <Field label="Dónde sale el panel">
            <select value={o.side} onChange={(e) => patchNow({ side: e.target.value as MenuSide })}>
              {(Object.keys(MENU_SIDE_LABELS) as MenuSide[]).map((k) => <option key={k} value={k}>{MENU_SIDE_LABELS[k]}</option>)}
            </select>
          </Field>
          <Field label="Animación del panel">
            <select value={o.anim} onChange={(e) => patchNow({ anim: e.target.value as MenuAnim })}>
              {(Object.keys(MENU_ANIM_LABELS) as MenuAnim[]).map((k) => <option key={k} value={k}>{MENU_ANIM_LABELS[k]}</option>)}
            </select>
          </Field>
          <NumField label="Duración (ms)" value={o.ms} min={80} max={1500} step={10} onChange={(v) => patch({ ms: v })} onDone={settle} />
          <Field label="Fondo del panel">
            <ColorField value={o.panelBg} onChange={(v) => patch({ panelBg: v })} onDone={settle} />
          </Field>
          <Field label="Color del texto del panel">
            <ColorField value={o.panelColor} onChange={(v) => patch({ panelColor: v })} onDone={settle} />
          </Field>
          <div className="cxe-stack">
            <span className="cxe-label">Enlaces del panel</span>
            {o.links.map((l, i) => (
              <div key={l.id} className="cxe-linkrow">
                <input
                  value={l.label}
                  maxLength={30}
                  aria-label={`Texto del enlace ${i + 1}`}
                  onChange={(e) => patch({ links: o.links.map((x) => (x.id === l.id ? { ...x, label: e.target.value } : x)) })}
                  onBlur={settle}
                />
                <LinkSelect
                  link={l.link}
                  pages={pages}
                  onChange={(lk) => patchNow({ links: o.links.map((x) => (x.id === l.id ? { ...x, link: lk } : x)) })}
                />
                <div className="cxe-row">
                  <button type="button" onClick={() => i > 0 && patchNow({ links: swap(o.links, i, i - 1) })} disabled={i === 0} aria-label="Subir enlace">↑</button>
                  <button type="button" onClick={() => i < o.links.length - 1 && patchNow({ links: swap(o.links, i, i + 1) })} disabled={i === o.links.length - 1} aria-label="Bajar enlace">↓</button>
                  <button type="button" className="cxe-danger" onClick={() => patchNow({ links: o.links.filter((x) => x.id !== l.id) })} aria-label="Quitar enlace">Quitar</button>
                </div>
              </div>
            ))}
            <button
              type="button"
              disabled={o.links.length >= MAX_NAV_LINKS}
              onClick={() => patchNow({ links: [...o.links, { id: newId('l'), label: 'Enlace', link: { type: 'none' } }] })}
            >
              + Añadir enlace
            </button>
          </div>
          <button type="button" className={menuPreviewing ? 'is-on' : ''} aria-pressed={menuPreviewing} onClick={() => onPreviewMenu(!menuPreviewing)}>
            {menuPreviewing ? 'Ocultar panel en el lienzo' : 'Ver panel en el lienzo'}
          </button>
          <p className="cxe-hint">En la vista pública el panel se abre al tocar el botón. Se cierra con la ×, tocando fuera o con Escape.</p>
        </>
      );
      break;
  }

  return (
    <div className="cxe-stack">
      <p className="cxe-objname">{OBJECT_LABELS[o.type]}</p>
      {body}
      {geo}
      <fieldset className="cxe-responsive-settings">
        <legend>Adaptación por dispositivo</legend>
        <p className="cxe-hint">Estos ajustes afectan la vista pública y «Probar», no cambian el diseño de escritorio. El ancho es relativo a la columna disponible.</p>
        {(['mobile', 'tablet'] as ResponsiveDevice[]).map((device) => {
          const label = device === 'mobile' ? 'Móvil' : 'Tableta';
          const settings = o.responsive?.[device] ?? {};
          const apply = (changes: Partial<ResponsiveSettings>) => patchNow({ responsive: { ...o.responsive, [device]: { ...settings, ...changes } } });
          const canResize = !['fondo', 'forma', 'icono', 'emoji', 'hamburguesa', 'carrito'].includes(o.type);
          return <div key={device} className="cxe-responsive-device">
            <strong>{label}</strong>
            {o.type !== 'carrito' && <label><input type="checkbox" aria-label={`Ocultar en ${label.toLowerCase()}`} checked={settings.hidden === true} onChange={(e) => apply({ hidden: e.target.checked })} /> Ocultar en {label.toLowerCase()}</label>}
            {o.type !== 'carrito' && o.type !== 'fondo' && <Field label={`Orden en ${label.toLowerCase()}`}>
              <select value={settings.order ?? 'auto'} onChange={(e) => apply({ order: e.target.value === 'auto' ? undefined : e.target.value as 'first' | 'last' })}>
                <option value="auto">Automático</option><option value="first">Antes del contenido</option><option value="last">Después del contenido</option>
              </select>
            </Field>}
            {page.deviceLayout?.[device] === 'free' && o.type !== 'fondo' && o.type !== 'carrito' && (() => {
              const rect = settings.rect ?? defaultDeviceRect(o, device);
              const setRect = (key: 'x' | 'y' | 'w' | 'h', value: number) => {
                const next = normalizeDeviceRect({ ...rect, [key]: value }, device);
                if (next) patch({ responsive: { ...o.responsive, [device]: { ...settings, rect: next } } });
              };
              const name = label.toLowerCase();
              return <fieldset className="cxe-geo"><legend>Posición libre en {name}</legend>
                <NumField label={`X en ${name}`} value={rect.x} min={0} max={DEVICE_CANVAS_WIDTH[device]} onChange={(v) => setRect('x', v)} onDone={settle} />
                <NumField label={`Y en ${name}`} value={rect.y} min={0} max={6000} onChange={(v) => setRect('y', v)} onDone={settle} />
                <NumField label={`Ancho libre en ${name}`} value={rect.w} min={12} max={DEVICE_CANVAS_WIDTH[device]} onChange={(v) => setRect('w', v)} onDone={settle} />
                <NumField label={`Alto libre en ${name}`} value={rect.h} min={12} max={6000} onChange={(v) => setRect('h', v)} onDone={settle} />
              </fieldset>;
            })()}
            {page.deviceLayout?.[device] === 'free' && <small className="cxe-hint">En modo libre no se aplica el orden ni el ancho automático. El tamaño del lienzo de referencia es {DEVICE_CANVAS_WIDTH[device]} unidades de ancho.</small>}
            {canResize && <Field label={`Ancho en ${label.toLowerCase()}`}>
              <select value={settings.width ?? 'auto'} onChange={(e) => apply({ width: e.target.value === 'auto' ? undefined : Number(e.target.value) as 50 | 75 | 100 })}>
                <option value="auto">Automático</option><option value="50">50 % de su columna</option><option value="75">75 % de su columna</option><option value="100">100 % de su columna</option>
              </select>
            </Field>}
          </div>;
        })}
      </fieldset>
      <div className="cxe-row cxe-layers">
        <button type="button" onClick={() => onLayer('front')}>Traer al frente</button>
        <button type="button" onClick={() => onLayer(1)}>Subir</button>
        <button type="button" onClick={() => onLayer(-1)}>Bajar</button>
        <button type="button" onClick={() => onLayer('back')}>Enviar atrás</button>
      </div>
      <div className="cxe-row">
        <button type="button" onClick={onDuplicate}>Duplicar</button>
        <button type="button" className="cxe-danger" onClick={onDelete}>Eliminar</button>
      </div>
      <p className="cxe-hint">Atajos: flechas mueven (Mayús = 10), Supr borra, Ctrl+D duplica, Ctrl+Z deshace.</p>
    </div>
  );
}

function swap<T>(list: T[], a: number, b: number): T[] {
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

// ---------- Controles ----------

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="cxe-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

const TIME_ZONES = (() => {
  try {
    const i = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
    return ['UTC', ...(i.supportedValuesOf?.('timeZone') ?? ['America/Havana', 'America/New_York', 'Europe/Madrid'])];
  } catch { return ['UTC', 'America/Havana', 'America/New_York', 'Europe/Madrid']; }
})();
function TimeZoneField({ value, id, onCommit, onError }: { value: string; id: string; onCommit: (value: string) => void; onError: (message: string) => void }) {
  const [zone, setZone] = useState(value);
  useEffect(() => setZone(value), [value]);
  return <Field label="Zona horaria del negocio"><input list={`zone-${id}`} value={zone} maxLength={100} placeholder="Ejemplo: Europe/Madrid" onChange={(e) => setZone(e.target.value)} onBlur={() => {
    const next = zone.trim();
    if (!isValidZone(next)) { setZone(value); onError('Zona horaria no válida. Elige una zona de la lista.'); return; }
    if (next !== value) onCommit(next);
  }} /><datalist id={`zone-${id}`}>{TIME_ZONES.map((z) => <option key={z} value={z} />)}</datalist></Field>;
}

function OptionsField({ label, values, onCommit }: { label: string; values: string[]; onCommit: (values: string[]) => void }) {
  const serialized = values.join('\n');
  const [text, setText] = useState(serialized);
  useEffect(() => setText(serialized), [serialized]);
  return <Field label={label}><textarea value={text} maxLength={1000} rows={3} onChange={(e) => setText(e.target.value)} onBlur={() => {
    const next = normalizeProductOptions(text.split('\n')); setText(next.join('\n'));
    if (next.join('\n') !== serialized) onCommit(next);
  }} /></Field>;
}

function ColorField({ value, onChange, onDone }: { value: string; onChange: (v: string) => void; onDone: () => void }) {
  return (
    <div className="cxe-color">
      <div className="cxe-swatches">
        {PALETTE.map((c) => (
          <button key={c} type="button" className="cxe-sw" style={{ background: c }} aria-label={`Color ${c}`} onClick={() => { onChange(c); onDone(); }} />
        ))}
      </div>
      <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#ffffff'} onChange={(e) => onChange(e.target.value)} onBlur={onDone} aria-label="Elegir color" />
    </div>
  );
}

function NumField({ label, value, min, max, step = 1, onChange, onDone }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; onDone: () => void }) {
  return (
    <Field label={label}>
      <input
        type="number"
        value={Number.isFinite(value) ? value : 0}
        min={min}
        max={max}
        step={step}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        }}
        onBlur={onDone}
      />
    </Field>
  );
}

function Range({ label, value, min, max, onChange, onDone }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; onDone: () => void }) {
  return (
    <Field label={`${label}: ${value}`}>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} onPointerUp={onDone} onKeyUp={onDone} onBlur={onDone} />
    </Field>
  );
}

function ToggleBtn({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" className={on ? 'is-on' : ''} aria-pressed={on} onClick={onClick}>{label}</button>
  );
}

function FitSelect({ value, onChange }: { value: Fit; onChange: (v: Fit) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Fit)}>
      <option value="cover">Llenar (recortar)</option>
      <option value="contain">Completa (sin recortar)</option>
    </select>
  );
}

function ImageField({ label, value, onChange, onError }: { label: string; value: string; onChange: (v: string) => void; onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="cxe-field">
      <span>{label}</span>
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          try {
            onChange(await fileToDataUrl(f));
          } catch (err) {
            onError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      <div className="cxe-row">
        {busy && <small className="cxe-hint">Procesando imagen…</small>}
        {value && <button type="button" className="cxe-danger" onClick={() => onChange('')}>Quitar imagen</button>}
      </div>
    </div>
  );
}

function LinkSelect({ link, pages, onChange }: { link: Link; pages: Page[]; onChange: (l: Link) => void }) {
  const val = link.type === 'none' ? 'none' : link.type === 'page' ? `page:${link.pageId}` : 'url';
  return (
    <div className="cxe-linkpick">
      <select
        value={val}
        aria-label="Destino del enlace"
        onChange={(e) => {
          const v = e.target.value;
          if (v === 'none') onChange({ type: 'none' });
          else if (v === 'url') onChange({ type: 'url', url: link.type === 'url' ? link.url : 'https://' });
          else onChange({ type: 'page', pageId: v.slice(5) });
        }}
      >
        <option value="none">Sin enlace</option>
        {pages.map((p) => <option key={p.id} value={`page:${p.id}`}>Ir a escena: {p.name} (#{p.slug})</option>)}
        <option value="url">Enlace web…</option>
      </select>
      {link.type === 'url' && (
        <input
          type="url"
          value={link.url}
          placeholder="https://… o wa.me/…"
          aria-label="Dirección web"
          onChange={(e) => onChange({ type: 'url', url: e.target.value })}
        />
      )}
    </div>
  );
}

function LinkField({ label, link, pages, onChange, onDone }: { label: string; link: Link; pages: Page[]; onChange: (l: Link) => void; onDone: () => void }) {
  return (
    <Field label={label}>
      <div onBlur={onDone}>
        <LinkSelect link={link} pages={pages} onChange={onChange} />
      </div>
    </Field>
  );
}
