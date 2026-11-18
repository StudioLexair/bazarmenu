import { describe, expect, it } from 'vitest';
import {
  FALLBACK_CATALOG_PLANS,
  STOCKDESK_DB_NAME,
  STOCKDESK_DB_REF,
  STOCKDESK_DB_URL,
  STOCKDESK_POS_SYNC_URL,
  formatDiscountCountdown,
  formatPlanCupOption,
  groupStockDeskPlans,
} from './stockdeskCatalog';

describe('stockdeskCatalog · aislamiento y cálculo de planes', () => {
  it('apunta estrictamente a la base de datos separada stockdesk-licencias (no a Studio Lexair)', () => {
    expect(STOCKDESK_DB_REF).toBe('bfuywgwaabzigghhonyq');
    expect(STOCKDESK_DB_NAME).toBe('stockdesk-licencias');
    expect(STOCKDESK_DB_URL).toContain('bfuywgwaabzigghhonyq.supabase.co');
    expect(STOCKDESK_DB_URL).not.toContain('ywrspyrplgwxkwdboaiz');
    expect(STOCKDESK_POS_SYNC_URL).toBe('https://bfuywgwaabzigghhonyq.supabase.co/functions/v1/stockdesk-pos-sync');
  });

  it('agrupa correctamente los planes mensual y vitalicia por familia', () => {
    const grouped = groupStockDeskPlans(FALLBACK_CATALOG_PLANS);
    expect(grouped.map((g) => g.id)).toEqual(['esencial', 'profesional', 'negocio']);
    expect(grouped[0].totalDevices).toBe(2);
    expect(grouped[1].totalDevices).toBe(6);
    expect(grouped[2].totalDevices).toBe(11);
    expect(grouped[1].featured).toBe(true);
    expect(formatPlanCupOption(grouped[1].lifetime)).toBe('Profesional · Vitalicia (16.000 CUP)');
    expect(formatPlanCupOption(grouped[0].monthly)).toBe('Esencial · Mensual (7.500 CUP/mes)');
  });

  it('formatea el contador regresivo de eventos activos', () => {
    const now = Date.UTC(2026, 10, 18, 12, 0, 0);
    const future = new Date(now + 90_061_000).toISOString(); // 1d 01h 01m 01s
    expect(formatDiscountCountdown(future, now)).toBe('1d 01h 01m 01s');
    expect(formatDiscountCountdown(new Date(now - 1000).toISOString(), now)).toBeNull();
  });
});
