// Categorías y tipos del directorio real de Bazarmenu.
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

