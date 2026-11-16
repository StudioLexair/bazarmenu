// Textos cortos de portada. Los planes y precios viven en src/data/repo.ts (Supabase con respaldo).
import { whatsappLink } from './content';

export const LANDING_BADGE = 'Studio Lexair';
export const LANDING_TITLE = 'Multiplica las ventas de tu negocio con web propia.';
export const LANDING_SUBTITLE = 'Catálogos, sistemas y atención automática hechos a tu medida.';

export const GENERIC_MESSAGE = 'Hola Yolexis, quiero información para mi negocio.';
export const GENERIC_LINK = whatsappLink(GENERIC_MESSAGE);

export const LANDING_BENEFITS = [
  { icon: 'cloud', title: 'Abierto 24/7' },
  { icon: 'clock', title: 'Menos mensajes manuales' },
  { icon: 'sparkle', title: 'Diseño propio' },
] as const;

export const LANDING_RUBROS = [
  { icon: 'utensils', title: 'Restaurantes y Cafeterías' },
  { icon: 'store', title: 'Tiendas y Emprendimientos' },
  { icon: 'wrench', title: 'Servicios y Talleres' },
] as const;

export const LANDING_RECURRING = 'La cuota renueva el hosting y el dominio (mensual, trimestral, semestral o anual).';
