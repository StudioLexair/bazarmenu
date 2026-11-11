// Vista previa del catálogo (lienzo). La usan el editor (con arrastre del carrito) y la página pública del enlace (solo lectura).
import type { KeyboardEventHandler, PointerEventHandler, RefObject } from 'react';
import { MAX_PRODUCTS, type EditorDoc } from './editorState';

export type CartHandlers = {
  onPointerDown: PointerEventHandler<HTMLButtonElement>;
  onPointerMove: PointerEventHandler<HTMLButtonElement>;
  onPointerUp: PointerEventHandler<HTMLButtonElement>;
  onKeyDown: KeyboardEventHandler<HTMLButtonElement>;
};

export function CatalogCanvas({
  doc,
  theme,
  canvasRef,
  cart,
}: {
  doc: EditorDoc;
  theme: 'light' | 'dark';
  canvasRef?: RefObject<HTMLDivElement | null>;
  cart?: CartHandlers;
}) {
  const visibleNav = doc.nav.filter((l) => l.visible);
  const visibleSections = doc.sections.filter((s) => s.visible);
  const visibleProducts = doc.products.slice(0, MAX_PRODUCTS);
  return (
      <div className={`ed-canvas ed-canvas--${theme}`} ref={canvasRef} aria-label="Vista previa de tu web">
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
            onPointerDown={cart?.onPointerDown}
            onPointerMove={cart?.onPointerMove}
            onPointerUp={cart?.onPointerUp}
            onPointerCancel={cart?.onPointerUp}
            onKeyDown={cart?.onKeyDown}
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
  );
}
