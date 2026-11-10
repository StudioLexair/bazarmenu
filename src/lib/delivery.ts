// Mensajería por municipio: tarifas, total con envío y texto final del pedido.
// Las tarifas de FALLBACK_ZONES son de ejemplo (igual que el seed de migration_herramientas2.sql).
// Cuando Yolexis confirme sus costos, se editan en web_delivery_zones desde /admin.
import { groupThousands } from './currency';
import { sanitizeText } from './guard';

export interface DeliveryZone {
  id: string;
  municipality: string;
  zone: string;
  fee_cup: number;
  is_example: boolean;
}

/** Opción para recoger en el local: sin costo de envío. */
export const PICKUP_ID = 'retiro';
export const PICKUP_LABEL = 'Recoger en el local (sin envío)';
export const ALL_MUNICIPALITY = 'Todo el municipio';

const example = (municipality: string, fee: number, zone = ALL_MUNICIPALITY): DeliveryZone => ({
  id: `${municipality}|${zone}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9|]+/g, '-'),
  municipality,
  zone,
  fee_cup: fee,
  is_example: true,
});

export const FALLBACK_ZONES: DeliveryZone[] = [
  example('Playa', 500),
  example('Plaza de la Revolución', 500),
  example('Centro Habana', 500),
  example('La Habana Vieja', 500),
  example('Regla', 600),
  example('Habana del Este', 600),
  example('Guanabacoa', 700),
  example('San Miguel del Padrón', 600),
  example('Diez de Octubre', 500),
  example('Cerro', 500),
  example('Marianao', 500),
  example('La Lisa', 600),
  example('Boyeros', 600),
  example('Arroyo Naranjo', 600),
  example('Cotorro', 700),
  example('Otra provincia', 1500, 'Envío a provincia'),
];

/** Texto de una zona para el selector: el municipio, y el reparto si es distinto de todo el municipio. */
export function zoneLabel(z: DeliveryZone): string {
  return z.zone === ALL_MUNICIPALITY ? `${z.municipality} (${groupThousands(z.fee_cup)} CUP)` : `${z.municipality}, ${z.zone} (${groupThousands(z.fee_cup)} CUP)`;
}

/** Costo de envío de la zona elegida. Recoger en el local o una zona desconocida cuestan 0. */
export function deliveryFee(zones: DeliveryZone[], zoneId: string): number {
  if (zoneId === PICKUP_ID) return 0;
  return zones.find((z) => z.id === zoneId)?.fee_cup ?? 0;
}

export interface OrderLine {
  name: string;
  qty: number;
  lineCup: number;
}

export interface OrderSummary {
  lines: OrderLine[];
  subtotalCup: number;
  delivery: { label: string; feeCup: number } | null;
  reference: string;
}

/**
 * Texto final que llega al negocio por WhatsApp. Todo lo que escribe el cliente pasa por sanitizeText:
 * texto plano, sin etiquetas HTML ni caracteres de control.
 */
export function buildOrderText({ lines, subtotalCup, delivery, reference }: OrderSummary): string {
  const ref = sanitizeText(reference, 200);
  const feeCup = delivery?.feeCup ?? 0;
  const out = [
    'Hola, quiero hacer este pedido:',
    ...lines.map((l) => `- ${sanitizeText(l.name, 120)} x${l.qty} = ${groupThousands(l.lineCup)} CUP`),
    '',
    `Subtotal: ${groupThousands(subtotalCup)} CUP`,
  ];
  if (delivery) {
    out.push(`Entrega: ${sanitizeText(delivery.label, 120)} (${groupThousands(feeCup)} CUP)`);
  } else {
    out.push(`Entrega: ${PICKUP_LABEL}`);
  }
  if (ref) out.push(`Referencia de entrega: ${ref}`);
  out.push(`Total: ${groupThousands(subtotalCup + feeCup)} CUP`);
  return out.join('\n');
}

/** Enlace de WhatsApp con el texto del pedido ya escrito. */
export function whatsappOrderUrl(base: string, text: string): string {
  return `${base}?text=${encodeURIComponent(text)}`;
}
