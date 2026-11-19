import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const sim = vi.hoisted(() => ({
  user: { id: 'adm-1', email: 'studio.lexair@gmail.com' },
  inserts: [] as Array<{ table: string; payload: unknown }>,
}));

function makeQuery(table: string) {
  const resolveRows = () => {
    if (table === 'profiles') return { data: { role: 'ADMIN' }, error: null };
    if (table === 'web_plans') {
      return {
        data: [
          {
            code: 'basica',
            position: 1,
            name: 'Web Básica',
            subtitle: 'Presencia directa',
            price_cup: 36000,
            price_usd: 110,
            discount_percent: 0,
            discount_cup: 0,
            badge: null,
            points: ['Diseño móvil', 'WhatsApp', 'Certificado HTTPS'],
            active: true,
          },
        ],
        error: null,
      };
    }
    if (table === 'web_discount_tokens') {
      return { data: [], error: null };
    }
    if (table === 'web_contracts') {
      return {
        data: [
          { total_cup: 45000, status: 'firmado', signed_at: new Date().toISOString(), created_at: new Date().toISOString() },
        ],
        error: null,
      };
    }
    return { data: [], error: null };
  };
  const q: Record<string, unknown> = {
    select: () => q,
    eq: () => q,
    in: () => q,
    not: () => q,
    order: () => q,
    limit: () => q,
    abortSignal: () => q,
    maybeSingle: () => Promise.resolve(resolveRows()),
    upsert: () => Promise.resolve({ data: null, error: null }),
    insert: (payload: unknown) => {
      sim.inserts.push({ table, payload });
      return Promise.resolve({ data: null, error: null });
    },
    update: () => q,
    delete: () => q,
    then: (onFulfilled: (val: unknown) => unknown) => Promise.resolve(resolveRows()).then(onFulfilled),
  };
  return q;
}

vi.mock('../lib/supabase', () => ({
  getSupabase: () => ({
    auth: {
      getUser: async () => ({ data: { user: sim.user } }),
      getSession: async () => ({ data: { session: { access_token: 'adm-jwt' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => undefined,
    },
    from: (table: string) => makeQuery(table),
    rpc: () => Object.assign(Promise.resolve({ data: [], error: null }), { abortSignal: () => Promise.resolve({ data: [], error: null }) }),
  }),
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'test',
}));

import { AdminPage } from '../AdminPage';
import { AdminToastHost, notifyAdminToast } from './AdminToast';

describe('Admin Upgrade v4 · Sidebar limpio, Planes/Tokens, Publish Preview y Toast', () => {
  beforeEach(() => {
    sim.inserts.length = 0;
  });

  it('muestra Apps conectadas sin etiqueta (DB aparte), selector limpio en Planes y creador de tokens', async () => {
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Centro de control StudioLexair' })).toBeInTheDocument();
    expect(screen.getByText('Apps conectadas')).toBeInTheDocument();
    expect(screen.getAllByText('StockDesk POS').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/DB aparte/i)).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: /Planes y tasas/i })[0]);
    expect(await screen.findByRole('heading', { name: 'Planes, ingresos y tasas' })).toBeInTheDocument();
    expect(screen.getByText('Planes · Studio Lexair')).toBeInTheDocument();
    expect(screen.getByText('Planes · StockDesk')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Planes de Studio Lexair' })).toBeNull();

    const adminButtons = screen.getAllByRole('button', { name: /Administrar/i });
    fireEvent.click(adminButtons[0]);
    expect(await screen.findByRole('heading', { name: 'Planes de Studio Lexair' })).toBeInTheDocument();

    fireEvent.click(adminButtons[2]);
    expect(await screen.findByRole('heading', { name: 'Tokens de descuento personalizables' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Crear token/i }));
    await waitFor(() => expect(sim.inserts.some((i) => i.table === 'web_discount_tokens')).toBe(true));
  });

  it('muestra tarjeta en vivo y permite buscar y crear etiquetas en Publicar proyecto', async () => {
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: 'Centro de control StudioLexair' });
    fireEvent.click(screen.getAllByRole('button', { name: /Publicar proyecto/i })[0]);

    fireEvent.change(screen.getByLabelText('Nombre del negocio'), { target: { value: 'Panadería Sol' } });
    expect(screen.getByRole('heading', { name: 'Panadería Sol' })).toBeInTheDocument();

    const tagInput = screen.getByPlaceholderText(/Buscar o crear etiqueta/i);
    fireEvent.change(tagInput, { target: { value: 'PanCaliente' } });
    fireEvent.click(screen.getByRole('button', { name: /\+ Crear «PanCaliente»/i }));
    expect(screen.getAllByText(/PanCaliente/).length).toBeGreaterThanOrEqual(1);
  });

  it('AdminToastHost renderiza notificaciones al disparar notifyAdminToast', async () => {
    render(<AdminToastHost />);
    notifyAdminToast('ok', 'Cambios guardados correctamente');
    expect(await screen.findByText('Cambios guardados correctamente')).toBeInTheDocument();
  });
});
