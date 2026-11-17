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
    from: (table: string) => ({
      upsert: (payload: unknown) => {
        sim.calls.push({ fn: `upsert:${table}`, args: { payload } });
        return Promise.resolve({ data: null, error: sim.next.error });
      },
    }),
  }),
}));

import {
  AMB_REF_KEY,
  AMB_REF_TTL_MS,
  AMBASSADOR_TIERS,
  ambassadorErrorMessage,
  ambassadorLink,
  ambassadorExists,
  commissionForNextPayment,
  captureAmbassadorRef,
  copyCardForTransfer,
  ensureVisitorId,
  formatCardInput,
  isAmbassadorTierList,
  isValidCard,
  isValidHolder,
  isValidPhone,
  maskLast4,
  maskPhone,
  normalizeCard,
  parseAmbassadorRef,
  readAmbassadorRef,
  readVisitorId,
  registerAmbassador,
  saveAmbassadorTiers,
  storeAmbassadorRef,
  summarizeReferrals,
  tierFor,
  tiersCupRange,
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
  it('fija los importes oficiales x2 por rango (6.000 a 10.000 CUP)', () => {
    expect(tierFor(0)).toMatchObject({ rank: 1, name: 'Inicial', cup: 6000 });
    expect(tierFor(2)).toMatchObject({ rank: 1, cup: 6000 });
    expect(tierFor(3)).toMatchObject({ rank: 2, name: 'Bronce', cup: 7000 });
    expect(tierFor(6)).toMatchObject({ rank: 3, name: 'Plata', cup: 8000 });
    expect(tierFor(10)).toMatchObject({ rank: 4, name: 'Oro', cup: 9000 });
    expect(tierFor(15)).toMatchObject({ rank: 5, name: 'Máximo Élite', cup: 10000 });
    expect(tierFor(99).cup).toBe(10000);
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
    expect(commissionForNextPayment(0)).toBe(6000);
    expect(commissionForNextPayment(1)).toBe(6000);
    expect(commissionForNextPayment(2)).toBe(7000);
    expect(commissionForNextPayment(5)).toBe(8000);
    expect(commissionForNextPayment(9)).toBe(9000);
    expect(commissionForNextPayment(14)).toBe(10000);
  });

  it('acepta escalas personalizadas válidas, rechaza escalas rotas y guarda en web_site_settings', async () => {
    const custom = AMBASSADOR_TIERS.map((t) => ({ ...t, cup: t.cup + 1000 }));
    expect(isAmbassadorTierList(custom)).toBe(true);
    expect(tierFor(15, custom).cup).toBe(11000);
    expect(tiersCupRange(custom)).toEqual({ min: 7000, max: 11000 });

    // Rechaza rangos extra, mínimo distinto de 0 o mínimo no ascendente
    expect(isAmbassadorTierList([...custom, { rank: 6, name: 'Extra', minPaid: 20, cup: 12000 }])).toBe(false);
    expect(isAmbassadorTierList(custom.map((t, i) => (i === 0 ? { ...t, minPaid: 1 } : t)))).toBe(false);
    expect(isAmbassadorTierList(custom.map((t, i) => (i === 2 ? { ...t, minPaid: 3 } : t)))).toBe(false);

    const saved = await saveAmbassadorTiers(custom);
    expect(saved[4].cup).toBe(11000);
    expect(sim.calls[0].fn).toBe('upsert:web_site_settings');
    await expect(saveAmbassadorTiers(custom.map((t) => ({ ...t, cup: 100 })))).rejects.toThrow(/Revisa los 5 rangos/);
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
  it('valida teléfono y titular', () => {
    expect(isValidPhone('+53 5267 8747')).toBe(true);
    expect(isValidPhone('12')).toBe(false);
    expect(isValidHolder('María José Pérez')).toBe(true);
    expect(isValidHolder('Ana 123')).toBe(false);
  });

  it('acepta una tarjeta CUP de 16 dígitos, con o sin espacios', () => {
    expect(isValidCard('9225 1234 5678 9012')).toBe(true);
    expect(isValidCard('9225-1234-5678-9012')).toBe(true);
    expect(isValidCard('9225123456789012')).toBe(true);
    expect(isValidCard('922512345678901')).toBe(false);
    expect(isValidCard('9225 1234 5678 901a')).toBe(false);
  });

  it('normaliza la tarjeta y la agrupa de 4 en 4 mientras se escribe', () => {
    expect(normalizeCard('9225 1234-5678 9012')).toBe('9225123456789012');
    expect(formatCardInput('92251234')).toBe('9225 1234');
    expect(formatCardInput('9225123456789012999')).toBe('9225 1234 5678 9012');
    expect(formatCardInput('92a25b')).toBe('9225');
  });

  it('muestra solo los últimos dígitos de la tarjeta y del teléfono', () => {
    expect(maskLast4('9012')).toBe('•••• •••• •••• 9012');
    expect(maskPhone('+53 5267 8747')).toBe('•••• 8747');
  });

  it('devuelve el primer error de validación en español', () => {
    const ok = { phone: '+53 5267 8747', holder: 'Ana Pérez', card: '9225 1234 5678 9012' };
    expect(validatePayout(ok)).toBeNull();
    expect(validatePayout({ ...ok, card: '1234' })).toMatch(/16 dígitos/);
    expect(validateRegistration({ name: 'A', ...ok })).toMatch(/nombre/);
  });

  it('el registro envía la tarjeta normalizada al servidor', async () => {
    sim.next = { data: [{ code: 'EMB-ABC234', full_name: 'Ana', status: 'activo' }], error: null };
    await registerAmbassador({ name: ' Ana ', phone: '+53 5267 8747', holder: 'Ana Pérez', card: '9225 1234 5678 9012' });
    const args = sim.calls[0].args;
    expect(sim.calls[0].fn).toBe('register_ambassador');
    expect(args.p_card).toBe('9225123456789012');
    expect(args.p_name).toBe('Ana');
    expect(args).not.toHaveProperty('p_last4');
  });
});

describe('visitas por enlace', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('crea un identificador de navegador una sola vez y lo reutiliza', () => {
    const first = ensureVisitorId();
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(readVisitorId()).toBe(first);
    expect(ensureVisitorId()).toBe(first);
  });

  it('descarta un identificador guardado que no es un UUID', () => {
    localStorage.setItem('lx_vid', '<script>');
    expect(readVisitorId()).toBeNull();
  });

  it('al entrar con un enlace válido guarda el embajador y registra la visita', async () => {
    sim.calls.length = 0;
    sim.next = { data: true, error: null };
    const code = await captureAmbassadorRef('?ref=emb-abc234', Date.now());
    expect(code).toBe('EMB-ABC234');
    expect(sim.calls.map((c) => c.fn)).toEqual(['ambassador_exists', 'record_ambassador_visit']);
    const visit = sim.calls[1].args;
    expect(visit.p_code).toBe('EMB-ABC234');
    expect(String(visit.p_visitor)).toMatch(/^[0-9a-f-]{36}$/);
    expect(readVisitorId()).toBe(visit.p_visitor);
  });

  it('una nueva visita del mismo embajador también se registra; otro embajador no sustituye al primero', async () => {
    sim.next = { data: true, error: null };
    await captureAmbassadorRef('?ref=EMB-ABC234', Date.now());
    sim.calls.length = 0;
    await captureAmbassadorRef('?ref=EMB-ABC234', Date.now());
    expect(sim.calls.map((c) => c.fn)).toEqual(['record_ambassador_visit']);
    sim.calls.length = 0;
    expect(await captureAmbassadorRef('?ref=EMB-ZZZ234', Date.now())).toBe('EMB-ABC234');
    expect(sim.calls.map((c) => c.fn)).toEqual([]);
  });

  it('con un enlace inexistente no guarda nada ni registra visita', async () => {
    sim.calls.length = 0;
    sim.next = { data: false, error: null };
    expect(await captureAmbassadorRef('?ref=EMB-ABC234', Date.now())).toBeNull();
    expect(sim.calls.map((c) => c.fn)).toEqual(['ambassador_exists']);
    expect(localStorage.getItem('lx_amb')).toBeNull();
  });
});

describe('copia de tarjeta para el administrador', () => {
  it('devuelve el número completo solo si la base lo entrega, sin tocar nada más', async () => {
    sim.next = { data: '9225123456789012', error: null };
    expect(await copyCardForTransfer('a1')).toBe('9225123456789012');
    expect(sim.calls[0]).toEqual({ fn: 'admin_card_number_for_transfer', args: { p_ambassador: 'a1' } });
  });

  it('si no hay pago pendiente, muestra el motivo en español', async () => {
    sim.next = { data: null, error: { message: 'sin_pago_pendiente' } };
    await expect(copyCardForTransfer('a1')).rejects.toThrow(/comisión aprobada pendiente/);
  });

  it('rechaza una respuesta que no es un número de tarjeta', async () => {
    sim.next = { data: null, error: null };
    await expect(copyCardForTransfer('a1')).rejects.toThrow(/No pudimos obtener la tarjeta/);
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
