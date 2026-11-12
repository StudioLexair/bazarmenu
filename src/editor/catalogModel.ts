import { defaultSchedule, normalizeSchedule, isValidZone, type ScheduleDay } from './businessHours';
// Modelo del catálogo (lienzo libre, v2). Lo usan el editor, la vista previa y la página pública.
// Las posiciones y tamaños van en «unidades de diseño» (lienzo de CANVAS_W de ancho) y se escalan al ancho de pantalla.
// Sin IA: todo lo coloca y lo cambia la persona.

export const CANVAS_W = 1200;
export const MIN_W = 40;
export const MIN_H = 24;
export const MAX_PAGES = 12;
export const MAX_OBJECTS = 150;
export const MAX_NAV_LINKS = 8;
export const MAX_DOC_CHARS = 950_000; // la función acepta hasta 1 000 000 caracteres (con imágenes)
export const DOC_VERSION = 2 as const;
export const DRAFT_KEY = 'lx_catalogo_v2';
export const TTL_MS = 24 * 60 * 60 * 1000;
export const HISTORY_LIMIT = 100;

export type Align = 'left' | 'center' | 'right';
export type Fit = 'cover' | 'contain';
export type FontKey = 'sans' | 'serif' | 'mono' | 'bold' | 'hand';
export const FONTS: Record<FontKey, { label: string; css: string }> = {
  sans: { label: 'Moderna', css: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  serif: { label: 'Clásica', css: 'Georgia, "Times New Roman", serif' },
  mono: { label: 'Código', css: 'ui-monospace, Consolas, monospace' },
  bold: { label: 'Gruesa', css: '"Arial Black", Impact, sans-serif' },
  hand: { label: 'Manuscrita', css: '"Segoe Script", "Brush Script MT", cursive' },
};

export type Link = { type: 'none' } | { type: 'page'; pageId: string } | { type: 'url'; url: string };

export type DeviceRect = { x: number; y: number; w: number; h: number };
export type ResponsiveSettings = { hidden?: boolean; order?: 'first' | 'last'; width?: 50 | 75 | 100; rect?: DeviceRect };
export type ResponsiveDevice = 'mobile' | 'tablet';
type Base = { id: string; x: number; y: number; w: number; h: number; hidden?: boolean; locked?: boolean; responsive?: Partial<Record<ResponsiveDevice, ResponsiveSettings>> };

/** Iconos SVG de trazo (viewBox 24). Clave → trazo(s) en `d`. */
export const ICON_PATHS = {
  estrella: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  corazon: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  carrito: 'M3 4h2l2.2 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 8H7M9.5 19h.01M17 19h.01',
  casa: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  telefono: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z',
  correo: 'M3 6h18v12H3zM3 7l9 6 9-6',
  ubicacion: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  usuario: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  reloj: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  check: 'M4 12l5 5L20 6',
  regalo: 'M3 9h18v4H3zM5 13h14v8H5zM12 9v12M12 9a3 3 0 1 1 0-6 3 3 0 0 1 0 6z',
  bolsa: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2',
  flecha: 'M5 12h14M13 6l6 6-6 6',
  mensaje: 'M4 5h16v11H8l-4 4z',
  sol: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  rayo: 'M13 2L4 14h7l-1 8 9-12h-7z',
  escudo: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  moneda: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 9.5a3 3 0 0 1 6 0c0 2.5-6 2.5-6 5a3 3 0 0 0 6 0',
  tienda: 'M4 9l1.5-5h13L20 9v1a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0zM5 11v9h14v-9',
  etiqueta: 'M3 12V4h8l10 10-8 8zM7 8h.01',
  instagram: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM17 6.5v.01',
  whatsapp: 'M4 20l1.3-4A8 8 0 1 1 8 18.7zM9 10c0 2 2 4 4 4l1-1.2-1.6-.8-.6.6a3 3 0 0 1-1.6-1.6l.6-.6-.8-1.6z',
  camara: 'M4 7h3l2-2h6l2 2h3v12H4zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
} as const;
export type IconKey = keyof typeof ICON_PATHS;
export const ICON_KEYS = Object.keys(ICON_PATHS) as IconKey[];

export type Corner = 'br' | 'bl' | 'tr' | 'tl';
export type FormaShape = 'rect' | 'circulo' | 'triangulo' | 'rombo' | 'estrella';
export type BtnAnim = 'ninguna' | 'pulso' | 'brillo' | 'rebote' | 'temblor';
export type BtnAction = 'enlace' | 'carrito' | 'inicio' | 'whatsapp' | 'llamar';
export type BtnShadow = 'ninguna' | 'suave' | 'fuerte';
export type BtnHover = 'ninguno' | 'elevar' | 'escalar' | 'atenuar';
export type IconSide = 'izquierda' | 'derecha';
export type Transition = 'ninguna' | 'fundido' | 'deslizar';
export const TRANSITION_LABELS: Record<Transition, string> = { ninguna: 'Sin transición', fundido: 'Fundido', deslizar: 'Deslizar' };
export const SHADOW_LABELS: Record<BtnShadow, string> = { ninguna: 'Sin sombra', suave: 'Suave', fuerte: 'Fuerte' };
export const HOVER_LABELS: Record<BtnHover, string> = { ninguno: 'Sin efecto', elevar: 'Elevar', escalar: 'Agrandar', atenuar: 'Atenuar' };
export type MenuStyle = 'lineas' | 'puntos' | 'cuadros';
export type MenuSide = 'izquierda' | 'derecha' | 'arriba' | 'pantalla';
export type MenuAnim = 'deslizar' | 'desvanecer' | 'zoom';

export const SHAPE_LABELS: Record<FormaShape, string> = { rect: 'Rectángulo', circulo: 'Círculo', triangulo: 'Triángulo', rombo: 'Rombo', estrella: 'Estrella' };
export const BTN_ANIM_LABELS: Record<BtnAnim, string> = { ninguna: 'Sin animación', pulso: 'Pulso', brillo: 'Brillo', rebote: 'Rebote', temblor: 'Temblor' };
export const BTN_ACTION_LABELS: Record<BtnAction, string> = { enlace: 'Ir a escena o enlace', carrito: 'Abrir carrito', inicio: 'Volver al inicio', whatsapp: 'Pedir por WhatsApp', llamar: 'Llamar (teléfono)' };
export const MENU_STYLE_LABELS: Record<MenuStyle, string> = { lineas: 'Tres líneas', puntos: 'Tres puntos', cuadros: 'Cuadrícula' };
export const MENU_SIDE_LABELS: Record<MenuSide, string> = { izquierda: 'Desde la izquierda', derecha: 'Desde la derecha', arriba: 'Desde arriba', pantalla: 'Pantalla completa' };
export const MENU_ANIM_LABELS: Record<MenuAnim, string> = { deslizar: 'Deslizar', desvanecer: 'Desvanecer', zoom: 'Zoom' };

export type FondoObj = Base & { type: 'fondo'; color: string; image: string; fit: Fit; overlay: number };
export type TextoObj = Base & { type: 'texto'; text: string; font: FontKey; size: number; bold: boolean; italic: boolean; color: string; align: Align };
export type ImagenObj = Base & { type: 'imagen'; src: string; fit: Fit; radius: number; link: Link };
export type BotonObj = Base & {
  type: 'boton';
  label: string;
  bg: string;
  color: string;
  radius: number;
  size: number;
  link: Link;
  anim: BtnAnim;
  accion: BtnAction;
  borderColor: string;
  borderWidth: number;
  shadow: BtnShadow;
  icon: IconKey | '';
  iconSide: IconSide;
  hover: BtnHover;
};
/** Estilo de botón guardado para reutilizarlo (sin texto, enlace ni posición). */
export type ButtonStyle = { name: string } & Pick<BotonObj, 'bg' | 'color' | 'radius' | 'size' | 'borderColor' | 'borderWidth' | 'shadow' | 'icon' | 'iconSide' | 'hover' | 'anim'>;
/** Ficha de producto: se abre al tocar un producto y muestra el que se eligió. */
export type DetalleObj = Base & { type: 'detalle'; bg: string; color: string; accent: string; buttonLabel: string; backLabel: string };

/** Bloques: 20 plantillas de contenido que comparten un solo tipo de objeto (`bloque`). */
export const BLOQUE_KINDS = [
  'titulo', 'cita', 'beneficios', 'pasos', 'faq', 'testimonio', 'estadisticas', 'contador', 'cupon', 'insignia',
  'separador', 'banner', 'tarjeta', 'redes', 'mapa', 'video', 'precios', 'llamada', 'marquesina', 'caracteristica',
] as const;
export type BloqueKind = (typeof BLOQUE_KINDS)[number];
export type BloqueObj = Base & { type: 'bloque'; kind: BloqueKind; titulo: string; texto: string; bg: string; color: string; accent: string; link: Link };
type BloqueInfo = { label: string; hint: string; ayuda: string; icon: IconKey; w: number; h: number; titulo: string; texto: string; bg: string; color: string; accent: string; enlace: boolean };
/** Datos por defecto y textos de ayuda de cada bloque. `ayuda` vacío = el bloque no usa el campo de texto. */
export const BLOQUE_INFO: Record<BloqueKind, BloqueInfo> = {
  titulo: { label: 'Título', hint: 'Título grande con subtítulo', ayuda: 'Subtítulo (opcional)', icon: 'etiqueta', w: 900, h: 170, titulo: 'Tu título aquí', texto: 'Un subtítulo corto', bg: '#ffffff', color: '#111827', accent: '#2563eb', enlace: false },
  cita: { label: 'Cita', hint: 'Opinión o frase destacada', ayuda: 'Texto de la cita', icon: 'corazon', w: 760, h: 240, titulo: 'María L.', texto: 'Llegó rápido y la calidad es excelente.', bg: '#f8fafc', color: '#111827', accent: '#2563eb', enlace: false },
  beneficios: { label: 'Lista de beneficios', hint: 'Viñetas con check', ayuda: 'Un beneficio por línea', icon: 'check', w: 640, h: 300, titulo: 'Por qué elegirnos', texto: 'Envío a domicilio\nDevolución en 7 días\nPago seguro', bg: '#ffffff', color: '#111827', accent: '#16a34a', enlace: false },
  pasos: { label: 'Pasos', hint: 'Pasos numerados', ayuda: 'Un paso por línea', icon: 'flecha', w: 900, h: 280, titulo: 'Cómo comprar', texto: 'Elige tu producto\nAñádelo al carrito\nEnvíanos tu pedido', bg: '#ffffff', color: '#111827', accent: '#2563eb', enlace: false },
  faq: { label: 'Pregunta frecuente', hint: 'Pregunta y respuesta', ayuda: 'Respuesta', icon: 'mensaje', w: 760, h: 200, titulo: '¿Hacen envíos?', texto: 'Sí, a toda la ciudad en 24 h.', bg: '#ffffff', color: '#111827', accent: '#2563eb', enlace: false },
  testimonio: { label: 'Testimonio', hint: 'Estrellas y comentario', ayuda: 'Comentario', icon: 'estrella', w: 640, h: 280, titulo: 'Carlos R.', texto: 'Muy buena atención y entrega rápida.', bg: '#fff7ed', color: '#111827', accent: '#f59e0b', enlace: false },
  estadisticas: { label: 'Estadística', hint: 'Cifra grande con etiqueta', ayuda: 'Etiqueta de la cifra', icon: 'rayo', w: 520, h: 220, titulo: '+500', texto: 'clientes satisfechos', bg: '#eff6ff', color: '#111827', accent: '#2563eb', enlace: false },
  contador: { label: 'Cuenta atrás', hint: 'Tiempo que falta para una fecha', ayuda: 'Fecha límite (AAAA-MM-DD)', icon: 'reloj', w: 760, h: 200, titulo: 'La oferta termina en', texto: '2026-12-31', bg: '#111827', color: '#ffffff', accent: '#f59e0b', enlace: false },
  cupon: { label: 'Cupón', hint: 'Código para copiar', ayuda: 'Descuento', icon: 'etiqueta', w: 480, h: 170, titulo: 'VERANO20', texto: '20% de descuento', bg: '#fefce8', color: '#713f12', accent: '#ca8a04', enlace: false },
  insignia: { label: 'Insignia', hint: 'Etiqueta en forma de píldora', ayuda: '', icon: 'escudo', w: 300, h: 64, titulo: 'Envío gratis', texto: '', bg: '#16a34a', color: '#ffffff', accent: '#16a34a', enlace: true },
  separador: { label: 'Separador', hint: 'Línea divisoria', ayuda: '', icon: 'sol', w: 900, h: 40, titulo: '', texto: '', bg: '#ffffff', color: '#111827', accent: '#cbd5e1', enlace: false },
  banner: { label: 'Banner', hint: 'Franja con texto (enlace opcional)', ayuda: 'Texto del banner', icon: 'regalo', w: 1000, h: 130, titulo: 'Oferta de temporada', texto: 'Hasta 30% de descuento en toda la tienda', bg: '#2563eb', color: '#ffffff', accent: '#facc15', enlace: true },
  tarjeta: { label: 'Tarjeta', hint: 'Título y texto (enlace opcional)', ayuda: 'Texto', icon: 'bolsa', w: 420, h: 220, titulo: 'Envíos', texto: 'Llegamos a toda la ciudad.', bg: '#ffffff', color: '#111827', accent: '#2563eb', enlace: true },
  redes: { label: 'Redes sociales', hint: 'Enlaces a tus redes', ayuda: 'Una red por línea: Nombre | enlace', icon: 'instagram', w: 760, h: 200, titulo: 'Síguenos', texto: 'Instagram | https://instagram.com/\nWhatsApp | https://wa.me/5355555555\nTikTok | https://tiktok.com/', bg: '#ffffff', color: '#111827', accent: '#2563eb', enlace: false },
  mapa: { label: 'Ubicación', hint: 'Dirección con enlace al mapa', ayuda: '', icon: 'ubicacion', w: 760, h: 240, titulo: 'Calle 23 #100, La Habana', texto: '', bg: '#f0fdfa', color: '#111827', accent: '#0d9488', enlace: false },
  video: { label: 'Vídeo', hint: 'Miniatura que abre un vídeo', ayuda: 'Enlace del vídeo (https://)', icon: 'camara', w: 640, h: 360, titulo: 'Mira cómo funciona', texto: 'https://www.youtube.com/', bg: '#0f172a', color: '#ffffff', accent: '#ef4444', enlace: false },
  precios: { label: 'Tabla de precios', hint: 'Productos y precios', ayuda: 'Una fila por línea: Producto | precio', icon: 'moneda', w: 640, h: 320, titulo: 'Precios', texto: 'Camiseta | 1.200 CUP\nGorra | 600 CUP\nBolso | 950 CUP', bg: '#ffffff', color: '#111827', accent: '#2563eb', enlace: false },
  llamada: { label: 'Llamar', hint: 'Botón para llamar al negocio', ayuda: 'Teléfono', icon: 'telefono', w: 700, h: 170, titulo: 'Llámanos ahora', texto: '+53 5555 5555', bg: '#ecfdf5', color: '#064e3b', accent: '#059669', enlace: false },
  marquesina: { label: 'Franja de texto', hint: 'Texto destacado en una línea', ayuda: '', icon: 'tienda', w: 1200, h: 70, titulo: 'Envío gratis • Pago seguro • Atención 24/7', texto: '', bg: '#2563eb', color: '#ffffff', accent: '#ffffff', enlace: false },
  caracteristica: { label: 'Característica', hint: 'Icono con título y descripción', ayuda: 'Descripción', icon: 'usuario', w: 360, h: 220, titulo: 'Calidad', texto: 'Materiales seleccionados.', bg: '#ffffff', color: '#111827', accent: '#7c3aed', enlace: false },
};
export type NavItem = { id: string; label: string; link: Link };
export type NavObj = Base & { type: 'navbar'; brand: string; bg: string; color: string; links: NavItem[] };
export type FormaObj = Base & { type: 'forma'; fill: string; radius: number; shape: FormaShape };
export type ProductoObj = Base & { type: 'producto'; name: string; category?: string; price: number; currency: string; note: string; image: string; gallery?: string[]; previousPrice?: number; badge?: 'nuevo' | 'oferta'; sizes?: string[]; colors?: string[]; bg: string; color: string; accent: string };
export const MAX_PRODUCT_GALLERY_IMAGES = 4; // además de la imagen principal
export const MAX_PRODUCT_OPTIONS = 12;
export type ContactoObj = Base & { type: 'contacto'; title: string; address: string; phone: string; email: string; bg: string; color: string; accent: string };
export type HorarioObj = Base & { type: 'horario'; title: string; timeZone: string; days: ScheduleDay[]; bg: string; color: string; accent: string };
export type FaqItem = { question: string; answer: string };
export type FaqListObj = Base & { type: 'faq_lista'; title: string; items: FaqItem[]; bg: string; color: string; accent: string };
export const MAX_FAQ_ITEMS = 10;
export type CuadriculaObj = Base & { type: 'cuadricula'; columns: 2 | 3 | 4 };
export type CarritoObj = Base & { type: 'carrito'; bg: string; color: string; pos: Corner };
export type IconoObj = Base & { type: 'icono'; icon: IconKey; color: string };
export type EmojiObj = Base & { type: 'emoji'; glyph: string };
export type MenuObj = Base & {
  type: 'hamburguesa';
  style: MenuStyle;
  color: string;
  bg: string;
  radius: number;
  side: MenuSide;
  anim: MenuAnim;
  ms: number;
  panelBg: string;
  panelColor: string;
  links: NavItem[];
};
export type CatalogObj = FondoObj | TextoObj | ImagenObj | BotonObj | NavObj | FormaObj | ProductoObj | CuadriculaObj | FaqListObj | HorarioObj | ContactoObj | CarritoObj | IconoObj | EmojiObj | MenuObj | DetalleObj | BloqueObj;
export type ObjType = CatalogObj['type'];
export const OBJ_TYPES: ObjType[] = ['fondo', 'texto', 'imagen', 'boton', 'navbar', 'forma', 'producto', 'cuadricula', 'faq_lista', 'horario', 'contacto', 'carrito', 'icono', 'emoji', 'hamburguesa', 'detalle', 'bloque'];

export type FlowGroup = { id: string; name: string; objectIds: string[]; direction: 'row' | 'column'; gap: number };
export type Page = { id: string; name: string; slug: string; bg: string; height: number; objects: CatalogObj[]; transition: Transition; flowGroups?: FlowGroup[]; deviceLayout?: Partial<Record<ResponsiveDevice, 'free'>>; productFilters?: boolean };
export type CatalogDoc = { v: typeof DOC_VERSION; name: string; whatsapp: string; homeId: string; pages: Page[]; estilos?: ButtonStyle[] };
export const MAX_STYLES = 12;

export const OBJECT_LABELS: Record<ObjType, string> = {
  bloque: 'Bloque',
  fondo: 'Fondo',
  texto: 'Texto',
  imagen: 'Imagen',
  boton: 'Botón',
  navbar: 'Barra de menú',
  forma: 'Forma',
  producto: 'Producto',
  cuadricula: 'Cuadrícula de productos',
  faq_lista: 'Preguntas desplegables',
  horario: 'Horario de atención',
  contacto: 'Ficha de contacto',
  carrito: 'Carrito',
  icono: 'Icono',
  emoji: 'Emoji',
  hamburguesa: 'Menú hamburguesa',
  detalle: 'Ficha de producto',
};

export const PALETTE = ['#2563eb', '#0ea5b7', '#16a34a', '#f59e0b', '#ef4444', '#8b5cf6', '#db2777', '#111827', '#ffffff'];

// ---------- Identificadores y nombres ----------

export function newId(prefix = 'o'): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** Nombre de enlace: minúsculas, sin tildes, espacios a guion. Permite _ y -. */
export function cleanSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/_{2,}/g, '_')
    .replace(/^[-_]+/, '')
    .replace(/-+$/, '')
    .slice(0, 40);
}

/** Motivo por el que un nombre no sirve (null si sirve). Solo mira el formato; la disponibilidad la comprueba el servidor. */
export function slugProblem(slug: string): string | null {
  if (slug.length < 3) return 'Usa al menos 3 letras o números.';
  if (!/^[a-z0-9]/.test(slug)) return 'Empieza con una letra o un número.';
  if (/^s\d{2}-/.test(slug)) return 'Ese nombre no está disponible. Prueba otro.';
  if (RESERVED_SLUGS.has(slug)) return 'Ese nombre está reservado. Prueba otro.';
  return null;
}

export const RESERVED_SLUGS = new Set([
  'admin', 'api', 'editor', 'catalogo', 'colaboradores', 'embajadores', 'login', 'registro', 'planes',
  'servicios', 'proceso', 'contacto', 'preguntas', 'condiciones', 'resumen', 'portafolio', 'inicio',
  'studiolexair', 'lexair', 'soporte', 'ayuda', 'admin-panel', 'www', 'mail', 'static', 'assets',
]);

/** Sugerencias si el nombre ya está en uso: añadir _ o un número. */
export function suggestSlugs(slug: string): string[] {
  const base = slug.slice(0, 34);
  return [`${base}_2`, `${base}_3`, `${base}_shop`];
}

/** Nombre de página para enlaces internos (sin tildes ni espacios). */
export function pageSlugFor(name: string, taken: string[]): string {
  const base = cleanSlug(name).replace(/_/g, '-') || 'pagina';
  let s = base;
  let n = 2;
  while (taken.includes(s)) s = `${base}-${n++}`;
  return s;
}

// ---------- Objetos nuevos ----------

export function makeObject(type: ObjType, opts: { x?: number; y?: number; bizName?: string; kind?: BloqueKind } = {}): CatalogObj {
  const id = newId();
  const x = opts.x ?? 0;
  const y = opts.y ?? 0;
  switch (type) {
    case 'fondo':
      return { id, type, x: 0, y: 0, w: CANVAS_W, h: 720, color: '#ffffff', image: '', fit: 'cover', overlay: 0 };
    case 'texto':
      return { id, type, x, y, w: 520, h: 120, text: 'Escribe aquí', font: 'sans', size: 56, bold: true, italic: false, color: '#111827', align: 'left' };
    case 'imagen':
      return { id, type, x, y, w: 420, h: 300, src: '', fit: 'cover', radius: 16, link: { type: 'none' } };
    case 'boton':
      return {
        id,
        type,
        x,
        y,
        w: 300,
        h: 80,
        label: 'Botón',
        bg: '#2563eb',
        color: '#ffffff',
        radius: 999,
        size: 30,
        link: { type: 'none' },
        anim: 'ninguna',
        accion: 'enlace',
        borderColor: '#1d4ed8',
        borderWidth: 0,
        shadow: 'ninguna',
        icon: '',
        iconSide: 'izquierda',
        hover: 'ninguno',
      };
    case 'navbar':
      return { id, type, x: 0, y: 0, w: CANVAS_W, h: 96, brand: opts.bizName || 'Mi negocio', bg: '#ffffff', color: '#111827', links: [] };
    case 'forma':
      return { id, type, x, y, w: 320, h: 200, fill: '#dbeafe', radius: 24, shape: 'rect' };
    case 'producto':
      return { id, type, x, y, w: 320, h: 440, name: 'Producto', price: 0, currency: 'CUP', note: '', image: '', bg: '#ffffff', color: '#111827', accent: '#2563eb' };
    case 'contacto':
      return { id, type, x, y, w: 760, h: 440, title: 'Contacto', address: '', phone: '', email: '', bg: '#ffffff', color: '#111827', accent: '#2563eb' };
    case 'horario':
      return { id, type, x, y, w: 760, h: 540, title: 'Horario de atención', timeZone: 'UTC', days: defaultSchedule(), bg: '#ffffff', color: '#111827', accent: '#2563eb' };
    case 'faq_lista':
      return { id, type, x, y, w: 900, h: 400, title: 'Preguntas frecuentes', items: [{ question: '¿Hacen envíos?', answer: 'Sí, contacta con nosotros para conocer las opciones.' }, { question: '¿Cómo puedo comprar?', answer: 'Elige tus productos y envíanos tu pedido.' }], bg: '#ffffff', color: '#111827', accent: '#2563eb' };
    case 'cuadricula':
      return { id, type, x, y, w: 1080, h: 800, columns: 3 };
    case 'carrito':
      return { id, type, x, y, w: 104, h: 104, bg: '#2563eb', color: '#ffffff', pos: 'br' };
    case 'icono':
      return { id, type, x, y, w: 120, h: 120, icon: 'estrella', color: '#2563eb' };
    case 'emoji':
      return { id, type, x, y, w: 140, h: 140, glyph: '🛍️' };
    case 'detalle':
      return { id, type, x: 0, y: 0, w: CANVAS_W, h: 900, bg: '#ffffff', color: '#111827', accent: '#2563eb', buttonLabel: 'Añadir al pedido', backLabel: '← Volver' };
    case 'bloque': {
      const kind: BloqueKind = opts.kind && (BLOQUE_KINDS as readonly string[]).includes(opts.kind) ? opts.kind : 'titulo';
      const info = BLOQUE_INFO[kind];
      return { id, type, kind, x, y, w: info.w, h: info.h, titulo: info.titulo, texto: info.texto, bg: info.bg, color: info.color, accent: info.accent, link: { type: 'none' } };
    }
    case 'hamburguesa':
      return {
        id,
        type,
        x,
        y,
        w: 96,
        h: 96,
        style: 'lineas',
        color: '#111827',
        bg: '#ffffff',
        radius: 16,
        side: 'izquierda',
        anim: 'deslizar',
        ms: 320,
        panelBg: '#ffffff',
        panelColor: '#111827',
        links: [],
      };
  }
}

/** Clave común para buscar sin diferenciar mayúsculas o tildes. */
export function productSearchKey(value: unknown): string {
  return typeof value === 'string' ? value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/\s+/g, ' ').trim() : '';
}

/** Categoría de texto, acotada y sin caracteres de control. */
export function normalizeProductCategory(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) : '';
}

/** Opciones legibles y acotadas, sin duplicados ni caracteres de control. */
export function normalizeProductOptions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of raw.slice(0, 100)) {
    if (typeof value !== 'string') continue;
    const text = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 30).trim();
    const key = text.toLocaleLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key); result.push(text);
    if (result.length >= MAX_PRODUCT_OPTIONS) break;
  }
  return result;
}

/** Completa los campos que falten en un objeto guardado (versiones anteriores del editor). */
export function normalizeObject(raw: Partial<CatalogObj> & { type: ObjType; x: number; y: number }): CatalogObj {
  const base = makeObject(raw.type, { x: raw.x, y: raw.y });
  const out = { ...base, ...raw, id: typeof raw.id === 'string' ? raw.id : base.id } as CatalogObj;
  if (out.responsive) {
    const next: Partial<Record<ResponsiveDevice, ResponsiveSettings>> = {};
    for (const device of ['mobile', 'tablet'] as const) {
      const value = out.responsive[device];
      if (!value || typeof value !== 'object') continue;
      const settings: ResponsiveSettings = {};
      if (value.hidden === true) settings.hidden = true;
      if (value.order === 'first' || value.order === 'last') settings.order = value.order;
      if (value.width === 50 || value.width === 75 || value.width === 100) settings.width = value.width;
      const rect = normalizeDeviceRect(value.rect, device);
      if (rect) settings.rect = rect;
      next[device] = settings;
    }
    out.responsive = next;
  }
  if (out.type === 'boton') {
    // La animación «elevar» pasó a ser un efecto al pasar el cursor.
    const legacy = (raw as { anim?: string }).anim === 'elevar';
    if (legacy) out.hover = 'elevar';
    if (!BTN_ANIM_VALUES.includes(out.anim)) out.anim = 'ninguna';
  }
  if (out.type === 'bloque' && !(BLOQUE_KINDS as readonly string[]).includes(out.kind)) out.kind = 'titulo';
  if (out.type === 'cuadricula' && ![2, 3, 4].includes(out.columns)) out.columns = 3;
  if (out.type === 'contacto') {
    const clean = (v: unknown, max: number) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, max) : '';
    out.title = clean(out.title, 100); out.address = clean(out.address, 200); out.phone = clean(out.phone, 40); out.email = clean(out.email, 254);
  }
  if (out.type === 'horario') {
    out.title = typeof out.title === 'string' ? out.title.slice(0, 100) : 'Horario de atención';
    out.timeZone = isValidZone(out.timeZone) ? out.timeZone : '';
    out.days = normalizeSchedule(out.days);
  }
  if (out.type === 'faq_lista') {
    out.title = typeof out.title === 'string' ? out.title.slice(0, 100) : 'Preguntas frecuentes';
    out.items = Array.isArray(out.items) ? out.items.filter((item): item is FaqItem => !!item && typeof item.question === 'string' && typeof item.answer === 'string').slice(0, MAX_FAQ_ITEMS).map((item) => ({ question: item.question.slice(0, 160), answer: item.answer.slice(0, 800) })) : [];
  }
  if (out.type === 'producto') {
    out.category = normalizeProductCategory(out.category);
    out.sizes = normalizeProductOptions(out.sizes);
    out.colors = normalizeProductOptions(out.colors);
    out.gallery = Array.isArray(out.gallery) ? out.gallery.filter((s): s is string => typeof s === 'string' && !!safeImage(s)).slice(0, MAX_PRODUCT_GALLERY_IMAGES) : [];
    if (typeof out.previousPrice !== 'number' || !Number.isFinite(out.previousPrice) || out.previousPrice <= 0 || out.previousPrice > 99_999_999) delete out.previousPrice;
    else out.previousPrice = Math.round(out.previousPrice);
    if (out.badge !== 'nuevo' && out.badge !== 'oferta') delete out.badge;
  }
  // Un producto con texto blanco sobre fondo blanco (ejemplos antiguos) pasa a texto oscuro.
  if (out.type === 'producto' && out.color.toLowerCase() === '#ffffff' && out.bg.toLowerCase() === '#ffffff') out.color = '#111827';
  return out;
}
const BTN_ANIM_VALUES: BtnAnim[] = ['ninguna', 'pulso', 'brillo', 'rebote', 'temblor'];

/** Ubicación por defecto de un objeto nuevo: centro horizontal, debajo de lo que ya hay. */
export function defaultSpot(page: Page, type: ObjType): { x: number; y: number } {
  const probe = makeObject(type);
  const bottom = page.objects.reduce((m, o) => (o.type === 'fondo' ? m : Math.max(m, o.y + o.h)), 0);
  return { x: Math.round((CANVAS_W - probe.w) / 2), y: bottom ? bottom + 40 : 120 };
}

// ---------- Páginas y documentos ----------

export function makePage(name: string, taken: string[]): Page {
  return { id: newId('p'), name, slug: pageSlugFor(name, taken), bg: '#ffffff', height: 900, objects: [], transition: 'fundido' };
}

/** Documento en blanco: una sola página vacía (lienzo blanco). */
export function blankDoc(name = 'Mi negocio'): CatalogDoc {
  const home = makePage('Inicio', []);
  return { v: DOC_VERSION, name, whatsapp: '', homeId: home.id, pages: [home] };
}

/** Catálogo de demostración: inicio con menú, portada, productos, botón a otra página y carrito. */
export function demoDoc(name = 'Pequemodas'): CatalogDoc {
  const home = makePage('Inicio', []);
  const shop = makePage('Catálogo', [home.slug]);
  const products: ProductoObj[] = [
    { ...(makeObject('producto') as ProductoObj), name: 'Camiseta básica', price: 1200, note: 'Algodón, varias tallas', x: 120, y: 700, accent: '#2563eb' },
    { ...(makeObject('producto') as ProductoObj), name: 'Gorra', price: 600, note: 'Ajustable', x: 470, y: 700, accent: '#0ea5b7' },
    { ...(makeObject('producto') as ProductoObj), name: 'Bolso de tela', price: 950, note: 'Reforzado', x: 820, y: 700, accent: '#f59e0b' },
  ];
  const nav = makeObject('navbar', { bizName: name }) as NavObj;
  nav.links = [
    { id: newId('l'), label: 'Inicio', link: { type: 'page', pageId: home.id } },
    { id: newId('l'), label: 'Catálogo', link: { type: 'page', pageId: shop.id } },
  ];
  const hero = makeObject('texto', { x: 120, y: 200 }) as TextoObj;
  Object.assign(hero, { text: `${name}, en línea`, size: 72, w: 900, h: 110 });
  const sub = makeObject('texto', { x: 120, y: 330 }) as TextoObj;
  Object.assign(sub, { text: 'Catálogo, pedidos y atención por WhatsApp desde un mismo lugar.', size: 30, bold: false, color: '#475569', w: 900, h: 60 });
  const btn = makeObject('boton', { x: 120, y: 430 }) as BotonObj;
  Object.assign(btn, { label: 'Ver catálogo', link: { type: 'page', pageId: shop.id } });
  const band = makeObject('forma', { x: 0, y: 0 }) as FormaObj;
  Object.assign(band, { x: 0, y: 0, w: CANVAS_W, h: 640, fill: '#eef4ff', radius: 0 });
  const bg = makeObject('fondo') as FondoObj;
  const cart = makeObject('carrito', { x: 1040, y: 130 }) as CarritoObj;
  home.objects = [bg, band, nav, hero, sub, btn, ...products, cart];

  // Pestaña «Catálogo»: mismo menú, tarjetas y carrito; botón para volver al inicio.
  const nav2 = { ...nav, id: newId('o'), links: nav.links.map((l) => ({ ...l, id: newId('l') })) } as NavObj;
  nav2.links[0] = { ...nav2.links[0], link: { type: 'page', pageId: home.id } };
  nav2.links[1] = { ...nav2.links[1], link: { type: 'page', pageId: shop.id } };
  const title = makeObject('texto', { x: 120, y: 160 }) as TextoObj;
  Object.assign(title, { text: 'Catálogo', size: 60, w: 900, h: 90 });
  const back = makeObject('boton', { x: 120, y: 280 }) as BotonObj;
  Object.assign(back, { label: 'Volver al inicio', bg: '#111827', link: { type: 'page', pageId: home.id } });
  const shopProducts = products.map((p, i) => ({ ...p, id: newId('o'), x: 120 + (i % 3) * 350, y: 400 + Math.floor(i / 3) * 480 }));
  const cart2 = makeObject('carrito', { x: 1040, y: 130 }) as CarritoObj;
  shop.objects = [makeObject('fondo'), nav2, title, back, ...shopProducts, cart2];
  shop.height = 1300;
  return { v: DOC_VERSION, name, whatsapp: '', homeId: home.id, pages: [home, shop] };
}

export function findPage(doc: CatalogDoc, pageId: string): Page | undefined {
  return doc.pages.find((p) => p.id === pageId);
}

export function homePage(doc: CatalogDoc): Page {
  return findPage(doc, doc.homeId) ?? doc.pages[0];
}

/** Altura real de la página: la configurada o la del objeto más bajo (lo que quede debajo sigue visible). */
export function pageHeight(page: Page): number {
  const bottom = page.objects.reduce((m, o) => Math.max(m, o.y + o.h), 0);
  return Math.max(page.height, bottom + 80);
}

// ---------- Cambios inmutables ----------

export function updatePage(doc: CatalogDoc, pageId: string, fn: (p: Page) => Page): CatalogDoc {
  return { ...doc, pages: doc.pages.map((p) => (p.id === pageId ? fn(p) : p)) };
}

export function updateObject(doc: CatalogDoc, pageId: string, objId: string, patch: Partial<CatalogObj>): CatalogDoc {
  return updatePage(doc, pageId, (p) => ({
    ...p,
    objects: p.objects.map((o) => (o.id === objId ? ({ ...o, ...patch } as CatalogObj) : o)),
  }));
}

/** Activa/desactiva el modo libre sin borrar geometrías anteriores. */
export function setDeviceLayout(doc: CatalogDoc, pageId: string, device: ResponsiveDevice, free: boolean): CatalogDoc {
  return updatePage(doc, pageId, (page) => {
    const layout = { ...page.deviceLayout };
    if (free) layout[device] = 'free'; else delete layout[device];
    const objects = free ? page.objects.map((o) => {
      if (o.type === 'fondo' || o.type === 'carrito' || o.responsive?.[device]?.rect) return o;
      return { ...o, responsive: { ...o.responsive, [device]: { ...o.responsive?.[device], rect: defaultDeviceRect(o, device) } } } as CatalogObj;
    }) : page.objects;
    return { ...page, deviceLayout: layout, objects };
  });
}

export function addObject(doc: CatalogDoc, pageId: string, obj: CatalogObj): CatalogDoc {
  return updatePage(doc, pageId, (p) => {
    if (p.objects.length >= MAX_OBJECTS || (obj.type === 'cuadricula' && p.objects.some((o) => o.type === 'cuadricula'))) return p;
    // El fondo va al fondo (debajo de todo); el resto, encima.
    let placed = obj;
    if (obj.type !== 'fondo' && obj.type !== 'carrito') {
      for (const device of ['mobile', 'tablet'] as const) {
        if (p.deviceLayout?.[device] === 'free' && !placed.responsive?.[device]?.rect) {
          placed = { ...placed, responsive: { ...placed.responsive, [device]: { ...placed.responsive?.[device], rect: defaultDeviceRect(placed, device) } } } as CatalogObj;
        }
      }
    }
    const objects = placed.type === 'fondo' ? [placed, ...p.objects] : [...p.objects, placed];
    return { ...p, objects };
  });
}

export function removeObject(doc: CatalogDoc, pageId: string, objId: string): CatalogDoc {
  return updatePage(doc, pageId, (p) => {
    const objects = p.objects.filter((o) => o.id !== objId);
    return { ...p, objects, flowGroups: normalizeFlowGroups(p.flowGroups, objects) };
  });
}

export function duplicateObject(doc: CatalogDoc, pageId: string, objId: string): { doc: CatalogDoc; id: string | null } {
  const page = findPage(doc, pageId);
  const src = page?.objects.find((o) => o.id === objId);
  if (!page || !src || src.type === 'cuadricula' || page.objects.length >= MAX_OBJECTS) return { doc, id: null };
  const copy = { ...src, id: newId(), x: Math.min(CANVAS_W - src.w, src.x + 24), y: src.y + 24 } as CatalogObj;
  if (copy.responsive) {
    copy.responsive = { ...copy.responsive };
    for (const device of ['mobile', 'tablet'] as const) {
      const settings = copy.responsive[device];
      if (settings?.rect) copy.responsive[device] = { ...settings, rect: normalizeDeviceRect({ ...settings.rect, x: settings.rect.x + 12, y: settings.rect.y + 12 }, device) };
    }
  }
  if (copy.type === 'navbar' || copy.type === 'hamburguesa') copy.links = copy.links.map((l) => ({ ...l, id: newId('l') }));
  if (copy.type === 'fondo') return { doc: updatePage(doc, pageId, (p) => ({ ...p, objects: [copy, ...p.objects] })), id: copy.id };
  return { doc: updatePage(doc, pageId, (p) => ({ ...p, objects: [...p.objects, copy] })), id: copy.id };
}

/** Duplica una escena con identificadores nuevos y enlaces internos coherentes. */
export function duplicatePage(doc: CatalogDoc, pageId: string): { doc: CatalogDoc; id: string | null } {
  const src = findPage(doc, pageId);
  if (!src || doc.pages.length >= MAX_PAGES) return { doc, id: null };
  const copy: Page = structuredClone(src);
  copy.id = newId('p');
  copy.name = `${src.name.slice(0, 32)} copia`;
  copy.slug = pageSlugFor(copy.name, doc.pages.map((page) => page.slug));
  const remap = (link: Link): Link => link.type === 'page' && link.pageId === src.id ? { ...link, pageId: copy.id } : link;
  const objectIds = new Map<string, string>();
  copy.objects = copy.objects.map((obj) => {
    const oldId = obj.id;
    obj.id = newId('o');
    objectIds.set(oldId, obj.id);
    if (obj.type === 'navbar' || obj.type === 'hamburguesa') {
      obj.links = obj.links.map((item) => ({ ...item, id: newId('l'), link: remap(item.link) }));
    }
    if (obj.type === 'boton' || obj.type === 'imagen' || obj.type === 'bloque') obj.link = remap(obj.link);
    return obj;
  });
  copy.flowGroups = (copy.flowGroups ?? []).map((group) => ({ ...group, id: newId('g'), objectIds: group.objectIds.map((id) => objectIds.get(id)).filter((id): id is string => !!id) }));
  const index = doc.pages.findIndex((page) => page.id === src.id);
  const pages = [...doc.pages];
  pages.splice(index + 1, 0, copy);
  return { doc: { ...doc, pages }, id: copy.id };
}

/** Dimensiones de referencia de los lienzos independientes. */
export const DEVICE_CANVAS_WIDTH: Record<ResponsiveDevice, number> = { mobile: 390, tablet: 768 };
/** Solo acepta rectángulos completos, finitos y acotados; evita desbordamiento lateral. */
export function normalizeDeviceRect(raw: unknown, device: ResponsiveDevice): DeviceRect | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<DeviceRect>;
  if (![r.x, r.y, r.w, r.h].every((n) => typeof n === 'number' && Number.isFinite(n))) return undefined;
  const limit = DEVICE_CANVAS_WIDTH[device];
  const w = Math.max(12, Math.min(limit, Math.round(r.w!)));
  const h = Math.max(12, Math.min(6000, Math.round(r.h!)));
  return { x: Math.max(0, Math.min(limit - w, Math.round(r.x!))), y: Math.max(0, Math.min(6000, Math.round(r.y!))), w, h };
}

/** Valores iniciales deterministas a partir del diseño de escritorio; no modifica el original. */
export function defaultDeviceRect(o: CatalogObj, device: ResponsiveDevice): DeviceRect {
  const scale = DEVICE_CANVAS_WIDTH[device] / CANVAS_W;
  const safe = (n: unknown, fallback: number) => typeof n === 'number' && Number.isFinite(n) ? n : fallback;
  return normalizeDeviceRect({ x: safe(o.x, 0) * scale, y: safe(o.y, 0) * scale, w: safe(o.w, 40) * scale, h: safe(o.h, 24) * scale }, device)!;
}

/** Limpia referencias inexistentes/duplicadas sin tocar objetos ni crear grupos anidados. */
export function normalizeFlowGroups(raw: unknown, objects: CatalogObj[]): FlowGroup[] {
  if (!Array.isArray(raw)) return [];
  const eligible = new Set(objects.filter((o) => o.type !== 'fondo' && o.type !== 'carrito').map((o) => o.id));
  const used = new Set<string>();
  const groupIds = new Set<string>();
  const groups: FlowGroup[] = [];
  for (const item of raw.slice(0, 20)) {
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id || groupIds.has(item.id.slice(0, 100)) || !Array.isArray(item.objectIds)) continue;
    const ids = [...new Set<string>(item.objectIds.filter((id: unknown): id is string => typeof id === 'string' && eligible.has(id) && !used.has(id)))];
    if (ids.length < 2) continue;
    const group: FlowGroup = {
      id: item.id.slice(0, 100), name: typeof item.name === 'string' ? item.name.slice(0, 40) : 'Contenedor',
      direction: item.direction === 'row' ? 'row' : 'column',
      gap: typeof item.gap === 'number' && Number.isFinite(item.gap) ? Math.max(0, Math.min(48, Math.round(item.gap))) : 12,
      objectIds: ids,
    };
    groups.push(group); groupIds.add(group.id); ids.forEach((id) => used.add(id));
  }
  return groups;
}

/** Crea una agrupación responsive sin alterar la geometría de escritorio. */
export function createFlowGroup(doc: CatalogDoc, pageId: string, ids: readonly string[]): { doc: CatalogDoc; id: string | null } {
  const page = findPage(doc, pageId);
  if (!page) return { doc, id: null };
  const groups = normalizeFlowGroups(page.flowGroups, page.objects);
  const used = new Set(groups.flatMap((group) => group.objectIds));
  const selected = page.objects.filter((o) => ids.includes(o.id) && !o.locked && !o.hidden && o.type !== 'fondo' && o.type !== 'carrito' && !used.has(o.id));
  if (selected.length < 2 || selected.length !== new Set(ids).size || groups.length >= 20) return { doc, id: null };
  const names = new Set(groups.map((g) => g.name));
  let number = 1;
  while (names.has(`Contenedor ${number}`)) number++;
  const group: FlowGroup = { id: newId('g'), name: `Contenedor ${number}`, objectIds: selected.map((o) => o.id), direction: 'column', gap: 12 };
  return { doc: updatePage(doc, pageId, (p) => ({ ...p, flowGroups: [...groups, group] })), id: group.id };
}

export type AlignAction = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'distribute-x' | 'distribute-y';
/** Alinea o distribuye objetos seleccionados sin modificar fondos, carritos ni capas bloqueadas. */
export function alignObjects(doc: CatalogDoc, pageId: string, ids: readonly string[], action: AlignAction): CatalogDoc {
  const page = findPage(doc, pageId);
  if (!page) return doc;
  const selected = page.objects.filter((o) => ids.includes(o.id) && !o.hidden && !o.locked && o.type !== 'fondo' && o.type !== 'carrito');
  const distribute = action === 'distribute-x' || action === 'distribute-y';
  if (selected.length < (distribute ? 3 : 2)) return doc;
  const left = Math.min(...selected.map((o) => o.x));
  const right = Math.max(...selected.map((o) => o.x + o.w));
  const top = Math.min(...selected.map((o) => o.y));
  const bottom = Math.max(...selected.map((o) => o.y + o.h));
  const positions = new Map<string, { x: number; y: number }>();
  if (distribute) {
    const horizontal = action === 'distribute-x';
    const sorted = [...selected].sort((a, b) => horizontal ? a.x - b.x : a.y - b.y);
    const start = horizontal ? left : top;
    const extent = horizontal ? right - left : bottom - top;
    const total = sorted.reduce((n, o) => n + (horizontal ? o.w : o.h), 0);
    const gap = (extent - total) / (sorted.length - 1);
    let cursor = start;
    for (const o of sorted) {
      positions.set(o.id, { x: horizontal ? Math.round(cursor) : o.x, y: horizontal ? o.y : Math.round(cursor) });
      cursor += (horizontal ? o.w : o.h) + gap;
    }
  } else {
    for (const o of selected) {
      const x = action === 'left' ? left : action === 'right' ? right - o.w : action === 'center' ? (left + right - o.w) / 2 : o.x;
      const y = action === 'top' ? top : action === 'bottom' ? bottom - o.h : action === 'middle' ? (top + bottom - o.h) / 2 : o.y;
      positions.set(o.id, { x: Math.round(x), y: Math.round(y) });
    }
  }
  return updatePage(doc, pageId, (p) => ({ ...p, objects: p.objects.map((o) => {
    const pos = positions.get(o.id);
    return pos ? { ...o, ...pos } : o;
  }) }));
}

/** Orden de capas: dir -1 baja una posición (más atrás), +1 sube, 'front' y 'back' al extremo. */
export function reorderLayer(doc: CatalogDoc, pageId: string, objId: string, dir: -1 | 1 | 'front' | 'back'): CatalogDoc {
  return updatePage(doc, pageId, (p) => {
    const list = [...p.objects];
    const i = list.findIndex((o) => o.id === objId);
    if (i < 0) return p;
    const [item] = list.splice(i, 1);
    let j: number;
    if (dir === 'front') j = list.length;
    else if (dir === 'back') j = 0;
    else j = Math.min(list.length, Math.max(0, i + dir));
    list.splice(j, 0, item);
    return { ...p, objects: list };
  });
}

/** Mantiene el objeto dentro del lienzo y con tamaño mínimo. */
export function fitRect(o: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } {
  const w = Math.min(CANVAS_W, Math.max(MIN_W, Math.round(o.w)));
  const h = Math.max(MIN_H, Math.round(o.h));
  const x = Math.min(CANVAS_W - w, Math.max(0, Math.round(o.x)));
  const y = Math.max(0, Math.round(o.y));
  return { x, y, w, h };
}

export type Handle = 'nw' | 'ne' | 'sw' | 'se';

/** Redimensiona desde una esquina manteniendo la esquina opuesta fija. */
export function resizeRect(
  start: { x: number; y: number; w: number; h: number },
  handle: Handle,
  dx: number,
  dy: number,
): { x: number; y: number; w: number; h: number } {
  let { x, y, w, h } = start;
  if (handle.includes('e')) w = start.w + dx;
  if (handle.includes('w')) {
    x = start.x + dx;
    w = start.w - dx;
  }
  if (handle.includes('s')) h = start.h + dy;
  if (handle.includes('n')) {
    y = start.y + dy;
    h = start.h - dy;
  }
  // Mínimos: si se pasa, la esquina fija no se mueve.
  if (w < MIN_W) {
    if (handle.includes('w')) x = start.x + start.w - MIN_W;
    w = MIN_W;
  }
  if (h < MIN_H) {
    if (handle.includes('n')) y = start.y + start.h - MIN_H;
    h = MIN_H;
  }
  return fitRect({ x, y, w, h });
}

// ---------- Enlaces, texto y dinero ----------

/** Solo se aceptan enlaces http(s), correo, teléfono o WhatsApp. Lo demás se descarta. */
export function safeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v || v.length > 500) return null;
  if (/^(https?:\/\/|mailto:|tel:)/i.test(v)) {
    try {
      const u = new URL(v);
      if (!/^(https?:|mailto:|tel:)$/i.test(u.protocol)) return null;
      return u.href;
    } catch {
      return null;
    }
  }
  return null;
}

/** Imagen en línea: solo data URL de imagen o https. Sin scripts ni SVG. */
export function safeImage(src: string): string {
  if (typeof src !== 'string') return '';
  if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src)) return src;
  if (/^https:\/\/[^\s"'<>]+$/.test(src)) return src;
  if (/^\/plantillas\/[a-z-]+\.jpg$/.test(src)) return src;
  return '';
}

export function formatMoney(amount: number, currency: string): string {
  const n = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${n.toLocaleString('de-DE')} ${currency || ''}`.trim();
}

/** Lee la validez del JSON guardado o recibido. Devuelve null si no es un catálogo v2 usable. */
export function parseDoc(raw: unknown): CatalogDoc | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<CatalogDoc>;
  if (d.v !== DOC_VERSION || typeof d.name !== 'string' || !Array.isArray(d.pages) || d.pages.length === 0) return null;
  const pages = d.pages
    .filter((p): p is Page => !!p && typeof p.id === 'string' && Array.isArray(p.objects))
    .slice(0, MAX_PAGES)
    .map((p) => ({
      ...p,
      name: String(p.name ?? 'Página'),
      slug: String(p.slug ?? 'pagina'),
      productFilters: p.productFilters === true,
      transition: (['ninguna', 'fundido', 'deslizar'] as Transition[]).includes(p.transition as Transition) ? (p.transition as Transition) : 'fundido',
      bg: typeof p.bg === 'string' ? p.bg : '#ffffff',
      height: Number.isFinite(p.height) ? p.height : 900,
      objects: p.objects
        .filter((o) => o && OBJ_TYPES.includes(o.type) && Number.isFinite(o.x) && Number.isFinite(o.y))
        .slice(0, MAX_OBJECTS)
        .map((o) => normalizeObject(o as Partial<CatalogObj> & { type: ObjType; x: number; y: number })),
    }))
    .map((p) => ({ ...p, flowGroups: normalizeFlowGroups(p.flowGroups, p.objects), deviceLayout: {
      ...(p.deviceLayout?.mobile === 'free' ? { mobile: 'free' as const } : {}),
      ...(p.deviceLayout?.tablet === 'free' ? { tablet: 'free' as const } : {}),
    } }));
  if (!pages.length) return null;
  const homeId = pages.some((p) => p.id === d.homeId) ? (d.homeId as string) : pages[0].id;
  const estilos = Array.isArray(d.estilos)
    ? d.estilos.filter((e): e is ButtonStyle => !!e && typeof e.name === 'string' && typeof e.bg === 'string').slice(0, MAX_STYLES)
    : [];
  return { v: DOC_VERSION, name: d.name, whatsapp: String(d.whatsapp ?? '').replace(/\D/g, '').slice(0, 20), homeId, pages, estilos };
}

export function docChars(doc: CatalogDoc): number {
  return JSON.stringify(doc).length;
}

// ---------- Carrito (vista pública) ----------

export type CartItem = { id: string; name: string; price: number; currency: string; qty: number };

/** Una combinación es una línea distinta; sin opciones conserva el id anterior. */
export function productCartEntry(p: ProductoObj, size: string, color: string): Omit<CartItem, 'qty'> | null {
  const sizes = normalizeProductOptions(p.sizes);
  const colors = normalizeProductOptions(p.colors);
  if ((sizes.length && !sizes.includes(size)) || (colors.length && !colors.includes(color))) return null;
  const selectedSize = sizes.length ? size : '';
  const selectedColor = colors.length ? color : '';
  const details = [selectedSize && `Talla: ${selectedSize}`, selectedColor && `Color: ${selectedColor}`].filter(Boolean);
  return { id: details.length ? `variant:${JSON.stringify([p.id, selectedSize, selectedColor])}` : p.id,
    name: `${p.name}${details.length ? ` (${details.join(', ')})` : ''}`, price: p.price, currency: p.currency };
}

export function cartAdd(items: CartItem[], p: Omit<CartItem, 'qty'>): CartItem[] {
  const hit = items.find((i) => i.id === p.id);
  if (hit) return items.map((i) => (i.id === p.id ? { ...i, qty: Math.min(99, i.qty + 1) } : i));
  return [...items, { ...p, qty: 1 }];
}

export function cartSetQty(items: CartItem[], id: string, qty: number): CartItem[] {
  return items.map((i) => (i.id === id ? { ...i, qty: Math.max(0, Math.min(99, qty)) } : i)).filter((i) => i.qty > 0);
}

export function cartTotal(items: CartItem[]): number {
  return items.reduce((s, i) => s + i.price * i.qty, 0);
}

export function cartCount(items: CartItem[]): number {
  return items.reduce((s, i) => s + i.qty, 0);
}

/** Texto del pedido para WhatsApp o para copiar. */
export function orderText(bizName: string, items: CartItem[]): string {
  const lines = items.map((i) => `• ${i.qty} x ${i.name} — ${formatMoney(i.price * i.qty, i.currency)}`);
  const cur = items[0]?.currency ?? '';
  return [`Pedido para ${bizName}`, ...lines, `Total: ${formatMoney(cartTotal(items), cur)}`].join('\n');
}

// ---------- Historial (deshacer / rehacer) ----------

export type History<T> = { past: T[]; present: T; future: T[] };
export function createHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] };
}
/** Cambio confirmado: entra en el historial. */
export function commitHistory<T>(h: History<T>, next: T): History<T> {
  if (next === h.present) return h;
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [] };
}
/** Cambio en curso (arrastrar, escribir): no entra en el historial hasta confirmarlo. */
export function liveHistory<T>(h: History<T>, next: T): History<T> {
  return { ...h, present: next };
}
export function undoHistory<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}
export function redoHistory<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  const [next, ...rest] = h.future;
  return { past: [...h.past, h.present], present: next, future: rest };
}

// ---------- Borrador local (24 h) ----------

type Stored = { savedAt: number; doc: CatalogDoc };

export function loadDraftDoc(storage: Pick<Storage, 'getItem' | 'removeItem'>, now = Date.now()): CatalogDoc | null {
  try {
    const raw = storage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Stored;
    if (!s || typeof s.savedAt !== 'number' || now - s.savedAt > TTL_MS) {
      storage.removeItem(DRAFT_KEY);
      return null;
    }
    return parseDoc(s.doc);
  } catch {
    return null;
  }
}

export function saveDraftDoc(storage: Pick<Storage, 'setItem'>, doc: CatalogDoc, now = Date.now()): void {
  try {
    storage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: now, doc } satisfies Stored));
  } catch {
    // Almacenamiento lleno o bloqueado: se edita igual.
  }
}

/** Quita los enlaces que apuntan a una página. Se usa al borrar esa página. */
export function unlinkPage(doc: CatalogDoc, pageId: string): CatalogDoc {
  const fix = (l: Link): Link => (l.type === 'page' && l.pageId === pageId ? { type: 'none' } : l);
  return {
    ...doc,
    pages: doc.pages
      .filter((p) => p.id !== pageId)
      .map((p) => ({
        ...p,
        objects: p.objects.map((o) => {
          if (o.type === 'boton' || o.type === 'imagen') return { ...o, link: fix(o.link) } as CatalogObj;
          if (o.type === 'navbar') return { ...o, links: o.links.map((l) => ({ ...l, link: fix(l.link) })) } as CatalogObj;
          return o;
        }),
      })),
  };
}

// ---------- Cuadrícula, imán y guías de alineación ----------

export const GRID = 20;
/** Distancia (en unidades de diseño) a la que una arista «se pega» a otra. */
export const SNAP_TOL = 8;
export type Guides = { xs: number[]; ys: number[] };
type Rect = { x: number; y: number; w: number; h: number };

/**
 * Mueve un objeto con alineación inteligente: sus bordes y centro se pegan a los de los demás
 * objetos y al centro de la página. Si el imán de cuadrícula está activo y no hay alineación en ese eje,
 * ajusta a múltiplos de GRID. Devuelve las guías que hay que dibujar.
 */
export function snapMove(r: Rect, others: Rect[], opts: { grid: boolean; pageW?: number }): { x: number; y: number; guides: Guides } {
  const pageW = opts.pageW ?? CANVAS_W;
  const targetsX = [0, pageW / 2, pageW, ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])];
  const targetsY = [0, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
  const axis = (pos: number, size: number, targets: number[], gridOn: boolean): { pos: number; hits: number[] } => {
    const offsets = [0, size / 2, size];
    let best: number | null = null;
    for (const t of targets) {
      for (const k of offsets) {
        const d = t - (pos + k);
        if (Math.abs(d) <= SNAP_TOL && (best === null || Math.abs(d) < Math.abs(best))) best = d;
      }
    }
    if (best !== null) {
      const p = pos + best;
      const hits = new Set<number>();
      for (const t of targets) for (const k of offsets) if (Math.abs(t - (p + k)) < 0.5) hits.add(t);
      return { pos: p, hits: [...hits] };
    }
    return { pos: gridOn ? Math.round(pos / GRID) * GRID : pos, hits: [] };
  };
  const ax = axis(r.x, r.w, targetsX, opts.grid);
  const ay = axis(r.y, r.h, targetsY, opts.grid);
  return { x: ax.pos, y: ay.pos, guides: { xs: ax.hits, ys: ay.hits } };
}

/** Ajusta un rectángulo a la cuadrícula (al redimensionar). */
export function snapGrid(r: Rect): Rect {
  const q = (v: number) => Math.round(v / GRID) * GRID;
  return { x: q(r.x), y: q(r.y), w: Math.max(GRID, q(r.w)), h: Math.max(GRID, q(r.h)) };
}

