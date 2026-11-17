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

  it('aplica la misma protección contra selección, copia, imágenes e inspección en /admin y /colaboradores', () => {
    for (const path of ['/admin', '/colaboradores/panel', '/stockdesk']) {
      const { unmount } = mount(path);
      expect(document.documentElement.classList.contains('allow-select')).toBe(false);

      const f12 = new KeyboardEvent('keydown', { key: 'F12', bubbles: true, cancelable: true });
      const ctx = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      const sel = new Event('selectstart', { bubbles: true, cancelable: true });
      const copyEv = new Event('copy', { bubbles: true, cancelable: true });

      act(() => {
        document.dispatchEvent(f12);
        document.body.dispatchEvent(ctx);
        document.body.dispatchEvent(sel);
        document.body.dispatchEvent(copyEv);
      });

      expect(f12.defaultPrevented).toBe(true);
      expect(ctx.defaultPrevented).toBe(true);
      expect(sel.defaultPrevented).toBe(true);
      expect(copyEv.defaultPrevented).toBe(true);
      unmount();
    }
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
