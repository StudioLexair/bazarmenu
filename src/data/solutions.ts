// Modelo comercial oficial en 3 soluciones de Studio Lexair:
// 1. Bazar Studio Lexair (studiolexair.ddns.net/bazar) — 7 días gratis, luego 2.500 CUP/mes (descuentos por ciclos).
// 2. Tienda Única Propia + Inclusión en el Bazar — Inicial ~3x menor + cuota periódica.
// 3. Solución Completa a Medida (Pago Único) — Llave en mano sin mensualidades; el cliente es dueño de su tienda y datos (sin entrega de código fuente).

import { whatsappLink } from '../content';
import type { Cycle } from './pricing';

export interface BazarCycleOption {
  id: Cycle;
  label: string;
  months: number;
  totalCup: number;
  monthlyEqCup: number;
  savingCup: number;
  badge?: string;
}

export const BAZAR_PRICING = {
  brandName: 'Bazar Studio Lexair',
  urlPath: '/bazar',
  fullUrl: 'https://studiolexair.ddns.net/bazar',
  trialDays: 7,
  monthlyCup: 2500,
  cycles: [
    { id: 'mensual', label: '1 mes', months: 1, totalCup: 2500, monthlyEqCup: 2500, savingCup: 0 },
    { id: 'trimestral', label: '3 meses', months: 3, totalCup: 6750, monthlyEqCup: 2250, savingCup: 750, badge: '-10%' },
    { id: 'semestral', label: '6 meses', months: 6, totalCup: 12500, monthlyEqCup: 2083, savingCup: 2500, badge: '-17%' },
    { id: 'anual', label: '12 meses', months: 12, totalCup: 22500, monthlyEqCup: 1875, savingCup: 7500, badge: '-25%' },
  ] as readonly BazarCycleOption[],
} as const;

export interface SolutionModeCard {
  id: 'bazar' | 'unica_bazar' | 'pago_unico';
  stepLabel: string;
  badge: string;
  title: string;
  tagline: string;
  priceHeadline: string;
  priceSubline: string;
  ownershipRule: string;
  bullets: readonly string[];
  ctaLabel: string;
  highlighted?: boolean;
}

export const SOLUTION_MODES: readonly SolutionModeCard[] = [
  {
    id: 'bazar',
    stepLabel: 'Forma 1',
    badge: '7 días gratis',
    title: 'Bazar Studio Lexair',
    tagline: 'Empieza sin inversión inicial mostrando tu catálogo dentro de nuestro bazar conectado.',
    priceHeadline: '2.500 CUP / mes',
    priceSubline: 'Primeros 7 días gratis · Ahorro en 3, 6 y 12 meses',
    ownershipRule: 'Catálogo activo mientras mantengas tu suscripción; tus productos y clientes siempre son tuyos.',
    bullets: [
      'Enlace limpio tipo studiolexair.ddns.net/bazar/tu-tienda',
      'Tus productos visibles junto a comercios activos del bazar',
      'Pedidos organizados directo a tu WhatsApp, sin gastar tus datos enviando fotos',
    ],
    ctaLabel: 'Probar 7 días gratis',
  },
  {
    id: 'unica_bazar',
    stepLabel: 'Forma 2',
    badge: 'Más equilibrada · 2 canales',
    title: 'Tu Tienda Única + Bazar',
    tagline: 'Tu propia tienda con enlace exclusivo, inversión inicial ~3× menor y presencia automática en el Bazar.',
    priceHeadline: 'Desde 12.000 CUP inicial',
    priceSubline: '3× menos que el pago único (12.000–22.800 CUP según solución) + cuota mensual o por ciclos',
    ownershipRule: 'Mientras mantienes tu plan activo, disfrutas soporte, base de datos, link propio y visibilidad en el Bazar.',
    bullets: [
      'Enlace propio independiente con la identidad de tu negocio (sin competir en la misma vista)',
      'Inclusión destacada dentro de Bazar Studio Lexair para multiplicar clientes',
      'Descuentos reales pagando trimestral, semestral o anual',
    ],
    ctaLabel: 'Armar tienda con inicial bajo',
    highlighted: true,
  },
  {
    id: 'pago_unico',
    stepLabel: 'Forma 3',
    badge: 'Sin cuotas mensuales',
    title: 'Solución Completa · Pago Único',
    tagline: 'Sistema a la medida de tu operación (catálogo, gestores, bots IA o inventario StockDesk) pagado una sola vez.',
    priceHeadline: 'Desde 36.000 CUP',
    priceSubline: 'Cotización exacta según los módulos que necesita tu negocio · 50 % al iniciar / 50 % al entregar',
    ownershipRule: 'Tu tienda operando, tu marca, tus productos y tus datos son 100 % tuyos sin cuotas obligatorias (sin entrega de código fuente).',
    bullets: [
      'Sin pagos mensuales obligatorios tras completar la entrega',
      'Diseñado exactamente alrededor de tu negocio, sin moldes rígidos',
      'Base de datos, panel admin y operación permanente a tu nombre',
    ],
    ctaLabel: 'Cotizar pago único a medida',
  },
] as const;

export interface CustomSolutionModule {
  id: string;
  label: string;
  shortDesc: string;
  icon: string;
  unicaInitialAddCup: number;
  fullPriceAddCup: number;
}

export const SOLUTION_MODULES: readonly CustomSolutionModule[] = [
  {
    id: 'catalogo_wa',
    label: 'Tienda única con carrito a WhatsApp',
    shortDesc: 'Catálogo ligero en WebP con buscador y pedido formateado.',
    icon: 'cart',
    unicaInitialAddCup: 12000,
    fullPriceAddCup: 36000,
  },
  {
    id: 'variantes',
    label: 'Tallas, variantes y precios CUP / USD',
    shortDesc: 'Filtros rápidos por talla, color, categoría o moneda.',
    icon: 'grid2',
    unicaInitialAddCup: 3000,
    fullPriceAddCup: 9000,
  },
  {
    id: 'bazar_plus',
    label: 'Presencia destacada en Bazar Studio Lexair',
    shortDesc: 'Tu tienda aparece arriba en el directorio studiolexair.ddns.net/bazar.',
    icon: 'globe',
    unicaInitialAddCup: 0,
    fullPriceAddCup: 4500,
  },
  {
    id: 'gestores',
    label: 'Red de gestores con enlaces propios',
    shortDesc: 'Como Yole Shop: enlaces por vendedor y control de comisiones.',
    icon: 'users',
    unicaInitialAddCup: 4500,
    fullPriceAddCup: 14000,
  },
  {
    id: 'bot_ia',
    label: 'Asistente Bot 24/7 para responder dudas',
    shortDesc: 'Atención automática entrenada con tus productos y horarios.',
    icon: 'chat',
    unicaInitialAddCup: 3000,
    fullPriceAddCup: 9000,
  },
  {
    id: 'stockdesk',
    label: 'Inventario, ventas y cajas (StockDesk)',
    shortDesc: 'Stock por turnos, reportes, roles y panel privado en vivo.',
    icon: 'database',
    unicaInitialAddCup: 4800,
    fullPriceAddCup: 14500,
  },
  {
    id: 'pwa_apps',
    label: 'App instalable (PWA) / Android / Windows',
    shortDesc: 'Icono directo en teléfono o PC, rápido con datos lentos.',
    icon: 'phone',
    unicaInitialAddCup: 2500,
    fullPriceAddCup: 7500,
  },
] as const;

export type BazarCategory =
  | 'Todos'
  | 'Tienda general'
  | 'Catálogo'
  | 'Belleza'
  | 'Combos'
  | 'Tienda de regalos'
  | 'Ropa'
  | 'Restaurante'
  | 'Cafetería y Comida rápida'
  | 'Dulcería'
  | 'Arte / Artesanías'
  | 'Artículos de aseo'
  | 'Bar'
  | 'Hogar y decoración'
  | 'Grocery o Bodegón'
  | 'Ferretería'
  | 'Perfumería'
  | 'Cosmética natural'
  | 'Ropa deportiva'
  | 'Joyería y relojería'
  | 'Salud / Farmacia'
  | 'Carnicería'
  | 'Gym'
  | 'Café'
  | 'Heladería'
  | 'Tienda de mascotas'
  | 'Pizzería'
  | 'Impresión y personalización'
  | 'Móviles y accesorios'
  | 'Organización de eventos'
  | 'Sex Shop'
  | 'Juguetería'
  | 'Productos naturales'
  | 'Marketing y publicidad'
  | 'Computadoras y accesorios'
  | 'Tiendas de videojuegos'
  | 'Artículos para bebés'
  | 'Hamburguesería'
  | 'Panadería'
  | 'Servicio informático'
  | 'Enoteca'
  | 'Floristería'
  | 'Imprenta'
  | 'Pescadería'
  | 'Automotriz'
  | 'Servicio de fotografía'
  | 'Óptica'
  | 'Academia'
  | 'Consultoría';

export interface BazarStoreItem {
  slug: string;
  name: string;
  category: Exclude<BazarCategory, 'Todos'>;
  extraCategories?: readonly Exclude<BazarCategory, 'Todos'>[];
  city: string;
  deliveryLabel: string;
  tagline: string;
  highlights: readonly string[];
  url: string;
  image: string;
  avatar: string;
  embeddable: boolean;
  verifiedLabel: string;
}

export interface BazarDemandProduct {
  id: string;
  title: string;
  priceLabel: string;
  storeSlug: string;
  storeName: string;
  storeAvatar: string;
  storeUrl: string;
  category: Exclude<BazarCategory, 'Todos'>;
  extraCategories?: readonly Exclude<BazarCategory, 'Todos'>[];
  image: string;
}

export const BAZAR_CATEGORIES: readonly { id: BazarCategory; label: string; icon: string }[] = [
  { id: 'Todos', label: 'Todos', icon: 'store' },
  { id: 'Tienda general', label: 'Tienda general', icon: 'shopbag' },
  { id: 'Catálogo', label: 'Catálogo', icon: 'book' },
  { id: 'Belleza', label: 'Belleza', icon: 'beauty' },
  { id: 'Combos', label: 'Combos', icon: 'basket' },
  { id: 'Tienda de regalos', label: 'Tienda de regalos', icon: 'gift' },
  { id: 'Ropa', label: 'Ropa', icon: 'shirt' },
  { id: 'Restaurante', label: 'Restaurante', icon: 'utensils' },
  { id: 'Cafetería y Comida rápida', label: 'Cafetería y Comida rápida', icon: 'fastfood' },
  { id: 'Dulcería', label: 'Dulcería', icon: 'candy' },
  { id: 'Arte / Artesanías', label: 'Arte / Artesanías', icon: 'vase' },
  { id: 'Artículos de aseo', label: 'Artículos de aseo', icon: 'cleaning' },
  { id: 'Bar', label: 'Bar', icon: 'cocktail' },
  { id: 'Hogar y decoración', label: 'Hogar y decoración', icon: 'lamp' },
  { id: 'Grocery o Bodegón', label: 'Grocery o Bodegón', icon: 'grocery' },
  { id: 'Ferretería', label: 'Ferretería', icon: 'hammer' },
  { id: 'Perfumería', label: 'Perfumería', icon: 'perfume' },
  { id: 'Cosmética natural', label: 'Cosmética natural', icon: 'mortar' },
  { id: 'Ropa deportiva', label: 'Ropa deportiva', icon: 'sportwear' },
  { id: 'Joyería y relojería', label: 'Joyería y relojería', icon: 'diamond' },
  { id: 'Salud / Farmacia', label: 'Salud / Farmacia', icon: 'capsule' },
  { id: 'Carnicería', label: 'Carnicería', icon: 'meat' },
  { id: 'Gym', label: 'Gym', icon: 'dumbbell' },
  { id: 'Café', label: 'Café', icon: 'coffee' },
  { id: 'Heladería', label: 'Heladería', icon: 'icecream' },
  { id: 'Tienda de mascotas', label: 'Tienda de mascotas', icon: 'paw' },
  { id: 'Pizzería', label: 'Pizzería', icon: 'pizza' },
  { id: 'Impresión y personalización', label: 'Impresión y personalización', icon: 'tshirtPrint' },
  { id: 'Móviles y accesorios', label: 'Móviles y accesorios', icon: 'phone' },
  { id: 'Organización de eventos', label: 'Organización de eventos', icon: 'eventCalendar' },
  { id: 'Sex Shop', label: 'Sex Shop', icon: 'intimacy' },
  { id: 'Juguetería', label: 'Juguetería', icon: 'teddy' },
  { id: 'Productos naturales', label: 'Productos naturales', icon: 'leaves' },
  { id: 'Marketing y publicidad', label: 'Marketing y publicidad', icon: 'megaphone' },
  { id: 'Computadoras y accesorios', label: 'Computadoras y accesorios', icon: 'monitor' },
  { id: 'Tiendas de videojuegos', label: 'Tiendas de videojuegos', icon: 'gamepad' },
  { id: 'Artículos para bebés', label: 'Artículos para bebés', icon: 'babyBottle' },
  { id: 'Hamburguesería', label: 'Hamburguesería', icon: 'burger' },
  { id: 'Panadería', label: 'Panadería', icon: 'croissant' },
  { id: 'Servicio informático', label: 'Servicio informático', icon: 'laptopClick' },
  { id: 'Enoteca', label: 'Enoteca', icon: 'grapes' },
  { id: 'Floristería', label: 'Floristería', icon: 'flower' },
  { id: 'Imprenta', label: 'Imprenta', icon: 'printer' },
  { id: 'Pescadería', label: 'Pescadería', icon: 'fish' },
  { id: 'Automotriz', label: 'Automotriz', icon: 'car' },
  { id: 'Servicio de fotografía', label: 'Servicio de fotografía', icon: 'camera' },
  { id: 'Óptica', label: 'Óptica', icon: 'glasses' },
  { id: 'Academia', label: 'Academia', icon: 'gradCap' },
  { id: 'Consultoría', label: 'Consultoría', icon: 'chatDots' },
];

export const BAZAR_INITIAL_STORES: readonly BazarStoreItem[] = [
  {
    slug: 'yole-shop',
    name: 'Yole Shop',
    category: 'Ropa',
    extraCategories: ['Tienda general', 'Ropa deportiva', 'Hogar y decoración', 'Automotriz'],
    city: 'Santa Clara · Envíos',
    deliveryLabel: 'Envíos y domicilio',
    tagline: 'Más de 430 artículos de calzado urbano, moda Shein, kits solares y accesorios en CUP y USD con pedidos directos a WhatsApp.',
    highlights: ['+430 productos WebP', 'Red de gestores', 'Precios CUP / USD'],
    url: 'https://yoleshop.ddns.net/',
    image: '/portfolio/yoleshop-desktop.webp',
    avatar: '/portfolio/yoleshop-mark.webp',
    embeddable: true,
    verifiedLabel: 'Tienda única + Bazar',
  },
  {
    slug: 'pequemodas',
    name: 'PequeModas-Juguetería',
    category: 'Juguetería',
    extraCategories: ['Artículos para bebés', 'Ropa', 'Tienda de regalos'],
    city: 'Cuba',
    deliveryLabel: 'Envíos',
    tagline: 'Tienda infantil con juguetes y ropa por talla/edad, buscador instantáneo, chat en vivo y carrito WhatsApp.',
    highlights: ['Ropa infantil y juguetes', 'Filtros por edad/talla', 'CUP / USD'],
    url: 'https://pequemodas.vercel.app/',
    image: '/portfolio/pequemodas-desktop.webp',
    avatar: '/portfolio/pequemodas-mark.png',
    embeddable: true,
    verifiedLabel: 'Tienda única + Bazar',
  },
  {
    slug: 'menis-cake',
    name: "Meñi's Cake",
    category: 'Dulcería',
    extraCategories: ['Cafetería y Comida rápida', 'Panadería', 'Organización de eventos'],
    city: 'Santa Clara',
    deliveryLabel: 'Por encargo · Domicilio',
    tagline: 'Repostería artesanal por encargo en Santa Clara: cakes de nata, pistacho, dulces finos y Asesora Dulce.',
    highlights: ['Encargos 1–3 pisos', 'Catálogo offline rápido', 'WhatsApp directo'],
    url: 'https://menis-cake.vercel.app/',
    image: '/portfolio/menis-cake-desktop.webp',
    avatar: '/portfolio/meniscake-mark.png',
    embeddable: true,
    verifiedLabel: 'Catálogo verificado',
  },
  {
    slug: 'stockdesk',
    name: 'StockDesk · Inventario',
    category: 'Servicio informático',
    extraCategories: ['Consultoría', 'Catálogo'],
    city: 'Toda Cuba',
    deliveryLabel: 'Windows · Android · Web',
    tagline: 'Control de inventario, ventas por turno, kardex y cajas múltiples para tiendas y almacenes.',
    highlights: ['Windows · Android · Web', 'Árbol de cajas', 'Sincronización en vivo'],
    url: 'https://studiolexair.ddns.net/stockdesk',
    image: '/portfolio/stockdesk-desktop.webp',
    avatar: '/stockdesk/assets/icon-192.png',
    embeddable: true,
    verifiedLabel: 'Solución Studio Lexair',
  },
  {
    slug: 'carimarshow',
    name: 'CarimarShow',
    category: 'Catálogo',
    extraCategories: ['Tienda general'],
    city: 'Cuba',
    deliveryLabel: 'App Web · Android · PC',
    tagline: 'Catálogo audiovisual rápido para explorar películas, series y guardar tu lista sin registro.',
    highlights: ['PWA + Android + PC', 'Búsqueda al instante', 'Sin registro'],
    url: 'https://carimarshow.vercel.app/',
    image: '/portfolio/carimarshow-desktop.webp',
    avatar: '/portfolio/carimarshow-mark.png',
    embeddable: true,
    verifiedLabel: 'Catálogo conectado',
  },
];

export const BAZAR_DEMAND_PRODUCTS: readonly BazarDemandProduct[] = [
  {
    id: 'yole-calzado',
    title: 'Tenis Urbanos Nike, Jordan & Adidas',
    priceLabel: 'Desde 25.000 CUP',
    storeSlug: 'yole-shop',
    storeName: 'Yole Shop',
    storeAvatar: '/portfolio/yoleshop-mark.webp',
    storeUrl: 'https://yoleshop.ddns.net/',
    category: 'Ropa',
    extraCategories: ['Ropa deportiva', 'Tienda general'],
    image: '/portfolio/yoleshop-calzado.webp',
  },
  {
    id: 'yole-shein',
    title: 'Moda Shein · Ropa y Accesorios',
    priceLabel: 'Catálogo CUP / USD',
    storeSlug: 'yole-shop',
    storeName: 'Yole Shop',
    storeAvatar: '/portfolio/yoleshop-mark.webp',
    storeUrl: 'https://yoleshop.ddns.net/',
    category: 'Ropa',
    extraCategories: ['Belleza', 'Tienda de regalos'],
    image: '/portfolio/yoleshop-shein.webp',
  },
  {
    id: 'yole-solares',
    title: 'Kits Solares y Respaldo de Energía',
    priceLabel: 'Ver disponibilidad',
    storeSlug: 'yole-shop',
    storeName: 'Yole Shop',
    storeAvatar: '/portfolio/yoleshop-mark.webp',
    storeUrl: 'https://yoleshop.ddns.net/',
    category: 'Hogar y decoración',
    extraCategories: ['Ferretería', 'Tienda general'],
    image: '/portfolio/yoleshop-solares.webp',
  },
  {
    id: 'yole-movilidad',
    title: 'Movilidad Eléctrica y Accesorios',
    priceLabel: 'Precios al día',
    storeSlug: 'yole-shop',
    storeName: 'Yole Shop',
    storeAvatar: '/portfolio/yoleshop-mark.webp',
    storeUrl: 'https://yoleshop.ddns.net/',
    category: 'Automotriz',
    extraCategories: ['Tienda general'],
    image: '/portfolio/yoleshop-movilidad.webp',
  },
  {
    id: 'menis-cake-nata',
    title: 'Cakes de Nata, Pistacho y Encargos',
    priceLabel: '1 a 3 pisos · Santa Clara',
    storeSlug: 'menis-cake',
    storeName: "Meñi's Cake",
    storeAvatar: '/portfolio/meniscake-mark.png',
    storeUrl: 'https://menis-cake.vercel.app/',
    category: 'Dulcería',
    extraCategories: ['Cafetería y Comida rápida', 'Panadería'],
    image: '/portfolio/menis-c.webp',
  },
  {
    id: 'peque-juguetes',
    title: 'Ropa Infantil y Juguetería por Edad',
    priceLabel: 'Catálogo CUP / USD',
    storeSlug: 'pequemodas',
    storeName: 'PequeModas',
    storeAvatar: '/portfolio/pequemodas-mark.png',
    storeUrl: 'https://pequemodas.vercel.app/',
    category: 'Juguetería',
    extraCategories: ['Artículos para bebés', 'Ropa'],
    image: '/portfolio/pequemodas-desktop.webp',
  },
];

export function bazarJoinLink(cycle?: BazarCycleOption): string {
  if (!cycle) {
    return whatsappLink(
      'Hola Yolexis, quiero probar 7 días gratis mi negocio en Bazar Studio Lexair (studiolexair.ddns.net/bazar) y luego el plan de 2.500 CUP/mes.',
    );
  }
  return whatsappLink(
    `Hola Yolexis, quiero activar mi tienda en Bazar Studio Lexair (7 días gratis y luego ciclo ${cycle.label} de ${cycle.totalCup.toLocaleString('es-ES')} CUP).`,
  );
}

export function solutionModeLink(modeId: SolutionModeCard['id']): string {
  if (modeId === 'bazar') return bazarJoinLink();
  if (modeId === 'unica_bazar') {
    return whatsappLink(
      'Hola Yolexis, me interesa la Forma 2: Tu Tienda Única Propia + inclusión en Bazar Studio Lexair (inicial desde 12.000 CUP + cuota mensual).',
    );
  }
  return whatsappLink(
    'Hola Yolexis, me interesa la Forma 3: Solución Completa a Medida en Pago Único (sin cuotas mensuales).',
  );
}
