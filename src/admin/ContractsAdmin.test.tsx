import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../lib/contracts', async (orig) => {
  const real = await orig<typeof import('../lib/contracts')>();
  return { ...real, createContract: vi.fn(), listContracts: vi.fn(async () => []) };
});

import { createContract } from '../lib/contracts';
import { ContractsAdmin } from './ContractsAdmin';

function fill(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe('gestor de contratos en /admin', () => {
  beforeEach(() => {
    vi.mocked(createContract).mockReset();
  });

  it('el anticipo sugerido sigue al total hasta que se edita a mano', () => {
    render(<ContractsAdmin />);
    fill(/Total \(CUP\)/, '36000');
    expect((screen.getByLabelText(/Anticipo \(CUP\)/) as HTMLInputElement).value).toBe('18000');
    fill(/Anticipo \(CUP\)/, '10000');
    fill(/Total \(CUP\)/, '40000');
    expect((screen.getByLabelText(/Anticipo \(CUP\)/) as HTMLInputElement).value).toBe('10000');
  });

  it('valida el teléfono y las fases antes de crear nada', async () => {
    render(<ContractsAdmin />);
    fill(/Cliente/, 'Ana Pérez');
    fill(/Teléfono/, '12');
    fill(/Plan o proyecto/, 'Plan 1');
    fill(/Total \(CUP\)/, '36000');
    fireEvent.click(screen.getByRole('button', { name: 'Crear contrato y generar enlace' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/teléfono no es válido/);
    expect(createContract).not.toHaveBeenCalled();
  });

  it('al crear, muestra el enlace y el botón de WhatsApp con el número cubano normalizado', async () => {
    vi.mocked(createContract).mockResolvedValue({ id: '123e4567-e89b-42d3-a456-426614174000', contractNumber: 'ACU-2026-ABCD' });
    render(<ContractsAdmin />);
    fill(/Cliente/, 'Ana Pérez');
    fill(/Teléfono/, '5267 8747');
    fill(/Plan o proyecto/, 'Plan 1');
    fill(/Total \(CUP\)/, '36000');
    fireEvent.change(screen.getByLabelText(/Alcance/), { target: { value: 'Diseño de la web' } });
    fireEvent.change(screen.getByLabelText(/Fases/), { target: { value: 'Diseño | 5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear contrato y generar enlace' }));
    await waitFor(() => expect(createContract).toHaveBeenCalled());
    const args = vi.mocked(createContract).mock.calls[0][0];
    expect(args.advanceCup).toBe(18000);
    expect(args.phases).toEqual([{ name: 'Diseño', days: 5 }]);
    expect(await screen.findByText(/ACU-2026-ABCD/)).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Enviar por WhatsApp' }) as HTMLAnchorElement;
    expect(link.href.startsWith('https://wa.me/5352678747?text=')).toBe(true);
    expect(decodeURIComponent(link.href)).toContain('/contrato/123e4567-e89b-42d3-a456-426614174000');
  });
});
