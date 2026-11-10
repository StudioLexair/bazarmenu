import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Cliente simulado: rpc devuelve lo que la prueba prepara.
const sim = vi.hoisted(() => ({
  calls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  next: { data: null as unknown, error: null as null | { message: string } },
}));

vi.mock('../lib/supabase', () => ({
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  getSupabase: () => ({
    rpc: (fn: string, args: Record<string, unknown>) => {
      sim.calls.push({ fn, args });
      const res = { data: sim.next.data, error: sim.next.error };
      return { abortSignal: () => Promise.resolve(res) };
    },
  }),
}));

// La protección anti-bots espera 2,2 s tras mostrar el formulario; en la prueba se desactiva.
vi.mock('../lib/guard', async (orig) => ({ ...(await orig<typeof import('../lib/guard')>()), looksAutomated: () => false }));

import { QuoteLookup, QuoteMaker } from './Quotes';
import { FALLBACK_PLANS } from '../data/repo';

const future = new Date(Date.now() + 6 * 24 * 3600 * 1000).toISOString();

afterEach(() => {
  sim.calls.length = 0;
  sim.next = { data: null, error: null };
  localStorage.clear();
});

describe('QuoteMaker', () => {
  it('muestra errores y no llama a la base con datos incompletos', async () => {
    render(<QuoteMaker plans={FALLBACK_PLANS} />);
    fireEvent.click(screen.getByRole('button', { name: 'Generar mi cotización' }));
    expect(await screen.findByText('Revisa los campos marcados antes de continuar.')).toBeInTheDocument();
    expect(screen.getByText('Indica tu nombre (entre 2 y 120 caracteres).')).toBeInTheDocument();
    expect(sim.calls.length).toBe(0);
  });

  it('crea la cotización, muestra el folio y envía el origen guardado', async () => {
    localStorage.setItem('lx_ref', JSON.stringify({ slug: 'cafeteria-ana', at: Date.now() }));
    sim.next = {
      data: [{ folio: 'COT-2026-ABCDEF', plan_name: 'Web con Bots', payment_mode: 'unico', cycle: null, total_cup: 56000, first_payment_cup: null, periodic_cup: null, expires_at: future }],
      error: null,
    };
    render(<QuoteMaker plans={FALLBACK_PLANS} />);
    fireEvent.change(screen.getByLabelText(/Nombre/), { target: { value: 'Ana Pérez' } });
    fireEvent.change(screen.getByLabelText(/WhatsApp/), { target: { value: '+53 5267 8747' } });
    fireEvent.change(screen.getByLabelText(/Plan/), { target: { value: 'bots' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generar mi cotización' }));
    expect(await screen.findByText('COT-2026-ABCDEF')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Descargar imagen PNG' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Confirmar por WhatsApp' })).toHaveAttribute('href', expect.stringContaining('COT-2026-ABCDEF'));
    expect(sim.calls[0].fn).toBe('create_quote');
    expect(sim.calls[0].args).toMatchObject({ p_plan_code: 'bots', p_mode: 'unico', p_referred_by: 'cafeteria-ana' });
  });

  it('muestra el aviso de límite cuando la base lo rechaza', async () => {
    sim.next = { data: null, error: { message: 'demasiadas_cotizaciones' } };
    render(<QuoteMaker plans={FALLBACK_PLANS} />);
    fireEvent.change(screen.getByLabelText(/Nombre/), { target: { value: 'Ana Pérez' } });
    fireEvent.change(screen.getByLabelText(/WhatsApp/), { target: { value: '+53 5267 8747' } });
    fireEvent.change(screen.getByLabelText(/Plan/), { target: { value: 'basica' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generar mi cotización' }));
    expect(await screen.findByText(/No pudimos crear la cotización ahora/)).toBeInTheDocument();
  });
});

describe('QuoteLookup', () => {
  it('rechaza un folio con formato incorrecto sin consultar', async () => {
    render(<QuoteLookup />);
    fireEvent.change(screen.getByLabelText('Folio'), { target: { value: 'hola' } });
    fireEvent.change(screen.getByLabelText(/Últimos 4 dígitos/), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Consultar folio' }));
    expect(await screen.findByText(/Escribe el folio como COT-AAAA-XXXXXX/)).toBeInTheDocument();
    expect(sim.calls.length).toBe(0);
  });

  it('informa del bloqueo tras demasiados intentos', async () => {
    sim.next = { data: null, error: { message: 'cotizacion_bloqueada' } };
    render(<QuoteLookup />);
    fireEvent.change(screen.getByLabelText('Folio'), { target: { value: 'COT-2026-ABCDEF' } });
    fireEvent.change(screen.getByLabelText(/Últimos 4 dígitos/), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Consultar folio' }));
    await waitFor(() => expect(screen.getByText(/Se bloqueó la consulta/)).toBeInTheDocument());
  });

  it('muestra la cotización cuando el folio y los dígitos coinciden', async () => {
    sim.next = {
      data: [{ folio: 'COT-2026-ABCDEF', plan_name: 'Web Básica', payment_mode: 'cuotas', cycle: 'mensual', total_cup: 12000, first_payment_cup: 12000, periodic_cup: 1250, expires_at: future, expired: false }],
      error: null,
    };
    render(<QuoteLookup />);
    fireEvent.change(screen.getByLabelText('Folio'), { target: { value: 'cot-2026 abcdef' } });
    fireEvent.change(screen.getByLabelText(/Últimos 4 dígitos/), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Consultar folio' }));
    expect(await screen.findByText('COT-2026-ABCDEF')).toBeInTheDocument();
    expect(sim.calls[0].args).toEqual({ p_folio: 'COT-2026-ABCDEF', p_last4: '1234' });
  });
});
