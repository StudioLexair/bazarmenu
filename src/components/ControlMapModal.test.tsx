import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { CONTROL_STORAGE_KEY, useControlBindings } from '../lib/controlMap';
import { ControlMapButton, ControlMapModal } from './ControlMapModal';

function TestHarness() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'diag' | 'espejo' | 'calc'>('diag');
  const [note, setNote] = useState('');

  const controls = useControlBindings(
    [
      {
        id: 'test.map',
        scope: 'herramientas',
        group: 'Controles',
        label: 'Abrir mapa',
        description: 'Abre el modal de mapeo.',
        defaultKey: 'Alt+M',
        onRun: () => setOpen((v) => !v),
      },
      {
        id: 'test.espejo',
        scope: 'herramientas',
        group: 'Herramientas',
        label: 'Simulador en vivo',
        description: 'Activa la pestaña del simulador.',
        defaultKey: 'Alt+2',
        onRun: () => setTab('espejo'),
      },
      {
        id: 'test.calc',
        scope: 'herramientas',
        group: 'Herramientas',
        label: 'Calculadora',
        description: 'Activa la pestaña de calculadora.',
        defaultKey: 'Alt+3',
        onRun: () => setTab('calc'),
      },
    ],
    { paused: open },
  );

  return (
    <div>
      <span data-testid="active-tab">{tab}</span>
      <input
        aria-label="Campo libre"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <ControlMapButton
        onClick={() => setOpen(true)}
        shortcut={controls.find((c) => c.id === 'test.map')?.keyCombo || 'Alt+M'}
      />
      <ControlMapModal open={open} onClose={() => setOpen(false)} scopeTitle="Pruebas" controls={controls} />
    </div>
  );
}

describe('ControlMapModal + contraste de botones activos', () => {
  beforeEach(() => {
    window.localStorage.removeItem(CONTROL_STORAGE_KEY);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it('ejecuta acciones con atajos, ignora escritura en campos, remapea y restablece controles', async () => {
    render(<TestHarness />);
    expect(screen.getByTestId('active-tab').textContent).toBe('diag');

    // Alt+2 ejecuta la acción mapeada
    fireEvent.keyDown(window, { altKey: true, key: '2', code: 'Digit2' });
    expect(screen.getByTestId('active-tab').textContent).toBe('espejo');

    // Al escribir en un input, el atajo se ignora
    const input = screen.getByLabelText('Campo libre');
    fireEvent.keyDown(input, { altKey: true, key: '3', code: 'Digit3' });
    expect(screen.getByTestId('active-tab').textContent).toBe('espejo');

    // Alt+M abre el modal de mapeo funcional
    fireEvent.keyDown(window, { altKey: true, key: 'm', code: 'KeyM' });
    expect(screen.getByRole('dialog', { name: /Mapa funcional de controles/i })).toBeTruthy();

    // Filtrar y remapear Calculadora -> Alt+8
    fireEvent.change(screen.getByLabelText('Filtrar controles'), { target: { value: 'Calculadora' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar' }));
    fireEvent.keyDown(window, { altKey: true, key: '(', code: 'Digit8' });
    expect(screen.getByText('Control asignado a Alt+8.')).toBeTruthy();
    expect(screen.getByText('Alt+8')).toBeTruthy();

    // Ejecutar directamente desde el modal cierra el diálogo y cambia el estado
    fireEvent.click(screen.getByRole('button', { name: 'Ejecutar' }));
    expect(screen.getByTestId('active-tab').textContent).toBe('calc');
    expect(screen.queryByRole('dialog', { name: /Mapa funcional de controles/i })).toBeNull();

    // Limpiar filtro tras reabrir y restablecer todos vuelve a Alt+3
    fireEvent.click(screen.getByRole('button', { name: /Mapa funcional de controles/i }));
    fireEvent.click(screen.getByRole('button', { name: /Restablecer todos/i }));
    expect(screen.getByText('Alt+3')).toBeTruthy();

    // Pestaña de configuración propia dentro del modal (sin redirigir fuera)
    fireEvent.click(screen.getByRole('tab', { name: /Configuración de Pruebas/i }));
    expect(screen.getByText(/Apariencia de Pruebas/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Buscar actualizaciones/i })).toBeTruthy();

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          version: '2026.11.99-test-next',
          title: 'Nueva mejora de prueba',
          description: 'Incluye mejoras visuales.',
          features: ['Panel actualizado'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: /Buscar actualizaciones/i }));
    await waitFor(() => expect(screen.getByText(/Nueva mejora de prueba/i)).toBeTruthy());
  });

  it('mantiene aislada la configuración en modal dentro de cada sub-aplicación sin escapar a /configuracion', () => {
    const isolatedApps = [
      'src/AdminPage.tsx',
      'src/components/portal/CollaboratorPortalPage.tsx',
      'src/components/AmbassadorPortalPage.tsx',
      'src/components/StockDeskPage.tsx',
      'src/components/StockDeskAdminDashboard.tsx',
      'public/stockdesk/app/js/components-layout.js',
      'public/stockdesk/app/js/pages/settings.js',
    ];
    for (const rel of isolatedApps) {
      const code = readFileSync(resolve(process.cwd(), rel), 'utf8');
      expect(code, `${rel} no debe redirigir a /configuracion`).not.toContain('/configuracion');
    }

    const posLayout = readFileSync(resolve(process.cwd(), 'public/stockdesk/app/js/components-layout.js'), 'utf8');
    expect(posLayout).toContain('sd-pos-burger');
    expect(posLayout).toContain('sd-pos-drawer');
    expect(posLayout).toContain('openControlsModal');
  });

  it('mantiene contraste legible en botones y pestañas activas/presionadas en las hojas CSS', () => {
    const polish = readFileSync(resolve(process.cwd(), 'src/polish.css'), 'utf8');
    const portal = readFileSync(resolve(process.cwd(), 'src/portal.css'), 'utf8');
    const styles = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');

    // Evita que .tool-tabs .seg__btn herede background var(--card) blanco sobre texto #ffffff
    expect(polish).toMatch(/\.tool-tabs\s+\.seg__btn\.is-on[\s\S]*background:\s*var\(--blue\)/);
    expect(polish).toMatch(/\.tool-tabs\s+\.seg__btn\.is-on[\s\S]*color:\s*#ffffff/);
    expect(portal).toMatch(/\.seg__btn\.is-on[\s\S]*background:\s*var\(--blue\)[\s\S]*color:\s*#ffffff/);
    expect(styles).toMatch(/\.sd-showcase__tab\.is-on[\s\S]*color:\s*#ffffff/);
    expect(styles).toMatch(/\.repo-filter\[aria-pressed="true"\][\s\S]*color:\s*#ffffff/);
  });
});
