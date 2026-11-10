import { beforeEach, describe, expect, it, vi } from 'vitest';

// Cliente simulado: rpc y consultas devuelven lo que la prueba prepara.
const sim = vi.hoisted(() => ({
  calls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  next: { data: null as unknown, error: null as null | { message: string } },
}));

vi.mock('./supabase', () => ({
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  getSupabase: () => ({
    rpc: (fn: string, args: Record<string, unknown>) => {
      sim.calls.push({ fn, args });
      const res = { data: sim.next.data, error: sim.next.error };
      return Object.assign(Promise.resolve(res), { abortSignal: () => Promise.resolve(res) });
    },
  }),
}));

import {
  AMB_REF_KEY,
  AMB_REF_TTL_MS,
  ambassadorErrorMessage,
  ambassadorLink,
  ambassadorExists,
  commissionForNextPayment,
  isValidHolder,
  isValidLast4,
  isValidPhone,
  maskLast4,
  maskPhone,
  parseAmbassadorRef,
  readAmbassadorRef,
  registerAmbassador,
  sanitizeLast4,
  storeAmbassadorRef,
  summarizeReferrals,
  tierFor,
  validatePayout,
  validateRegistration,
} from './ambassadors';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k: string) => (data.has(k) ? (data.get(k) as string) : null),
    key: (i: number) => Array.from(data.keys())[i] ?? null,
    removeItem: (k: string) => void data.delete(k),
    setItem: (k: string, v: string) => void data.set(k, String(v)),
  } as Storage;
}

beforeEach(() => {
  sim.calls.length = 0;
  sim.next = { data: null, error: null };
});

describe('escala de rangos', () => {
  it('fija los importes oficiales por rango', () => {
    expect(tierFor(0)).toMatchObject({ rank: 1, name: 'Inicial', cup: 3000 });
    expect(tierFor(2)).toMatchObject({ rank: 1, cup: 3000 });
    expect(tierFor(3)).toMatchObject({ rank: 2, name: 'Bronce', cup: 3500 });
    expect(tierFor(6)).toMatchObject({ rank: 3, name: 'Plata', cup: 4000 });
    expect(tierFor(10)).toMatchObject({ rank: 4, name: 'Oro', cup: 4500 });
    expect(tierFor(15)).toMatchObject({ rank: 5, name: 'Máximo Élite', cup: 5000 });
    expect(tierFor(99).cup).toBe(5000);
  });

  it('calcula el progreso y lo que falta para el siguiente rango', () => {
    const t = tierFor(4);
    expect(t.next?.name).toBe('Plata');
    expect(t.remaining).toBe(2);
    expect(t.percent).toBe(33);
    expect(tierFor(15)).toMatchObject({ next: null, percent: 100, remaining: 0 });
  });

  it('trata valores no válidos como cero', () => {
    expect(tierFor(-4).paid).toBe(0);
    expect(tierFor(Number.NaN).rank).toBe(1);
    expect(tierFor(2.9).paid).toBe(2);
  });

  it('la comisión de un cliente depende de los pagados previos (igual que la base)', () => {
    expect(commissionForNextPayment(0)).toBe(3000);
    expect(commissionForNextPayment(1)).toBe(3000);
    expect(commissionForNextPayment(2)).toBe(3500);
    expect(commissionForNextPayment(5)).toBe(4000);
    expect(commissionForNextPayment(9)).toBe(4500);
    expect(commissionForNextPayment(14)).toBe(5000);
  });
});

describe('resumen de comisiones', () => {
  it('solo cuenta como pagado lo que tiene paid_at; lo transferido resta de lo pendiente', () => {
    const s = summarizeReferrals([
      { stage: 5, paid_at: '2026-10-01', commission_cup: 3000, transfer_sent_at: '2026-10-02' },
      { stage: 4, paid_at: '2026-10-03', commission_cup: 3000, transfer_sent_at: null },
      { stage: 3, paid_at: null, commission_cup: null, transfer_sent_at: null },
      { stage: 2, paid_at: null, commission_cup: null, transfer_sent_at: null },
    ]);
    expect(s).toEqual({ paid: 2, inProgress: 2, approvedCup: 6000, transferredCup: 3000, pendingCup: 3000 });
  });
});

describe('enlace de referido', () => {
  it('usa el dominio público y el parámetro ref', () => {
    expect(ambassadorLink('EMB-ABC234')).toBe('https://studiolexair.ddns.net/?ref=EMB-ABC234');
  });

  it('acepta solo códigos con el formato EMB-XXXXXX y normaliza mayúsculas', () => {
    expect(parseAmbassadorRef('?ref=emb-abc234')).toBe('EMB-ABC234');
    expect(parseAmbassadorRef('?ref=EMB-ABC23O')).toBeNull();
    expect(parseAmbassadorRef('?ref=<script>')).toBeNull();
    expect(parseAmbassadorRef('?from=mi-web')).toBeNull();
  });

  it('guarda el primer embajador válido durante 30 días y caduca después', () => {
    const s = memoryStorage();
    const now = 1_000_000;
    expect(storeAmbassadorRef('EMB-ABC234', now, s)).toBe(true);
    expect(storeAmbassadorRef('EMB-ZZZZZZ', now + 1000, s)).toBe(false);
    expect(readAmbassadorRef(now + 1000, s)).toBe('EMB-ABC234');
    expect(readAmbassadorRef(now + AMB_REF_TTL_MS + 1, s)).toBeNull();
    expect(s.getItem(AMB_REF_KEY)).toBeNull();
  });

  it('usa una clave distinta del sello viral (lx_ref)', () => {
    expect(AMB_REF_KEY).not.toBe('lx_ref');
  });

  it('ignora un valor guardado manipulado', () => {
    const s = memoryStorage();
    s.setItem(AMB_REF_KEY, JSON.stringify({ code: '<img src=x>', at: Date.now() }));
    expect(readAmbassadorRef(Date.now(), s)).toBeNull();
  });

  it('comprueba el código con la base y devuelve false si no existe', async () => {
    sim.next = { data: false, error: null };
    expect(await ambassadorExists('EMB-ABC234')).toBe(false);
    expect(sim.calls[0]).toEqual({ fn: 'ambassador_exists', args: { p_code: 'EMB-ABC234' } });
    sim.calls.length = 0;
    expect(await ambassadorExists('no-es-codigo')).toBe(false);
    expect(sim.calls.length).toBe(0);
  });
});

describe('datos de cobro', () => {
  it('valida teléfono, titular y últimos 4 dígitos', () => {
    expect(isValidPhone('+53 5267 8747')).toBe(true);
    expect(isValidPhone('12')).toBe(false);
    expect(isValidHolder('María José Pérez')).toBe(true);
    expect(isValidHolder('Ana 123')).toBe(false);
    expect(isValidLast4('9012')).toBe(true);
    expect(isValidLast4('9012 ')).toBe(false);
  });

  it('sanitiza los últimos 4 dígitos al escribir', () => {
    expect(sanitizeLast4('92-25 1234')).toBe('1234');
    expect(sanitizeLast4('9225 1234 5678 9012')).toBe('9012');
    expect(sanitizeLast4('a1b2c3d4e5')).toBe('2345');
  });

  it('muestra solo los últimos dígitos', () => {
    expect(maskLast4('9012')).toBe('•••• •••• •••• 9012');
    expect(maskPhone('+53 5267 8747')).toBe('•••• 8747');
  });

  it('devuelve el primer error de validación en español', () => {
    expect(validatePayout({ phone: '+53 5267 8747', holder: 'Ana Pérez', last4: '9012' })).toBeNull();
    expect(validatePayout({ phone: '+53 5267 8747', holder: 'Ana Pérez', last4: '12' })).toMatch(/4 últimos dígitos/);
    expect(validateRegistration({ name: 'A', phone: '+53 5267 8747', holder: 'Ana Pérez', last4: '9012' })).toMatch(/nombre/);
  });

  it('el registro envía solo los 4 últimos dígitos, nunca un número largo', async () => {
    sim.next = { data: [{ code: 'EMB-ABC234', full_name: 'Ana', status: 'activo' }], error: null };
    await registerAmbassador({ name: ' Ana ', phone: '+53 5267 8747', holder: 'Ana Pérez', last4: '9012' });
    const args = sim.calls[0].args;
    expect(sim.calls[0].fn).toBe('register_ambassador');
    expect(args.p_last4).toBe('9012');
    expect(args.p_name).toBe('Ana');
    const payload = JSON.stringify(args);
    expect(payload).not.toMatch(/\d{12,}/);
  });
});

describe('mensajes de error de la base', () => {
  it('traduce los códigos conocidos', () => {
    expect(ambassadorErrorMessage('ya_registrado')).toMatch(/perfil de embajador/);
    expect(ambassadorErrorMessage('telefono_no_valido')).toMatch(/teléfono/);
    expect(ambassadorErrorMessage('solo_admin')).toMatch(/administrador/);
  });

  it('oculta los mensajes técnicos desconocidos', () => {
    expect(ambassadorErrorMessage('permission denied for table web_referrals')).toMatch(/No pudimos/);
  });
});
