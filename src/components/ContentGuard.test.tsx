import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContentGuard, PROTECTED_MESSAGE } from './ContentGuard';

function mount(path: string) {
  window.history.replaceState({}, '', path);
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ContentGuard />
    </MemoryRouter>,
  );
}

describe('ContentGuard', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.documentElement.classList.remove('allow-select');
  });

  it('muestra el aviso al hacer clic derecho en contenido público', () => {
    mount('/planes');
    const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    act(() => {
      document.body.dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent(PROTECTED_MESSAGE);
  });

  it('bloquea F12 y Ctrl+U en rutas públicas', () => {
    mount('/');
    const f12 = new KeyboardEvent('keydown', { key: 'F12', bubbles: true, cancelable: true });
    const ctrlU = new KeyboardEvent('keydown', { key: 'u', ctrlKey: true, bubbles: true, cancelable: true });
    act(() => {
      document.dispatchEvent(f12);
      document.dispatchEvent(ctrlU);
    });
    expect(f12.defaultPrevented).toBe(true);
    expect(ctrlU.defaultPrevented).toBe(true);
  });

  it('no bloquea Ctrl+C ni los campos de texto', () => {
    mount('/contacto');
    const input = document.createElement('input');
    document.body.appendChild(input);
    const copy = new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true, cancelable: true });
    const ctxInput = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    act(() => {
      document.dispatchEvent(copy);
      input.dispatchEvent(ctxInput);
    });
    expect(copy.defaultPrevented).toBe(false);
    expect(ctxInput.defaultPrevented).toBe(false);
    input.remove();
  });

  it('no bloquea nada en el panel privado', () => {
    mount('/admin');
    expect(document.documentElement.classList.contains('allow-select')).toBe(true);
    const f12 = new KeyboardEvent('keydown', { key: 'F12', bubbles: true, cancelable: true });
    act(() => {
      document.dispatchEvent(f12);
    });
    expect(f12.defaultPrevented).toBe(false);
  });

  it('oculta el aviso después de un rato', () => {
    vi.useFakeTimers();
    mount('/planes');
    act(() => {
      document.body.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    expect(screen.getByRole('status')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('no cambia el DOM al arrastrar texto en rutas públicas', () => {
    mount('/planes');
    const ev = fireEvent.dragStart(document.body);
    expect(ev).toBe(false);
  });
});
