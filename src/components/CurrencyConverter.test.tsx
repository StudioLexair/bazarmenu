import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CurrencySwitch } from './CurrencyConverter';

describe('CurrencySwitch', () => {
  it('muestra CUP, USD y MLC con sus nombres accesibles', () => {
    render(<CurrencySwitch value="CUP" onChange={() => {}} mlcAvailable />);
    expect(screen.getByRole('radio', { name: 'CUP (oficial)' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'USD (referencia)' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'MLC (referencia)' })).toBeTruthy();
  });

  it('marca la moneda activa y notifica el cambio', () => {
    const onChange = vi.fn();
    render(<CurrencySwitch value="CUP" onChange={onChange} mlcAvailable />);
    fireEvent.click(screen.getByRole('radio', { name: 'USD (referencia)' }));
    expect(onChange).toHaveBeenCalledWith('USD');
  });

  it('deshabilita MLC mientras no haya tasa', () => {
    const onChange = vi.fn();
    render(<CurrencySwitch value="CUP" onChange={onChange} mlcAvailable={false} />);
    const mlc = screen.getByRole('radio', { name: 'MLC (referencia)' }) as HTMLButtonElement;
    expect(mlc.disabled).toBe(true);
    fireEvent.click(mlc);
    expect(onChange).not.toHaveBeenCalled();
  });
});
