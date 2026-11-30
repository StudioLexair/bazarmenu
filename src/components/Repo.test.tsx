import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/supabase', () => ({ getSupabase: () => null, SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: '' }));

import { FALLBACK_PROJECTS } from '../data/repo';
import { RepoViewer } from './RepoViewer';
import { Configurator } from './Configurator';

describe('visor integrado', () => {
  it('carga el sitio en un iframe y cambia de vista', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const project = FALLBACK_PROJECTS.find((p) => p.slug === 'pequemodas')!;
    render(<RepoViewer project={project} onClose={onClose} />);
    const frame = screen.getByTitle(`Vista en vivo de ${project.title}`);
    expect(frame).toHaveAttribute('src', project.project_url);
    expect(screen.getByRole('button', { name: 'PC' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Celular / PWA' }));
    expect(screen.getByRole('button', { name: 'Celular / PWA' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelector('.viewer__stage--movil')).not.toBeNull();
  });

  it('muestra el botón de conversión con el texto del brief', () => {
    render(<RepoViewer project={FALLBACK_PROJECTS[0]} onClose={() => {}} />);
    expect(screen.getByRole('link', { name: 'Quiero un sistema único como este para mi negocio' })).toHaveAttribute('href', expect.stringContaining('https://wa.me/5352678747'));
  });

  it('un sitio que no admite iframes muestra la vista previa en lugar del marco', () => {
    const blocked = FALLBACK_PROJECTS.find((p) => p.slug === 'forgeapk')!;
    render(<RepoViewer project={blocked} onClose={() => {}} />);
    expect(screen.queryByTitle(`Vista en vivo de ${blocked.title}`)).toBeNull();
    expect(screen.getByRole('link', { name: 'Abrir el sitio en una pestaña nueva' })).toBeInTheDocument();
  });

  it('permite ver StockDesk embebido en el repositorio', () => {
    const sd = FALLBACK_PROJECTS.find((p) => p.slug === 'stockdesk')!;
    render(<RepoViewer project={sd} onClose={() => {}} />);
    const frame = screen.getByTitle(`Vista en vivo de ${sd.title}`);
    expect(frame).toHaveAttribute('src', 'https://studiolexair.ddns.net/stockdesk');
  });

  it('se cierra con Escape', () => {
    const onClose = vi.fn();
    render(<RepoViewer project={FALLBACK_PROJECTS[1]} onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});

describe('configurador de soluciones', () => {
  it('no envía una solicitud vacía si se desmarcan los módulos', async () => {
    const user = userEvent.setup();
    render(<Configurator />);
    await user.click(screen.getByRole('button', { name: /Tienda única con carrito a WhatsApp/i }));
    await user.click(screen.getByRole('button', { name: /Presencia destacada en Bazar Studio Lexair/i }));
    await user.click(screen.getByRole('button', { name: 'Enviar mi solución por WhatsApp' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Elige al menos un módulo');
  });

  it('marca los módulos elegidos y abre WhatsApp con la solución configurada', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<Configurator />);
    await user.click(screen.getByRole('button', { name: /Red de gestores con enlaces propios/i }));
    expect(screen.getByRole('button', { name: /Red de gestores con enlaces propios/i })).toHaveAttribute('aria-pressed', 'true');
    await user.type(screen.getByPlaceholderText(/Ej\. Tengo tienda de ropa/), 'Una tienda de ropa');
    await user.click(screen.getByRole('button', { name: 'Enviar mi solución por WhatsApp' }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(new URL(String(open.mock.calls[0][0])).searchParams.get('text')).toContain('Red de gestores con enlaces propios');
    open.mockRestore();
  });
});
