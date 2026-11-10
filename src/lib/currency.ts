// Conversión referencial de CUP a USD y MLC para clientes que pagan desde el extranjero.
// Son valores de referencia, no tarifas: Yolexis los cambia desde /admin cuando los confirme.
// Referencia usada para USD: tasa oficial del BCC (segmento III, población) publicada el 4-nov-2026
// (781 CUP por USD). El mercado informal está más alto (alrededor de 915 CUP por USD).
// La tasa MLC no tiene valor por defecto: hasta que se guarde, el botón MLC aparece deshabilitado.
export const USD_REFERENCE_CUP = 781;

export type Currency = 'CUP' | 'USD' | 'MLC';

/** Tasas de referencia: CUP por una unidad de cada moneda extranjera. MLC es null si aún no está configurada. */
export interface Rates {
  usd: number;
  mlc: number | null;
}

/** Precio referencial en USD, redondeado a dólares enteros. */
export function toUsdReference(cup: number, rate = USD_REFERENCE_CUP): number {
  return Math.round(cup / rate);
}

/** Agrupa miles con punto (1.200), igual que el resto del sitio. */
export function groupThousands(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Texto de un importe en CUP o en la moneda referencial elegida.
 * `rate` es siempre CUP por una unidad de esa moneda. Si falta la tasa, muestra CUP para no inventar cifras.
 */
export function formatReference(cup: number, currency: Currency, rate?: number | null): string {
  if (currency === 'CUP') return `${groupThousands(cup)} CUP`;
  const r = rate ?? (currency === 'USD' ? USD_REFERENCE_CUP : null);
  if (r === null || !(r > 0)) return `${groupThousands(cup)} CUP`;
  return `${groupThousands(Math.round(cup / r))} ${currency}`;
}

/** Monedas que se pueden elegir según las tasas disponibles. */
export function availableCurrencies(rates: Rates): Currency[] {
  return rates.mlc === null ? ['CUP', 'USD'] : ['CUP', 'USD', 'MLC'];
}

/** Tasa que corresponde a la moneda elegida (undefined para CUP). */
export function rateFor(currency: Currency, rates: Rates): number | undefined {
  if (currency === 'USD') return rates.usd;
  if (currency === 'MLC') return rates.mlc ?? undefined;
  return undefined;
}
