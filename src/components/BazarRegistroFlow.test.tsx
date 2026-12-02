import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  register: vi.fn(),
  provision: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
  SUPABASE_URL: '',
  SUPABASE_PUBLISHABLE_KEY: '',
  getSupabase: () => ({ auth: { getUser: mocks.getUser } }),
}));

vi.mock('../lib/bazar', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/bazar')>();
  return {
    ...actual,
    checkBazarSlug: vi.fn(async (slug: string) => ({ slug, available: true })),
    registerBazarMerchant: mocks.register,
    provisionBazarBusiness: mocks.provision,
  };
});

import { BazarRegistroPage } from './BazarRegistroPage';

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/registro']}>
      <Routes>
        <Route path="/registro" element={<BazarRegistroPage />} />
        <Route path="/bienvenida" element={<p>Pantalla de bienvenida</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const DRAFT_KEY = 'bazar:registro:pendiente';

describe('Registro: verified e-mail first, atomic provisioning after', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mocks.getUser.mockReset();
    mocks.register.mockReset();
    mocks.provision.mockReset();
  });

  it('without a session it only requests the verification e-mail and keeps the business form locally', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null } });
    mocks.register.mockResolvedValue({ message: 'Te enviamos un enlace de verificación.' });
    renderPage();
    fireEvent.change(screen.getByLabelText('Nombre del catálogo *'), { target: { value: 'Dulces Ana' } });
    fireEvent.change(screen.getByLabelText('Teléfono / WhatsApp *'), { target: { value: '55551234' } });
    fireEvent.change(screen.getByLabelText('Correo electrónico *'), { target: { value: 'ana@correo.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña (mín. 8) *'), { target: { value: 'secreta123' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /condiciones del servicio/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Registrarme y verificar correo' }));

    expect(await screen.findByText(/Te enviamos un enlace de verificación/)).toBeInTheDocument();
    expect(mocks.register).toHaveBeenCalledTimes(1);
    expect(mocks.register.mock.calls[0][0]).toMatchObject({ email: 'ana@correo.com', password: 'secreta123', name: 'Dulces Ana',
      phone: '+53 55551234', website: '' });
    expect(typeof mocks.register.mock.calls[0][0].elapsed_ms).toBe('number');
    expect(mocks.provision).not.toHaveBeenCalled();
    const stored = window.localStorage.getItem(DRAFT_KEY) ?? '';
    expect(JSON.parse(stored)).toMatchObject({ draft: { name: 'Dulces Ana', phone: '+53 55551234' } });
    expect(stored).not.toContain('secreta123');
    expect(stored).not.toContain('ana@correo.com');
  });

  it('requires accepting terms and privacy (with their versions) before anything is sent', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null } });
    renderPage();
    expect(screen.getByRole('checkbox', { name: /versión 2026-12-01.*política de privacidad.*versión 2026-12-01/s })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Nombre del catálogo *'), { target: { value: 'Dulces Ana' } });
    fireEvent.change(screen.getByLabelText('Teléfono / WhatsApp *'), { target: { value: '55551234' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Registrarme y verificar correo' }).closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('política de privacidad');
    expect(mocks.register).not.toHaveBeenCalled();
  });

  it('after verification it resumes the draft and retries provisioning with the same request id (no duplicate business)', async () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({
      draft: { name: 'Dulces Ana', category: 'Tienda general', catalog_mode: 'bazar', country: 'Cuba', province: 'Matanzas',
        municipality: 'Cárdenas', phone: '+53 55551234' },
      requestId: 'req-verified-1', savedAt: Date.now(),
    }));
    mocks.getUser.mockResolvedValue({ data: { user: { email: 'ana@correo.com' } } });
    mocks.provision
      .mockRejectedValueOnce(new Error('Sin conexión. Tus datos siguen aquí; vuelve a pulsar cuando tengas internet.'))
      .mockResolvedValueOnce({ id: 'b1', slug: 'dulces-ana', name: 'Dulces Ana' });
    renderPage();

    expect(await screen.findByText(/Correo verificado/)).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre del catálogo *')).toHaveValue('Dulces Ana');
    expect(screen.getByLabelText('Teléfono / WhatsApp *')).toHaveValue('55551234');
    expect(screen.queryByLabelText('Contraseña (mín. 8) *')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /condiciones del servicio/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Crear mi negocio' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');
    fireEvent.click(screen.getByRole('button', { name: 'Crear mi negocio' }));

    expect(await screen.findByText('Pantalla de bienvenida')).toBeInTheDocument();
    expect(mocks.provision).toHaveBeenCalledTimes(2);
    expect(mocks.provision.mock.calls[0][1]).toBe('req-verified-1');
    expect(mocks.provision.mock.calls[1][1]).toBe('req-verified-1');
    expect(mocks.provision.mock.calls[1][0]).toMatchObject({ name: 'Dulces Ana', province: 'Matanzas', municipality: 'Cárdenas', phone: '+53 55551234' });
    expect(mocks.register).not.toHaveBeenCalled();
    await waitFor(() => expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull());
  });
});

describe('Bienvenida does not promise a second welcome bonus', () => {
  it('additional businesses (bono=0) are told the bonus is once per account', async () => {
    const { BazarBienvenidaPage } = await import('./BazarBienvenidaPage');
    render(
      <MemoryRouter initialEntries={['/bienvenida?s=segunda&n=Segunda&bono=0']}>
        <BazarBienvenidaPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/sin bono de bienvenida/)).toBeInTheDocument();
    expect(screen.getByText(/una sola vez por cuenta/)).toBeInTheDocument();
    expect(screen.queryByText(/7,000 BAZ/)).not.toBeInTheDocument();
  });
});
