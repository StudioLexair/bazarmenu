// Editor «Diseña tu web»: pantalla propia (se abre en otra pestaña). Todo lo cambia el usuario, en tiempo real.
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent as RDragEvent, type KeyboardEvent as RKeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { setRobots } from '../lib/pageMeta';
import {
  DEFAULT_DOC,
  MAX_NAV,
  MAX_PRODUCTS,
  PALETTE,
  canRedo,
  canUndo,
  clampCart,
  clearDraft,
  commit,
  createHistory,
  hexOk,
  loadDraft,
  redo,
  reorder,
  replace,
  saveDraft,
  undo,
  type EditorDoc,
  type History,
} from '../editor/editorState';
import '../editor/editor.css';

type Tab = 'nav' | 'content' | 'products' | 'colors' | 'sections' | 'cart';
const TABS: { id: Tab; label: string }[] = [
  { id: 'nav', label: 'Navbar' },
  { id: 'content', label: 'Contenido' },
  { id: 'products', label: 'Productos' },
  { id: 'colors', label: 'Colores' },
  { id: 'sections', label: 'Secciones' },
  { id: 'cart', label: 'Carrito' },
];

const newId = () => `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function initialHistory(): History {
  try {
    return createHistory(loadDraft(window.localStorage) ?? DEFAULT_DOC);
  } catch {
    return createHistory(DEFAULT_DOC);
  }
}

/** Tema de la portada principal (lo fija main.tsx o el selector de la web). */
function homeTheme(): 'light' | 'dark' {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

/** Mueve un elemento de la lista una posición (botones de subir y bajar). */
function move<T>(list: T[], index: number, dir: -1 | 1): T[] {
  const j = index + dir;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[index], next[j]] = [next[j], next[index]];
  return next;
}

type Step = { label: string; done: boolean };

export function EditorPage() {
  const [hist, setHist] = useState<History>(initialHistory);
  const doc = hist.present;
  const [tab, setTab] = useState<Tab>('nav');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [canvasTheme, setCanvasTheme] = useState<'light' | 'dark'>(homeTheme);
  const [finishing, setFinishing] = useState<Step[] | null>(null);
  const [finished, setFinished] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  // Documento anterior a una edición continua (arrastre, texto, control deslizante): se confirma al terminar.
  const startRef = useRef<EditorDoc | null>(null);
  const dragRef = useRef<{ list: 'nav' | 'sections' | 'products'; id: string } | null>(null);

  useEffect(() => {
    setRobots('noindex, nofollow');
    document.title = 'Diseña tu web · Studio Lexair';
  }, []);

  // Guardado automático en este navegador (caduca a las 24 h).
  useEffect(() => {
    try {
      saveDraft(window.localStorage, doc);
    } catch {
      // Sin almacenamiento: se edita igual.
    }
  }, [doc]);

  const apply = (next: EditorDoc) => setHist((h) => commit(h, next));
  const live = (next: EditorDoc) => setHist((h) => replace(h, next));
  const finish = () => {
    const start = startRef.current;
    startRef.current = null;
    if (!start) return;
    setHist((h) => (h.present === start ? h : commit({ ...h, present: start }, h.present)));
  };
  const begin = () => {
    if (!startRef.current) startRef.current = doc;
  };

  // Atajos: Ctrl+Z, Ctrl+Y / Ctrl+Mayús+Z. Dejan el deshacer nativo de los campos de texto.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        setHist((h) => undo(h));
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        setHist((h) => redo(h));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- Arrastrar para reordenar (navbar, secciones, productos) ----
  const dropOn = (list: 'nav' | 'sections' | 'products', toId: string) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.list !== list || drag.id === toId) return;
    if (list === 'nav') apply({ ...doc, nav: reorder(doc.nav, drag.id, toId) });
    if (list === 'sections') apply({ ...doc, sections: reorder(doc.sections, drag.id, toId) });
    if (list === 'products') apply({ ...doc, products: reorder(doc.products, drag.id, toId) });
  };
  // El asa (::) inicia el arrastre; la fila entera es el destino. Así los campos de texto siguen editables.
  const handleProps = (list: 'nav' | 'sections' | 'products', id: string) => ({
    draggable: true,
    onDragStart: (e: RDragEvent) => {
      dragRef.current = { list, id };
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', id);
    },
    onDragEnd: () => {
      dragRef.current = null;
    },
  });
  const dropProps = (list: 'nav' | 'sections' | 'products', id: string) => ({
    onDragOver: (e: RDragEvent) => e.preventDefault(),
    onDrop: (e: RDragEvent) => {
      e.preventDefault();
      dropOn(list, id);
    },
  });

  // ---- Carrito: arrastrar en el lienzo ----
  const dragging = useRef(false);
  const moveCart = (clientX: number, clientY: number) => {
    const box = canvasRef.current?.getBoundingClientRect();
    if (!box) return;
    const p = clampCart(((clientX - box.left) / box.width) * 100, ((clientY - box.top) / box.height) * 100);
    live({ ...doc, cart: { ...doc.cart, x: Math.round(p.x), y: Math.round(p.y) } });
  };
  const onCartDown = (e: RPointerEvent<HTMLButtonElement>) => {
    dragging.current = true;
    begin();
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onCartMove = (e: RPointerEvent<HTMLButtonElement>) => {
    if (dragging.current) moveCart(e.clientX, e.clientY);
  };
  const onCartUp = () => {
    if (!dragging.current) return;
    dragging.current = false;
    finish();
  };
  const onCartKey = (e: RKeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 5 : 2;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    const p = clampCart(doc.cart.x + d[0], doc.cart.y + d[1]);
    apply({ ...doc, cart: { ...doc.cart, x: p.x, y: p.y } });
  };

  // ---- Finalizar: pantalla de configuración ----
  const runFinish = () => {
    const steps: Step[] = [
      { label: 'Revisando navbar, secciones y productos', done: false },
      { label: 'Guardando el diseño en este navegador', done: false },
      { label: 'Preparando el resumen', done: false },
    ];
    setFinished(false);
    setFinishing(steps);
    const tick = (i: number) => {
      if (i >= steps.length) {
        setFinishing(null);
        setFinished(true);
        return;
      }
      window.setTimeout(() => {
        try {
          saveDraft(window.localStorage, doc);
        } catch {
          // Sin almacenamiento, el diseño sigue en pantalla.
        }
        setFinishing((prev) => (prev ? prev.map((s, j) => (j <= i ? { ...s, done: true } : s)) : prev));
        tick(i + 1);
      }, 700);
    };
    tick(0);
  };

  const visibleNav = doc.nav.filter((l) => l.visible);
  const visibleSections = doc.sections.filter((s) => s.visible);
  const visibleProducts = doc.products.slice(0, MAX_PRODUCTS);

  return (
    <div className="ed" style={{ ['--brand' as string]: doc.brand.color }}>
      <header className="ed-top">
        <a className="ed-top__back" href="/" target="_self">Volver a la web</a>
        <p className="ed-top__title">Diseña tu web</p>
        <div className="ed-top__actions">
          <button type="button" onClick={() => setHist(undo)} disabled={!canUndo(hist)} aria-label="Deshacer">Deshacer</button>
          <button type="button" onClick={() => setHist(redo)} disabled={!canRedo(hist)} aria-label="Rehacer">Rehacer</button>
          <button type="button" onClick={() => setCanvasTheme((t) => (t === 'dark' ? 'light' : 'dark'))} aria-label="Cambiar tema de la vista previa">
            Tema: {canvasTheme === 'dark' ? 'oscuro' : 'claro'}
          </button>
          <button type="button" className="ed-top__opts" onClick={() => setSheetOpen((v) => !v)} aria-expanded={sheetOpen}>
            {sheetOpen ? 'Cerrar opciones' : 'Opciones'}
          </button>
          <button type="button" className="ed-finish" onClick={runFinish}>Finalizar</button>
        </div>
      </header>

      <div className="ed-body">
        <aside className="ed-panel" data-open={sheetOpen ? 'true' : 'false'} aria-label="Opciones de edición">
          <div className="ed-tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'is-on' : ''} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'nav' && (
            <section className="ed-group" aria-label="Navbar">
              <p className="ed-hint">Arrastra las filas para reordenar. Los enlaces visibles aparecen en la barra superior.</p>
              {doc.nav.map((link, i) => (
                <div className="ed-row ed-row--nav" key={link.id} {...dropProps('nav', link.id)}>
                  <span className="ed-grip" aria-hidden="true" title="Arrastrar para reordenar" data-reorder="" {...handleProps('nav', link.id)}>::</span>
                  <input
                    aria-label={`Nombre del enlace ${i + 1}`}
                    value={link.label}
                    onFocus={begin}
                    onChange={(e) => live({ ...doc, nav: doc.nav.map((l) => (l.id === link.id ? { ...l, label: e.target.value.slice(0, 24) } : l)) })}
                    onBlur={finish}
                  />
                  <label className="ed-check">
                    <input type="checkbox" checked={link.visible} onChange={(e) => apply({ ...doc, nav: doc.nav.map((l) => (l.id === link.id ? { ...l, visible: e.target.checked } : l)) })} />
                    Mostrar
                  </label>
                  <button type="button" onClick={() => apply({ ...doc, nav: move(doc.nav, i, -1) })} disabled={i === 0} aria-label={`Subir ${link.label}`}>Subir</button>
                  <button type="button" onClick={() => apply({ ...doc, nav: move(doc.nav, i, 1) })} disabled={i === doc.nav.length - 1} aria-label={`Bajar ${link.label}`}>Bajar</button>
                  <button type="button" className="ed-danger" onClick={() => apply({ ...doc, nav: doc.nav.filter((l) => l.id !== link.id) })} aria-label={`Borrar ${link.label}`}>Borrar</button>
                </div>
              ))}
              <button type="button" className="ed-add" disabled={doc.nav.length >= MAX_NAV} onClick={() => apply({ ...doc, nav: [...doc.nav, { id: newId(), label: 'Nuevo enlace', visible: true }] })}>
                Añadir enlace
              </button>
            </section>
          )}

          {tab === 'content' && (
            <section className="ed-group" aria-label="Contenido">
              <Field label="Nombre del negocio" value={doc.brand.name} max={40} onLive={(v) => live({ ...doc, brand: { ...doc.brand, name: v } })} onBegin={begin} onFinish={finish} />
              <Field label="Título de portada" value={doc.hero.title} max={80} onLive={(v) => live({ ...doc, hero: { ...doc.hero, title: v } })} onBegin={begin} onFinish={finish} />
              <Field label="Texto de portada" value={doc.hero.subtitle} max={160} multiline onLive={(v) => live({ ...doc, hero: { ...doc.hero, subtitle: v } })} onBegin={begin} onFinish={finish} />
              <Field label="Texto del botón" value={doc.hero.cta} max={24} onLive={(v) => live({ ...doc, hero: { ...doc.hero, cta: v } })} onBegin={begin} onFinish={finish} />
            </section>
          )}

          {tab === 'products' && (
            <section className="ed-group" aria-label="Productos">
              <p className="ed-hint">Cada producto es una tarjeta del catálogo. Arrastra para cambiar el orden. Máximo {MAX_PRODUCTS}.</p>
              {doc.products.map((p, i) => (
                <div className="ed-row ed-row--product" key={p.id} {...dropProps('products', p.id)}>
                  <span className="ed-grip" aria-hidden="true" title="Arrastrar para reordenar" data-reorder="" {...handleProps('products', p.id)}>::</span>
                  <Field label="Nombre" value={p.name} max={40} onLive={(v) => live({ ...doc, products: doc.products.map((x) => (x.id === p.id ? { ...x, name: v } : x)) })} onBegin={begin} onFinish={finish} />
                  <Field label="Precio" value={p.price} max={20} onLive={(v) => live({ ...doc, products: doc.products.map((x) => (x.id === p.id ? { ...x, price: v } : x)) })} onBegin={begin} onFinish={finish} />
                  <Field label="Detalle" value={p.note} max={60} onLive={(v) => live({ ...doc, products: doc.products.map((x) => (x.id === p.id ? { ...x, note: v } : x)) })} onBegin={begin} onFinish={finish} />
                  <div className="ed-row__actions">
                    <button type="button" onClick={() => apply({ ...doc, products: move(doc.products, i, -1) })} disabled={i === 0} aria-label={`Subir ${p.name}`}>Subir</button>
                    <button type="button" onClick={() => apply({ ...doc, products: move(doc.products, i, 1) })} disabled={i === doc.products.length - 1} aria-label={`Bajar ${p.name}`}>Bajar</button>
                    <button type="button" className="ed-danger" onClick={() => apply({ ...doc, products: doc.products.filter((x) => x.id !== p.id) })} aria-label={`Borrar ${p.name}`}>Borrar</button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="ed-add"
                disabled={doc.products.length >= MAX_PRODUCTS}
                onClick={() => apply({ ...doc, products: [...doc.products, { id: newId(), name: 'Producto nuevo', price: '0 CUP', note: '' }] })}
              >
                Añadir producto
              </button>
            </section>
          )}

          {tab === 'colors' && (
            <section className="ed-group" aria-label="Colores">
              <p className="ed-hint">Color principal de la marca: botones, enlaces y carrito.</p>
              <div className="ed-swatches">
                {PALETTE.map((c) => (
                  <button key={c} type="button" className={`ed-swatch${doc.brand.color === c ? ' is-on' : ''}`} style={{ background: c }} onClick={() => apply({ ...doc, brand: { ...doc.brand, color: c } })} aria-label={`Color ${c}`} />
                ))}
              </div>
              <label className="ed-field">
                <span>Color personalizado</span>
                <input
                  type="color"
                  value={doc.brand.color}
                  onFocus={begin}
                  onChange={(e) => hexOk(e.target.value) && live({ ...doc, brand: { ...doc.brand, color: e.target.value } })}
                  onBlur={finish}
                />
              </label>
            </section>
          )}

          {tab === 'sections' && (
            <section className="ed-group" aria-label="Secciones">
              <p className="ed-hint">Arrastra para reordenar los bloques de la página.</p>
              {doc.sections.map((s, i) => (
                <div className="ed-row" key={s.id} {...dropProps('sections', s.id)}>
                  <span className="ed-grip" aria-hidden="true" title="Arrastrar para reordenar" data-reorder="" {...handleProps('sections', s.id)}>::</span>
                  <span className="ed-row__name">{s.label}</span>
                  <label className="ed-check">
                    <input type="checkbox" checked={s.visible} onChange={(e) => apply({ ...doc, sections: doc.sections.map((x) => (x.id === s.id ? { ...x, visible: e.target.checked } : x)) })} />
                    Mostrar
                  </label>
                  <button type="button" onClick={() => apply({ ...doc, sections: move(doc.sections, i, -1) })} disabled={i === 0} aria-label={`Subir ${s.label}`}>Subir</button>
                  <button type="button" onClick={() => apply({ ...doc, sections: move(doc.sections, i, 1) })} disabled={i === doc.sections.length - 1} aria-label={`Bajar ${s.label}`}>Bajar</button>
                </div>
              ))}
            </section>
          )}

          {tab === 'cart' && (
            <section className="ed-group" aria-label="Carrito">
              <label className="ed-check">
                <input type="checkbox" checked={doc.cart.visible} onChange={(e) => apply({ ...doc, cart: { ...doc.cart, visible: e.target.checked } })} />
                Mostrar carrito
              </label>
              <p className="ed-hint">Arrástralo en la vista previa o ajusta la posición aquí.</p>
              <label className="ed-field">
                <span>Horizontal ({doc.cart.x} %)</span>
                <input type="range" min={4} max={96} value={doc.cart.x} onFocus={begin} onChange={(e) => live({ ...doc, cart: { ...doc.cart, x: +e.target.value } })} onBlur={finish} />
              </label>
              <label className="ed-field">
                <span>Vertical ({doc.cart.y} %)</span>
                <input type="range" min={4} max={96} value={doc.cart.y} onFocus={begin} onChange={(e) => live({ ...doc, cart: { ...doc.cart, y: +e.target.value } })} onBlur={finish} />
              </label>
            </section>
          )}

          <div className="ed-reset">
            {!confirmReset ? (
              <button type="button" className="ed-danger" onClick={() => setConfirmReset(true)}>Empezar de nuevo</button>
            ) : (
              <div className="ed-confirm">
                <p>Se borrará todo lo que has diseñado en este navegador.</p>
                <button type="button" className="ed-danger" onClick={() => { clearDraft(window.localStorage); setHist(createHistory(DEFAULT_DOC)); setConfirmReset(false); }}>Sí, borrar</button>
                <button type="button" onClick={() => setConfirmReset(false)}>Cancelar</button>
              </div>
            )}
            <p className="ed-hint">Se guarda en este navegador y caduca 24 horas después de tu última edición.</p>
          </div>
        </aside>

        <main className="ed-canvas-wrap">
          <div className={`ed-canvas ed-canvas--${canvasTheme}`} ref={canvasRef} aria-label="Vista previa de tu web">
            <header className="ed-site-nav">
              <span className="ed-logo">{doc.brand.name || 'Tu negocio'}</span>
              <nav aria-label="Enlaces de ejemplo">
                {visibleNav.map((l) => (
                  <span key={l.id}>{l.label}</span>
                ))}
              </nav>
            </header>

            {visibleSections.length === 0 && <p className="ed-empty">Activa al menos un bloque en la pestaña Secciones.</p>}
            {visibleSections.map((s) => {
              if (s.id === 'hero') {
                return (
                  <section key={s.id} className="ed-hero">
                    <h2>{doc.hero.title || 'Título de portada'}</h2>
                    <p>{doc.hero.subtitle}</p>
                    <span className="ed-hero__cta">{doc.hero.cta || 'Botón'}</span>
                  </section>
                );
              }
              if (s.id === 'planes') {
                return (
                  <section key={s.id} className="ed-block">
                    <span>{s.label}</span>
                    <div className="ed-products">
                      {visibleProducts.map((p) => (
                        <article key={p.id} className="ed-product">
                          <div className="ed-product__img" aria-hidden="true" />
                          <h3>{p.name}</h3>
                          {p.note && <p>{p.note}</p>}
                          <strong>{p.price}</strong>
                        </article>
                      ))}
                      {visibleProducts.length === 0 && <p className="ed-empty">Añade productos en la pestaña Productos.</p>}
                    </div>
                  </section>
                );
              }
              return (
                <section key={s.id} className="ed-block">
                  <span>{s.label}</span>
                  <div className="ed-block__cards">
                    <i />
                    <i />
                    <i />
                  </div>
                </section>
              );
            })}

            {doc.cart.visible && (
              <button
                type="button"
                className="ed-cart"
                style={{ left: `${doc.cart.x}%`, top: `${doc.cart.y}%` }}
                onPointerDown={onCartDown}
                onPointerMove={onCartMove}
                onPointerUp={onCartUp}
                onPointerCancel={onCartUp}
                onKeyDown={onCartKey}
                aria-label="Carrito de compras. Arrástralo o usa las flechas para moverlo"
              >
                <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M3 4h2l2.2 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 8H7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="9.5" cy="19" r="1.4" fill="currentColor" />
                  <circle cx="17" cy="19" r="1.4" fill="currentColor" />
                </svg>
              </button>
            )}
          </div>
        </main>
      </div>

      {finishing && (
        <div className="ed-finishing" role="status" aria-live="polite">
          <div className="ed-finishing__card">
            <p className="ed-finishing__title">Configurando tu diseño</p>
            <ul>
              {finishing.map((s) => (
                <li key={s.label} className={s.done ? 'is-done' : ''}>{s.done ? 'Listo: ' : 'En curso: '}{s.label}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {finished && !finishing && (
        <div className="ed-finishing" role="dialog" aria-modal="true" aria-labelledby="ed-fin-title">
          <div className="ed-finishing__card">
            <p id="ed-fin-title" className="ed-finishing__title">Diseño listo</p>
            <p className="ed-hint">
              {visibleSections.length} bloques visibles, {visibleNav.length} enlaces en la barra y {doc.products.length} productos.
            </p>
            <p className="ed-hint">
              El enlace del catálogo temporal todavía no está activo: falta configurar dónde se guarda para compartirlo.
            </p>
            <button type="button" onClick={() => setFinished(false)}>Seguir editando</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  max,
  multiline,
  onLive,
  onBegin,
  onFinish,
}: {
  label: string;
  value: string;
  max: number;
  multiline?: boolean;
  onLive: (v: string) => void;
  onBegin: () => void;
  onFinish: () => void;
}) {
  const common = {
    value,
    maxLength: max,
    onFocus: onBegin,
    onBlur: onFinish,
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onLive(e.target.value),
  };
  return (
    <label className="ed-field">
      <span>{label}</span>
      {multiline ? <textarea rows={3} {...common} /> : <input {...common} />}
    </label>
  );
}
