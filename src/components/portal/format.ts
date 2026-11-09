import type { PaymentStatus } from '../../lib/collab';

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  pendiente: 'Pendiente de pago',
  parcial: 'Pago parcial',
  pagado_total: 'Pagado en su totalidad',
};

export function paymentLabel(status: PaymentStatus | undefined): string {
  return status ? PAYMENT_LABEL[status] : 'Sin datos';
}

/** Porcentaje pagado, redondeado y acotado entre 0 y 100. */
export function paidPercent(paid: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((paid / total) * 100)));
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
}
