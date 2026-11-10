import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('../../lib/supabase', () => ({ getSupabase: () => null, SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'pk_test' }));

import { ColaboradoresPage } from '../Colaboradores';
import { BotSimulator } from '../BotSimulator';
import { ProposalPage } from '../../ProposalPage';
import { DeviceRing, TrendChart, PhaseTimeline } from './Charts';
import { RequestForm, upsellFor } from './Support';
import { paidPercent, paymentLabel } from './format';
import { repoProjectFromSummary } from '../../data/useCollab';
import { slugifyLocal } from '../../admin/ClientsAdmin';

beforeEach(() => {
  vi.stubGlobal('open', vi.fn());
});

describe('mejoras sugeridas', () => {
  it('el plan básico sugiere bot, sistema y mantenimiento', () => {
    const titles = upsellFor('basica', false).map((u) => u.id);
    expect(titles).toEqual(['bot', 'sistema', 'mantenimiento']);
  });
  it('el plan con sistema solo ofrece mantenimiento si no lo tiene', () => {
    expect(upsellFor('sistema', true)).toEqual([]);
    expect(upsellFor('sistema', false).map((u) => u.id)).toEqual(['mantenimiento']);
  });
  it('el plan con bots no repite el bot', () => {
    expect(upsellFor('bots', true).map((u) => u.id)).toEqual(['sistema']);
  });
});

describe('formato de pagos', () => {
  it('calcula el porcentaje pagado y lo acota', () => {
    expect(paidPercent(0, 0)).toBe(0);
    expect(paidPercent(17000, 34000)).toBe(50);
    expect(paidPercent(90000, 34000)).toBe(100);
  });
  it('usa etiquetas en español', () => {
    expect(paymentLabel('pagado_total')).toBe('Pagado en su totalidad');
    expect(paymentLabel(undefined)).toBe('Sin datos');
  });
});

describe('utilidades de proyecto y admin', () => {
  it('convierte un resumen en proyecto del visor', () => {
    const p = repoProjectFromSummary({ slug: 'demo-1', title: 'Demo', description: 'x', project_url: 'https://a.example', image_url: null, embeddable: true });
    expect(p.slug).toBe('demo-1');
    expect(p.active).toBe(true);
    expect(p.tags).toEqual([]);
  });
  it('genera enlaces de propuesta válidos', () => {
    expect(slugifyLocal('Café La Esquina Nº 5')).toBe('cafe-la-esquina-n-5');
    expect(/^[a-z0-9-]{2,60}$/.test(slugifyLocal('Café La Esquina Nº 5'))).toBe(true);
  });
});

describe('gráficas', () => {
  it('muestra "sin datos" cuando no hay visitas', () => {
    render(<DeviceRing devices={{ mobile: 0, tablet: 0, desktop: 0 }} />);
    expect(screen.getByRole('img', { name: 'Sin visitas todavía' })).toBeInTheDocument();
  });
  it('resume la tendencia en el texto alternativo', () => {
    const daily = [
      { day: '2026-10-01', views: 3, whatsapp: 1, repo: 0 },
      { day: '2026-10-02', views: 5, whatsapp: 2, repo: 1 },
    ];
    render(<TrendChart daily={daily} />);
    expect(screen.getByRole('img', { name: /8 visitas y 3 clics/ })).toBeInTheDocument();
  });
  it('la línea de tiempo marca la fase actual', () => {
    render(<PhaseTimeline phase={2} progress={40} />);
    expect(screen.getByRole('list', { name: /Fase 2 de 4: Desarrollo, 40 % completado/ })).toBeInTheDocument();
  });
});

describe('solicitudes', () => {
  it('no envía un título demasiado corto y avisa', async () => {
    const user = userEvent.setup();
    render(<RequestForm linkId="00000000-0000-0000-0000-000000000000" businessName="Negocio" />);
    await user.type(screen.getByLabelText('Título'), 'ab');
    await user.click(screen.getByRole('button', { name: 'Enviar solicitud' }));
    expect(screen.getByRole('alert')).toHaveTextContent('al menos 3 caracteres');
    expect(window.open).not.toHaveBeenCalled();
  });
});

describe('simulador de bot', () => {
  it('responde al pulsar un producto y calcula el total', async () => {
    const user = userEvent.setup();
    render(<BotSimulator />);
    await user.click(screen.getByRole('button', { name: 'Ver productos' }));
    const add = await screen.findByRole('button', { name: /Añadir Pizza mediana/ }, { timeout: 2000 });
    await user.click(add);
    await waitFor(() => expect(screen.getByText(/Total: 650 CUP/)).toBeInTheDocument(), { timeout: 2000 });
    expect(screen.getByRole('group', { name: 'Opciones rápidas' })).toBeInTheDocument();
  });

  it('cambiar de tipo de negocio reinicia el carrito', async () => {
    const user = userEvent.setup();
    render(<BotSimulator />);
    await user.click(screen.getByRole('tab', { name: /Tienda/ }));
    expect(screen.getByRole('log')).toHaveTextContent('Ropa Habana');
    expect(screen.getByText('Aún no has añadido nada. Pulsa un producto en el chat.')).toBeInTheDocument();
  });
});

describe('páginas del portal sin base de datos', () => {
  it('muestra el acceso con pestañas y valida el correo', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/colaboradores']}>
        <ColaboradoresPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Entra a tu portal' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Crear cuenta' }));
    // El registro profesional deshabilita el envío hasta que todos los campos sean válidos.
    expect(screen.getByRole('button', { name: 'Crear cuenta' })).toBeDisabled();
    expect(screen.getByLabelText(/WhatsApp, 8 dígitos/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/WhatsApp, 8 dígitos/), '1234');
    await user.tab();
    expect(await screen.findByText('Son 8 dígitos y empiezan por 5.')).toBeInTheDocument();
  });

  it('valida el formato del código de vinculación', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ColaboradoresPage />
      </MemoryRouter>,
    );
    await user.type(await screen.findByLabelText('Correo'), 'cliente@example.com');
    await user.type(screen.getByLabelText('Contraseña'), '12345678');
    fireEvent.change(screen.getAllByPlaceholderText('LEX-XXXX-XXXX')[0], { target: { value: 'LEX-12' } });
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('LEX-XXXX-XXXX');
  });

  it('una propuesta sin datos muestra el aviso y no se indexa', async () => {
    render(
      <MemoryRouter initialEntries={['/para/no-existe']}>
        <Routes>
          <Route path="/para/:slug" element={<ProposalPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Esta propuesta no está disponible' }, { timeout: 6000 })).toBeInTheDocument();
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
  }, 8000);
});
