import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/supabase', () => ({
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  getSupabase: () => null,
}));

import { SiteStatus } from './SiteStatus';

describe('SiteStatus', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.querySelectorAll('link[rel="manifest"]').forEach((n) => n.remove());
  });

  it('muestra los cuatro indicadores con mediciones reales y sin afirmar disponibilidad', async () => {
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = '/manifest.webmanifest';
    document.head.appendChild(link);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 200 }));
    vi.stubGlobal('caches', { keys: vi.fn().mockResolvedValue(['sl-cache']) });
    render(<SiteStatus />);
    await waitFor(() => expect(screen.getByText('Base de datos')).toBeInTheDocument());
    expect(screen.getByText('Instalable como app')).toBeInTheDocument();
    expect(screen.getByText('Funciona sin conexión')).toBeInTheDocument();
    expect(screen.getByText(/No es un historial de disponibilidad/)).toBeInTheDocument();
    expect(screen.queryByText(/99[.,]9/)).toBeNull();
  });

  it('marca la base como error si no responde', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sin red')));
    render(<SiteStatus />);
    await waitFor(() => expect(screen.getByText('No respondió desde este navegador')).toBeInTheDocument());
  });
});
