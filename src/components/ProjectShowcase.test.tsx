import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PORTFOLIO } from '../content';
import { ProjectShowcase } from './ProjectShowcase';

const selected = (name: string) => screen.getByRole('tab', { name }).getAttribute('aria-selected') === 'true';

describe('ProjectShowcase: cambio automático', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    cleanup();
  });

  it('cambia de proyecto cada 3 segundos', () => {
    render(<ProjectShowcase projects={PORTFOLIO} />);
    expect(selected('Stock Desk')).toBe(true);
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(selected('CarimarShow')).toBe(true);
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(selected('LexiAI')).toBe(true);
  });

  it('se queda en el proyecto que el visitante toca', () => {
    render(<ProjectShowcase projects={PORTFOLIO} />);
    fireEvent.click(screen.getByRole('tab', { name: 'LexiAI' }));
    act(() => {
      vi.advanceTimersByTime(12000);
    });
    expect(selected('LexiAI')).toBe(true);
  });

  it('una tecla también lo detiene', () => {
    render(<ProjectShowcase projects={PORTFOLIO} />);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Stock Desk' }), { key: 'ArrowRight' });
    expect(selected('CarimarShow')).toBe(true);
    act(() => {
      vi.advanceTimersByTime(9000);
    });
    expect(selected('CarimarShow')).toBe(true);
  });

  it('con «reducir movimiento» no avanza solo', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('reduce'), media: query, onchange: null,
      addListener: () => {}, removeListener: () => {},
      addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }) as MediaQueryList);
    render(<ProjectShowcase projects={PORTFOLIO} />);
    act(() => {
      vi.advanceTimersByTime(9000);
    });
    expect(selected('Stock Desk')).toBe(true);
  });
});
