import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DOC,
  normalizeDoc,
  reorder,
  STORAGE_KEY,
  TTL_MS,
  canRedo,
  canUndo,
  clampCart,
  clearDraft,
  commit,
  createHistory,
  hexOk,
  loadDraft,
  redo,
  replace,
  saveDraft,
  undo,
  type EditorDoc,
} from './editorState';

function memStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    raw: m,
  };
}

const withName = (name: string): EditorDoc => ({ ...DEFAULT_DOC, brand: { ...DEFAULT_DOC.brand, name } });

describe('historial', () => {
  it('deshacer y rehacer recorren los cambios confirmados', () => {
    let h = createHistory(withName('A'));
    h = commit(h, withName('B'));
    h = commit(h, withName('C'));
    expect(h.present.brand.name).toBe('C');
    h = undo(h);
    expect(h.present.brand.name).toBe('B');
    h = undo(h);
    expect(h.present.brand.name).toBe('A');
    expect(canUndo(h)).toBe(false);
    h = redo(h);
    expect(h.present.brand.name).toBe('B');
    expect(canRedo(h)).toBe(true);
  });

  it('un cambio nuevo anula lo que estaba para rehacer', () => {
    let h = createHistory(withName('A'));
    h = commit(h, withName('B'));
    h = undo(h);
    h = commit(h, withName('X'));
    expect(canRedo(h)).toBe(false);
    expect(h.present.brand.name).toBe('X');
  });

  it('replace no añade pasos al historial (arrastre del carrito)', () => {
    let h = createHistory(withName('A'));
    h = replace(h, withName('A2'));
    h = replace(h, withName('A3'));
    expect(canUndo(h)).toBe(false);
    expect(h.present.brand.name).toBe('A3');
  });

  it('no supera el límite de pasos', () => {
    let h = createHistory(withName('0'));
    for (let i = 1; i <= 150; i++) h = commit(h, withName(String(i)));
    expect(h.past.length).toBeLessThanOrEqual(100);
  });
});

describe('borrador guardado', () => {
  it('guarda y recupera el documento dentro de 24 h', () => {
    const s = memStorage();
    const now = 1_000_000;
    saveDraft(s, withName('Demo'), now);
    expect(loadDraft(s, now + TTL_MS - 1000)?.brand.name).toBe('Demo');
  });

  it('caduca a las 24 h y borra el borrador', () => {
    const s = memStorage();
    const now = 1_000_000;
    saveDraft(s, withName('Demo'), now);
    expect(loadDraft(s, now + TTL_MS + 1)).toBeNull();
    expect(s.raw.has(STORAGE_KEY)).toBe(false);
  });

  it('descarta datos corruptos sin lanzar error', () => {
    const s = memStorage();
    s.setItem(STORAGE_KEY, '{no es json');
    expect(loadDraft(s)).toBeNull();
    s.setItem(STORAGE_KEY, JSON.stringify({ savedAt: Date.now(), doc: { nada: true } }));
    expect(loadDraft(s)).toBeNull();
  });

  it('clearDraft elimina el borrador', () => {
    const s = memStorage();
    saveDraft(s, DEFAULT_DOC, 1);
    clearDraft(s);
    expect(loadDraft(s, 2)).toBeNull();
  });
});

describe('utilidades', () => {
  it('mantiene el carrito dentro del lienzo', () => {
    expect(clampCart(-10, 150)).toEqual({ x: 4, y: 96 });
    expect(clampCart(50, 50)).toEqual({ x: 50, y: 50 });
  });

  it('valida colores hexadecimales', () => {
    expect(hexOk('#2563eb')).toBe(true);
    expect(hexOk('azul')).toBe(false);
    expect(hexOk('#fff')).toBe(false);
  });
});

describe('reordenar y compatibilidad', () => {
  it('reorder mueve un elemento a la posición de otro', () => {
    const l = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(reorder(l, 'a', 'c').map((x) => x.id)).toEqual(['b', 'c', 'a']);
    expect(reorder(l, 'c', 'a').map((x) => x.id)).toEqual(['c', 'a', 'b']);
  });

  it('reorder ignora ids inexistentes o el mismo elemento', () => {
    const l = [{ id: 'a' }, { id: 'b' }];
    expect(reorder(l, 'a', 'a')).toBe(l);
    expect(reorder(l, 'x', 'a')).toBe(l);
  });

  it('un borrador sin productos recibe los de ejemplo', () => {
    const old = { ...DEFAULT_DOC, products: undefined } as unknown as EditorDoc;
    expect(normalizeDoc(old).products.length).toBe(DEFAULT_DOC.products.length);
  });
});
