// Carrito de la vista pública (y de la prueba del editor). Se guarda en este navegador, por catálogo.
import { useEffect, useMemo, useState } from 'react';
import {
  cartAdd,
  cartCount,
  cartSetQty,
  cartTotal,
  formatMoney,
  orderText,
  type CartItem,
} from './catalogModel';

const key = (scope: string) => `lx_cart_${scope}`;

export function useCart(scope: string) {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const raw = window.localStorage.getItem(key(scope));
      const parsed = raw ? (JSON.parse(raw) as CartItem[]) : [];
      return Array.isArray(parsed) ? parsed.filter((i) => i && typeof i.id === 'string' && i.qty > 0) : [];
    } catch {
      return [];
    }
  });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(key(scope), JSON.stringify(items));
    } catch {
      // Sin almacenamiento: el carrito vive mientras la página esté abierta.
    }
  }, [items, scope]);

  return {
    items,
    open,
    setOpen,
    count: cartCount(items),
    add: (p: { id: string; name: string; price: number; currency: string }) => setItems((s) => cartAdd(s, p)),
    setQty: (id: string, qty: number) => setItems((s) => cartSetQty(s, id, qty)),
    clear: () => setItems([]),
  };
}

export type CartState = ReturnType<typeof useCart>;

export function CartDrawer({ cart, bizName, whatsapp }: { cart: CartState; bizName: string; whatsapp: string }) {
  const [copied, setCopied] = useState(false);
  const total = useMemo(() => cartTotal(cart.items), [cart.items]);
  const cur = cart.items[0]?.currency ?? '';
  if (!cart.open) return null;

  const text = orderText(bizName, cart.items);
  const wa = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(text)}` : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="cx-drawer-wrap" role="dialog" aria-modal="true" aria-label="Tu carrito">
      <button type="button" className="cx-drawer-bg" aria-label="Cerrar carrito" onClick={() => cart.setOpen(false)} />
      <section className="cx-drawer">
        <header>
          <h2>Tu carrito</h2>
          <button type="button" className="cx-x" onClick={() => cart.setOpen(false)} aria-label="Cerrar">×</button>
        </header>
        {cart.items.length === 0 ? (
          <p className="cx-muted">Aún no has añadido productos.</p>
        ) : (
          <ul className="cx-lines">
            {cart.items.map((i) => (
              <li key={i.id}>
                <div>
                  <strong>{i.name}</strong>
                  <span>{formatMoney(i.price, i.currency)} c/u</span>
                </div>
                <div className="cx-qty">
                  <button type="button" onClick={() => cart.setQty(i.id, i.qty - 1)} aria-label={`Quitar uno de ${i.name}`}>−</button>
                  <span aria-label={`Cantidad de ${i.name}`}>{i.qty}</span>
                  <button type="button" onClick={() => cart.setQty(i.id, i.qty + 1)} aria-label={`Añadir uno de ${i.name}`}>+</button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="cx-total">
          <span>Total</span>
          <strong>{formatMoney(total, cur)}</strong>
        </div>
        {cart.items.length > 0 && (
          <div className="cx-order">
            {wa ? (
              <a className="cx-btn-main" href={wa} target="_blank" rel="noopener noreferrer">Pedir por WhatsApp</a>
            ) : (
              <button type="button" className="cx-btn-main" onClick={copy}>{copied ? 'Pedido copiado' : 'Copiar pedido'}</button>
            )}
            <button type="button" className="cx-link" onClick={cart.clear}>Vaciar carrito</button>
          </div>
        )}
      </section>
    </div>
  );
}

