// Contenido comercial de Studio Lexair (fuente única para la web y los documentos PDF).
// Los precios de los 4 planes viven en Supabase (web_plans) con respaldo en src/data/repo.ts.
// Cuando un dato no aparece en los documentos, no se publica.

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

// Canal y comunidad de WhatsApp de Studio Lexair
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
  { id: 'android', title: 'Aplicaciones Android', icon: 'phone', description: 'Aplicaciones nativas o híbridas, con interfaces fluidas y datos en tiempo real.' },
  { id: 'windows', title: 'Aplicaciones Windows', icon: 'monitor', description: 'Programas de escritorio, herramientas internas y sistemas de gestión con instalador.' },
  { id: 'web', title: 'Páginas y aplicaciones web', icon: 'globe', description: 'Sitios rápidos, adaptados a móvil, tablet y computadora, y preparados para buscadores.' },
  { id: 'systems', title: 'Sistemas completos', icon: 'grid', description: 'Interfaz, servidor y base de datos, con una arquitectura pensada para crecer.' },
  { id: 'data', title: 'Bases de datos y APIs', icon: 'database', description: 'Modelado de datos, servicios REST e integración con sistemas externos.' },
  { id: 'users', title: 'Sistemas de usuarios', icon: 'shield', description: 'Registro, inicio de sesión, recuperación de cuenta, roles y permisos.' },
  { id: 'admin', title: 'Paneles administrativos', icon: 'panel', description: 'Cuadros de mando con métricas, tablas, informes y control total del contenido.' },
  { id: 'publish', title: 'Publicación y mantenimiento', icon: 'cloud', description: 'Puesta en línea, dominio, monitoreo y mejoras posteriores al lanzamiento.' },
];

// Servicios estrella: lo que más vende, en resultados de negocio.
export const STAR_SERVICES = [
  {
    id: 'catalogos',
    title: 'Catálogos y tiendas interactivas únicas',
    pitch: 'Tus productos con fotos, precios y pedidos directos por WhatsApp. Diseño propio, nunca una plantilla repetida.',
    bullets: ['Diseño 100 % único para tu marca', 'Pedidos directos a tu WhatsApp', 'Carga rápida en conexiones lentas'],
    glyph: 'grid2',
    tone: 'cyan',
  },
  {
    id: 'bots',
    title: 'Webs con bots e IA 24/7',
    pitch: 'Un asistente que responde preguntas, muestra tu catálogo y recoge clientes interesados mientras tú descansas.',
    bullets: ['Respuestas automáticas a toda hora', 'Captura de clientes interesados', 'Se entrena con tu negocio'],
    glyph: 'chat',
    tone: 'violet',
  },
  {
    id: 'sistemas',
    title: 'Sistemas de gestión y base de datos (POS / ERP)',
    pitch: 'Inventario, ventas, clientes y reportes en un sistema propio, con tu base de datos y un panel privado.',
    bullets: ['Control total de tu negocio', 'Usuarios con roles y permisos', 'Reportes para decidir mejor'],
    glyph: 'database',
    tone: 'blue',
  },
  {
    id: 'apps',
    title: 'Aplicaciones web instalables (PWA), Android y Windows',
    pitch: 'Una aplicación que se instala desde tu propia web, sin pasar por una tienda, y que sigue abriéndose con conexión inestable.',
    bullets: ['Se instala desde tu web', 'Sigue disponible sin conexión', 'Android y Windows a medida'],
    glyph: 'phone',
    tone: 'mint',
  },
] as const;

// ---------- Proceso (4 fases) ----------
export const PROCESS_STEPS = [
  {
    title: 'Análisis y definición',
    headline: 'Entendemos tu negocio antes de tocar una línea.',
    payment: '40 % al confirmar',
    details: [
      'Revisamos tu formulario inicial y lo que más tiempo te quita hoy.',
      'Mapa de pantallas claro, aprobado por ti.',
      'Acuerdo escrito con precio, pagos y fecha estimada.',
    ],
    advancesWhen: 'Apruebas el alcance.',
  },
  {
    title: 'Desarrollo',
    headline: 'Ves avances reales desde tu teléfono.',
    payment: 'Sin pago en esta fase',
    details: [
      'Diseño con tu identidad, colores y logotipo.',
      'Vistas previas que puedes abrir y probar.',
      'Tu contenido real dentro del sistema.',
    ],
    advancesWhen: 'Das el visto bueno a cada avance.',
  },
  {
    title: 'Revisión y capacitación',
    headline: 'Probamos todo con datos móviles y con red lenta.',
    payment: '40 % al aprobar la revisión',
    details: [
      'Pruebas en teléfono, tableta y computadora.',
      'Ronda de ajustes incluida en tu plan.',
      'Capacitación para que tú lo manejes.',
    ],
    advancesWhen: 'Apruebas el resultado.',
  },
  {
    title: 'Entrega y cierre',
    headline: 'Llave en mano: sale publicado y es tuyo.',
    payment: '20 % en la entrega',
    details: [
      'Publicación con certificado de seguridad.',
      'Traspaso de todas las claves a tu nombre.',
      'Acta de entrega firmada y soporte de arranque.',
    ],
    advancesWhen: 'Proyecto cerrado.',
  },
] as const;

// ---------- Preguntas frecuentes ----------
export const FAQ_ITEMS = [
  {
    q: '¿Qué plan me conviene?',
    a: 'Si necesitas estar en Internet y recibir contactos, empieza por la Web Básica. Si quieres catálogo y pedidos, la Web Avanzada. Para atención automática, Web con Bots. Y si necesitas controlar inventario, ventas y datos, Web + Sistema de Gestión.',
  },
  {
    q: '¿Qué son los contratos a medida?',
    a: 'Son aplicaciones grandes con los módulos que tú eliges en el configurador: PWA, inventario y ventas, roles, IA y pagos. Se cotizan según el alcance y se confirman por escrito.',
  },
  {
    q: '¿Puedo empezar con un plan y luego subir de nivel?',
    a: 'Sí. Por ejemplo, empiezas con la Web Avanzada y después sumas un bot con IA o una base de datos. La ampliación se cotiza según el alcance e incluye migrar lo que ya está publicado.',
  },
  {
    q: '¿Mi web se parecerá a otras?',
    a: 'No. Cada proyecto se diseña desde cero para tu negocio. No usamos plantillas genéricas ni diseños repetidos.',
  },
  {
    q: '¿Funciona con una conexión lenta?',
    a: 'Sí. Las webs se instalan como PWA y guardan lo esencial en el teléfono: abren rápido y siguen disponibles aunque la conexión caiga. Están pensadas para redes móviles lentas, como las de muchas zonas de Cuba.',
  },
  {
    q: '¿El sistema es mío al final?',
    a: 'Sí. Al pago final recibes el sistema completo, el código fuente, la base de datos, las imágenes y todas las cuentas a tu nombre. Hasta el pago final, el código es de Studio Lexair.',
  },
  {
    q: '¿Tengo que pagar algo cada mes?',
    a: 'Los planes se renuevan mensual o anualmente, a tu elección. El mantenimiento mensual es opcional y se confirma por escrito.',
  },
  {
    q: '¿La aplicación estará en Play Store o App Store?',
    a: 'No. Se instala desde tu propio sitio: en Android con el archivo de instalación y en iPhone como aplicación web (PWA).',
  },
  {
    q: '¿Qué pasa si cancelo?',
    a: 'Si cancelas en cualquier fase, no hay devolución de lo pagado. Te entregamos el trabajo hecho hasta ese punto, funcionando y con sus claves.',
  },
  {
    q: '¿Cuánto tarda un proyecto?',
    a: 'La fecha se escribe en el acuerdo al terminar la primera fase, cuando ya sabemos exactamente qué construir. No damos plazos inventados.',
  },
] as const;

// ---------- Pagos y garantía ----------
export const PAYMENT_SPLIT = [
  { moment: 'Al confirmar', share: 40 },
  { moment: 'Al aprobar la revisión', share: 40 },
  { moment: 'En la entrega', share: 20 },
] as const;

export const WARRANTY = {
  covers: 'Durante el período de soporte fijado en tu acuerdo se corrige sin costo cualquier error del sistema o diferencia respecto a lo acordado.',
  excludes: 'Cambios de contenido después del soporte, funciones nuevas, fallos por modificaciones externas, caídas de servicios de alojamiento externos o problemas del equipo, la red o el teléfono del cliente.',
} as const;

export const OWNERSHIP = [
  { title: 'Tuyo al pago final', text: 'El sistema completo, el código fuente, la base de datos, las imágenes y todas las cuentas y contraseñas pasan a tu nombre.' },
  { title: 'Nuestro hasta el pago final', text: 'El código es propiedad de Studio Lexair. Es la garantía de cobro en este tipo de acuerdo.' },
  { title: 'Tu información es confidencial', text: 'No compartimos con nadie tus precios, tus clientes ni la información interna de tu negocio.' },
] as const;

export const SCOPE_NOTE = 'El alcance es la lista exacta de lo que se construye. Lo que está en el acuerdo firmado se construye; lo que no está, se cotiza y se aprueba por escrito antes de hacerse.';

export const UPGRADE_NOTE = 'Puedes empezar con un plan y subir de nivel después. La ampliación se cotiza según el alcance.';

export const INCLUDED_ALWAYS = [
  'Diseño original para tu negocio, con tu logotipo y tus colores. No se usan plantillas compradas.',
  'Código propio y documentado, para que otro desarrollador pueda continuarlo.',
  'Publicación y puesta en marcha: el sistema se entrega funcionando en internet.',
  'Instalación en el teléfono: en Android, archivo de instalación; en iPhone, aplicación web instalable (PWA).',
  'Pruebas en dispositivos reales, con conexión buena y con conexión lenta.',
  'Al menos una sesión de capacitación en vivo.',
  'Traspaso completo: todas las claves a tu nombre al pago final.',
];

export const NEVER_INCLUDED = [
  'Publicación en App Store o Google Play.',
  'Pasarelas de pago y cobros en línea.',
  'Facturación fiscal y contabilidad.',
  'Sesiones de fotografía y redacción de textos comerciales.',
  'Diseño de logotipo (se cotiza aparte).',
  'Gestión de redes sociales y publicidad.',
  'Compra de dominio propio (unos 12 USD al año, pagados por el cliente).',
  'Soporte para equipos, impresoras o redes del local.',
  'Migración de datos desde otro sistema existente.',
];

export const CHANGE_TYPES = [
  { type: 'Ajuste', cost: 'Incluido en las rondas', examples: 'Corregir un texto o un precio, cambiar un color, sustituir una foto, mover una sección.' },
  { type: 'Corrección de error', cost: 'Sin costo, en cualquier momento', examples: 'Un botón que no funciona, una imagen que no carga, un formulario que no envía.' },
  { type: 'Función nueva', cost: 'Se cotiza aparte', examples: 'Un módulo que no estaba en el acuerdo, un sistema de pagos, una sección adicional, integrar un servicio externo.' },
];

export const EXTRA_COSTS = [
  { item: 'Ajustes fuera de las rondas incluidas', cost: 'Se cotizan según lo solicitado' },
  { item: 'Mantenimiento mensual (opcional)', cost: 'Se cotiza según lo solicitado' },
  { item: 'Módulo o función nueva', cost: 'Se cotiza según el alcance' },
  { item: 'Rediseño visual (misma base de datos y funciones)', cost: 'Se cotiza según el alcance' },
  { item: 'Usuario adicional del panel (más de 3)', cost: 'Pago único por cuenta, según lo solicitado' },
  { item: 'Reactivar un proyecto detenido', cost: 'Se cotiza según el caso' },
  { item: 'Logotipo, si no tienes', cost: 'Se cotiza aparte' },
  { item: 'Dominio propio .com', cost: 'Unos 12 USD al año, pagados por el cliente' },
];

export const CANCELLATION = [
  { who: 'El cliente, en cualquier fase', result: 'No hay devolución de los pagos realizados. Se entrega el trabajo hecho hasta ese punto, funcionando y con sus claves.' },
  { who: 'Studio Lexair, por cualquier causa', result: 'Se devuelve el 100 % de lo pagado y se entrega sin costo todo el trabajo realizado.' },
];

export const CLIENT_MATERIAL = [
  'Identidad: nombre exacto del negocio, logotipo en la mejor calidad disponible y colores de la marca si existen.',
  'Catálogo: productos o servicios con nombre, descripción, precio y categoría.',
  'Fotografías del local, los trabajos y los productos (tomadas con el teléfono son suficientes).',
  'Datos de contacto: teléfonos, WhatsApp, horario por día, dirección con referencia y redes sociales.',
  'Textos propios sobre el negocio, si los tienes.',
];

