import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const sim = vi.hoisted(() => ({
  user: null as null | { id: string; email: string },
  upserts: [] as Array<{ table: string; payload: unknown }>,
  inserts: [] as Array<{ table: string; payload: unknown }>,
  tiersSetting: null as unknown,
  hoverPc: false,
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

vi.mock('./lib/supabase', () => ({
  getSupabase: () => ({
    auth: {
      getUser: async () => ({ data: { user: sim.user } }),
      getSession: async () => ({ data: { session: sim.user ? { access_token: 'adm-jwt' } : null } }),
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

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  sim.user = null;
  sim.upserts.length = 0;
  sim.inserts.length = 0;
  sim.tiersSetting = null;
  sim.hoverPc = false;
  localStorage.clear();
  Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 });
  window.matchMedia = ((query: string) => ({
    matches: sim.hoverPc && query.includes('hover: hover'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  vi.restoreAllMocks();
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

  it('en dispositivos táctiles o sin puntero fino permite contraer/expandir con el botón hamburguesa', async () => {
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

  it('en PC con ratón inicia colapsado automáticamente, se expande al pasar el cursor y se cierra al salir', async () => {
    sim.hoverPc = true;
    sim.user = { id: 'adm-1', email: 'yolexis@studiolexair.cu' };
    const { container } = render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Centro de control StudioLexair' })).toBeInTheDocument();
    const shell = container.querySelector('.adm-shell');
    const sidebar = container.querySelector('#adm-sidebar') as HTMLElement;

    expect(shell?.classList.contains('is-sidebar-collapsed')).toBe(true);
    expect(shell?.classList.contains('is-hover-pc')).toBe(true);

    fireEvent.mouseEnter(sidebar);
    expect(shell?.classList.contains('is-sidebar-open')).toBe(true);

    fireEvent.mouseLeave(sidebar);
    expect(shell?.classList.contains('is-sidebar-collapsed')).toBe(true);

    // El botón hamburguesa en PC permite fijar abierto o soltar el panel
    fireEvent.click(screen.getByRole('button', { name: 'Expandir menú lateral' }));
    expect(shell?.classList.contains('is-sidebar-open')).toBe(true);
    fireEvent.mouseLeave(sidebar);
    expect(shell?.classList.contains('is-sidebar-open')).toBe(true);
  });

  it('permite editar, multiplicar x2, deshacer y guardar en vivo los 5 rangos de embajadores', async () => {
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
    const undoBtn = screen.getByRole('button', { name: /Deshacer/i });
    expect(eliteCup.value).toBe('10000');
    expect(undoBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Multiplicar x2 actual' }));
    expect(eliteCup.value).toBe('20000');
    expect(undoBtn).not.toBeDisabled();

    fireEvent.click(undoBtn);
    expect(eliteCup.value).toBe('10000');
    expect(undoBtn).toBeDisabled();

    fireEvent.change(eliteCup, { target: { value: '12000' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar rangos en vivo/i }));

    expect(await screen.findByText(/Escala de rangos guardada en vivo/)).toBeInTheDocument();
    expect(sim.upserts).toHaveLength(1);
    const saved = (sim.upserts[0].payload as { key: string; value: Array<{ rank: number; cup: number }> });
    expect(saved.key).toBe('ambassador_tiers');
    expect(saved.value).toHaveLength(5);
    expect(saved.value[4].cup).toBe(12000);
  });

  it('muestra la nueva consola Bases y límites con Supabase, Cloudflare D1 y topes reales', async () => {
    sim.user = { id: 'adm-1', email: 'yolexis@studiolexair.cu' };
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          generatedAt: '2026-11-17T02:00:00Z',
          supabase: {
            ok: true,
            error: null,
            plan: 'free',
            project: { ref: 'ywrspyrplgwxkwdboaiz', name: 'Studio Lexair', region: 'us-west-2', status: 'ACTIVE_HEALTHY', postgresVersion: '17.6' },
            database: {
              usedBytes: 38489235,
              limitBytes: 524288000,
              connections: 12,
              cacheHitPct: 99.99,
              tables: [{ schema: 'public', name: 'web_projects', totalBytes: 65536, dataBytes: 8192, indexBytes: 49152, rows: 9 }],
            },
            storage: { usedBytes: 0, limitBytes: 1073741824, objectsCount: 0, buckets: [{ id: 'avatars', name: 'avatars', public: true, objects: 0, bytes: 0 }] },
            auth: { users: 2, activeSessions: 1, mauLimit: 50000 },
            requests: { totalWindow: 39021, last24h: { rest: 1200, auth: 4, realtime: 0, storage: 0 }, last24hTotal: 1204 },
            functions: [{ slug: 'admin-infra-metrics', status: 'ACTIVE', version: 3, updatedAt: 1794880794 }],
            limits: { plan: 'Free ($0/mes)', databaseMb: 500, storageGb: 1, egressGb: 5, cachedEgressGb: 5, authMau: 50000, edgeFunctionInvocationsMonth: 500000, realtimeConcurrent: 200, inactivityPauseDays: 7 },
          },
          cloudflare: {
            ok: true,
            error: null,
            account: { id: '46f1f1c0', name: 'Studio Lexair', plan: 'Free / Standard' },
            d1: {
              databases: [
                {
                  uuid: 'bb44e9db-c866-4cc4-8741-280791b17abc',
                  name: 'lexair-shard-01',
                  version: 'production',
                  region: 'WNAM',
                  numTables: 2,
                  fileSizeBytes: 32768,
                  createdAt: '2026-11-10T19:11:44.917Z',
                  stats24h: { readQueries: 10, writeQueries: 2, rowsRead: 12, rowsWritten: 4 },
                  stats30d: { readQueries: 130, writeQueries: 9, rowsRead: 137, rowsWritten: 17 },
                },
              ],
              count: 10,
              limitCount: 10,
              totalBytes: 327680,
              accountLimitBytes: 5368709120,
              perDbLimitBytes: 524288000,
              rowsRead24h: 120,
              rowsReadDailyLimit: 5000000,
              rowsWritten24h: 14,
              rowsWrittenDailyLimit: 100000,
              queries30d: 1364,
            },
            pages: {
              projectName: 'studiolexair',
              subdomain: 'studiolexair.pages.dev',
              domains: [{ name: 'studiolexair.ddns.net', status: 'active', ssl: 'active', ca: 'google' }],
              buildsThisMonth: 48,
              buildsMonthlyLimit: 500,
              functionsRequests24h: 0,
              functionsErrors24h: 0,
              functionsDailyLimit: 100000,
              recentDeployments: [],
            },
            limits: { plan: 'Workers & Pages Free ($0/mes)', pagesBandwidth: 'Ilimitado (archivos estáticos)', pagesStaticRequests: 'Ilimitadas', pagesBuildsMonth: 500, pagesFilesLimit: 20000, pagesMaxFileMb: 25, pagesFunctionsReqDay: 100000, d1DatabasesLimit: 10, d1StorageTotalGb: 5, d1MaxDbMb: 500, d1RowsReadDay: 5000000, d1RowsWrittenDay: 100000 },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: 'Centro de control StudioLexair' });
    fireEvent.click(screen.getAllByRole('button', { name: /Bases y límites/i })[0]);

    expect(await screen.findByRole('heading', { name: 'Bases de datos, almacenamiento y límites reales' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Límites reales de Supabase' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Límites reales de Cloudflare' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Supabase' }));
    expect(await screen.findByText('web_projects')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Cloudflare D1 / Pages' }));
    expect(await screen.findByText('lexair-shard-01')).toBeInTheDocument();

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://example.supabase.co/functions/v1/admin-infra-metrics',
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer adm-jwt' }) }),
    );
  });

  it('permite crear un anuncio con formato, selector de proyectos y script/API externo desde /admin > Anuncios', async () => {
    sim.user = { id: 'adm-1', email: 'yolexis@studiolexair.cu' };
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: 'Centro de control StudioLexair' });
    fireEvent.click(screen.getByRole('button', { name: 'Anuncios' }));

    expect(await screen.findByRole('heading', { name: 'Anuncios' })).toBeInTheDocument();
    expect(screen.getByText(/https:\/\/studiolexair\.ddns\.net\/ads\.js/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Apps \/ API JSON/i }));
    expect(screen.getByText(/functions\/v1\/ads-feed/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Nuevo anuncio/i }));
    expect(await screen.findByRole('heading', { name: 'Nuevo anuncio' })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Ej. Stock Desk 2.0'), {
      target: { value: 'Promo PequeModas Navidad' },
    });
    fireEvent.change(screen.getByPlaceholderText('https://... o /planes'), {
      target: { value: 'https://pequemodas.vercel.app/' },
    });
    fireEvent.click(screen.getByRole('tab', { name: /URL/i }));
    fireEvent.change(screen.getByPlaceholderText('https://.../banner.webp'), {
      target: { value: 'https://studiolexair.ddns.net/portfolio/pequemodas-desktop.webp' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionados' }));
    fireEvent.click(screen.getByRole('button', { name: 'Barra' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publicar anuncio' }));

    expect(await screen.findByText(/Anuncio creado\./)).toBeInTheDocument();
    expect(sim.inserts.some((i) => i.table === 'web_ads')).toBe(true);
    const created = sim.inserts.find((i) => i.table === 'web_ads')?.payload as {
      title: string;
      placement: string;
      target_mode: string;
      frequency_mode: string;
      dedupe_across_projects: boolean;
    };
    expect(created.title).toBe('Promo PequeModas Navidad');
    expect(created.placement).toBe('banner');
    expect(created.target_mode).toBe('selected');
    expect(created.frequency_mode).toBe('once');
    expect(created.dedupe_across_projects).toBe(true);
  });

  it('verifica en vivo la conexión de proyectos en /admin > Anuncios > Conectar proyectos > Estado', async () => {
    sim.user = { id: 'adm-1', email: 'yolexis@studiolexair.cu' };
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          checked_at: '2026-11-17T05:20:00Z',
          projects: [
            {
              slug: 'pequemodas',
              title: 'PequeModas-Juguetería',
              url: 'https://pequemodas.vercel.app/',
              http_status: 200,
              code_detected: true,
              code_method: 'html',
              last_seen_at: '2026-11-17T05:10:00Z',
              last_source: 'ads.js',
              hits_count: 1,
              impressions: 1,
              unique_users: 1,
              clicks: 0,
              status: 'connected',
              detail: 'Código en HTML + 1 pers.',
            },
            {
              slug: 'menis-cake',
              title: "Meñi's Cake",
              url: 'https://menis-cake.vercel.app/',
              http_status: 200,
              code_detected: true,
              code_method: 'html',
              last_seen_at: null,
              last_source: null,
              hits_count: 0,
              impressions: 0,
              unique_users: 0,
              clicks: 0,
              status: 'code_ready',
              detail: 'Código detectado (script en HTML), sin visitas aún',
            },
            {
              slug: 'stock-desk',
              title: 'Stock Desk',
              url: 'https://stockdesk-lexair.vercel.app/',
              http_status: 200,
              code_detected: false,
              code_method: 'none',
              last_seen_at: null,
              last_source: null,
              hits_count: 0,
              impressions: 0,
              unique_users: 0,
              clicks: 0,
              status: 'missing',
              detail: 'Sin script/API detectado en portada ni pings aún',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: 'Centro de control StudioLexair' });
    fireEvent.click(screen.getByRole('button', { name: 'Anuncios' }));
    await screen.findByRole('heading', { name: 'Anuncios' });

    fireEvent.click(screen.getByRole('tab', { name: /Estado/i }));

    expect(await screen.findByText('PequeModas-Juguetería')).toBeInTheDocument();
    expect(screen.getByText('Código en HTML + 1 pers.')).toBeInTheDocument();
    expect(screen.getByText("Meñi's Cake")).toBeInTheDocument();
    expect(screen.getByText('Código listo')).toBeInTheDocument();
    expect(screen.getByText('Stock Desk')).toBeInTheDocument();
    expect(screen.getByText('Sin script/API detectado en portada ni pings aún')).toBeInTheDocument();
    expect(screen.getAllByText('Sin detectar').length).toBeGreaterThanOrEqual(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://example.supabase.co/functions/v1/ads-feed?op=verify',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('ofrece crear un anuncio tras publicar un proyecto y prellena /admin > Anuncios', async () => {
    sim.user = { id: 'adm-1', email: 'yolexis@studiolexair.cu' };
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: 'Centro de control StudioLexair' });
    fireEvent.click(screen.getAllByRole('button', { name: /Publicar proyecto/i })[0]);

    fireEvent.change(screen.getByLabelText('Enlace del proyecto (https)'), {
      target: { value: 'https://cafeteria.vercel.app/' },
    });
    fireEvent.change(screen.getByLabelText('Nombre del negocio'), {
      target: { value: 'Café Central' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar en repositorio' }));

    expect(await screen.findByText(/¿Crear anuncio para «Café Central»\?/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sí, preparar anuncio ahora' }));

    expect(await screen.findByRole('heading', { name: 'Nuevo anuncio' })).toBeInTheDocument();
    expect((screen.getByPlaceholderText('Ej. Stock Desk 2.0') as HTMLInputElement).value).toBe('Café Central');
  });
});
