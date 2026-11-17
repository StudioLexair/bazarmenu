import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sim = vi.hoisted(() => ({
  user: null as null | { id: string; email: string },
  projects: [] as Array<Record<string, unknown>>,
  analytics: null as null | Record<string, unknown>,
  requests: [] as Array<Record<string, unknown>>,
}));

vi.mock('../../lib/collab', async (orig) => ({
  ...(await orig<typeof import('../../lib/collab')>()),
  currentUser: async () => sim.user,
  onAuthChange: () => () => undefined,
  signOut: async () => {
    sim.user = null;
  },
  signIn: async () => {
    sim.user = { id: 'c1', email: 'cliente@negocio.cu' };
  },
  loadMyProjects: async () => sim.projects,
  loadAnalytics: async () => sim.analytics,
  loadMyRequests: async () => sim.requests,
}));

import { ColaboradoresPage } from '../Colaboradores';
import { CollaboratorPortalPage } from './CollaboratorPortalPage';

const EMOJI = /\p{Emoji_Presentation}|\u200d|\ufe0f/u;

function Where() {
  const loc = useLocation();
  return <span data-testid="where">{loc.pathname + loc.hash}</span>;
}

const SAMPLE_PROJECT = {
  link_id: 'lnk-1',
  business_name: 'PequeModas',
  project: {
    slug: 'pequemodas',
    title: 'PequeModas-Juguetería',
    description: 'Catálogo infantil en CUP y USD',
    project_url: 'https://pequemodas.vercel.app/',
    image_url: null,
    category: 'Catálogo Avanzado',
    tags: [],
    note: null,
    embeddable: true,
    featured: true,
    active: true,
  },
  plan: { code: 'avanzada', name: 'Web Avanzada', price_cup: 45000 },
  phase: 3,
  phase_name: 'Revisión y capacitación',
  progress_percent: 75,
  payment: { status: 'parcial', paid_cup: 22500, total_cup: 45000 },
  maintenance_active: false,
  revisions: { used: 1, total: 3 },
  deliverables: { unlocked: false, apk_download_url: null, notes: '' },
  counters: { views: 120, whatsapp_clicks: 18 },
  updated_at: '2026-11-17T00:00:00Z',
};

const SAMPLE_ANALYTICS = {
  views: 120,
  whatsapp_clicks: 18,
  repo_opens: 9,
  devices: { mobile: 90, tablet: 6, desktop: 24 },
  daily: [
    { day: '2026-11-15', views: 50, whatsapp: 8, repo: 4 },
    { day: '2026-11-16', views: 70, whatsapp: 10, repo: 5 },
  ],
};

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  sim.user = null;
  sim.projects = [];
  sim.analytics = null;
  sim.requests = [];
  localStorage.clear();
});

describe('portal dedicado de colaboradores (/colaboradores/panel)', () => {
  it('al iniciar sesión desde /colaboradores redirige automáticamente a /colaboradores/panel', async () => {
    sim.projects = [SAMPLE_PROJECT];
    sim.analytics = SAMPLE_ANALYTICS;
    let fakeNow = 1_700_000_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => fakeNow);

    try {
      render(
        <MemoryRouter initialEntries={['/colaboradores']}>
          <Routes>
            <Route path="/colaboradores" element={<ColaboradoresPage />} />
            <Route path="/colaboradores/panel" element={<CollaboratorPortalPage />} />
          </Routes>
          <Where />
        </MemoryRouter>,
      );

      expect(await screen.findByRole('heading', { name: 'Entra a tu portal' })).toBeInTheDocument();
      fakeNow += 5000;
      fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'cliente@negocio.cu' } });
      fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: '12345678' } });
      fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

      await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/colaboradores/panel'));
      expect(await screen.findByRole('heading', { name: 'PequeModas' })).toBeInTheDocument();
      expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('con sesión activa en /colaboradores (sin #como-empezar) abre directo /colaboradores/panel y permite navegar las secciones', async () => {
    sim.user = { id: 'c1', email: 'cliente@negocio.cu' };
    sim.projects = [SAMPLE_PROJECT];
    sim.analytics = SAMPLE_ANALYTICS;
    sim.requests = [
      { id: 'r1', request_type: 'ajuste', title: 'Cambiar horario', description: '', status: 'completado', created_at: '2026-11-16T10:00:00Z' },
    ];

    const { container } = render(
      <MemoryRouter initialEntries={['/colaboradores']}>
        <Routes>
          <Route path="/colaboradores" element={<ColaboradoresPage />} />
          <Route path="/colaboradores/panel" element={<CollaboratorPortalPage />} />
        </Routes>
        <Where />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/colaboradores/panel'));
    expect(await screen.findByRole('heading', { name: 'PequeModas' })).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('18')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Analíticas' }));
    expect(await screen.findByRole('heading', { name: 'Analíticas de los últimos 14 días' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Kit QR' }));
    expect(await screen.findByRole('heading', { name: 'Kit digital: código QR' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Estado y entrega' }));
    expect(await screen.findByRole('heading', { name: 'Estado del proyecto' })).toBeInTheDocument();
    expect(screen.getByText(/Se desbloquea al completar el pago total/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ajustes y mejoras/i }));
    expect(await screen.findByRole('heading', { name: 'Ajustes y solicitudes' })).toBeInTheDocument();
    expect(screen.getByText('Cambiar horario')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Vincular proyecto' }));
    expect(await screen.findByRole('heading', { name: 'Vincular otro proyecto' })).toBeInTheDocument();
    expect(EMOJI.test(container.textContent ?? '')).toBe(false);
  });

  it('con sesión en /colaboradores#como-empezar muestra acceso puente al panel por encima de la guía', async () => {
    sim.user = { id: 'c1', email: 'cliente@negocio.cu' };
    sim.projects = [SAMPLE_PROJECT];
    sim.analytics = SAMPLE_ANALYTICS;

    render(
      <MemoryRouter initialEntries={['/colaboradores#como-empezar']}>
        <Routes>
          <Route path="/colaboradores" element={<ColaboradoresPage />} />
          <Route path="/colaboradores/panel" element={<CollaboratorPortalPage />} />
        </Routes>
        <Where />
      </MemoryRouter>,
    );

    await screen.findByRole('button', { name: 'Ir a mi panel de colaborador' });
    expect(screen.getByTestId('where')).toHaveTextContent('/colaboradores#como-empezar');

    fireEvent.click(screen.getByRole('button', { name: 'Ir a mi panel de colaborador' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/colaboradores/panel'));
    expect(await screen.findByRole('heading', { name: 'PequeModas' })).toBeInTheDocument();
  });
});
