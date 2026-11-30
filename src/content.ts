// Contenido comercial de Studio Lexair (fuente única para la web y los documentos PDF).
// Los precios de los 4 planes viven en Supabase (web_plans) con respaldo en src/data/repo.ts.

export const BRAND = {
  name: 'Studio Lexair',
  claim: 'Desarrollo digital a tu medida',
  responsible: 'Yolexis, desarrollador Full Stack',
  founder: 'Yolexis',
  email: 'studio.lexair@gmail.com',
  // Dominio en producción. Para cambiar de dominio, ver scripts/set-site-url.mjs.
  siteUrl: 'https://studiolexair.ddns.net',
  whatsappNumber: '5352678747',
  whatsappDisplay: '+53 52678747',
} as const;

export const WHATSAPP_BASE = `https://wa.me/${BRAND.whatsappNumber}`;

export const COMMUNITY_LINKS = {
  channel: 'https://whatsapp.com/channel/0029Vb9PaTD4SpkOE8b7pB22',
  community: 'https://chat.whatsapp.com/HhGol4z61wsERYx472Y3mz',
} as const;

export function whatsappLink(message?: string): string {
  return message ? `${WHATSAPP_BASE}?text=${encodeURIComponent(message)}` : WHATSAPP_BASE;
}

export interface Service {
  id: string;
  title: string;
  description: string;
  icon: string;
}

export const SERVICES: Service[] = [
  { id: 'android', title: 'Aplicaciones Android', icon: 'phone', description: 'Apps fluidas con datos en tiempo real.' },
  { id: 'windows', title: 'Aplicaciones Windows', icon: 'monitor', description: 'Sistemas de escritorio con instalador.' },
  { id: 'web', title: 'Páginas y aplicaciones web', icon: 'globe', description: 'Sitios rápidos para móvil, tablet y PC.' },
  { id: 'systems', title: 'Sistemas completos', icon: 'grid', description: 'Interfaz, servidor y base de datos propios.' },
  { id: 'data', title: 'Bases de datos y APIs', icon: 'database', description: 'Modelado de datos e integraciones.' },
  { id: 'users', title: 'Sistemas de usuarios', icon: 'shield', description: 'Cuentas, roles y permisos.' },
  { id: 'admin', title: 'Paneles administrativos', icon: 'panel', description: 'Métricas, ventas y control de contenido.' },
  { id: 'publish', title: 'Publicación y mantenimiento', icon: 'cloud', description: 'Dominio, soporte y mejoras continuas.' },
];

export const STAR_SERVICES = [
  {
    id: 'catalogos',
    title: 'Catálogos y tiendas interactivas únicas',
    pitch: 'Productos con fotos, precios y pedidos directos por WhatsApp.',
    bullets: ['Diseño propio para tu marca', 'Pedidos al instante por WhatsApp', 'Rápido en datos móviles'],
    glyph: 'grid2',
    tone: 'cyan',
  },
  {
    id: 'bots',
    title: 'Webs con bots e IA 24/7',
    pitch: 'Atención automática a clientes mientras tú te ocupas del negocio.',
    bullets: ['Respuestas 24/7', 'Captura de clientes', 'Entrenado con tu catálogo'],
    glyph: 'chat',
    tone: 'violet',
  },
  {
    id: 'sistemas',
    title: 'Sistemas de gestión y base de datos (POS / ERP)',
    pitch: 'Inventario, ventas, clientes y reportes en tu propio panel.',
    bullets: ['Control de ventas e inventario', 'Roles y permisos', 'Reportes claros'],
    glyph: 'database',
    tone: 'blue',
  },
  {
    id: 'apps',
    title: 'Aplicaciones web instalables (PWA), Android y Windows',
    pitch: 'Instalables desde tu web sin tiendas externas y listas sin señal.',
    bullets: ['Instalación directa como app', 'Disponible sin conexión', 'Android y Windows a medida'],
    glyph: 'phone',
    tone: 'mint',
  },
] as const;

export const PROCESS_STEPS = [
  {
    title: 'Análisis y definición',
    headline: 'Definimos tu alcance antes de programar.',
    payment: '50 % al confirmar',
    details: [
      'Aclaramos qué necesita tu negocio hoy.',
      'Acuerdo escrito con precio, pagos y fecha.',
    ],
    advancesWhen: 'Apruebas el alcance.',
  },
  {
    title: 'Desarrollo',
    headline: 'Avances visibles desde tu teléfono.',
    payment: 'Sin pago en esta fase',
    details: [
      'Diseño con tu marca, colores y logotipo.',
      'Vistas previas reales con tu contenido.',
    ],
    advancesWhen: 'Apruebas cada avance.',
  },
  {
    title: 'Revisión y capacitación',
    headline: 'Pruebas en móvil y red lenta.',
    payment: 'Sin pago en esta fase',
    details: [
      'Revisión en teléfono, tablet y PC.',
      'Ronda de ajustes y capacitación.',
    ],
    advancesWhen: 'Apruebas el resultado.',
  },
  {
    title: 'Entrega y cierre',
    headline: 'Publicado y a tu nombre.',
    payment: '50 % en la entrega',
    details: [
      'Publicación en línea con certificado SSL.',
      'Traspaso de claves y acta de entrega.',
    ],
    advancesWhen: 'Proyecto cerrado.',
  },
] as const;

export const FAQ_ITEMS = [
  {
    q: '¿Qué modalidad me conviene para empezar?',
    a: 'Si quieres probar sin inversión inicial, entra al Bazar (7 días gratis, luego 2.500 CUP/mes). Si quieres tu enlace propio pagando 3 veces menos al inicio (desde 12.000 CUP) más presencia en el Bazar, elige Tienda Única + cuotas. Si prefieres cero cuotas mensuales desde el cierre, elige Pago Único a medida (desde 36.000 CUP).',
  },
  {
    q: '¿Qué son las soluciones a medida?',
    a: 'Sistemas armados según los módulos que necesita tu negocio (catálogo, variantes CUP/USD, gestores, bot IA, inventario StockDesk). Se cotizan según el alcance real, no con plantillas rígidas.',
  },
  {
    q: '¿Puedo empezar en el Bazar y luego subir de nivel?',
    a: 'Sí. Empiezas en studiolexair.ddns.net/bazar y cuando quieras migramos tus productos y pedidos a tu propia Tienda Única o sistema completo.',
  },
  {
    q: '¿Mi tienda se parecerá a otras?',
    a: 'No. Tu tienda única se diseña con tu identidad visual, logotipo y colores propios, además de aparecer en el Bazar para atraer más compradores.',
  },
  {
    q: '¿Funciona con una conexión lenta?',
    a: 'Sí. Imágenes WebP ligeras y caché inteligente para cargar rápido con datos móviles y sin consumir saldo enviando fotos una por una.',
  },
  {
    q: '¿La tienda es mía al completar el pago único?',
    a: 'Sí. Al pago final tu tienda operando, tu marca, tus productos y todos tus datos son 100 % tuyos sin mensualidades obligatorias; el código fuente y la tecnología base pertenecen a Studio Lexair.',
  },
  {
    q: '¿Tengo que pagar algo cada mes?',
    a: 'En el Bazar pagas 2.500 CUP/mes (con descuentos de 3, 6 y 12 meses). En Tienda Única + cuotas pagas inicial 3× menor y cuota periódica. En Pago Único completo no hay cuotas mensuales obligatorias.',
  },
  {
    q: '¿La aplicación estará en Play Store o App Store?',
    a: 'No. Se instala directo desde tu web (Android directo y iPhone como PWA) sin comisiones ni bloqueos de tiendas externas.',
  },
  {
    q: '¿Qué pasa si cancelo?',
    a: 'No hay devolución de lo abonado; entregamos los avances y respaldos de tu catálogo realizados hasta esa fase.',
  },
  {
    q: '¿Cuánto tarda un proyecto?',
    a: 'En el Bazar activas tu catálogo en horas tras los 7 días de prueba; las tiendas únicas y sistemas a medida se entregan con fecha escrita en la primera fase.',
  },
] as const;

export const PAYMENT_SPLIT = [
  { moment: 'Al confirmar', share: 50 },
  { moment: 'En la entrega', share: 50 },
] as const;

export const WARRANTY = {
  covers: 'Corrección sin costo de fallos técnicos durante el soporte acordado.',
  excludes: 'Cambios nuevos de contenido, funciones adicionales o fallos de red/equipos externos.',
} as const;

export const OWNERSHIP = [
  { title: 'Tuyo al completar el pago', text: 'Tu tienda operativa, tu marca, tu catálogo, tus clientes y tu base de datos quedan 100 % a tu nombre sin entrega de código fuente.' },
  { title: 'Tecnología licenciada', text: 'El código fuente, arquitectura y motor propietario pertenecen a Studio Lexair bajo licencia de uso exclusivo para tu tienda.' },
  { title: 'Confidencialidad', text: 'Nunca compartimos tus precios, ventas, clientes ni datos internos con terceros.' },
] as const;

export const SCOPE_NOTE = 'Se construye la solución acordada por escrito. Todo módulo extra fuera de alcance se cotiza aparte antes de hacerse.';

export const UPGRADE_NOTE = 'Puedes pasar del Bazar a Tienda Única o a Pago Único en cualquier momento abonando la diferencia.';

export const INCLUDED_ALWAYS = [
  'Diseño adaptado a tu marca, productos y forma de vender (sin plantillas repetidas).',
  'Publicación segura en línea con respaldo operativo de tu tienda y datos.',
  'Instalación móvil (Android / PWA) optimizada para datos móviles lentos.',
  'Capacitación en vivo y entrega de accesos administrativos al completar el pago.',
];

export const NEVER_INCLUDED = [
  'Publicación en Play Store o App Store.',
  'Pasarelas de pago fiscal o contabilidad.',
  'Sesiones de foto, redacción o redes sociales.',
  'Dominio propio (.com aprox. 12 USD/año por el cliente) ni soporte de equipos físicos.',
];

export const CHANGE_TYPES = [
  { type: 'Ajuste', cost: 'Incluido', examples: 'Textos, precios, colores o fotos dentro de las rondas.' },
  { type: 'Fallo técnico', cost: 'Sin costo', examples: 'Error visual, botón o formulario que no responde.' },
  { type: 'Función nueva', cost: 'Cotización aparte', examples: 'Módulos o secciones fuera del acuerdo inicial.' },
];

export const EXTRA_COSTS = [
  { item: 'Ajustes extra o mantenimiento opcional', cost: 'Según solicitud' },
  { item: 'Módulo nuevo o rediseño', cost: 'Según alcance' },
  { item: 'Usuario adicional del panel (más de 3)', cost: 'Pago único por cuenta' },
  { item: 'Logotipo (si no tienes)', cost: 'Se cotiza aparte' },
  { item: 'Dominio propio .com', cost: '~12 USD/año (cliente)' },
];

export const CANCELLATION = [
  { who: 'El cliente', result: 'No hay devolución; entregamos lo avanzado hasta ese momento con sus claves.' },
  { who: 'Studio Lexair', result: 'Devolución del 100 % pagado más el trabajo realizado.' },
];

export const CLIENT_MATERIAL = [
  'Nombre exacto, logotipo y colores del negocio.',
  'Productos o servicios con precios y fotos.',
  'Teléfonos, WhatsApp, horario y dirección.',
];
