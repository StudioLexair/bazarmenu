// Textos de la portada. Los planes y precios viven en src/data/repo.ts (Supabase con respaldo).
import { whatsappLink } from './content';

export const LANDING_BADGE = 'Soluciones digitales para negocios';
export const LANDING_TITLE = 'Multiplica las ventas de tu negocio y automatiza tu atención al cliente.';
export const LANDING_SUBTITLE =
  'Páginas web, catálogos interactivos y sistemas con Inteligencia Artificial para vender más, sin pasar horas respondiendo mensajes.';

export const GENERIC_MESSAGE = 'Hola Yolexis, quiero información para mi negocio.';
export const GENERIC_LINK = whatsappLink(GENERIC_MESSAGE);

export const LANDING_BENEFITS = [
  { icon: 'cloud', title: 'Abierto 24/7' },
  { icon: 'clock', title: 'Ahorro de tiempo' },
  { icon: 'sparkle', title: 'Imagen profesional' },
] as const;

export const LANDING_RUBROS = [
  { icon: 'utensils', title: 'Restaurantes y Cafeterías' },
  { icon: 'store', title: 'Tiendas y Emprendimientos' },
  { icon: 'wrench', title: 'Servicios Profesionales y Talleres' },
] as const;

export const LANDING_RECURRING =
  'También ofrecemos servicio de Mantenimiento y Soporte Mensual opcional: actualizamos tus precios, subimos tus fotos nuevas y mantenemos tu sistema al día por ti.';
