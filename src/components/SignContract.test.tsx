import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ContractView } from '../lib/contracts';

vi.mock('../lib/contracts', async (orig) => {
  const real = await orig<typeof import('../lib/contracts')>();
  return { ...real, fetchContract: vi.fn(), signContract: vi.fn() };
});

import { fetchContract, signContract } from '../lib/contracts';
import { SignContractPage } from './SignContract';

const VIEW: ContractView = {
  contractNumber: 'ACU-2026-ABCD',
  clientName: 'Ana Pérez',
  planName: 'Plan 1 · Web Básica',
  totalCup: 36000,
  advanceCup: 18000,
  scope: ['Diseño de la web', 'Formulario de contacto'],
  phases: [{ name: 'Diseño', days: 5 }],
  timeline: 'La fecha se escribe en el acuerdo.',
  warranty: 'Garantía de prueba.',
  contentHash: 'a'.repeat(64),
  status: 'borrador',
  signerName: null,
  signedAt: null,
  signatureHash: null,
};

function renderAt(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/contrato/${id}`]}>
      <Routes>
        <Route path="/contrato/:id" element={<SignContractPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('página de firma /contrato/:id', () => {
  beforeEach(() => {
    // jsdom no implementa canvas: el recuadro de firma trata el contexto nulo sin fallar.
    HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
    vi.mocked(fetchContract).mockReset();
    vi.mocked(signContract).mockReset();
  });

  it('un identificador inválido muestra que el contrato no existe, sin consultar', async () => {
    renderAt('no-es-un-id');
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(fetchContract).not.toHaveBeenCalled();
  });

  it('muestra alcance, plazos, garantía y anticipo del contrato', async () => {
    vi.mocked(fetchContract).mockResolvedValue(VIEW);
    renderAt('123e4567-e89b-42d3-a456-426614174000');
    expect(await screen.findByRole('heading', { name: 'Contrato ACU-2026-ABCD' })).toBeTruthy();
    expect(screen.getByText('Diseño de la web')).toBeTruthy();
    expect(screen.getByText('Garantía de prueba.')).toBeTruthy();
    // Anticipo y saldo son iguales con el 50 %.
    expect(screen.getAllByText('18.000 CUP')).toHaveLength(2);
  });

  it('firmar sin dibujar la firma muestra un aviso y no envía nada', async () => {
    vi.mocked(fetchContract).mockResolvedValue(VIEW);
    renderAt('123e4567-e89b-42d3-a456-426614174000');
    await screen.findByRole('heading', { name: 'Contrato ACU-2026-ABCD' });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Firmar y Confirmar Acuerdo' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Dibuja tu firma/);
    expect(signContract).not.toHaveBeenCalled();
  });

  it('sin marcar la casilla de lectura no envía la firma', async () => {
    vi.mocked(fetchContract).mockResolvedValue(VIEW);
    renderAt('123e4567-e89b-42d3-a456-426614174000');
    await screen.findByRole('heading', { name: 'Contrato ACU-2026-ABCD' });
    fireEvent.click(screen.getByRole('button', { name: 'Firmar y Confirmar Acuerdo' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Marca la casilla/);
    expect(signContract).not.toHaveBeenCalled();
  });

  it('un contrato ya firmado se muestra como firmado', async () => {
    vi.mocked(fetchContract).mockResolvedValue({ ...VIEW, status: 'firmado', signerName: 'Ana Pérez', signedAt: '2026-10-13T12:00:00Z', signatureHash: 'b'.repeat(64) });
    renderAt('123e4567-e89b-42d3-a456-426614174000');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Firmar y Confirmar Acuerdo' })).toBeNull());
  });
});
