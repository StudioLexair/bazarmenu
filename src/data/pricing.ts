// Precios oficiales en CUP (unificados con web_plans en vivo: 36.000 / 45.000 / 54.000 / 68.500 CUP).
// - Pago único: precio total de la web (campo price_cup de web_plans).
// - Pago inicial + cuotas: pago inicial para empezar y cuota periódica para renovar hosting y dominio.
// Fuente única para la interfaz. Si cambian las cifras, cambia aquí y en supabase/migration_precios.sql.

export type PayMode = 'unico' | 'cuotas';
export type Cycle = 'mensual' | 'trimestral' | 'semestral' | 'anual';

export interface PaymentOption {
  mode: PayMode;
  cycle: Cycle;
}

export const PAY_MODE_LABEL: Record<PayMode, string> = {
  unico: 'Pago único',
  cuotas: 'Pago inicial + cuotas',
};

export const CYCLES: ReadonlyArray<{ id: Cycle; label: string; perYear: number; phrase: string }> = [
  { id: 'mensual', label: 'Mensual', perYear: 12, phrase: 'al mes' },
  { id: 'trimestral', label: 'Cada 3 meses', perYear: 4, phrase: 'cada 3 meses' },
  { id: 'semestral', label: 'Cada 6 meses', perYear: 2, phrase: 'cada 6 meses' },
  { id: 'anual', label: 'Anual', perYear: 1, phrase: 'al año' },
];

export interface PlanPricing {
  unico: number;
  inicial: number;
  cuota: Record<Cycle, number>;
}

export const PLAN_PRICING: Record<string, PlanPricing> = {
  basica: { unico: 36000, inicial: 12000, cuota: { mensual: 1250, trimestral: 3500, semestral: 6750, anual: 13000 } },
  avanzada: { unico: 45000, inicial: 16000, cuota: { mensual: 1500, trimestral: 4250, semestral: 8250, anual: 16000 } },
  bots: { unico: 54000, inicial: 24000, cuota: { mensual: 1900, trimestral: 5500, semestral: 10500, anual: 20000 } },
  sistema: { unico: 68500, inicial: 32000, cuota: { mensual: 2500, trimestral: 7250, semestral: 14000, anual: 27000 } },
};

export const DEFAULT_OPTION: PaymentOption = { mode: 'unico', cycle: 'mensual' };

export function cycleOf(id: string | undefined): Cycle {
  return CYCLES.find((c) => c.id === id)?.id ?? 'mensual';
}

/** Total que paga el cliente en un año con la cuota de ese ciclo. */
export function cuotaYearTotal(code: string, cycle: Cycle): number | null {
  const p = PLAN_PRICING[code];
  if (!p) return null;
  const perYear = CYCLES.find((c) => c.id === cycle)?.perYear ?? 12;
  return p.cuota[cycle] * perYear;
}

/** Reglas de coherencia: cada ciclo más largo cuesta menos al mes y el total anual queda por debajo de 12 mensualidades. */
export function pricingProblems(): string[] {
  const problems: string[] = [];
  for (const [code, p] of Object.entries(PLAN_PRICING)) {
    if (p.inicial >= p.unico) problems.push(`${code}: el pago inicial debe ser menor que el pago único`);
    const perMonth = CYCLES.map((c) => p.cuota[c.id] / (12 / c.perYear));
    for (let i = 1; i < perMonth.length; i++) {
      if (perMonth[i] >= perMonth[i - 1]) problems.push(`${code}: ${CYCLES[i].id} debe costar menos al mes que ${CYCLES[i - 1].id}`);
    }
    if ((cuotaYearTotal(code, 'anual') ?? 0) >= p.cuota.mensual * 12) problems.push(`${code}: la cuota anual debe ser menor que 12 mensualidades`);
  }
  return problems;
}
