// Textos cortos de portada. Los planes y precios viven en src/data/repo.ts (Supabase con respaldo).
import { whatsappLink } from './content';

export const LANDING_BADGE = 'Studio Lexair · Cuba';
export const LANDING_TITLE = 'Tu negocio vendiendo 24/7 con web y sistema propios.';
export const LANDING_SUBTITLE =
  'Catálogos con pedidos directos a tu WhatsApp, asistentes con IA y control de inventario a tu medida. Entrega por fases en CUP y código 100 % tuyo.';

export const GENERIC_MESSAGE = 'Hola Yolexis, quiero información para mi negocio.';
export const GENERIC_LINK = whatsappLink(GENERIC_MESSAGE);

export const LANDING_BENEFITS = [
  { icon: 'clock', title: 'Entrega en 5–10 días' },
  { icon: 'shield_check', title: '0 % comisiones por venta' },
  { icon: 'bolt', title: 'Rápida en datos móviles' },
] as const;

export const LANDING_RUBROS = [
  { icon: 'utensils', title: 'Restaurantes y Cafeterías' },
  { icon: 'store', title: 'Tiendas y Emprendimientos' },
  { icon: 'wrench', title: 'Servicios y Talleres' },
] as const;

export const LANDING_RECURRING = 'La cuota renueva el hosting y el dominio (mensual, trimestral, semestral o anual).';
