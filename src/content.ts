// Contenido comercial de Studio Lexair.
// Fuente principal: documentos oficiales del ZIP "documentacion studiolexair.zip"
// (01 Plan Básico, 02 Plan Premium, 03 Comparación, 04 Fases, 05 Alcance y condiciones,
// 06 Formulario inicial, 07 Resumen comercial).
// Los planes no muestran cifras de precio: el precio depende de lo que solicite cada cliente
// y se confirma por escrito antes de empezar.
// Cuando un dato no aparece en los documentos, no se publica.

export const BRAND = {
  name: 'Studio Lexair',
  claim: 'Desarrollo digital a tu medida',
  responsible: 'Yolexis, desarrollador Full Stack',
  founder: 'Yolexis',
  email: 'studio.lexair@gmail.com',
  // Dominio en producción. Para cambiar de dominio, ver scripts/set-site-url.mjs.
  siteUrl: 'https://studiolexair-web.vercel.app',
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

// ---------- Servicios (documento 07) ----------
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

// ---------- Planes (documentos 01, 02 y 03) ----------
export interface Deliverable {
  item: string;
  basico: string;
  premium: string;
}

export interface Plan {
  id: 'basico' | 'premium';
  name: string;
  tagline: string;
  priceLabel: string;
  payments: { moment: string; share: string }[];
  included: string[];
  notIncluded: string[];
}

export const PLANS: Plan[] = [
  {
    id: 'basico',
    name: 'Plan Básico',
    tagline: 'Digital · Que tu negocio exista en el teléfono de tus clientes',
    priceLabel: 'Precio según alcance',
    payments: [
      { moment: 'Al confirmar', share: '40 %' },
      { moment: 'Al aprobar la revisión', share: '40 %' },
      { moment: 'En la entrega', share: '20 %' },
    ],
    included: [
      'Sitio web a medida de hasta 6 secciones: Inicio, Servicios, Catálogo, Sobre el negocio, Contacto y Ubicación.',
      'Botón de instalación en tu web, con instrucciones según el teléfono del visitante.',
      'Aplicación para Android: archivo de instalación descargable desde tu sitio.',
      'Aplicación para iPhone: aplicación web instalable (PWA) a pantalla completa.',
      'Catálogo de hasta 60 fichas (foto, nombre, descripción de hasta 300 caracteres, precio y categoría).',
      'Optimización de hasta 80 imágenes.',
      'Contacto directo: botón de WhatsApp con mensaje redactado, botón de llamada y hasta 5 redes sociales.',
      'Formulario de contacto que, al enviarse, abre WhatsApp con los datos escritos.',
      'Ubicación con dirección, referencia visual y enlace al mapa del teléfono.',
      'Diseño adaptable, verificado en teléfono, tablet y computadora.',
      'Posicionamiento inicial en buscadores (título, descripción, icono y mapa del sitio).',
      'Publicación con certificado de seguridad y alojamiento sin costo mensual.',
      'Una sesión de capacitación en vivo.',
      'Una ronda de ajustes con hasta 10 cambios.',
      'Soporte de puesta en marcha: corrección de errores y ajustes de texto o precio sin costo tras la entrega.',
    ],
    notIncluded: [
      'Panel de administración (el contenido lo actualiza Studio Lexair; con el plan de mantenimiento o por lotes).',
      'Cobros en línea, pasarelas de pago o carrito de compra.',
      'Producción de contenido: fotografía, redacción comercial, diseño de logotipo (se cotiza aparte) o gestión de redes.',
    ],
  },
  {
    id: 'premium',
    name: 'Plan Premium',
    tagline: 'Sistema Completo · Tu negocio, administrado por ti',
    priceLabel: 'Precio según alcance',
    payments: [
      { moment: 'Al confirmar', share: '40 %' },
      { moment: 'Al aprobar la revisión', share: '40 %' },
      { moment: 'En la entrega', share: '20 %' },
    ],
    included: [
      'Todo lo del Plan Básico, ampliado.',
      'Sitio de hasta 10 secciones, con secciones adicionales como Ofertas, Preguntas frecuentes, Galería o Blog.',
      'Catálogo de hasta 300 fichas, con buscador y filtros por categoría y precio.',
      'Hasta 5 imágenes por ficha, con galería deslizable, y hasta 400 imágenes optimizadas.',
      'Panel de administración privado con 8 módulos: resumen, productos, solicitudes, registros de operación, clientes, estadísticas, contenido del sitio y usuarios.',
      'Base de datos propia (PostgreSQL) con respaldo semanal durante el primer año.',
      'Formulario que guarda la solicitud en la base de datos y además abre WhatsApp.',
      'Consulta pública de estado por código, para que el cliente siga su pedido o servicio.',
      'Hasta 3 usuarios con acceso, en dos niveles: administrador y operador.',
      'Dos rondas de ajustes, con hasta 15 cambios cada una.',
      'Dos sesiones de capacitación y manual de uso en PDF.',
      'Soporte ampliado con manual; tres hitos de vista previa.',
    ],
    notIncluded: [
      'Cobros en línea (se puede añadir si existe una vía de cobro viable, con costo aparte).',
      'Facturación fiscal o contabilidad: registra la operación, pero no sustituye a un contador.',
      'Producción de contenido: fotografía, redacción comercial o logotipo (se cotiza aparte).',
    ],
  },
];

// ---------- Comparación (documento 03) ----------
export interface ComparisonRow {
  feature: string;
  basico: string;
  premium: string;
}

export const COMPARISON_PUBLIC: ComparisonRow[] = [
  { feature: 'Sitio web a medida', basico: 'Hasta 6 secciones', premium: 'Hasta 10 secciones' },
  { feature: 'Botón de instalación en tu web', basico: 'Incluido', premium: 'Incluido' },
  { feature: 'App para Android', basico: 'Archivo de instalación', premium: 'Archivo de instalación' },
  { feature: 'App para iPhone', basico: 'PWA instalable', premium: 'PWA instalable' },
  { feature: 'Publicación en App Store y Play', basico: 'No: se instala desde tu web', premium: 'No: se instala desde tu web' },
  { feature: 'Fichas de catálogo', basico: 'Hasta 60', premium: 'Hasta 300' },
  { feature: 'Fotos por ficha', basico: '1', premium: 'Hasta 5, con galería' },
  { feature: 'Imágenes optimizadas', basico: 'Hasta 80', premium: 'Hasta 400' },
  { feature: 'Buscador y filtros en el catálogo', basico: 'No', premium: 'Sí' },
  { feature: 'WhatsApp, llamada y redes', basico: 'Sí', premium: 'Sí' },
  { feature: 'Formulario de contacto', basico: 'Abre WhatsApp', premium: 'Se guarda y abre WhatsApp' },
  { feature: 'Consulta pública de estado por código', basico: 'No', premium: 'Sí' },
  { feature: 'Posicionamiento en buscadores', basico: 'Configuración inicial', premium: 'Inicial y por ficha' },
  { feature: 'Costo mensual de alojamiento', basico: '0 USD', premium: '0 USD' },
];

export const COMPARISON_MANAGEMENT: ComparisonRow[] = [
  { feature: 'Panel de administración', basico: 'No incluido', premium: 'Sí, 8 módulos' },
  { feature: 'Base de datos propia', basico: 'No', premium: 'PostgreSQL' },
  { feature: 'Editar precios y productos tú mismo', basico: 'No', premium: 'Sí, desde el teléfono' },
  { feature: 'Bandeja de solicitudes con estados', basico: 'No', premium: 'Sí' },
  { feature: 'Registros de operación (pedidos, órdenes o citas)', basico: 'No', premium: 'Sí' },
  { feature: 'Fichas de clientes con historial', basico: 'No', premium: 'Sí' },
  { feature: 'Estadísticas y exportación a Excel', basico: 'No', premium: 'Sí' },
  { feature: 'Editar textos y horario sin programar', basico: 'No', premium: 'Sí' },
  { feature: 'Usuarios con contraseña', basico: 'No', premium: '3 cuentas, 2 niveles' },
  { feature: 'Respaldo automático', basico: 'No aplica', premium: 'Semanal, primer año' },
];

export const COMPARISON_CONDITIONS: ComparisonRow[] = [
  { feature: 'Rondas de ajustes', basico: '1 ronda, 10 cambios', premium: '2 rondas, 15 cambios cada una' },
  { feature: 'Capacitación', basico: '1 sesión en vivo', premium: '2 sesiones y manual PDF' },
  { feature: 'Soporte incluido', basico: 'De puesta en marcha', premium: 'Ampliado, con manual' },
  { feature: 'Hitos de vista previa', basico: '2', premium: '3' },
];

export const UPGRADE_COST = {
  note: 'Si empiezas con el Básico y luego quieres el Premium, la ampliación se cotiza según el alcance. Incluye la base de datos, los 8 módulos del panel, la migración del contenido ya publicado y la capacitación.',
} as const;

// ---------- Fases (documento 04) ----------
export const PROCESS_STEPS = [
  {
    title: 'Análisis y definición',
    payment: '40 % al confirmar',
    what: 'Mapa de pantallas y acuerdo escrito firmado por ambas partes.',
    details: [
      'Revisión del formulario inicial y preguntas que falten.',
      'Análisis de cómo funciona hoy tu negocio y qué te quita más tiempo.',
      'Mapa de pantallas; en el Plan Premium, diseño de la base de datos.',
      'Acuerdo escrito con alcance, precio confirmado, pagos, soporte y estimación de entrega.',
    ],
    advancesWhen: 'Apruebas el alcance.',
  },
  {
    title: 'Desarrollo',
    payment: 'Sin pago en esta fase',
    what: 'Vistas previas que puedes abrir y probar desde el teléfono (hitos 1 a 3).',
    details: [
      'Hito 1 · Diseño con tu identidad: colores, tipografía, portada y estructura.',
      'Hito 2 · Panel de administración funcionando (solo Plan Premium).',
      'Hito 3 · Sistema completo con tu contenido real y la aplicación instalable desde tu sitio.',
      'En el Premium, primero se construye la base de datos y el panel; después la parte pública.',
    ],
    advancesWhen: 'Das el visto bueno a cada avance.',
  },
  {
    title: 'Revisión y capacitación',
    payment: '40 % al aprobar la revisión',
    what: 'Sistema completo revisado, capacitación y manual.',
    details: [
      'Cada botón, enlace y formulario, comprobado contra el mapa de pantallas acordado.',
      'Pruebas en teléfono, tablet y computadora, con Chrome, Safari y el navegador de Android.',
      'Pruebas con datos móviles y con red lenta.',
      'Medición con Google Lighthouse, con objetivo mínimo de 90 sobre 100 en rendimiento.',
      'Revisión de ortografía, precios, teléfonos y dirección contra tu material.',
      'Ronda de ajustes: Básico, una con hasta 10 cambios; Premium, dos con hasta 15 cada una.',
    ],
    advancesWhen: 'Apruebas el resultado.',
  },
  {
    title: 'Entrega y cierre',
    payment: '20 % en la entrega',
    what: 'Sistema publicado, claves, manual y acta firmada.',
    details: [
      'Publicación en la dirección definitiva, con certificado de seguridad activo.',
      'Instalación de la aplicación en tu teléfono y comprobación del botón de instalación.',
      'Traspaso de todas las claves a tu nombre.',
      'Acta de entrega firmada y comienzo del soporte.',
    ],
    advancesWhen: 'Proyecto cerrado.',
  },
];

// ---------- Condiciones (documento 05) ----------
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

export const FAQ_ITEMS = [
  { q: '¿El sitio es mío?', a: 'Sí. Al pago final recibes todas las claves a tu nombre.' },
  { q: '¿Tengo que pagar algo cada mes?', a: 'No. El alojamiento no tiene costo mensual. Solo el dominio propio, si lo quieres: unos 12 USD al año.' },
  { q: '¿La aplicación estará en Play Store o App Store?', a: 'No. Se instala desde tu propio sitio web: en Android descargando el archivo de instalación y en iPhone como aplicación web instalable (PWA). Publicar en esas tiendas exige cuentas de desarrollador de pago anual que no se pueden contratar con tarjetas cubanas.' },
  { q: '¿Y si después quiero cambiar cosas?', a: 'Durante el soporte, los ajustes son sin costo. Después se cotizan según lo solicitado. El mantenimiento mensual es opcional.' },
  { q: '¿Puedo pasar del Básico al Premium después?', a: 'Sí. La ampliación se cotiza según el alcance e incluye migrar todo el contenido ya publicado.' },
  { q: '¿Cuánto cuesta mi proyecto exacto?', a: 'Depende de lo que necesites. Con tus respuestas al formulario inicial se define el alcance y el precio, y se confirma por escrito antes de empezar.' },
  { q: '¿Cuánto tarda un proyecto?', a: 'Depende del proyecto y, sobre todo, de la rapidez con que llegue tu material y revises cada avance. La estimación se escribe en el acuerdo al terminar la Fase 1; no se publican plazos genéricos.' },
  { q: '¿Qué pasa si cancelo?', a: 'Si cancelas en cualquier fase del proyecto, no hay devolución de los pagos realizados. Se entrega el trabajo hecho hasta ese punto. Consulta la sección de cancelación de las condiciones.' },
  { q: '¿Qué necesito para empezar?', a: 'Escribir por WhatsApp y llenar el formulario inicial del negocio. No hace falta responderlo todo de una vez.' },
];

// ---------- Portafolio ----------
export const PORTFOLIO = [
  {
    id: 'stockdesk',
    title: 'Stock Desk',
    category: 'Sistema de gestión local para tu negocio',
    description: 'Inventario, ventas, caja, compras y reportes en un mismo lugar. Funciona en el equipo de tu negocio, con licencia mensual o vitalicia.',
    url: 'https://stockdesk-lexair.vercel.app/',
    status: 'Proyecto destacado · Planes en preparación',
    note: 'Página oficial del producto. Los planes están en preparación: consulta con ventas antes de contratar.',
    image: '/portfolio/stockdesk-desktop.webp',
    imageAlt: 'Sección de producto en la página oficial de Stock Desk',
    gallery: [
      { src: '/portfolio/stockdesk-desktop.webp', alt: 'Cada movimiento en su sitio: inventario, ventas y reportes en la página de Stock Desk' },
      { src: '/portfolio/gal/stockdesk-b.webp', alt: 'Áreas de gestión de Stock Desk: inventario, ventas y reportes' },
    ],
    links: [{ label: 'Abrir la aplicación', url: 'https://stockdesk-app-lexair.vercel.app/' }],
  },
  {
    id: 'carimarshow',
    title: 'CarimarShow',
    category: 'Aplicación web',
    description: 'Catálogo informativo de películas, series y personas para descubrir títulos, seguir actores y guardar tu lista. Disponible como aplicación web, Android y Windows. No reproduce ni descarga películas.',
    url: 'https://carimarshow.vercel.app/',
    status: 'Proyecto terminado · Versión 2.2.8',
    note: 'Presentado como referencia externa. La relación de autoría con Studio Lexair no está confirmada en este sitio.',
    image: '/portfolio/carimarshow-desktop.webp',
    imageAlt: 'CarimarShow en la vista real de la aplicación',
    gallery: [
      { src: '/portfolio/carimarshow-desktop.webp', alt: 'Vista real de la aplicación CarimarShow con su catálogo' },
      { src: '/portfolio/gal/carimarshow-b.webp', alt: 'CarimarShow: descubre de verdad, hazla tuya y llévala contigo' },
    ],
    links: [
      { label: 'Descargar para Android', url: 'https://carimarshow.vercel.app/api/download-apk' },
      { label: 'Descargar para Windows', url: 'https://github.com/StudioLexair/CarimarShow-Native/releases/latest/download/CarimarShow-Windows-x64-Setup.exe' },
    ],
  },
  {
    id: 'lexiai',
    title: 'LexiAI',
    category: 'Aplicación Android',
    description: 'Asistente de IA para Android que funciona en el teléfono: los modelos se ejecutan localmente, sin cuentas ni nube, y un robot te acompaña por la pantalla.',
    url: 'https://lexiai-web-studio.vercel.app/',
    status: 'Versión 1.1.7',
    note: 'Página oficial del proyecto, con la descarga de la app para Android.',
    image: '/portfolio/lexiai-desktop.webp',
    imageAlt: 'Características de LexiAI en su página oficial',
    gallery: [
      { src: '/portfolio/lexiai-desktop.webp', alt: 'Asistente de IA local de LexiAI en la página oficial' },
      { src: '/portfolio/gal/lexiai-b.webp', alt: 'Herramientas por intención y permisos explicados en LexiAI' },
      { src: '/portfolio/gal/lexiai-c.webp', alt: 'LexiAI: la IA local que vive en tu teléfono Android' },
    ],
    links: [{ label: 'Descargar APK', url: 'https://github.com/StudioLexair/lexiai-releases/releases/latest/download/LexiAI.apk' }],
  },
  {
    id: 'forgeapk',
    title: 'ForgeAPK',
    category: 'Aplicación de escritorio para Windows',
    description: 'Convierte proyectos Flutter, web, React o Vue en un APK o AAB de Android desde Windows, sin usar la línea de comandos. Gratis y de código abierto.',
    url: 'https://forgeapk.vercel.app/',
    status: 'Versión 0.3.5',
    note: 'Página oficial del proyecto, con la descarga para Windows.',
    image: '/portfolio/forgeapk-desktop.webp',
    imageAlt: 'Interfaz de ForgeAPK en su página oficial',
    gallery: [
      { src: '/portfolio/forgeapk-desktop.webp', alt: 'ForgeAPK detecta el tipo de proyecto y las herramientas que faltan' },
      { src: '/portfolio/gal/forgeapk-b.webp', alt: 'Características de ForgeAPK en su página oficial' },
      { src: '/portfolio/gal/forgeapk-c.webp', alt: 'ForgeAPK: tu carpeta convertida en una aplicación de Windows' },
    ],
    links: [
      { label: 'Descargar instalador (.exe)', url: 'https://github.com/StudioLexair/forgeapk-downloads/releases/download/v0.3.5/ForgeAPK-Setup-0.3.5.exe' },
      { label: 'Versión portable (.zip)', url: 'https://github.com/StudioLexair/forgeapk-downloads/releases/download/v0.3.5/ForgeAPK-0.3.5-portable.zip' },
    ],
  },
  {
    id: 'cataloga',
    title: 'Cataloga',
    category: 'Catálogos digitales interactivos',
    description: 'Catálogos digitales interactivos para mostrar tus productos, recibir pedidos por WhatsApp y ver cuántas personas los visitan. Un solo enlace y un código QR.',
    url: 'https://getcataloga.vercel.app/',
    status: 'Nuevo en 2026',
    note: 'Página oficial del proyecto, con catálogo de referencia y planes.',
    image: '/portfolio/cataloga-desktop.webp',
    imageAlt: 'Página oficial de Cataloga, catálogos digitales interactivos',
    gallery: [
      { src: '/portfolio/cataloga-desktop.webp', alt: 'Catálogos digitales que venden por ti: portada de Cataloga' },
      { src: '/portfolio/gal/cataloga-b.webp', alt: 'Catálogo de referencia Casa Lum creado con Cataloga' },
      { src: '/portfolio/gal/cataloga-c.webp', alt: 'Catálogo de referencia Casa Lum: muebles y objetos de autor' },
    ],
    links: [{ label: 'Ver catálogo de referencia', url: 'https://getcataloga.vercel.app/catalogo' }],
  },
  {
    id: 'menis-cake',
    title: "Meñi's Cake",
    category: 'Repostería artesanal',
    description: 'Repostería artesanal en La Habana con catálogo oficial de cakes: sabores, formatos de 1 a 3 pisos y encargos personalizados con domicilio.',
    url: 'https://menis-cake.vercel.app/',
    status: 'Catálogo oficial en línea',
    note: 'Página oficial del proyecto, con la carta de sabores y el armado de cakes a medida.',
    image: '/portfolio/menis-cake-desktop.webp',
    imageAlt: "Cake artesanal de Meñi's Cake sobre pedestal de mármol",
    gallery: [
      { src: '/portfolio/menis-cake-desktop.webp', alt: "Cake artesanal de Meñi's Cake sobre pedestal de mármol" },
      { src: '/portfolio/gal/menis-b.webp', alt: 'Colecciones de Meñi\'s Cake: ofertas, cremas velas, cakes cubanos y con Apollo' },
      { src: '/portfolio/gal/menis-c.webp', alt: 'Sección del catálogo oficial de Meñi\'s Cake' },
      { src: '/portfolio/gal/menis-d.webp', alt: 'Sección del catálogo oficial de Meñi\'s Cake' },
      { src: '/portfolio/gal/menis-e.webp', alt: 'Sección del catálogo oficial de Meñi\'s Cake' },
    ],
    links: [
      { label: 'Explorar catálogo', url: 'https://menis-cake.vercel.app/#coleccion' },
      { label: 'Armar mi cake a medida', url: 'https://menis-cake.vercel.app/#atelier' },
    ],
  },
] as const;
