// Copiloto de diseño: lógica pura (sin React). Interpreta el mensaje del visitante y devuelve
// la respuesta, el cambio de estado de la vista previa y, si corresponde, la acción siguiente.
import { isCubanMobile, mobileDigits } from './registration';

export type Rubro = 'tienda' | 'restaurante' | 'servicios' | 'belleza';
export type Step = 'inicio' | 'nombre' | 'telefono' | 'listo';

export interface CopilotState {
  business: string;
  rubro: Rubro;
  color: string;
  phone: string;
  step: Step;
}

export interface Reply {
  text: string;
  state: CopilotState;
  /** 'send' = el visitante confirmó el diseño y ya tenemos teléfono. */
  action: 'send' | null;
}

export const DEFAULT_COLOR = '#0ea5b7';
export const DEFAULT_BUSINESS = 'Tu negocio';

export const RUBROS: { id: Rubro; label: string; headline: string; blocks: [string, string, string]; cta: string }[] = [
  { id: 'tienda', label: 'Tienda o catálogo', headline: 'Compra fácil desde tu teléfono', blocks: ['Catálogo con precios', 'Pedidos por WhatsApp', 'Entrega a domicilio'], cta: 'Ver catálogo' },
  { id: 'restaurante', label: 'Restaurante o cafetería', headline: 'Pide tu comida sin esperar', blocks: ['Menú con fotos', 'Reservas y pedidos', 'Horario y ubicación'], cta: 'Ver menú' },
  { id: 'servicios', label: 'Servicios profesionales', headline: 'Tu servicio profesional, a un clic', blocks: ['Servicios y tarifas', 'Citas por WhatsApp', 'Casos de éxito'], cta: 'Pedir cita' },
  { id: 'belleza', label: 'Belleza y bienestar', headline: 'Reserva tu cita en segundos', blocks: ['Tratamientos y precios', 'Agenda en línea', 'Galería de trabajos'], cta: 'Reservar' },
];

export const COLOR_WORDS: Record<string, string> = {
  rojo: '#e5484d',
  naranja: '#f97316',
  dorado: '#d4a017',
  verde: '#16a34a',
  azul: '#2563eb',
  cyan: '#0ea5b7',
  violeta: '#7c3aed',
  rosa: '#db2777',
  negro: '#111827',
};

export function initialState(): CopilotState {
  return { business: '', rubro: 'tienda', color: DEFAULT_COLOR, phone: '', step: 'inicio' };
}

export function rubroOf(id: Rubro) {
  return RUBROS.find((r) => r.id === id) ?? RUBROS[0];
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Primer color reconocible: hexadecimal (#1a2b3c) o palabra de color. */
export function colorFrom(text: string): string | null {
  const hex = text.match(/#[0-9a-f]{6}\b/i);
  if (hex) return hex[0].toLowerCase();
  const n = norm(text);
  for (const [word, value] of Object.entries(COLOR_WORDS)) {
    if (new RegExp(`\\b${word}\\b`).test(n)) return value;
  }
  return null;
}

const RUBRO_WORDS: [Rubro, RegExp][] = [
  ['tienda', /\b(tienda|catalogo|productos|ropa|venta)\b/],
  ['restaurante', /\b(restaurante|cafeteria|cafe|pizzeria|comida|menu|bar)\b/],
  ['servicios', /\b(servicio|servicios|abogad\w*|contador\w*|consultor\w*|taller|plomer\w*|electric\w*)\b/],
  ['belleza', /\b(belleza|peluquer\w*|barber\w*|estetica|unas|spa|masaje\w*)\b/],
];

export function rubroFrom(text: string): Rubro | null {
  const n = norm(text);
  for (const [id, re] of RUBRO_WORDS) if (re.test(n)) return id;
  return null;
}

/** Nombre del negocio tras frases como «se llama», «mi negocio es», «es una pizzería llamada». */
export function nameFrom(text: string): string | null {
  const m = text.match(/(?:se llama|llamad[oa]|mi negocio es|el negocio es|nombre es|nombre:)\s+(.{2,40})$/i);
  if (!m) return null;
  return cleanName(m[1]);
}

export function cleanName(raw: string): string | null {
  const v = raw.replace(/[<>"'`{}\[\]\\]/g, '').replace(/[.!?,;:]+$/g, '').replace(/\s+/g, ' ').trim();
  return v.length >= 2 && v.length <= 40 ? v : null;
}

const BUY_RE = /\b(quiero|lo quiero|me gusta|contratar|comprar|pedir|este diseno|para mi negocio|lo compro)\b/;

export function respond(text: string, prev: CopilotState): Reply {
  const message = text.trim().slice(0, 300);
  let s: CopilotState = { ...prev };
  const n = norm(message);

  // Esperando el teléfono de WhatsApp.
  if (prev.step === 'telefono') {
    const d = mobileDigits(message);
    if (!isCubanMobile(d)) {
      return { text: 'Escribe tu WhatsApp con 8 dígitos. Empieza por 5, por ejemplo 5 267 8747.', state: s, action: null };
    }
    s = { ...s, phone: d, step: 'listo' };
    return { text: `Listo. Enviamos la ficha de «${s.business || DEFAULT_BUSINESS}» al equipo. Te escribimos por WhatsApp al +53 ${d}.`, state: s, action: 'send' };
  }

  // Esperando el nombre del negocio.
  if (prev.step === 'nombre') {
    const name = cleanName(message);
    if (name) {
      s = { ...s, business: name, step: 'inicio' };
      return { text: `Anotado: «${name}». Ya aparece en la vista previa. ¿Quieres cambiar el color o confirmar el diseño?`, state: s, action: null };
    }
  }

  const changes: string[] = [];
  const color = colorFrom(message);
  if (color && color !== prev.color) { s.color = color; changes.push('el color'); }
  const rubro = rubroFrom(message);
  if (rubro && rubro !== prev.rubro) { s.rubro = rubro; changes.push('el tipo de negocio'); }
  const name = nameFrom(message);
  if (name && name !== prev.business) { s.business = name; changes.push('el nombre'); }

  if (BUY_RE.test(n)) {
    if (!s.business) {
      s.step = 'nombre';
      return { text: 'Perfecto. ¿Cómo se llama tu negocio?', state: s, action: null };
    }
    s.step = 'telefono';
    return { text: `Buena elección para «${s.business}». Escribe tu WhatsApp (8 dígitos, empieza por 5) para enviarte la ficha exacta.`, state: s, action: null };
  }

  if (changes.length) {
    const kind = rubroOf(s.rubro).label.toLowerCase();
    return { text: `Actualicé ${changes.join(' y ')}. Vista: ${kind}. ¿Seguimos ajustando o confirmamos el diseño?`, state: s, action: null };
  }

  if (!s.business) {
    s.step = 'nombre';
    return { text: 'Puedo cambiar el color, el tipo de negocio y el nombre. Empecemos: ¿cómo se llama tu negocio?', state: s, action: null };
  }
  return {
    text: 'Puedes decirme, por ejemplo: «cámbialo a azul», «es una pizzería», «se llama Mi Tienda» o «quiero este diseño».',
    state: s,
    action: null,
  };
}

/** Resumen en texto plano para WhatsApp y para el lead guardado. */
export function summaryOf(s: CopilotState): string {
  return [
    'Copiloto de diseño',
    `Negocio: ${s.business || DEFAULT_BUSINESS}`,
    `Tipo: ${rubroOf(s.rubro).label}`,
    `Color principal: ${s.color}`,
    s.phone ? `WhatsApp: +53 ${s.phone}` : '',
  ].filter(Boolean).join('\n');
}
