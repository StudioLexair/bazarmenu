import { beforeEach, describe, expect, it, vi } from 'vitest';

const flushPendingLeads = vi.fn(async () => 0);
const pendingLeadCount = vi.fn(() => 0);
const createQuote = vi.fn();

vi.mock('./leads', () => ({
  flushPendingLeads: () => flushPendingLeads(),
  pendingCount: () => pendingLeadCount(),
}));
vi.mock('./quotes', () => ({
  createQuote: (...args: unknown[]) => createQuote(...args),
}));
vi.mock('./referral', () => ({ readReferral: () => null }));

import { OPS_KEY, computeStatus, enqueueQuote, flushOps, pendingTotal, readOps, syncSnapshot } from './offlineSync';

const form = { name: 'Ana', phone: '+5351234567', planCode: 'basica', mode: 'unico' as const, cycle: 'mensual' as const };
const okQuote = { folio: 'COT-2026-ABC234', planName: 'Web Básica', totalCup: 36000 };

describe('cola offline de cotizaciones', () => {
  beforeEach(() => {
    localStorage.clear();
    createQuote.mockReset();
    pendingLeadCount.mockReset().mockReturnValue(0);
    flushPendingLeads.mockClear();
  });

  it('guarda y recupera operaciones en localStorage', () => {
    enqueueQuote(form, null);
    enqueueQuote({ ...form, name: 'Luis' }, 'ref-1');
    const ops = readOps();
    expect(ops).toHaveLength(2);
    expect(ops[0].payload.form.name).toBe('Ana');
    expect(ops[1].payload.referredBy).toBe('ref-1');
    expect(pendingTotal()).toBe(2);
  });

  it('descarta entradas corruptas o de otro tipo', () => {
    localStorage.setItem(OPS_KEY, JSON.stringify([{ id: 'x', kind: 'otro', payload: {} }, { id: 'y', kind: 'quote', payload: { form: null } }, 'basura']));
    expect(readOps()).toEqual([]);
    localStorage.setItem(OPS_KEY, '{no es json');
    expect(readOps()).toEqual([]);
  });

  it('envía en orden y elimina las operaciones registradas', async () => {
    enqueueQuote({ ...form, name: 'Primera' }, null);
    enqueueQuote({ ...form, name: 'Segunda' }, null);
    createQuote.mockResolvedValueOnce({ ok: true, quote: okQuote }).mockResolvedValueOnce({ ok: true, quote: { ...okQuote, folio: 'COT-2026-ZZZ999' } });
    const sent = await flushOps();
    expect(sent).toBe(2);
    expect(createQuote.mock.calls.map((c) => (c[0] as { name: string }).name)).toEqual(['Primera', 'Segunda']);
    expect(readOps()).toEqual([]);
    expect(localStorage.getItem(OPS_KEY)).toBeNull();
    expect(syncSnapshot().message).toBe('Cotización COT-2026-ZZZ999 registrada.');
  });

  it('se detiene al primer fallo de red y conserva el orden', async () => {
    enqueueQuote({ ...form, name: 'A' }, null);
    enqueueQuote({ ...form, name: 'B' }, null);
    createQuote.mockResolvedValueOnce({ ok: false, reason: 'network' });
    await flushOps();
    expect(createQuote).toHaveBeenCalledTimes(1);
    const ops = readOps();
    expect(ops.map((o) => (o.payload.form as { name: string }).name)).toEqual(['A', 'B']);
    expect(ops[0].attempts).toBe(1);
  });

  it('descarta las operaciones con datos no válidos sin bloquear la cola', async () => {
    enqueueQuote({ ...form, name: 'Inválida' }, null);
    enqueueQuote({ ...form, name: 'Válida' }, null);
    createQuote.mockResolvedValueOnce({ ok: false, reason: 'invalid' }).mockResolvedValueOnce({ ok: true, quote: okQuote });
    await flushOps();
    expect(readOps()).toEqual([]);
    expect(createQuote).toHaveBeenCalledTimes(2);
  });

  it('no envía nada sin conexión', async () => {
    enqueueQuote(form, null);
    const spy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    try {
      expect(await flushOps()).toBe(0);
      expect(createQuote).not.toHaveBeenCalled();
      expect(syncSnapshot().status).toBe('offline');
    } finally {
      spy.mockRestore();
    }
  });
});

describe('estado de sincronización', () => {
  beforeEach(() => { localStorage.clear(); pendingLeadCount.mockReset().mockReturnValue(0); });

  it('deriva el estado de la red, la sincronización y los pendientes', () => {
    expect(computeStatus(false, false, 0)).toBe('offline');
    expect(computeStatus(false, true, 3)).toBe('offline');
    expect(computeStatus(true, true, 3)).toBe('syncing');
    expect(computeStatus(true, false, 1)).toBe('pending');
    expect(computeStatus(true, false, 0)).toBe('synced');
  });

  it('suma los prospectos pendientes de su propia cola', () => {
    pendingLeadCount.mockReturnValue(2);
    enqueueQuote(form, null);
    expect(pendingTotal()).toBe(3);
  });
});
