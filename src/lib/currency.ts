// Conversión referencial de CUP a USD para clientes que pagan desde el extranjero.
// Es un valor de referencia, no una tarifa: cámbialo aquí cuando Yolexis lo confirme.
// Referencia usada: tasa oficial del BCC (segmento III, población) publicada el 4-nov-2026
// (781 CUP por USD). El mercado informal está más alto (alrededor de 915 CUP por USD).
export const USD_REFERENCE_CUP = 781;

export type Currency = 'CUP' | 'USD';

/** Precio referencial en USD, redondeado a dólares enteros. */
export function toUsdReference(cup: number, rate = USD_REFERENCE_CUP): number {
  return Math.round(cup / rate);
}

/** Agrupa miles con punto (1.200), igual que el resto del sitio. */
export function groupThousands(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatReference(cup: number, currency: Currency, rate = USD_REFERENCE_CUP): string {
  if (currency === 'USD') return `${groupThousands(toUsdReference(cup, rate))} USD`;
  return `${groupThousands(cup)} CUP`;
}
