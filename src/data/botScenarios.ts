import { groupThousands } from '../lib/currency';

// Escenarios del simulador de bot. Los productos y precios son de EJEMPLO (negocios ficticios),
// no son precios de Studio Lexair.
export type ScenarioId = 'restaurante' | 'tienda' | 'servicios';

export interface BotProduct {
  id: string;
  name: string;
  price_cup: number;
}

export interface BotScenario {
  id: ScenarioId;
  label: string;
  business: string;
  greeting: string;
  products: BotProduct[];
  hours: string;
  address: string;
  unit: string;
}

export const BOT_SCENARIOS: BotScenario[] = [
  {
    id: 'restaurante',
    label: 'Restaurante',
    business: 'La Esquina (ejemplo)',
    greeting: 'Hola, soy el asistente de La Esquina. Puedo mostrarte la carta y tomar tu pedido.',
    products: [
      { id: 'pizza', name: 'Pizza mediana', price_cup: 650 },
      { id: 'hamburguesa', name: 'Hamburguesa con papas', price_cup: 450 },
      { id: 'refresco', name: 'Refresco natural', price_cup: 120 },
    ],
    hours: 'Abrimos de 12:00 a 22:00, todos los días.',
    address: 'Calle 23 esquina a 12, Vedado.',
    unit: 'pedido',
  },
  {
    id: 'tienda',
    label: 'Tienda',
    business: 'Ropa Habana (ejemplo)',
    greeting: 'Hola, soy el asistente de Ropa Habana. Te muestro la ropa disponible y tu carrito.',
    products: [
      { id: 'camisa', name: 'Camisa de algodón', price_cup: 900 },
      { id: 'pantalon', name: 'Pantalón de mezclilla', price_cup: 1200 },
      { id: 'gorra', name: 'Gorra bordada', price_cup: 350 },
    ],
    hours: 'Atendemos de lunes a sábado, de 9:00 a 18:00.',
    address: 'Galiano 150, Centro Habana.',
    unit: 'carrito',
  },
  {
    id: 'servicios',
    label: 'Servicios',
    business: 'Taller Rápido (ejemplo)',
    greeting: 'Hola, soy el asistente de Taller Rápido. Te ayudo a elegir el servicio y reservar cita.',
    products: [
      { id: 'diagnostico', name: 'Diagnóstico', price_cup: 300 },
      { id: 'servicio-basico', name: 'Servicio básico', price_cup: 800 },
      { id: 'servicio-completo', name: 'Servicio completo', price_cup: 1500 },
    ],
    hours: 'Citas de martes a domingo, de 8:00 a 17:00.',
    address: 'Calle 10 entre 5 y 7, Miramar.',
    unit: 'cita',
  },
];

export type BotAction = { kind: 'products' } | { kind: 'hours' } | { kind: 'address' } | { kind: 'add'; productId: string } | { kind: 'order' } | { kind: 'clear' };

export interface BotReply {
  text: string;
  showProducts?: boolean;
  showCart?: boolean;
}

export type Cart = Record<string, number>;

export function cartTotal(scenario: BotScenario, cart: Cart): number {
  return scenario.products.reduce((sum, p) => sum + p.price_cup * (cart[p.id] ?? 0), 0);
}

export function cartCount(cart: Cart): number {
  return Object.values(cart).reduce((a, b) => a + b, 0);
}

export function addToCart(cart: Cart, productId: string): Cart {
  return { ...cart, [productId]: (cart[productId] ?? 0) + 1 };
}

/** Respuesta del bot a cada acción. Pura: la interfaz solo la pinta con una animación de escritura. */
export function replyFor(scenario: BotScenario, action: BotAction, cart: Cart): { reply: BotReply; cart: Cart } {
  switch (action.kind) {
    case 'products':
      return { reply: { text: `Estos son nuestros productos. Pulsa uno para añadirlo a tu ${scenario.unit}.`, showProducts: true }, cart };
    case 'hours':
      return { reply: { text: scenario.hours }, cart };
    case 'address':
      return { reply: { text: `Estamos en ${scenario.address}` }, cart };
    case 'add': {
      const product = scenario.products.find((p) => p.id === action.productId);
      if (!product) return { reply: { text: 'Ese producto ya no está disponible.' }, cart };
      const next = addToCart(cart, product.id);
      return {
        reply: { text: `Añadido: ${product.name} (${groupThousands(product.price_cup)} CUP). Total: ${groupThousands(cartTotal(scenario, next))} CUP.` },
        cart: next,
      };
    }
    case 'order': {
      if (cartCount(cart) === 0) return { reply: { text: `Tu ${scenario.unit} está vacío. Elige algo de la lista primero.`, showProducts: true }, cart };
      return {
        reply: {
          text: `Tu ${scenario.unit} suma ${groupThousands(cartTotal(scenario, cart))} CUP. Confírmalo y te avisamos por WhatsApp.`,
          showCart: true,
        },
        cart,
      };
    }
    case 'clear':
      return { reply: { text: `Listo, vacié tu ${scenario.unit}.` }, cart: {} };
  }
}
