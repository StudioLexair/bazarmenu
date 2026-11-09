// Formulario inicial del negocio (documento 06). Preguntas y lógica de envío.
// Sin cifras de precio: el precio depende de las características y se confirma por escrito.

import { BRAND, whatsappLink } from './content';

export const STUDIO_EMAIL = 'studio.lexair@gmail.com';

export type FieldType = 'text' | 'textarea' | 'tel' | 'radio' | 'checks';

export interface FormField {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  required?: boolean;
  hint?: string;
}

export interface FormStep {
  id: string;
  title: string;
  intro: string;
  fields: FormField[];
}

export type FormAnswers = Record<string, string | string[]>;

export const FORM_STEPS: FormStep[] = [
  {
    id: 'negocio',
    title: 'Datos del negocio',
    intro: 'Con estos datos preparo el mapa de pantallas y el alcance exacto.',
    fields: [
      { key: 'negocio', label: 'Nombre exacto del negocio, tal como quieres que aparezca', type: 'text', required: true },
      { key: 'contacto', label: 'Persona de contacto', type: 'text' },
      { key: 'cargo', label: 'Cargo o relación con el negocio', type: 'text' },
      { key: 'whatsapp', label: 'Tu WhatsApp', type: 'tel', required: true },
      { key: 'otroTelefono', label: 'Otro teléfono', type: 'tel' },
      { key: 'direccion', label: 'Dirección completa', type: 'textarea' },
      { key: 'referencia', label: 'Referencia cercana', type: 'text', hint: 'Frente a la escuela, al lado de la farmacia, etc.' },
      { key: 'municipio', label: 'Municipio y provincia', type: 'text' },
      { key: 'anio', label: '¿Desde qué año existe el negocio?', type: 'text' },
    ],
  },
  {
    id: 'horario',
    title: 'Horario de atención',
    intro: 'Puedes dejar en blanco lo que no sepas; lo conversamos después.',
    fields: [
      { key: 'lunesViernes', label: 'Lunes a viernes', type: 'text' },
      { key: 'sabado', label: 'Sábado', type: 'text' },
      { key: 'domingo', label: 'Domingo', type: 'text' },
      { key: 'cierres', label: 'Días de cierre o excepciones', type: 'text' },
    ],
  },
  {
    id: 'que-hace',
    title: 'Qué hace tu negocio',
    intro: 'Describe en tus palabras qué vendes o qué servicios ofreces.',
    fields: [
      { key: 'queHace', label: 'Describe qué vende o qué servicios ofrece tu negocio', type: 'textarea' },
      { key: 'productos', label: 'Tus 10 productos o servicios principales, con precio aproximado', type: 'textarea' },
      { key: 'cantidad', label: '¿Cuántos productos o servicios tienes en total, aproximadamente?', type: 'text' },
      { key: 'categorias', label: '¿En qué categorías los agruparías?', type: 'text' },
    ],
  },
  {
    id: 'clientes',
    title: 'Tus clientes',
    intro: 'Estas respuestas se convierten en secciones del sitio.',
    fields: [
      { key: 'clientes', label: '¿Quiénes son tus clientes? Edad, zona, tipo de persona o de negocio', type: 'textarea' },
      { key: 'comoContactan', label: '¿Cómo te contactan hoy?', type: 'text' },
      { key: 'preguntas', label: '¿Qué te preguntan una y otra vez?', type: 'textarea' },
      { key: 'clientesSemana', label: '¿Cuántos clientes atiendes en una semana?', type: 'text' },
      { key: 'competencia', label: '¿Tienes competencia cerca? ¿Quién?', type: 'text' },
    ],
  },
  {
    id: 'material',
    title: 'Material disponible',
    intro: 'De esto depende directamente el plazo. Si falta algo, lo resolvemos antes de empezar.',
    fields: [
      { key: 'logotipo', label: '¿Tienes logotipo?', type: 'radio', options: ['Sí, en buena calidad', 'Sí, pero de baja calidad', 'No tengo'] },
      { key: 'fotos', label: '¿Tienes fotografías propias del negocio o de los productos?', type: 'radio', options: ['Sí, muchas', 'Algunas', 'Ninguna'] },
      { key: 'redes', label: '¿Tienes redes sociales activas?', type: 'checks', options: ['Facebook', 'Instagram', 'Telegram', 'Ninguna'] },
      { key: 'enlacesRedes', label: 'Enlaces o nombres de usuario de tus redes', type: 'text' },
      { key: 'listaPrecios', label: '¿Tienes una lista de precios escrita?', type: 'radio', options: ['Sí', 'No'] },
      { key: 'textos', label: '¿Tienes textos ya redactados sobre el negocio?', type: 'radio', options: ['Sí', 'No'] },
    ],
  },
  {
    id: 'funciones',
    title: 'Qué necesitas que haga el sistema',
    intro: 'Marca todo lo que aplique. Esto define las características del proyecto.',
    fields: [
      {
        key: 'funciones',
        label: 'Marca todo lo que aplique',
        type: 'checks',
        options: [
          'Mostrar mis productos o servicios con precios',
          'Que los clientes me escriban por WhatsApp con un toque',
          'Que me encuentren buscando en internet',
          'Poder cambiar precios y productos yo mismo, sin pedírselo a nadie',
          'Recibir y organizar pedidos, encargos o solicitudes',
          'Llevar control de órdenes de trabajo, reparaciones o citas',
          'Que el cliente consulte por su cuenta el estado de su pedido',
          'Guardar fichas de clientes con su historial',
          'Ver estadísticas de cómo va el negocio',
          'Que más de una persona pueda administrar el sistema',
        ],
      },
      { key: 'otraFuncion', label: 'Otra necesidad que no esté en la lista', type: 'textarea' },
    ],
  },
  {
    id: 'objetivos',
    title: 'Objetivos y prioridades',
    intro: 'Sé concreto: más clientes, menos mensajes repetidos, más orden.',
    fields: [
      { key: 'objetivo', label: '¿Qué esperas conseguir con este sistema?', type: 'textarea' },
      { key: 'tiempo', label: '¿Qué es lo que más tiempo te quita hoy en el día a día?', type: 'textarea' },
      { key: 'funcionUnica', label: 'Si solo pudieras tener UNA función, ¿cuál sería?', type: 'text' },
      { key: 'refWeb', label: '¿Hay algún sitio web o aplicación que te guste cómo se ve? ¿Cuál?', type: 'text' },
      { key: 'fecha', label: '¿Hay alguna fecha o evento para el que te gustaría tenerlo listo?', type: 'text' },
      {
        key: 'plan',
        label: 'Plan que te interesa (orientativo)',
        type: 'radio',
        options: ['Web Básica', 'Web Avanzada', 'Web con Bots', 'Web + Sistema de Gestión y Base de Datos', 'Contrato a medida', 'Todavía no lo sé'],
        hint: 'Orientativo. Los precios de cada plan están en la página de planes y el alcance se confirma por escrito.',
      },
    ],
  },
];

export function isBlank(v: string | string[] | undefined): boolean {
  if (v === undefined) return true;
  if (Array.isArray(v)) return v.length === 0;
  return v.trim() === '';
}

/** Devuelve las etiquetas de los campos obligatorios que faltan. */
export function missingRequired(answers: FormAnswers): string[] {
  const missing: string[] = [];
  for (const step of FORM_STEPS) {
    for (const f of step.fields) {
      if (f.required && isBlank(answers[f.key])) missing.push(f.label);
    }
  }
  return missing;
}

function answerText(v: string | string[] | undefined): string {
  if (isBlank(v)) return '(sin responder)';
  return Array.isArray(v) ? v.join(', ') : String(v).trim();
}

/** Texto final que el cliente envía por correo o WhatsApp. */
export function buildFormText(answers: FormAnswers): string {
  const lines: string[] = [
    'FORMULARIO INICIAL DEL NEGOCIO - Studio Lexair',
    `Enviado desde ${BRAND.siteUrl}`,
    '',
  ];
  for (const step of FORM_STEPS) {
    lines.push(step.title.toUpperCase());
    for (const f of step.fields) {
      lines.push(`- ${f.label}: ${answerText(answers[f.key])}`);
    }
    lines.push('');
  }
  lines.push('Este formulario no es un contrato ni un compromiso de compra. Sirve para preparar una propuesta exacta.');
  return lines.join('\n');
}

export function mailtoLink(answers: FormAnswers): string {
  const negocio = typeof answers.negocio === 'string' && answers.negocio.trim() ? answers.negocio.trim() : 'nuevo negocio';
  const subject = `Formulario inicial - ${negocio}`;
  return `mailto:${STUDIO_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(buildFormText(answers))}`;
}

export function whatsappFormLink(answers: FormAnswers): string {
  return whatsappLink(buildFormText(answers));
}
