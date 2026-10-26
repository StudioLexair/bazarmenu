import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PORTFOLIO } from '../content';
import { ProjectShowcase } from './ProjectShowcase';

// La diapositiva visible es la que no está oculta para los lectores de pantalla.
const visibleSlide = () => screen.getByRole('group', { name: /^\d de \d:/ }).getAttribute('aria-label');
// Todas las diapositivas, también las ocultas, en el orden en que están en la fila.
const allSlideLabels = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('.carousel__slide')).map((el) => el.getAttribute('aria-label'));

describe('ProjectShowcase: carrusel', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    cleanup();
  });

  it('muestra las diapositivas en fila, con una visible a la vez', () => {
    const { container } = render(<ProjectShowcase projects={PORTFOLIO} />);
    expect(visibleSlide()).toBe(`1 de ${PORTFOLIO.length}: Stock Desk`);
    const labels = allSlideLabels(container);
    expect(labels[1]).toBe(`2 de ${PORTFOLIO.length}: CarimarShow`);
    // Una copia de la primera al final, para el giro continuo.
    expect(labels).toHaveLength(PORTFOLIO.length + 1);
    expect(labels[PORTFOLIO.length]).toBe(`1 de ${PORTFOLIO.length}: Stock Desk`);
  });

  it('avanza a la siguiente diapositiva cada 6 segundos', () => {
    render(<ProjectShowcase projects={PORTFOLIO} />);
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(visibleSlide()).toBe(`2 de ${PORTFOLIO.length}: CarimarShow`);
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(visibleSlide()).toBe(`3 de ${PORTFOLIO.length}: LexiAI`);
  });

  it('se queda en el proyecto que el visitante elige', () => {
    render(<ProjectShowcase projects={PORTFOLIO} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ir a LexiAI' }));
    act(() => {
      vi.advanceTimersByTime(18000);
    });
    expect(visibleSlide()).toBe(`3 de ${PORTFOLIO.length}: LexiAI`);
  });

  it('tras la última vuelve a la primera sin retroceder por todas', () => {
    const { container } = render(<ProjectShowcase projects={PORTFOLIO} />);
    // Sin tocar nada, avanza hasta la copia de la primera (una diapositiva más que el total).
    act(() => {
      vi.advanceTimersByTime(6000 * PORTFOLIO.length);
    });
    fireEvent.transitionEnd(container.querySelector('.carousel__track')!);
    expect(visibleSlide()).toBe(`1 de ${PORTFOLIO.length}: Stock Desk`);
  });

  it('con «reducir movimiento» no avanza solo', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('reduce'), media: query, onchange: null,
      addListener: () => {}, removeListener: () => {},
      addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }) as MediaQueryList);
    render(<ProjectShowcase projects={PORTFOLIO} />);
    act(() => {
      vi.advanceTimersByTime(18000);
    });
    expect(visibleSlide()).toBe(`1 de ${PORTFOLIO.length}: Stock Desk`);
  });
});
