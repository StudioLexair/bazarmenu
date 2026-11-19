import { describe, expect, it } from 'vitest';
import {
  FALLBACK_CATALOG_PLANS,
  PRIVATE_DB_LABEL,
  STOCKDESK_DB_NAME,
  STOCKDESK_DB_REF,
  STOCKDESK_DB_URL,
  STOCKDESK_POS_SYNC_URL,
  formatDiscountCountdown,
  formatPlanCupOption,
  formatPlanOptionLabel,
  formatUsdAmount,
  groupStockDeskPlans,
  resolveStockDeskPlanPricing,
} from './stockdeskCatalog';

describe('stockdeskCatalog · aislamiento y cálculo de planes', () => {
  it('apunta estrictamente a la base de datos separada stockdesk-licencias (no a Studio Lexair)', () => {
    expect(STOCKDESK_DB_REF).toBe('bfuywgwaabzigghhonyq');
    expect(STOCKDESK_DB_NAME).toBe('stockdesk-licencias');
    expect(STOCKDESK_DB_URL).toContain('bfuywgwaabzigghhonyq.supabase.co');
    expect(STOCKDESK_DB_URL).not.toContain('ywrspyrplgwxkwdboaiz');
    expect(STOCKDESK_POS_SYNC_URL).toBe('https://bfuywgwaabzigghhonyq.supabase.co/functions/v1/stockdesk-pos-sync');
  });

  it('agrupa las 5 modalidades (mensual, 3m, 6m, anual, pago único), BD privada y conversión USD/CUP', () => {
    const grouped = groupStockDeskPlans(FALLBACK_CATALOG_PLANS);
    expect(grouped.map((g) => g.id)).toEqual(['esencial', 'profesional', 'negocio']);
    expect(grouped[0].totalDevices).toBe(2);
    expect(grouped[1].totalDevices).toBe(6);
    expect(grouped[2].totalDevices).toBe(11);
    expect(grouped[1].featured).toBe(true);
    expect(grouped[0].privateDbIncluded).toBe(true);
    expect(grouped[0].benefits[0]).toBe(PRIVATE_DB_LABEL);

    // Pago único en USD (105 / 145 / 185) convertido dinámicamente con la tasa 950
    expect(resolveStockDeskPlanPricing(grouped[0].lifetime, 950)).toMatchObject({
      finalUsd: 105,
      finalCup: 99750,
    });
    expect(resolveStockDeskPlanPricing(grouped[1].lifetime, 950)).toMatchObject({
      finalUsd: 145,
      finalCup: 137750,
    });
    expect(resolveStockDeskPlanPricing(grouped[2].lifetime, 950)).toMatchObject({
      finalUsd: 185,
      finalCup: 175750,
    });
    // Si la tasa cambia a 1000 en Studio Lexair, recalcula en vivo
    expect(resolveStockDeskPlanPricing(grouped[1].lifetime, 1000)).toMatchObject({
      finalUsd: 145,
      finalCup: 145000,
    });

    // Mensual (-50% todos): 3.750 / 4.500 / 5.500 CUP y Trimestral (-10%), Semestral (-15%), Anual (-20%)
    expect(resolveStockDeskPlanPricing(grouped[0].monthly, 950)).toMatchObject({
      finalCup: 3750,
      oldCup: 7500,
      effectiveDiscountPct: 50,
    });
    expect(resolveStockDeskPlanPricing(grouped[0].quarterly, 950)).toMatchObject({
      finalCup: 10125,
      oldCup: 11250,
    });
    expect(resolveStockDeskPlanPricing(grouped[1].semiannual, 950)).toMatchObject({
      finalCup: 22950,
      oldCup: 27000,
    });
    expect(resolveStockDeskPlanPricing(grouped[2].annual, 950)).toMatchObject({
      finalCup: 52800,
      oldCup: 66000,
    });

    expect(formatUsdAmount(145)).toBe('$145 USD');
    expect(formatUsdAmount(3.9473)).toBe('$3.95 USD');
    expect(formatPlanCupOption(grouped[1].lifetime, 950)).toBe('Profesional · Pago único (137.750 CUP · $145 USD)');
    expect(formatPlanOptionLabel(grouped[0].monthly, 'USD', 950)).toBe('Esencial · Mensual ($3.95 USD/mes · 3.750 CUP)');
  });

  it('formatea el contador regresivo de eventos activos', () => {
    const now = Date.UTC(2026, 10, 18, 12, 0, 0);
    const future = new Date(now + 90_061_000).toISOString(); // 1d 01h 01m 01s
    expect(formatDiscountCountdown(future, now)).toBe('1d 01h 01m 01s');
    expect(formatDiscountCountdown(new Date(now - 1000).toISOString(), now)).toBeNull();
  });
});
