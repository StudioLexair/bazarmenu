import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ErrorState, NotFoundPage } from './Pages';

describe('Error y estados de navegación', () => {
  it('muestra aviso claro cuando hay un módulo antiguo tras actualizar la plataforma', () => {
    const onHardReload = vi.fn();
    const onRetry = vi.fn();
    render(
      <MemoryRouter>
        <ErrorState kind="chunk" onRetry={onRetry} onHardReload={onHardReload} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Hay una versión nueva lista' })).toBeInTheDocument();
    expect(screen.getByText(/conservaba un archivo anterior en caché/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Actualizar y recargar/i }));
    expect(onHardReload).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('muestra guía específica cuando el usuario está sin conexión', () => {
    render(
      <MemoryRouter>
        <ErrorState kind="offline" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'No pudimos conectar con el servidor' })).toBeInTheDocument();
    expect(screen.getByText(/Comprueba tu Wi-Fi o datos móviles/i)).toBeInTheDocument();
  });

  it('renderiza Error 404 con accesos directos útiles', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Página no encontrada' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Volver al inicio/i })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: /Ver planes/i })).toHaveAttribute('href', '/planes');
    expect(screen.getByRole('link', { name: /StockDesk/i })).toHaveAttribute('href', '/stockdesk');
  });
});
