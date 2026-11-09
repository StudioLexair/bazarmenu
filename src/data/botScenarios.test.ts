import { describe, expect, it } from 'vitest';
import { BOT_SCENARIOS, addToCart, cartCount, cartTotal, replyFor } from './botScenarios';

const restaurante = BOT_SCENARIOS[0];

describe('simulador de bot', () => {
  it('hay tres escenarios con productos y precios en CUP', () => {
    expect(BOT_SCENARIOS.map((s) => s.id)).toEqual(['restaurante', 'tienda', 'servicios']);
    for (const s of BOT_SCENARIOS) {
      expect(s.products.length).toBeGreaterThanOrEqual(3);
      for (const p of s.products) expect(p.price_cup).toBeGreaterThan(0);
    }
  });

  it('el carrito suma los productos y calcula el total automáticamente', () => {
    let cart = addToCart({}, 'pizza');
    cart = addToCart(cart, 'pizza');
    cart = addToCart(cart, 'refresco');
    expect(cartCount(cart)).toBe(3);
    expect(cartTotal(restaurante, cart)).toBe(650 * 2 + 120);
  });

  it('añadir un producto responde con su nombre y el total', () => {
    const { reply, cart } = replyFor(restaurante, { kind: 'add', productId: 'hamburguesa' }, {});
    expect(reply.text).toContain('Hamburguesa con papas');
    expect(reply.text).toContain('450 CUP');
    expect(replyFor(restaurante, { kind: 'add', productId: 'pizza' }, {}).reply.text).toContain('650 CUP');
    expect(cart.hamburguesa).toBe(1);
  });

  it('pedir sin productos avisa y no confirma', () => {
    const { reply } = replyFor(restaurante, { kind: 'order' }, {});
    expect(reply.showProducts).toBe(true);
    expect(reply.showCart).toBeFalsy();
  });

  it('el pedido confirmado muestra el total', () => {
    const { reply } = replyFor(restaurante, { kind: 'order' }, { pizza: 1, refresco: 2 });
    expect(reply.text).toContain('890 CUP');
    expect(reply.showCart).toBe(true);
  });

  it('vaciar el carrito deja el total en cero', () => {
    const { cart } = replyFor(restaurante, { kind: 'clear' }, { pizza: 3 });
    expect(cartCount(cart)).toBe(0);
  });

  it('un producto que no existe no cambia el carrito', () => {
    const { reply, cart } = replyFor(restaurante, { kind: 'add', productId: 'no-existe' }, { pizza: 1 });
    expect(reply.text).toContain('no está disponible');
    expect(cart).toEqual({ pizza: 1 });
  });
});

describe('formato de cifras', () => {
  it('agrupa miles con punto como el resto del sitio', () => {
    expect(replyFor(BOT_SCENARIOS[1], { kind: 'add', productId: 'pantalon' }, {}).reply.text).toContain('1.200 CUP');
  });
});
