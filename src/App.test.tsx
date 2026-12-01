import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';

// Pruebas sin red: la capa de datos usa los datos de respaldo.
vi.mock('./lib/supabase', () => ({ getSupabase: () => null, SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: '' }));

function Where() {
  const loc = useLocation();
  return <span data-testid="where">{loc.pathname + loc.hash}</span>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
      <Where />
    </MemoryRouter>,
  );
}

describe('navegación y páginas', () => {
  it('muestra la portada rediseñada con las 3 formas de solución, escaparate real y repositorio en vivo', () => {
    const { container } = renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: /Soluciones digitales reales/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver las 3 formas de empezar' })).toHaveAttribute('href', '#soluciones');
    expect(
      screen.getAllByRole('link', { name: /Explorar Bazar en vivo/ }).every((el) => el.getAttribute('href') === 'https://bazarmenu.pages.dev'),
    ).toBe(true);
    expect(screen.getByRole('link', { name: /WhatsApp directo/ })).toHaveAttribute('href', expect.stringContaining('https://wa.me/5352678747'));
    expect(container.querySelector('.hero-showcase')).toBeInTheDocument();
    expect(container.querySelector('img[src="/portfolio/yoleshop-desktop.webp"]')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'StockDesk v1.0.4' }));
    expect(container.querySelector('.hero-showcase img[src="/portfolio/stockdesk-desktop.webp"]')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'PequeModas-Juguetería' }));
    expect(container.querySelector('.hero-showcase img[src="/portfolio/pequemodas-desktop.webp"]')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: "Meñi's Cake" }));
    expect(container.querySelector('.hero-showcase img[src="/portfolio/menis-cake-desktop.webp"]')).toBeInTheDocument();

    expect(container.querySelectorAll('.cmp-screen').length).toBe(3);
    const solutions = container.querySelector('#soluciones');
    const repo = container.querySelector('#repositorio');
    expect(solutions && repo).toBeTruthy();
    expect(Boolean(solutions!.compareDocumentPosition(repo!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });

  it('muestra el repositorio con los proyectos actuales', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { name: /Pruébalo antes de elegir/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Ver en vivo' }).length).toBe(9);
    expect(screen.getByRole('heading', { level: 3, name: 'AVS · Segundo Espacio en Android' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'PequeModas-Juguetería' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Lexair Download' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Yole Shop · Tienda Online para Cuba' })).toBeInTheDocument();
  });

  it('muestra las 3 soluciones principales en la portada (Bazar, Tienda Única + Bazar, Pago Único)', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { level: 3, name: 'Bazar Studio Lexair' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Tu Tienda Única + Bazar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: /Solución Completa · Pago Único/ })).toBeInTheDocument();
    expect(screen.getAllByText(/sin entrega de código fuente/).length).toBeGreaterThan(0);
  });

  it('retira por completo /bazar de studiolexair.ddns.net (404 NotFound) y sirve Bazar únicamente en su propio dominio', async () => {
    renderAt('/bazar');
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: /Página no encontrada/i })).toBeInTheDocument(),
    );
    expect(screen.queryByRole('link', { name: 'Bazar' })).not.toBeInTheDocument();
    cleanup();

    const originalLoc = window.location;
    Object.defineProperty(window, 'location', {
      value: { ...originalLoc, hostname: 'bazarmenu.pages.dev', origin: 'https://bazarmenu.pages.dev' },
      configurable: true,
    });
    try {
      const { container } = renderAt('/');
      await waitFor(() =>
        expect(screen.getByRole('heading', { level: 1, name: /Bazar Studio Lexair/ })).toBeInTheDocument(),
      );
      expect(container.querySelector('.bazar-theme-toggle')).toBeNull();
      expect(container.querySelector('#bazar-planes')).toBeNull();
      expect(screen.queryByRole('navigation', { name: /Principal/i })).not.toBeInTheDocument();
      expect(
        screen.getAllByRole('link').filter((el) => el.getAttribute('href') === 'https://yoleshop.ddns.net/').length,
      ).toBeGreaterThan(0);
      expect(container.querySelectorAll('.bazar-cat-chip').length).toBeGreaterThanOrEqual(45);
      expect(screen.getByRole('link', { name: /\+ Publicar negocio/ })).toHaveAttribute('href', '/registro');
      expect(screen.getByRole('link', { name: 'Acceder' })).toHaveAttribute('href', '/acceder');

      fireEvent.click(screen.getByRole('button', { name: 'Dulcería' }));
      expect(screen.getByRole('heading', { level: 3, name: "Meñi's Cake" })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Enoteca' }));
      await waitFor(() =>
        expect(screen.getByRole('heading', { level: 2, name: 'Todavía no hay datos aquí' })).toBeInTheDocument(),
      );
    } finally {
      Object.defineProperty(window, 'location', { value: originalLoc, configurable: true });
    }
  });

  it('las rutas dedicadas del sitio independiente de Bazar (/registro, /acceder, /bienvenida, /ayuda y /panel) cargan sin barra corporativa', async () => {
    const originalLoc = window.location;
    Object.defineProperty(window, 'location', {
      value: { ...originalLoc, hostname: 'bazarmenu.pages.dev', origin: 'https://bazarmenu.pages.dev' },
      configurable: true,
    });
    try {
      renderAt('/registro');
      await waitFor(() =>
        expect(screen.getByRole('heading', { level: 1, name: /Publica tu negocio en Bazar Studio Lexair/ })).toBeInTheDocument(),
      );
      expect(screen.queryByText(/Ciclos de permanencia/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Registrar mi negocio' })).toBeInTheDocument();

      renderAt('/acceder');
      await waitFor(() =>
        expect(screen.getByRole('heading', { level: 1, name: /Acceder a tu negocio/ })).toBeInTheDocument(),
      );

      renderAt('/bienvenida?s=amanda&n=Amanda');
      await waitFor(() =>
        expect(screen.getByRole('heading', { level: 1, name: /Ya eres parte de Bazar Studio Lexair/ })).toBeInTheDocument(),
      );

      renderAt('/ayuda');
      await waitFor(() =>
        expect(screen.getByRole('heading', { level: 1, name: /Sistema de Créditos de Permanencia/ })).toBeInTheDocument(),
      );

      renderAt('/panel');
      await waitFor(
        () => expect(screen.getByRole('heading', { level: 2, name: /Inicia sesión para entrar a tu panel/ })).toBeInTheDocument(),
        { timeout: 4000 },
      );
    } finally {
      Object.defineProperty(window, 'location', { value: originalLoc, configurable: true });
    }
  });

  it('la página de planes muestra las 3 formas de solución y las referencias modulares claras en CUP', () => {
    renderAt('/planes');
    expect(screen.getByRole('heading', { level: 1, name: /Elige cómo empezar/ })).toBeInTheDocument();
    for (const price of ['36.000 CUP', '45.000 CUP', '54.000 CUP', '68.500 CUP']) {
      expect(screen.getAllByText(price).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText(/Precio según alcance|Básico|Premium/)).not.toBeInTheDocument();
  });

  it('la comparativa de planes es una tabla con cuatro planes y estados accesibles', () => {
    renderAt('/planes');
    const table = screen.getByRole('table', { name: /Comparativa visual/ });
    expect(within(table).getAllByRole('columnheader').length).toBe(5);
    expect(within(table).getAllByText('Incluido').length).toBeGreaterThan(0);
  });

  it('/comparacion redirige a la comparativa dentro de planes', async () => {
    renderAt('/comparacion');
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/planes#comparativa'));
    expect(screen.getByRole('heading', { level: 1, name: /Elige cómo empezar/ })).toBeInTheDocument();
  });

  it('muestra la página 404 para rutas desconocidas', () => {
    renderAt('/no-existe');
    expect(screen.getByRole('heading', { name: 'Página no encontrada' })).toBeInTheDocument();
  });

  it('los servicios estrella aparecen con su arte y controles interactivos sin emojis', () => {
    const { container } = renderAt('/servicios');
    expect(screen.getByRole('heading', { name: 'Catálogos y tiendas interactivas únicas' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Webs con bots e IA 24/7' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Sistemas de gestión y base de datos/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Aplicaciones web instalables/ })).toBeInTheDocument();
    expect(container.querySelector('img[src="/brand/servicios/catalogos.webp"]')).toBeInTheDocument();
    expect(container.querySelector('img[src="/brand/servicios/bots.webp"]')).toBeInTheDocument();
    expect(container.querySelector('img[src="/brand/servicios/sistemas.webp"]')).toBeInTheDocument();
    expect(container.querySelector('img[src="/brand/servicios/apps.webp"]')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Aplicaciones Windows/i }));
    expect(screen.getByText(/Instalador para PC en recepción/)).toBeInTheDocument();
    expect(/\p{Emoji_Presentation}|\u200d|\ufe0f/u.test(container.textContent ?? '')).toBe(false);
  });

  it('condiciones incluye ilustraciones, simulador de pagos por fases y simulador de reglas sin emojis', () => {
    const { container } = renderAt('/condiciones');
    expect(container.querySelector('img[src="/brand/condiciones/acuerdo.webp"]')).toBeInTheDocument();
    expect(container.querySelector('img[src="/brand/condiciones/propiedad.webp"]')).toBeInTheDocument();
    expect(screen.getAllByText('22.500 CUP').length).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: 'Web Básica' }));
    expect(screen.getAllByText('18.000 CUP').length).toBe(2);

    fireEvent.click(screen.getByRole('tab', { name: /Sumar módulo nuevo/i }));
    expect(screen.getByText(/Ampliación fuera del acuerdo inicial/)).toBeInTheDocument();
    expect(/\p{Emoji_Presentation}|\u200d|\ufe0f/u.test(container.textContent ?? '')).toBe(false);
  });

  it('el proceso tiene cuatro fases en línea de tiempo', () => {
    renderAt('/proceso');
    expect(screen.getAllByRole('heading', { level: 2 }).filter((h) => /Análisis|Desarrollo|Revisión|Entrega/.test(h.textContent ?? '')).length).toBe(4);
  });

  it('el resumen comercial muestra vista previa viva de documentos PDF, precios y portafolio sin <object>', () => {
    const { container } = renderAt('/resumen');
    expect(screen.getByRole('heading', { name: /Arma exactamente lo que tu negocio necesita/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Ver en vivo' }).length).toBeGreaterThan(0);
    expect(container.querySelector('object[type="application/pdf"]')).toBeNull();

    const sheet = container.querySelector('.doc-sheet');
    expect(sheet).toBeInTheDocument();
    expect(sheet?.className).toContain('doc-sheet--claro');
    expect(within(sheet as HTMLElement).getAllByText(/36\.000 CUP/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Oscura' }));
    expect(container.querySelector('.doc-sheet--oscuro')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Fases del proyecto' }));
    expect(within(container.querySelector('.doc-sheet') as HTMLElement).getByText(/Fase 1 · Análisis/)).toBeInTheDocument();
    expect(/\p{Emoji_Presentation}|\u200d|\ufe0f/u.test(container.textContent ?? '')).toBe(false);
  });
});

describe('panel privado', () => {
  it('pide el acceso sin sesión y no muestra el panel', async () => {
    renderAt('/admin');
    expect(await screen.findByRole('heading', { name: 'Panel no configurado' }, { timeout: 5000 })).toBeInTheDocument();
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

describe('preguntas frecuentes', () => {
  it('abre y cierra una respuesta con el teclado', async () => {
    const user = userEvent.setup();
    renderAt('/faq');
    const trigger = screen.getByRole('button', { name: /¿Qué pasa si cancelo\?/ });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    trigger.focus();
    await user.keyboard('{Enter}');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard(' ');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('la primera pregunta compara las tres formas en CUP', () => {
    renderAt('/faq');
    expect(screen.getByText(/2\.500 CUP\/mes.*12\.000 CUP.*36\.000 CUP/)).toBeInTheDocument();
  });
});

describe('formulario de contacto', () => {
  it('muestra errores si los datos son inválidos y no abre WhatsApp', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderAt('/contacto');
    await user.click(screen.getByRole('button', { name: 'Enviar por WhatsApp' }));
    expect(screen.getByText('Revisa los campos marcados antes de continuar.')).toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('abre WhatsApp con el mensaje cuando los datos son válidos', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderAt('/contacto');
    await user.type(screen.getByLabelText(/Nombre/), 'Ana');
    await user.type(screen.getByLabelText(/Describe tu proyecto/), 'Quiero una web para mi negocio.');
    await user.click(screen.getByRole('button', { name: 'Enviar por WhatsApp' }));
    expect(open).toHaveBeenCalledTimes(1);
    const url = new URL(String(open.mock.calls[0][0]));
    expect(url.origin + url.pathname).toBe('https://wa.me/5352678747');
    expect(url.searchParams.get('text')).toContain('Ana');
    expect(open.mock.calls[0][1]).toBe('_blank');
    open.mockRestore();
  });
});

describe('portafolio conectado', () => {
  it('abre el visor integrado al pulsar Ver en vivo, sin salir de la web', async () => {
    renderAt('/portafolio');
    const cards = screen.getAllByRole('button', { name: 'Ver en vivo' });
    expect(cards.length).toBe(9);
    fireEvent.click(cards[0]);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByTitle('Vista en vivo de Yole Shop · Tienda Online para Cuba')).toHaveAttribute('src', 'https://yoleshop.ddns.net/');
    expect(within(dialog).getByRole('button', { name: 'PC' })).toBeInTheDocument();
  });

  it('abre Lexair Download dentro del visor integrado del portafolio', () => {
    renderAt('/portafolio');
    const cards = screen.getAllByRole('button', { name: 'Ver en vivo' });
    fireEvent.click(cards[6]);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByTitle('Vista en vivo de Lexair Download')).toHaveAttribute('src', 'https://studiolexair.ddns.net/lexairdownload/');
  });

  it('abre StockDesk dentro del visor integrado del portafolio', () => {
    renderAt('/portafolio');
    const cards = screen.getAllByRole('button', { name: 'Ver en vivo' });
    fireEvent.click(cards[1]);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByTitle('Vista en vivo de StockDesk')).toHaveAttribute('src', 'https://studiolexair.ddns.net/stockdesk');
  });

  it('un sitio que no permite iframe muestra su captura y un enlace de respaldo', () => {
    renderAt('/portafolio');
    fireEvent.click(screen.getAllByRole('button', { name: 'Ver en vivo' })[8]);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/no permite verse dentro de otra página/)).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Abrir el sitio en una pestaña nueva' })).toHaveAttribute('target', '_blank');
  });

  it('filtra por categoría', () => {
    renderAt('/portafolio');
    fireEvent.click(screen.getByRole('button', { name: 'Herramienta Digital' }));
    expect(screen.getAllByRole('button', { name: 'Ver en vivo' }).length).toBe(3);
  });

  it('ubica Configuración de la plataforma e Instalar app dentro de Más (/configuracion) y fuera de la barra superior', async () => {
    const { container } = renderAt('/');
    const topNav = container.querySelector('#site-nav');
    expect(topNav).toBeInTheDocument();
    expect(within(topNav as HTMLElement).queryByRole('button', { name: /Controles/i })).toBeNull();
    expect(topNav?.querySelector('.site-nav__install')).toBeNull();
    const moreMenu = container.querySelector('#more-menu');
    expect(moreMenu).toBeInTheDocument();
    expect(moreMenu?.querySelector('a[href="/configuracion"]')).toBeInTheDocument();
    fireEvent.click(within(topNav as HTMLElement).getByRole('button', { name: 'Más' }));
    expect(within(moreMenu as HTMLElement).getByRole('button', { name: /Instalar app/i })).toBeInTheDocument();

    renderAt('/configuracion');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: /Ajustes y controles/i })).toBeInTheDocument());
    expect(screen.getByRole('heading', { name: /Controles y mapeo de teclado/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'StockDesk' }));
    expect(screen.getByText('StockDesk (/stockdesk)')).toBeInTheDocument();
  });

  it('nunca muestra 404 cuando /stockdesk/app entra en el router SPA y evita bucles mostrando recuperación segura', async () => {
    renderAt('/stockdesk/app/');
    expect(screen.queryByRole('heading', { name: 'Página no encontrada' })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /No se pudo cargar Stock Desk Online automáticamente/i })).toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: /Limpiar caché offline y abrir/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir Stock Desk Online' })).toHaveAttribute('href', '/stockdesk/app/');
  });
});
