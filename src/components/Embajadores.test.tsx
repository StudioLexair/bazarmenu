import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const sim = vi.hoisted(() => ({
  user: null as null | { id: string; email: string },
  profile: null as null | Record<string, unknown>,
  referrals: [] as Array<Record<string, unknown>>,
}));

vi.mock('../lib/collab', async (orig) => ({
  ...(await orig<typeof import('../lib/collab')>()),
  currentUser: async () => sim.user,
  onAuthChange: () => () => undefined,
  signOut: async () => undefined,
}));

vi.mock('../lib/ambassadors', async (orig) => ({
  ...(await orig<typeof import('../lib/ambassadors')>()),
  loadMyAmbassador: async () => sim.profile,
  listMyReferrals: async () => sim.referrals,
}));

import { EmbajadoresPage } from './Embajadores';
import { EmbajadoresTeaser } from './EmbajadoresTeaser';
import { cumulativeCommissionCup } from './RankBadge';

afterEach(() => {
  sim.user = null;
  sim.profile = null;
  sim.referrals = [];
});

const EMOJI = /\p{Emoji_Presentation}|\u200d|\ufe0f/u;

describe('página de embajadores', () => {
  it('documenta rangos, regla de cobro, método de pago y seguimiento, sin emojis', async () => {
    const { container } = render(<EmbajadoresPage />);
    expect(await screen.findByRole('heading', { name: 'Escala de rangos' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Regla de cobro' })).toBeTruthy();
    expect(screen.getByText(/únicamente cuando el cliente referido contrata y realiza el pago real/)).toBeTruthy();
    expect(screen.getByText(/Tarjeta CUP o Transfermóvil/)).toBeTruthy();
    expect(screen.getByText('Cliente pagó (comisión aprobada)')).toBeTruthy();
    const ladder = screen.getByRole('list', { name: /Rangos/ });
    expect(within(ladder).getByText('6.000 CUP')).toBeTruthy();
    expect(within(ladder).getByText('10.000 CUP')).toBeTruthy();
    expect(EMOJI.test(container.textContent ?? '')).toBe(false);
  });

  it('sin sesión muestra el acceso al final por debajo de la guía y no pide la tarjeta completa', async () => {
    const { container } = render(<EmbajadoresPage />);
    const access = await screen.findByRole('heading', { name: 'Entra o regístrate como embajador' });
    const guide = container.querySelector('#guia-programa');
    const accessSection = container.querySelector('#acceso');
    expect(guide && accessSection).toBeTruthy();
    expect(Boolean(guide!.compareDocumentPosition(accessSection!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(access).toBeTruthy();
    expect(screen.queryByLabelText(/número de tarjeta/i)).toBeNull();
  });

  it('con sesión muestra el panel por encima de la guía', async () => {
    sim.user = { id: 'u1', email: 'ana@example.com' };
    sim.profile = {
      code: 'EMB-ABC234', full_name: 'Ana Embajadora', status: 'activo', phone: '+53 5267 8747',
      holder: 'Ana Pérez', last4: '9012', referrals: 0, leads: 0, visits: 0, visitors: 0,
    };
    const { container } = render(<EmbajadoresPage />);
    await screen.findByText('Rango 1 · Inicial');
    const guide = container.querySelector('#guia-programa');
    const accessSection = container.querySelector('#acceso');
    expect(guide && accessSection).toBeTruthy();
    expect(Boolean(accessSection!.compareDocumentPosition(guide!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });

  it('Cómo funciona, Método de pago y Seguimiento de cliente son interactivos y sin emojis', async () => {
    const { container } = render(<EmbajadoresPage />);
    await screen.findByRole('heading', { name: 'Cómo funciona' });

    const imgAntes = container.querySelector('.amb-how-stage__img') as HTMLImageElement;
    expect(imgAntes.getAttribute('src')).toBe('/brand/embajadores/paso-1.webp');
    fireEvent.click(screen.getByRole('button', { name: /Comparte/i }));
    const imgDespues = container.querySelector('.amb-how-stage__img') as HTMLImageElement;
    expect(imgDespues.getAttribute('src')).toBe('/brand/embajadores/paso-2.webp');

    const pagoList = screen.getByRole('list', { name: 'Formas de cobro' });
    expect(pagoList.querySelectorAll('svg.amb-pay-icon').length).toBe(2);

    const pipe = screen.getByRole('list', { name: /Etapas del seguimiento/i });
    fireEvent.click(within(pipe).getByRole('button', { name: /Cliente pagó/i }));
    expect(screen.getByText('Comisión desbloqueada')).toBeTruthy();
    expect(EMOJI.test(container.textContent ?? '')).toBe(false);
  });

  it('con sesión y perfil muestra rango, progreso, enlace y clientes', async () => {
    sim.user = { id: 'u1', email: 'ana@example.com' };
    sim.profile = {
      code: 'EMB-ABC234', full_name: 'Ana Embajadora', status: 'activo', phone: '+53 5267 8747',
      holder: 'Ana Pérez', last4: '9012', referrals: 4, leads: 2, visits: 7, visitors: 5,
    };
    sim.referrals = [
      { id: 'r1', client_name: 'Cliente Uno', client_business: 'Cafetería', note: null, stage: 4, paid_at: '2026-10-01T00:00:00Z', commission_cup: 3000, transfer_sent_at: null, created_at: '2026-09-30T00:00:00Z' },
      { id: 'r2', client_name: 'Cliente Dos', client_business: null, note: null, stage: 4, paid_at: '2026-10-02T00:00:00Z', commission_cup: 3000, transfer_sent_at: '2026-10-03T00:00:00Z', created_at: '2026-10-01T00:00:00Z' },
      { id: 'r3', client_name: 'Cliente Tres', client_business: null, note: null, stage: 3, paid_at: null, commission_cup: null, transfer_sent_at: null, created_at: '2026-10-04T00:00:00Z' },
    ];
    render(<EmbajadoresPage />);
    expect(await screen.findByText('Rango 1 · Inicial')).toBeTruthy();
    // Los referidos llegan después del perfil: esperamos a que el progreso se recalcule.
    expect(await screen.findByText(/Te faltan 1 para Bronce/)).toBeTruthy();
    const bar = screen.getByRole('progressbar', { name: /Progreso hacia Bronce/ });
    expect(bar.getAttribute('aria-valuenow')).toBe('67');
    const link = screen.getByLabelText('Tu enlace de referido') as HTMLInputElement;
    expect(link.value).toBe('https://studiolexair.ddns.net/?ref=EMB-ABC234');
    expect(await screen.findByText('Cliente Uno')).toBeTruthy();
    expect(screen.getByText('Comisión aprobada').nextSibling?.textContent).toBe('6.000 CUP');
    expect(screen.getByText('Transferido').nextSibling?.textContent).toBe('3.000 CUP');
    expect(screen.getByText('Visitas al enlace').nextSibling?.textContent).toBe('7');
    expect(screen.getByText('Personas distintas').nextSibling?.textContent).toBe('5');
    expect(screen.getByText('Pendiente de transferir').nextSibling?.textContent).toBe('3.000 CUP');
    // Datos de cobro: solo últimos 4 dígitos de la tarjeta y del teléfono.
    expect(screen.getByText('•••• •••• •••• 9012')).toBeTruthy();
    expect(screen.queryByText(/5267 8747/)).toBeNull();
    expect(screen.getByText('•••• 8747')).toBeTruthy();
  });

  it('sin perfil ofrece el registro con campo de últimos 4 dígitos', async () => {
    sim.user = { id: 'u2', email: 'nuevo@example.com' };
    sim.profile = null;
    render(<EmbajadoresPage />);
    expect(await screen.findByRole('heading', { name: 'Completa tu registro' })).toBeTruthy();
    const card = screen.getByLabelText(/Número de tarjeta CUP/) as HTMLInputElement;
    expect(card).toBeTruthy();
    expect(card.getAttribute('autocomplete')).toBe('off');
    expect(screen.getByLabelText(/Teléfono/)).toBeTruthy();
  });

  it('el simulador interactivo calcula comisiones acumuladas y sube de rango', async () => {
    expect(cumulativeCommissionCup(0)).toBe(0);
    expect(cumulativeCommissionCup(3)).toBe(19000);
    expect(cumulativeCommissionCup(15)).toBe(120000);

    render(<EmbajadoresPage />);
    expect(await screen.findByText('Nivel 2 · Bronce')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Máximo Élite/i }));
    expect(screen.getByText('Nivel 5 · Máximo Élite')).toBeTruthy();
    expect(screen.getByText('120.000 CUP')).toBeTruthy();
  });

  it('el bloque resumen de portada permite simular rangos sin emojis', () => {
    const { container } = render(
      <MemoryRouter>
        <EmbajadoresTeaser />
      </MemoryRouter>,
    );
    expect(screen.getByText(/6\.000 a 10\.000 CUP/)).toBeTruthy();
    expect(screen.getByText('Nivel 2 · Bronce')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Sumar un cliente/i }));
    expect(screen.getByText(/4 clientes pagados/)).toBeTruthy();
    expect(EMOJI.test(container.textContent ?? '')).toBe(false);
  });
});
