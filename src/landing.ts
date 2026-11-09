// Contenido de la landing de venta (portada). Textos aprobados por Yolexis en el brief del 13-oct-2026.
// Los precios de esta landing son los que indicó la agencia; el resto de páginas mantiene «precio según alcance».
import { whatsappLink } from './content';

export const LANDING_BADGE = '🚀 Soluciones Digitales para Negocios';
export const LANDING_TITLE = 'Multiplica las ventas de tu negocio y automatiza tu atención al cliente.';
export const LANDING_SUBTITLE =
  'En StudioLexair creamos páginas web modernas, catálogos interactivos y sistemas con Inteligencia Artificial para que vendas más, fortalezcas tu marca y ahorres horas de trabajo.';

export const GENERIC_MESSAGE = 'Hola Yolexis, quiero información para mi negocio.';

export type LandingPlan = {
  id: 'plan-1' | 'plan-2' | 'plan-3' | 'plan-4';
  number: 1 | 2 | 3 | 4;
  name: string;
  price: string;
  subtitle: string;
  includes: string[];
  featured?: boolean;
};

export const LANDING_PLANS: LandingPlan[] = [
  {
    id: 'plan-1',
    number: 1,
    name: 'Web Básica',
    price: '26.000 CUP',
    subtitle: 'Presencia profesional en Internet.',
    includes: [
      'Página web atractiva y personalizada',
      'Galería de fotos',
      'Información de contacto, ubicación y horarios',
      'Botón directo a WhatsApp',
      'Diseño 100% adaptable a móviles',
    ],
  },
  {
    id: 'plan-2',
    number: 2,
    name: 'Web Avanzada',
    price: '34.000 CUP',
    subtitle: 'Catálogo dinámico e interactivo.',
    includes: [
      'Todo lo del Plan 1',
      'Presentación dinámica de productos o servicios',
      'Elementos interactivos modernos',
      'Carrito o armador de pedidos directo a tu WhatsApp',
    ],
    featured: true,
  },
  {
    id: 'plan-3',
    number: 3,
    name: 'Web con Bots',
    price: '46.000 CUP',
    subtitle: 'Atención al cliente automatizada 24/7.',
    includes: [
      'Todo lo del Plan 2',
      'Asistente virtual automatizado (bot) para responder preguntas frecuentes',
      'Orientación a los visitantes y consulta de precios',
      'Atención agilizada sin que tengas que intervenir',
    ],
  },
  {
    id: 'plan-4',
    number: 4,
    name: 'Web + Sistema de Gestión y Base de Datos',
    price: '56.000 CUP',
    subtitle: 'Control y administración total de tu negocio.',
    includes: [
      'Página web completa',
      'Panel de administración privado',
      'Base de datos',
      'Agregar y editar productos, cambiar precios y gestionar la información desde un solo lugar',
    ],
  },
];

// Mensaje predefinido para cada plan: incluye el número, el nombre y el precio.
export function planMessage(plan: LandingPlan): string {
  return `Hola Yolexis, me interesa el PLAN ${plan.number} - ${plan.name} de ${plan.price} para mi negocio`;
}

export function planLink(plan: LandingPlan): string {
  return whatsappLink(planMessage(plan));
}

export const LANDING_BENEFITS = [
  {
    icon: 'cloud',
    title: 'Abierto 24/7',
    text: 'Tu negocio muestra tus productos y recibe pedidos incluso mientras duermes.',
  },
  {
    icon: 'bolt',
    title: 'Ahorro de tiempo',
    text: 'Olvídate de responder las mismas preguntas por WhatsApp todo el día.',
  },
  {
    icon: 'layers',
    title: 'Imagen profesional',
    text: 'Destaca sobre tu competencia con un diseño rápido y adaptado a celulares.',
  },
] as const;

export const LANDING_RUBROS = [
  {
    emoji: '🍔',
    title: 'Restaurantes y Cafeterías',
    text: 'Menú digital con pedidos directos a WhatsApp.',
  },
  {
    emoji: '🛍️',
    title: 'Tiendas y Emprendimientos',
    text: 'Catálogo de productos con precios, fotos y filtros.',
  },
  {
    emoji: '🛠️',
    title: 'Servicios Profesionales y Talleres',
    text: 'Reservas de turnos, presentación de servicios y bot de atención.',
  },
] as const;

export const LANDING_RECURRING =
  'También ofrecemos servicio de Mantenimiento y Soporte Mensual opcional: actualizamos tus precios, subimos tus fotos nuevas y mantenemos tu sistema al día por ti.';
