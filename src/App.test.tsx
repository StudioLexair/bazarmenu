import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';

// Pruebas sin red: la capa de datos usa los datos de respaldo.
vi.mock('./lib/supabase', () => ({ getSupabase: () => null, SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: '' }));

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
    expect(screen.getByRole('heading', { level: 1, name: /Multiplica las ventas de tu negocio/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver Planes y Precios' })).toHaveAttribute('href', '#precios');
    expect(screen.getByRole('link', { name: 'Hablar con Yolexis por WhatsApp' })).toHaveAttribute('href', expect.stringContaining('https://wa.me/5352678747'));
  });

  it('muestra el repositorio con los proyectos actuales', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { name: /Pruébalo antes de elegir/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Ver en vivo' }).length).toBe(6);
  });

  it('muestra los cuatro planes en la portada', () => {
    renderAt('/');
    expect(screen.getAllByRole('link', { name: 'Solicitar este plan' }).length).toBe(4);
  });

  it('muestra la página de planes con precios', () => {
    renderAt('/planes');
    expect(screen.getAllByText('Precio según alcance').length).toBeGreaterThan(0);
    expect(screen.queryByText(/160 USD|220 USD|7\.500|12\.000/)).not.toBeInTheDocument();
  });

  it('muestra la página 404 para rutas desconocidas', () => {
    renderAt('/no-existe');
    expect(screen.getByRole('heading', { name: 'Página no encontrada' })).toBeInTheDocument();
  });

  it('la tabla de comparación tiene encabezados accesibles', () => {
    renderAt('/comparacion');
    const tables = screen.getAllByRole('table');
    expect(tables.length).toBeGreaterThan(0);
    expect(within(tables[0]).getAllByRole('columnheader').length).toBe(3);
  });
});

describe('panel privado', () => {
  it('pide el acceso sin sesión y no muestra el panel', async () => {
    renderAt('/admin');
    expect(await screen.findByRole('heading', { name: 'Panel no configurado' })).toBeInTheDocument();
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
    const trigger = screen.getByRole('button', { name: /¿Y si después quiero cambiar cosas\?/ });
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
    fireEvent.click(screen.getByRole('button', { name: 'Ir a CarimarShow' }));
    const link = screen.getByRole('link', { name: /Ver proyecto.*CarimarShow/ });
    expect(link).toHaveAttribute('href', 'https://carimarshow.vercel.app/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('img', { name: /CarimarShow/ })).toBeInTheDocument();
  });

  it('la vitrina muestra la galería del proyecto elegido y enlaza LexiAI', () => {
    renderAt('/portafolio');
    fireEvent.click(screen.getByRole('button', { name: 'Ir a LexiAI' }));
    expect(screen.getByRole('link', { name: /Ver proyecto.*LexiAI/ })).toHaveAttribute('href', 'https://lexiai-web-studio.vercel.app/');
    expect(screen.getByRole('group', { name: /Galería de LexiAI/ })).toBeInTheDocument();
  });
});
