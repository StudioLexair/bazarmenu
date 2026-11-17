import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const sim = vi.hoisted(() => ({
  user: null as null | { id: string; email: string },
  upserts: [] as Array<{ table: string; payload: unknown }>,
  tiersSetting: null as unknown,
}));

function makeQuery(table: string) {
  let keyFilter: string | null = null;
  const resolveRows = () => {
    if (table === 'profiles') return { data: sim.user ? { role: 'ADMIN' } : null, error: null };
    if (table === 'web_site_settings' && keyFilter === 'ambassador_tiers') {
      return { data: sim.tiersSetting ? { value: sim.tiersSetting } : null, error: null };
    }
    return { data: [], error: null };
  };
  const q: Record<string, unknown> = {
    select: () => q,
    eq: (col: string, val: unknown) => {
      if (col === 'key') keyFilter = String(val);
      return q;
    },
    in: () => q,
    not: () => q,
    order: () => q,
    limit: () => q,
    abortSignal: () => q,
    maybeSingle: () => Promise.resolve(resolveRows()),
    upsert: (payload: unknown) => {
      sim.upserts.push({ table, payload });
      return Promise.resolve({ data: null, error: null });
    },
    then: (onFulfilled: (val: unknown) => unknown) => Promise.resolve(resolveRows()).then(onFulfilled),
  };
  return q;
}

vi.mock('./lib/supabase', () => ({
  getSupabase: () => ({
    auth: {
      getUser: async () => ({ data: { user: sim.user } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => undefined,
    },
    from: (table: string) => makeQuery(table),
    rpc: () => Object.assign(Promise.resolve({ data: [], error: null }), { abortSignal: () => Promise.resolve({ data: [], error: null }) }),
  }),
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'test',
}));

import { AdminPage } from './AdminPage';

beforeEach(() => {
  sim.user = null;
  sim.upserts.length = 0;
  sim.tiersSetting = null;
  localStorage.clear();
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 });
});

describe('panel /admin', () => {
  it('sin sesión muestra el acceso privado', async () => {
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Acceso privado' })).toBeInTheDocument();
    expect(screen.getByLabelText('Correo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument();
  });

  it('con sesión muestra barra lateral con hamburguesa que se contrae/expande y resumen ejecutivo', async () => {
    sim.user = { id: 'adm-1', email: 'yolexis@studiolexair.cu' };
    const { container } = render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Centro de control StudioLexair' })).toBeInTheDocument();
    const shell = container.querySelector('.adm-shell');
    expect(shell?.classList.contains('is-sidebar-open')).toBe(true);

    const burger = screen.getByRole('button', { name: 'Contraer menú lateral' });
    fireEvent.click(burger);
    expect(shell?.classList.contains('is-sidebar-collapsed')).toBe(true);
    expect(screen.getByRole('button', { name: 'Expandir menú lateral' })).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Expandir menú lateral' }));
    expect(shell?.classList.contains('is-sidebar-open')).toBe(true);
  });

  it('permite editar y guardar en vivo los 5 rangos de embajadores desde /admin', async () => {
    sim.user = { id: 'adm-1', email: 'yolexis@studiolexair.cu' };
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: 'Centro de control StudioLexair' });
    fireEvent.click(screen.getByRole('button', { name: /Ajustar rangos/i }));

    expect(await screen.findByRole('heading', { name: 'Escala oficial de 5 rangos y comisiones (CUP)' })).toBeInTheDocument();
    const eliteCup = screen.getByLabelText('Comisión en CUP para rango 5') as HTMLInputElement;
    expect(eliteCup.value).toBe('10000');

    fireEvent.change(eliteCup, { target: { value: '12000' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar rangos en vivo/i }));

    expect(await screen.findByText(/Escala de rangos guardada en vivo/)).toBeInTheDocument();
    expect(sim.upserts).toHaveLength(1);
    expect(sim.upserts[0].table).toBe('web_site_settings');
    const saved = (sim.upserts[0].payload as { key: string; value: Array<{ rank: number; cup: number }> });
    expect(saved.key).toBe('ambassador_tiers');
    expect(saved.value).toHaveLength(5);
    expect(saved.value[4].cup).toBe(12000);
  });
});
