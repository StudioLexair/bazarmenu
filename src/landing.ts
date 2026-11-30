// Textos cortos de portada centrados en soluciones reales (Bazar, Tienda Única + Bazar y Pago Único a medida).
import { whatsappLink } from './content';

export const LANDING_BADGE = 'Studio Lexair · Soluciones digitales en Cuba';
export const LANDING_TITLE = 'Soluciones digitales reales para vender más, a tu medida.';
export const LANDING_SUBTITLE =
  'Sin moldes rígidos: prueba 7 días gratis en nuestro Bazar, lanza tu Tienda Única por 3× menos al inicio más presencia en el Bazar, o construye un sistema completo de pago único (tu tienda y datos 100 % tuyos).';

export const GENERIC_MESSAGE = 'Hola Yolexis, quiero encontrar la mejor solución digital para mi negocio.';
export const GENERIC_LINK = whatsappLink(GENERIC_MESSAGE);

export const LANDING_BENEFITS = [
  { icon: 'sparkle', title: '7 días gratis en el Bazar' },
  { icon: 'shield_check', title: '0 % comisiones por venta' },
  { icon: 'bolt', title: 'Rápida con datos móviles' },
] as const;

export const LANDING_RUBROS = [
  { icon: 'utensils', title: 'Dulcerías, Restaurantes y Cafés' },
  { icon: 'store', title: 'Tiendas de Ropa, Calzado y Hogar' },
  { icon: 'wrench', title: 'Servicios, Talleres e Inventarios' },
] as const;

export const LANDING_RECURRING =
  'En Bazar (2.500 CUP/mes) y en Tienda Única + cuotas puedes ahorrar pagando cada 3, 6 o 12 meses. En Pago Único no hay cuotas mensuales.';
