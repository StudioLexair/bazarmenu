import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebAd } from '../lib/ads';

const mockState = vi.hoisted(() => ({
  ads: [] as WebAd[],
  events: [] as Array<{ p_ad_id: string; p_event: string }>,
}));

vi.mock('../lib/supabase', () => ({
  SUPABASE_URL: 'https://test.local',
  SUPABASE_PUBLISHABLE_KEY: 'test',
  getSupabase: () => ({
    from: () => {
      const q: Record<string, unknown> = {
        select: () => q,
        eq: () => q,
        order: () => q,
        abortSignal: () => q,
        then: (fn: (v: unknown) => unknown) => Promise.resolve({ data: mockState.ads, error: null }).then(fn),
      };
      return q;
    },
    rpc: (_fn: string, params: { p_ad_id: string; p_event: string }) => {
      mockState.events.push(params);
      return Promise.resolve({ data: null, error: null });
    },
  }),
}));

import { SiteAds } from './SiteAds';

const SAMPLE_VIDEO_AD: WebAd = {
  id: 'ad-vid-1',
  title: 'Lanzamiento Lexair Download',
  subtitle: 'Descarga contenido autorizado en Windows.',
  badge: 'Nuevo',
  media_type: 'video',
  media_url: 'https://studiolexair.ddns.net/media/promo.mp4',
  poster_url: null,
  cta_label: 'Descubrir',
  target_url: 'https://studiolexair.ddns.net/lexairdownload/',
  project_slug: 'lexairdownload',
  target_mode: 'all',
  target_projects: [],
  placement: 'corner',
  position: 'bottom-right',
  delay_seconds: 4,
  cooldown_hours: 24,
  max_views_per_session: 1,
  auto_hide_seconds: 0,
  muted: true,
  exclude_paths: ['/admin', '/editor'],
  priority: 10,
  starts_at: null,
  ends_at: null,
  active: true,
  impressions: 0,
  clicks: 0,
  created_at: '2026-11-17T00:00:00Z',
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  mockState.events.length = 0;
  mockState.ads = [SAMPLE_VIDEO_AD];
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('SiteAds (renderizado no intrusivo)', () => {
  it('espera el retardo configurado, muestra el vídeo en silencio, registra impresión y recuerda el cierre', async () => {
    render(
      <MemoryRouter initialEntries={['/planes']}>
        <SiteAds projectSlug="studiolexair" slot="floating" />
      </MemoryRouter>,
    );

    // Flush fetchActiveAds promise
    await act(async () => {
      await Promise.resolve();
    });

    // No aparece antes de los 4s
    expect(screen.queryByText('Lanzamiento Lexair Download')).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(4000);
    });

    expect(screen.getByText('Lanzamiento Lexair Download')).toBeInTheDocument();
    expect(mockState.events).toContainEqual(
      expect.objectContaining({ p_ad_id: 'ad-vid-1', p_event: 'impression' }),
    );
    expect(localStorage.getItem('lexair_ad_seen_ad-vid-1')).not.toBeNull();

    // Permite activar y desactivar el audio del vídeo
    const muteBtn = screen.getByRole('button', { name: 'Activar audio' });
    fireEvent.click(muteBtn);
    expect(screen.getByRole('button', { name: 'Silenciar' })).toBeInTheDocument();

    // Registra clic al pulsar CTA y marca clicked en localStorage
    fireEvent.click(screen.getByRole('link', { name: 'Descubrir' }));
    expect(mockState.events).toContainEqual(
      expect.objectContaining({ p_ad_id: 'ad-vid-1', p_event: 'click' }),
    );
    expect(localStorage.getItem('lexair_ad_clicked_ad-vid-1')).toBe('1');

    // Al cerrar guarda descanso en localStorage
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar anuncio' }));
    expect(screen.queryByText('Lanzamiento Lexair Download')).not.toBeInTheDocument();
    expect(localStorage.getItem('lexair_ad_dismiss_ad-vid-1')).not.toBeNull();
  });

  it('nunca se muestra en rutas excluidas como /admin o /editor', async () => {
    render(
      <MemoryRouter initialEntries={['/editor']}>
        <SiteAds projectSlug="studiolexair" slot="floating" />
      </MemoryRouter>,
    );

    await act(async () => {
      await Promise.resolve();
      vi.advanceTimersByTime(10000);
    });

    expect(screen.queryByText('Lanzamiento Lexair Download')).not.toBeInTheDocument();
  });
});
