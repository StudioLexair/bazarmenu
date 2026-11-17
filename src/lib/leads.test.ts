import { beforeEach, describe, expect, it, vi } from 'vitest';

// Cliente de Supabase simulado: cada insert consume el siguiente resultado de la cola de pruebas.
const sim = vi.hoisted(() => ({
  outcomes: [] as Array<{ error: { code?: string; message: string } | null } | 'throw'>,
  inserted: [] as Array<Record<string, unknown>>,
}));

vi.mock('./supabase', () => ({
  getSupabase: () => ({
    from: () => ({
      insert: (row: Record<string, unknown>) => {
        sim.inserted.push(row);
        const next = sim.outcomes.shift() ?? { error: null };
        const p = next === 'throw' ? Promise.reject(new Error('sin red')) : Promise.resolve(next);
        return { abortSignal: () => p };
      },
    }),
  }),
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
}));

import { MAX_PENDING, PENDING_KEY, flushPendingLeads, pendingCount, submitLead, validateLead } from './leads';

function setOnline(value: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value });
}

const lead = { source: 'contacto' as const, name: 'Ana', message: 'Quiero una web para mi negocio.' };

beforeEach(() => {
  localStorage.clear();
  sim.outcomes.length = 0;
  sim.inserted.length = 0;
  setOnline(true);
});

describe('validación de prospectos', () => {
  it('acepta un prospecto válido', () => {
    expect(validateLead({ source: 'plan', phone: '+53 52678747', email: 'a@b.co' })).toBeNull();
  });
  it('rechaza un número sin formato', () => {
    expect(validateLead({ source: 'configurador', phone: 'hola' })).toBe('Revisa el número de WhatsApp.');
  });
  it('rechaza un correo incorrecto', () => {
    expect(validateLead({ source: 'plan', email: 'no-es-correo' })).toBe('Revisa el correo electrónico.');
  });
});

describe('envío de prospectos', () => {
  it('guarda en la base cuando hay red, con un identificador único', async () => {
    expect(await submitLead(lead)).toBe('saved');
    expect(sim.inserted.length).toBe(1);
    expect(String(sim.inserted[0].id)).toMatch(/^[0-9a-f-]{36}$/);
    expect(sim.inserted[0].status).toBe('nuevo');
    expect(pendingCount()).toBe(0);
  });

  it('sin conexión guarda en la cola local y no llama a la base', async () => {
    setOnline(false);
    expect(await submitLead(lead)).toBe('queued');
    expect(sim.inserted.length).toBe(0);
    expect(pendingCount()).toBe(1);
  });

  it('si la red falla durante el envío, deja el prospecto en la cola', async () => {
    sim.outcomes.push('throw');
    expect(await submitLead(lead)).toBe('queued');
    expect(pendingCount()).toBe(1);
  });

  it('un error de validación de la base no se reintenta', async () => {
    sim.outcomes.push({ error: { code: '23514', message: 'check violation' } });
    expect(await submitLead(lead)).toBe('rejected');
    expect(pendingCount()).toBe(0);
  });

  it('no envía datos inválidos', async () => {
    expect(await submitLead({ source: 'contacto', email: 'mal' })).toBe('invalid');
    expect(sim.inserted.length).toBe(0);
  });

  it('limita la cola a los últimos prospectos pendientes', async () => {
    setOnline(false);
    for (let i = 0; i < MAX_PENDING + 5; i += 1) await submitLead({ source: 'contacto', name: `P${i}`, message: 'Mensaje de prueba' });
    expect(pendingCount()).toBe(MAX_PENDING);
  });
});

describe('sello viral en prospectos', () => {
  it('adjunta el origen guardado en el navegador', async () => {
    localStorage.setItem('lx_ref', JSON.stringify({ slug: 'cafeteria-ana', at: Date.now() }));
    expect(await submitLead(lead)).toBe('saved');
    expect(sim.inserted[0].referred_by_slug).toBe('cafeteria-ana');
    localStorage.removeItem('lx_ref');
  });

  it('sin origen guardado envía referred_by_slug vacío', async () => {
    expect(await submitLead(lead)).toBe('saved');
    expect(sim.inserted[0].referred_by_slug).toBeNull();
  });

  it('si el proyecto de origen ya no existe, guarda el prospecto sin origen', async () => {
    sim.outcomes.push({ error: { code: '23503', message: 'foreign key violation' } });
    expect(await submitLead({ ...lead, referred_by_slug: 'ya-no-existe' })).toBe('saved');
    expect(sim.inserted.length).toBe(2);
    expect(sim.inserted[1].referred_by_slug).toBeNull();
    expect(pendingCount()).toBe(0);
  });
});

describe('vaciado de la cola', () => {
  it('envía los pendientes en orden y limpia la cola', async () => {
    setOnline(false);
    await submitLead({ ...lead, name: 'Uno' });
    await submitLead({ ...lead, name: 'Dos' });
    setOnline(true);
    expect(await flushPendingLeads()).toBe(2);
    expect(sim.inserted.map((r) => r.name)).toEqual(['Uno', 'Dos']);
    expect(localStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it('se detiene al primer fallo de red y conserva el resto', async () => {
    setOnline(false);
    await submitLead({ ...lead, name: 'Uno' });
    await submitLead({ ...lead, name: 'Dos' });
    setOnline(true);
    sim.outcomes.push('throw');
    expect(await flushPendingLeads()).toBe(0);
    expect(pendingCount()).toBe(2);
  });

  it('un duplicado ya guardado se da por bueno y sale de la cola', async () => {
    setOnline(false);
    await submitLead(lead);
    setOnline(true);
    sim.outcomes.push({ error: { code: '23505', message: 'duplicate key' } });
    await flushPendingLeads();
    expect(pendingCount()).toBe(0);
  });

  it('sin conexión no intenta enviar', async () => {
    setOnline(false);
    await submitLead(lead);
    expect(await flushPendingLeads()).toBe(0);
    expect(sim.inserted.length).toBe(0);
  });
});

describe('envíos automáticos y texto libre', () => {
  it('descarta sin guardar cuando el campo trampa está lleno', async () => {
    sim.inserted.length = 0;
    const r = await submitLead({ ...lead, hp: 'spam', startedAt: Date.now() - 60_000 });
    expect(r).toBe('rejected');
    expect(sim.inserted).toHaveLength(0);
  });

  it('descarta sin guardar un envío más rápido que el time-trap', async () => {
    sim.inserted.length = 0;
    const r = await submitLead({ ...lead, hp: '', startedAt: Date.now() });
    expect(r).toBe('rejected');
    expect(sim.inserted).toHaveLength(0);
  });

  it('limpia etiquetas del mensaje antes de guardarlo', async () => {
    sim.inserted.length = 0;
    const r = await submitLead({ ...lead, message: 'Hola <img src=x onerror=1> quiero una web', hp: '', startedAt: Date.now() - 60_000 });
    expect(r).toBe('saved');
    expect(sim.inserted[0].message).toBe('Hola  quiero una web');
  });
});

describe('código de embajador en prospectos', () => {
  it('guarda el código del embajador que trajo la visita', async () => {
    expect(await submitLead({ ...lead, ambassador_code: 'EMB-ABC234' })).toBe('saved');
    expect(sim.inserted[0].ambassador_code).toBe('EMB-ABC234');
  });

  it('descarta un código con formato no válido', async () => {
    expect(await submitLead({ ...lead, ambassador_code: '<img src=x onerror=alert(1)>' })).toBe('saved');
    expect(sim.inserted[0].ambassador_code).toBeNull();
  });

  it('si el embajador ya no existe, guarda el prospecto sin ese origen y conserva el proyecto', async () => {
    sim.outcomes.push({ error: { code: '23503', message: 'foreign key violation' } });
    expect(await submitLead({ ...lead, ambassador_code: 'EMB-ABC234', referred_by_slug: 'mi-web' })).toBe('saved');
    expect(sim.inserted.length).toBe(2);
    expect(sim.inserted[1].ambassador_code).toBeNull();
    expect(sim.inserted[1].referred_by_slug).toBe('mi-web');
    expect(pendingCount()).toBe(0);
  });

  it('si fallan ambos orígenes, guarda el prospecto sin ninguno', async () => {
    sim.outcomes.push({ error: { code: '23503', message: 'fk' } });
    sim.outcomes.push({ error: { code: '23503', message: 'fk' } });
    expect(await submitLead({ ...lead, ambassador_code: 'EMB-ABC234', referred_by_slug: 'ya-no' })).toBe('saved');
    expect(sim.inserted.length).toBe(3);
    expect(sim.inserted[2].ambassador_code).toBeNull();
    expect(sim.inserted[2].referred_by_slug).toBeNull();
  });

  it('adjunta el identificador del navegador que entró por el enlace', async () => {
    const visitor = '6f1c2b1e-0000-4000-8000-0000000000aa';
    expect(await submitLead({ ...lead, ambassador_code: 'EMB-ABC234', visitor_id: visitor })).toBe('saved');
    expect(sim.inserted[0].visitor_id).toBe(visitor);
  });

  it('descarta un identificador de navegador que no es un UUID', async () => {
    expect(await submitLead({ ...lead, visitor_id: 'no-es-uuid' })).toBe('saved');
    expect(sim.inserted[0].visitor_id).toBeNull();
  });

  it('conserva el slug de catálogo cuando el prospecto viene del editor', async () => {
    expect(await submitLead({ source: 'editor', business: 'Dulces Sol', catalog_slug: 'dulces-sol' })).toBe('saved');
    expect(sim.inserted[0].source).toBe('editor');
    expect(sim.inserted[0].catalog_slug).toBe('dulces-sol');
  });
});
