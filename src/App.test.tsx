import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from './App';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

describe('navegación y páginas', () => {
  it('muestra el inicio con el lema de marca', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: /Ideas que se convierten/ })).toBeInTheDocument();
    expect(screen.getAllByText('Desarrollo digital a tu medida').length).toBeGreaterThan(0);
  });

  it('muestra la página de planes con precios', () => {
    renderAt('/planes');
    expect(screen.getByText('7.500 CUP')).toBeInTheDocument();
    expect(screen.getByText('12.000 CUP')).toBeInTheDocument();
  });

  it('muestra la página 404 para rutas desconocidas', () => {
    renderAt('/no-existe');
    expect(screen.getByRole('heading', { name: 'Página no encontrada' })).toBeInTheDocument();
  });

  it('la tabla de comparación tiene encabezados accesibles', () => {
    renderAt('/comparacion');
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('columnheader').length).toBe(3);
  });
});

describe('menú móvil', () => {
  it('se abre y se cierra con el botón', async () => {
    const user = userEvent.setup();
    renderAt('/');
    const toggle = screen.getByRole('button', { name: 'Abrir menú' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Cerrar menú' })).toBeInTheDocument();
  });

  it('se cierra con la tecla Escape', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(screen.getByRole('button', { name: 'Abrir menú' }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('acordeón de preguntas frecuentes', () => {
  it('abre y cierra una respuesta con el teclado', async () => {
    const user = userEvent.setup();
    renderAt('/faq');
    const trigger = screen.getByRole('button', { name: /¿Puedo solicitar cambios después de la entrega\?/ });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    trigger.focus();
    await user.keyboard('{Enter}');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard(' ');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('formulario de contacto', () => {
  it('muestra errores si los datos son inválidos y no abre WhatsApp', async () => {
    const user = userEvent.setup();
    renderAt('/contacto');
    await user.click(screen.getByRole('button', { name: 'Preparar mensaje en WhatsApp' }));
    expect(screen.getByText('Revisa los campos marcados antes de continuar.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Abrir WhatsApp' })).not.toBeInTheDocument();
  });

  it('prepara el enlace de WhatsApp cuando los datos son válidos', async () => {
    const user = userEvent.setup();
    renderAt('/contacto');
    await user.type(screen.getByLabelText(/Nombre/), 'Ana');
    await user.type(screen.getByLabelText(/Describe tu proyecto/), 'Quiero una web para mi negocio.');
    await user.click(screen.getByRole('button', { name: 'Preparar mensaje en WhatsApp' }));
    const link = screen.getByRole('link', { name: 'Abrir WhatsApp' });
    expect(link).toHaveAttribute('href', expect.stringMatching(/^https:\/\/wa\.me\/5352678747\?text=/));
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});

describe('portafolio', () => {
  it('enlaza CarimarShow en una pestaña nueva de forma segura', () => {
    renderAt('/portafolio');
    const link = screen.getByRole('link', { name: /Ver proyecto/ });
    expect(link).toHaveAttribute('href', 'https://carimarshow.vercel.app/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
