// Contenido comercial de Studio Lexair.
// Fuente: "Guía Visual de Studio Lexair" (imagen de referencia).
// PENDIENTE: contrastar con "documentacion studiolexair.zip" (no disponible en el entorno).

export const BRAND = {
  name: 'Studio Lexair',
  claim: 'Desarrollo digital a tu medida',
  responsible: 'Yolexis, desarrollador Full Stack',
  siteUrl: 'https://studio-lexair.vercel.app',
  whatsappNumber: '5352678747',
  whatsappDisplay: '+53 52678747',
  email: 'studiolexair@gmail.com',
  location: 'Cuba · Trabajamos de forma remota',
  responseTime: 'Respondemos en menos de 24 h',
} as const;

export const WHATSAPP_BASE = `https://wa.me/${BRAND.whatsappNumber}`;

export function whatsappLink(message?: string): string {
  return message ? `${WHATSAPP_BASE}?text=${encodeURIComponent(message)}` : WHATSAPP_BASE;
}

export interface Service {
  id: string;
  title: string;
  description: string;
  icon: string;
  benefits: string[];
}

export const SERVICES: Service[] = [
  { id: 'web', title: 'Desarrollo Web', icon: 'globe', description: 'Páginas web modernas, rápidas y seguras.', benefits: ['Diseño responsivo', 'Carga rápida', 'Base para SEO'] },
  { id: 'android', title: 'Aplicaciones Android', icon: 'phone', description: 'Apps nativas y híbridas para Android.', benefits: ['Kotlin y tecnologías modernas', 'Pensadas para el usuario móvil', 'Preparadas para publicación'] },
  { id: 'web-apps', title: 'Aplicaciones Web', icon: 'layers', description: 'Apps instalables (PWA) y progresivas.', benefits: ['Funcionan en cualquier navegador', 'Instalables desde el navegador', 'Sin depender de una tienda'] },
  { id: 'windows', title: 'Software para Windows', icon: 'monitor', description: 'Aplicaciones de escritorio a medida.', benefits: ['Herramientas internas', 'Automatización de procesos', 'Interfaz clara y sencilla'] },
  { id: 'systems', title: 'Sistemas Completos', icon: 'grid', description: 'ERP, CRM, plataformas y soluciones integrales.', benefits: ['Módulos a medida', 'Integración de procesos', 'Crecimiento por fases'] },
  { id: 'data', title: 'Bases de Datos y APIs', icon: 'database', description: 'Diseño, integración y optimización de datos.', benefits: ['Modelado de datos', 'APIs documentadas', 'Optimización de consultas'] },
  { id: 'security', title: 'Autenticación y Seguridad', icon: 'shield', description: 'Protección de datos y usuarios.', benefits: ['Acceso por roles', 'Buenas prácticas de seguridad', 'Gestión segura de credenciales'] },
  { id: 'admin', title: 'Paneles Administrativos', icon: 'panel', description: 'Control total de tu proyecto.', benefits: ['Gestión de contenidos', 'Reportes y control de usuarios', 'Interfaz para tu equipo'] },
  { id: 'publish', title: 'Publicación de Proyectos', icon: 'cloud', description: 'Despliegue y escalamiento en la nube.', benefits: ['Despliegue en la nube', 'Dominio y hosting', 'Mantenimiento posterior'] },
];

export interface Plan {
  id: 'basico' | 'premium';
  name: string;
  price: string;
  priceValue: number;
  currency: 'CUP';
  features: string[];
}

export const PLANS: Plan[] = [
  {
    id: 'basico',
    name: 'Plan Básico',
    price: '7.500 CUP',
    priceValue: 7500,
    currency: 'CUP',
    features: [
      'Sitio web informativo',
      'Diseño responsivo',
      'Optimización básica SEO',
      'Soporte por WhatsApp',
      'Entrega en tiempo estimado',
    ],
  },
  {
    id: 'premium',
    name: 'Plan Premium',
    price: '12.000 CUP',
    priceValue: 12000,
    currency: 'CUP',
    features: [
      'Todo lo del Plan Básico',
      'Tienda online / eCommerce',
      'Panel administrativo',
      'Integraciones y APIs',
      'Soporte prioritario',
      'Mantenimiento por 3 meses',
    ],
  },
];

// Filas de la tabla comparativa de la guía visual (true = incluido).
export const COMPARISON_ROWS: { feature: string; basico: boolean; premium: boolean }[] = [
  { feature: 'Sitio web informativo', basico: true, premium: true },
  { feature: 'Diseño responsivo', basico: true, premium: true },
  { feature: 'Optimización SEO', basico: true, premium: true },
  { feature: 'Aplicación móvil / PWA', basico: false, premium: true },
  { feature: 'Panel administrativo', basico: false, premium: true },
  { feature: 'Integraciones y APIs', basico: false, premium: true },
  { feature: 'Soporte por WhatsApp', basico: true, premium: true },
  { feature: 'Soporte prioritario', basico: false, premium: true },
  { feature: 'Mantenimiento', basico: false, premium: true },
];

export const ADDITIONAL_SERVICES = [
  { title: 'Dominio y hosting', description: 'Gestión del dominio y del alojamiento.' },
  { title: 'Mantenimiento', description: 'Actualizaciones y ajustes tras la entrega.' },
  { title: 'Asesoría técnica', description: 'Orientación para decidir tu solución.' },
];

export const PROCESS_STEPS = [
  { title: 'Análisis y Planificación', description: 'Reunimos tus necesidades y definimos el mejor plan de trabajo.' },
  { title: 'Diseño y Desarrollo', description: 'Creamos la propuesta visual y desarrollamos la solución.' },
  { title: 'Pruebas y Ajustes', description: 'Verificamos el funcionamiento y realizamos los ajustes necesarios.' },
  { title: 'Entrega y Soporte', description: 'Te entregamos el proyecto y brindamos soporte continuo.' },
];

export const CONDITIONS = [
  { title: 'Forma de pago', text: '50 % al iniciar y 50 % al finalizar.' },
  { title: 'Tiempos de entrega', text: 'Varían según la complejidad del proyecto.' },
  { title: 'Modificaciones', text: 'Las modificaciones adicionales se cotizan por separado.' },
  { title: 'Soporte', text: '3 meses de soporte incluido (según plan).' },
  { title: 'Propiedad del código', text: 'El código fuente pertenece al cliente una vez completado el pago.' },
];

export const FAQ_ITEMS = [
  { q: '¿Cuánto tarda en completarse un proyecto?', a: 'Depende de la complejidad del proyecto. Te indicamos un plazo estimado tras el análisis inicial.' },
  { q: '¿Qué necesito para iniciar?', a: 'Una descripción de lo que necesitas y, si ya la tienes, la información de tu negocio. Podemos orientarte por WhatsApp.' },
  { q: '¿Puedo solicitar cambios después de la entrega?', a: 'Sí. Las modificaciones adicionales se cotizan por separado.' },
  { q: '¿Ofrecen soporte técnico?', a: 'Sí. Incluye 3 meses de soporte según el plan contratado.' },
  { q: '¿Trabajan con empresas y negocios?', a: 'Sí. Desarrollamos soluciones para negocios y proyectos de distinto tamaño.' },
  { q: '¿Qué métodos de pago aceptan?', a: 'Los métodos de pago se confirman en la propuesta. Consúltanos por WhatsApp.' },
  { q: '¿Puedo solicitar la publicación en la tienda de apps?', a: 'Podemos preparar la aplicación para su publicación. Los requisitos de cada tienda se revisan caso por caso.' },
];

export const PORTFOLIO = [
  {
    id: 'carimarshow',
    title: 'CarimarShow',
    category: 'Aplicación web',
    description: 'Catálogo de películas y series para descubrir títulos, seguir actores y guardar tu próxima historia.',
    url: 'https://carimarshow.vercel.app/',
    status: 'Proyecto terminado',
    note: 'Presentado como referencia externa. Su titularidad y autoría no están confirmadas en este sitio.',
  },
] as const;
