import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DeliveryPicker } from './DeliveryPicker';
import { FALLBACK_ZONES, PICKUP_ID } from '../lib/delivery';

const playa = FALLBACK_ZONES.find((z) => z.municipality === 'Playa')!;
const base = {
  zones: FALLBACK_ZONES,
  zoneId: PICKUP_ID,
  onZoneChange: () => {},
  reference: '',
  onReferenceChange: () => {},
  lines: [{ name: 'Pizza', qty: 2, lineCup: 700 }],
  subtotalCup: 700,
  deliveryLabel: null,
  feeCup: 0,
};

describe('DeliveryPicker', () => {
  it('por defecto es recogida: no pide referencia', () => {
    render(<DeliveryPicker {...base} />);
    expect(screen.getByRole('combobox')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('al elegir un municipio pide la referencia y avisa de que las tarifas son de ejemplo', () => {
    const onZoneChange = vi.fn();
    render(<DeliveryPicker {...base} zoneId={playa.id} deliveryLabel="Playa" feeCup={500} onZoneChange={onZoneChange} />);
    expect(screen.getByRole('textbox', { name: /Referencia de entrega/ })).toBeTruthy();
    expect(screen.getByText(/Tarifas de ejemplo/)).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: PICKUP_ID } });
    expect(onZoneChange).toHaveBeenCalledWith(PICKUP_ID);
  });

  it('la vista previa muestra zona, referencia y total con envío', () => {
    render(<DeliveryPicker {...base} zoneId={playa.id} reference="Casa azul" deliveryLabel="Playa" feeCup={500} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver texto que recibe el negocio' }));
    const preview = screen.getByLabelText('Texto del pedido').textContent ?? '';
    expect(preview).toContain('Entrega: Playa (500 CUP)');
    expect(preview).toContain('Referencia de entrega: Casa azul');
    expect(preview).toContain('Total: 1.200 CUP');
  });
});
