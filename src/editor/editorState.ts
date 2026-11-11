// Estado del editor «Diseña tu web»: documento, historial (deshacer/rehacer) y guardado local con caducidad de 24 h.
// Sin IA: todo lo cambia el usuario con los controles.

export type NavLink = { id: string; label: string; visible: boolean };
export type SectionId = 'hero' | 'planes' | 'portafolio' | 'contacto';
export type SectionItem = { id: SectionId; label: string; visible: boolean };
export type Product = { id: string; name: string; price: string; note: string };
export const MAX_PRODUCTS = 12;
export const MAX_NAV = 8;

export type EditorDoc = {
  brand: { name: string; color: string };
  nav: NavLink[];
  hero: { title: string; subtitle: string; cta: string };
  sections: SectionItem[];
  cart: { visible: boolean; x: number; y: number }; // posición en porcentaje del lienzo
  products: Product[];
};

export type History = { past: EditorDoc[]; present: EditorDoc; future: EditorDoc[] };

export const STORAGE_KEY = 'lx_editor_v1';
export const TTL_MS = 24 * 60 * 60 * 1000;
export const HISTORY_LIMIT = 100;

export const DEFAULT_DOC: EditorDoc = {
  brand: { name: 'Mi negocio', color: '#2563eb' },
  nav: [
    { id: 'n1', label: 'Inicio', visible: true },
    { id: 'n2', label: 'Catálogo', visible: true },
    { id: 'n3', label: 'Pedidos', visible: true },
    { id: 'n4', label: 'Contacto', visible: true },
  ],
  hero: { title: 'Tu negocio, en línea', subtitle: 'Catálogo, pedidos y atención por WhatsApp desde un mismo lugar.', cta: 'Ver catálogo' },
  sections: [
    { id: 'hero', label: 'Portada', visible: true },
    { id: 'planes', label: 'Productos destacados', visible: true },
    { id: 'portafolio', label: 'Galería de trabajos', visible: false },
    { id: 'contacto', label: 'Contacto y mapa', visible: true },
  ],
  cart: { visible: true, x: 88, y: 80 },
  products: [
    { id: 'p1', name: 'Camiseta básica', price: '1.200 CUP', note: 'Algodón, varias tallas' },
    { id: 'p2', name: 'Gorra', price: '600 CUP', note: 'Ajustable' },
    { id: 'p3', name: 'Bolso de tela', price: '950 CUP', note: 'Reforzado' },
  ],
};

export const PALETTE = ['#2563eb', '#0ea5b7', '#16a34a', '#f59e0b', '#ef4444', '#8b5cf6', '#db2777', '#111827'];

export function createHistory(doc: EditorDoc = DEFAULT_DOC): History {
  return { past: [], present: doc, future: [] };
}

/** Aplica un cambio confirmado: entra en el historial y anula lo que estaba para rehacer. */
export function commit(h: History, doc: EditorDoc): History {
  if (doc === h.present) return h;
  const past = [...h.past, h.present].slice(-HISTORY_LIMIT);
  return { past, present: doc, future: [] };
}

/** Cambio sin historial (p. ej. mientras se arrastra el carrito; se confirma al soltar). */
export function replace(h: History, doc: EditorDoc): History {
  return { ...h, present: doc };
}

export function undo(h: History): History {
  if (!h.past.length) return h;
  const prev = h.past[h.past.length - 1];
  return { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future] };
}

export function redo(h: History): History {
  if (!h.future.length) return h;
  const [next, ...rest] = h.future;
  return { past: [...h.past, h.present], present: next, future: rest };
}

export function canUndo(h: History): boolean {
  return h.past.length > 0;
}

export function canRedo(h: History): boolean {
  return h.future.length > 0;
}

type Stored = { savedAt: number; doc: EditorDoc };

/** Pone en el documento los campos que faltan en borradores antiguos. */
export function normalizeDoc(d: EditorDoc): EditorDoc {
  return { ...d, products: Array.isArray(d.products) ? d.products : DEFAULT_DOC.products };
}

/** Mueve el elemento `fromId` a la posición de `toId` (arrastrar y soltar). */
export function reorder<T extends { id: string }>(list: T[], fromId: string, toId: string): T[] {
  const from = list.findIndex((x) => x.id === fromId);
  const to = list.findIndex((x) => x.id === toId);
  if (from < 0 || to < 0 || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function isDoc(v: unknown): v is EditorDoc {
  if (!v || typeof v !== 'object') return false;
  const d = v as Partial<EditorDoc>;
  return !!d.brand && Array.isArray(d.nav) && !!d.hero && Array.isArray(d.sections) && !!d.cart;
}

/** Lee el borrador guardado. Si pasaron más de 24 h, lo borra y devuelve null. */
export function loadDraft(storage: Pick<Storage, 'getItem' | 'removeItem'>, now: number = Date.now()): EditorDoc | null {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Stored;
    if (!parsed || typeof parsed.savedAt !== 'number' || !isDoc(parsed.doc)) {
      storage.removeItem(STORAGE_KEY);
      return null;
    }
    if (now - parsed.savedAt > TTL_MS) {
      storage.removeItem(STORAGE_KEY);
      return null;
    }
    return normalizeDoc(parsed.doc);
  } catch {
    return null;
  }
}

export function saveDraft(storage: Pick<Storage, 'setItem'>, doc: EditorDoc, now: number = Date.now()): void {
  try {
    const payload: Stored = { savedAt: now, doc };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Almacenamiento lleno o bloqueado: el editor sigue funcionando sin guardar.
  }
}

export function clearDraft(storage: Pick<Storage, 'removeItem'>): void {
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Nada que hacer.
  }
}

/** Mantiene el carrito dentro del lienzo (0 a 100 %). */
export function clampCart(x: number, y: number): { x: number; y: number } {
  return { x: Math.min(96, Math.max(4, x)), y: Math.min(96, Math.max(4, y)) };
}

export function hexOk(v: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(v);
}
