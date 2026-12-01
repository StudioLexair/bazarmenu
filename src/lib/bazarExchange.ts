import { getSupabase } from './supabase';
import type { BazarBusiness } from './bazar';

export function conversionQuote(source: 'bazr' | 'baz', amount: number): number | null {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) return null;
  const cents = Math.round(amount * 100);
  if (Math.abs(amount * 100 - cents) > 0.000001) return null;
  if (source === 'baz' && cents % 10 !== 0) return null;
  return source === 'bazr' ? cents / 10 : cents / 1000;
}

export function convertCurrency(amount: number, rate: number): number | null {
  return Number.isFinite(amount) && amount >= 0 && Number.isFinite(rate) && rate > 0 && Number.isFinite(amount * rate)
    ? amount * rate : null;
}

export async function exchangeBazarWallets(businessId: string, source: 'bazr' | 'baz', amount: number, requestId: string): Promise<BazarBusiness> {
  if (conversionQuote(source, amount) === null) throw new Error('Cantidad inválida.');
  const sb = getSupabase();
  if (!sb) throw new Error('Sin conexión.');
  const { data, error } = await sb.rpc('bazar_exchange_wallets', {
    p_business_id: businessId, p_source: source, p_amount: amount, p_request_id: requestId,
  });
  if (error || !data) throw new Error(error?.message || 'No pudimos convertir. Reintenta la misma operación.');
  return data as BazarBusiness;
}
