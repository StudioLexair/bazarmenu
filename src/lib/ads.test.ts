import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildEmbedCode,
  buildJsonApiExample,
  getOrCreateVisitorId,
  inferMediaTypeFromUrl,
  isAdOnCooldown,
  isAdWithinWindow,
  isPathExcluded,
  isSafeAdUrl,
  markAdClicked,
  markAdDismissed,
  markAdSeen,
  matchesProject,
  recordAdEvent,
  selectAdsForVisit,
  verifyAdProjects,
  type WebAd,
} from './ads';

function sampleAd(overrides: Partial<WebAd> = {}): WebAd {
  return {
    id: 'ad-1',
    title: 'Prueba AVS',
    subtitle: 'Segundo espacio gratis',
    badge: 'Nuevo',
    media_type: 'image',
    media_url: 'https://studiolexair.ddns.net/portfolio/avs-desktop.webp',
    poster_url: null,
    cta_label: 'Descargar',
    target_url: 'https://studiolexair.ddns.net/avs/',
    project_slug: 'avs',
    target_mode: 'all',
    target_projects: [],
    placement: 'corner',
    position: 'bottom-right',
    delay_seconds: 5,
    cooldown_hours: 24,
    max_views_per_session: 1,
    auto_hide_seconds: 0,
    muted: true,
    exclude_paths: ['/admin', '/editor', '/contrato'],
    priority: 10,
    starts_at: null,
    ends_at: null,
    active: true,
    impressions: 0,
    clicks: 0,
    created_at: '2026-11-17T00:00:00Z',
    ...overrides,
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('sistema de anuncios multi-proyecto (ads.ts)', () => {
  it('valida URLs seguras y bloquea esquemas peligrosos', () => {
    expect(isSafeAdUrl('https://studiolexair.ddns.net/avs/')).toBe(true);
    expect(isSafeAdUrl('/planes')).toBe(true);
    expect(isSafeAdUrl('//evil.com/x.js')).toBe(false);
    expect(isSafeAdUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeAdUrl('http://inseguro.com')).toBe(false);
    expect(isSafeAdUrl('')).toBe(false);
  });

  it('detecta el tipo multimedia por extensión de URL', () => {
    expect(inferMediaTypeFromUrl('https://cdn.site/clip.mp4?v=1')).toBe('video');
    expect(inferMediaTypeFromUrl('https://cdn.site/anim.gif')).toBe('gif');
    expect(inferMediaTypeFromUrl('https://cdn.site/foto.webp')).toBe('image');
  });

  it('respeta exclusión de rutas sensibles', () => {
    expect(isPathExcluded('/admin')).toBe(true);
    expect(isPathExcluded('/editor')).toBe(true);
    expect(isPathExcluded('/contrato/abc')).toBe(true);
    expect(isPathExcluded('/servicios')).toBe(false);
    expect(isPathExcluded('/avs/')).toBe(false);
  });

  it('evalúa ventana horaria y proyectos destino', () => {
    const now = Date.parse('2026-11-17T12:00:00Z');
    expect(isAdWithinWindow(sampleAd(), now)).toBe(true);
    expect(isAdWithinWindow(sampleAd({ active: false }), now)).toBe(false);
    expect(isAdWithinWindow(sampleAd({ starts_at: '2026-11-18T00:00:00Z' }), now)).toBe(false);
    expect(isAdWithinWindow(sampleAd({ ends_at: '2026-11-17T10:00:00Z' }), now)).toBe(false);

    expect(matchesProject(sampleAd({ target_mode: 'all' }), 'pequemodas')).toBe(true);
    expect(matchesProject(sampleAd({ target_mode: 'selected', target_projects: ['avs', 'pequemodas'] }), 'pequemodas')).toBe(true);
    expect(matchesProject(sampleAd({ target_mode: 'selected', target_projects: ['stockdesk'] }), 'stockdesk')).toBe(true);
    expect(matchesProject(sampleAd({ target_mode: 'selected', target_projects: ['stock-desk'] }), 'stockdesk')).toBe(true);
    expect(matchesProject(sampleAd({ target_mode: 'selected', target_projects: ['avs'] }), 'pequemodas')).toBe(false);
  });

  it('guarda descanso por cierre en localStorage y limita a 1 anuncio flotante + 1 inline', () => {
    const a1 = sampleAd({ id: 'ad-1', priority: 20, placement: 'corner' });
    const a2 = sampleAd({ id: 'ad-2', priority: 10, placement: 'banner' });
    const a3 = sampleAd({ id: 'ad-3', priority: 5, placement: 'inline' });

    const firstPick = selectAdsForVisit([a1, a2, a3], { projectSlug: 'pequemodas', pathname: '/' });
    expect(firstPick.floating?.id).toBe('ad-1');
    expect(firstPick.inline?.id).toBe('ad-3');

    markAdDismissed('ad-1', 24);
    expect(isAdOnCooldown('ad-1', 24)).toBe(true);

    const secondPick = selectAdsForVisit([a1, a2, a3], { projectSlug: 'pequemodas', pathname: '/' });
    expect(secondPick.floating?.id).toBe('ad-2');
  });

  it('genera código de inserción de 1 línea y ejemplo API JSON para proyectos externos', () => {
    const code = buildEmbedCode('pequemodas');
    expect(code).toContain('https://studiolexair.ddns.net/ads.js');
    expect(code).toContain('data-project="pequemodas"');
    const withSlot = buildEmbedCode('yole-shop', true);
    expect(withSlot).toContain('data-lexair-ad-slot="inline"');
    const apiCode = buildJsonApiExample('mi-app-android');
    expect(apiCode).toContain('functions/v1/ads-feed?project=mi-app-android');
    expect(apiCode).toContain('keepalive: true');
  });

  it('evita repetir anuncios ya vistos o pulsados según frequency_mode y genera ID de visitante', () => {
    const vid = getOrCreateVisitorId();
    expect(vid.length).toBeGreaterThanOrEqual(6);
    expect(getOrCreateVisitorId()).toBe(vid);

    const onceAd = sampleAd({ id: 'ad-once', frequency_mode: 'once' });
    expect(selectAdsForVisit([onceAd], { projectSlug: 'avs', pathname: '/' }).floating?.id).toBe('ad-once');
    markAdSeen('ad-once');
    expect(isAdOnCooldown('ad-once', 1, Date.now(), 'once')).toBe(true);
    expect(selectAdsForVisit([onceAd], { projectSlug: 'avs', pathname: '/' }).floating).toBeNull();

    const sessionAd = sampleAd({ id: 'ad-click', frequency_mode: 'session' });
    expect(selectAdsForVisit([sessionAd], { projectSlug: 'avs', pathname: '/' }).floating?.id).toBe('ad-click');
    markAdClicked('ad-click');
    expect(isAdOnCooldown('ad-click', 1, Date.now(), 'session')).toBe(true);
    expect(selectAdsForVisit([sessionAd], { projectSlug: 'avs', pathname: '/' }).floating).toBeNull();
  });

  it('envía eventos de clic por ads-feed con keepalive: true y visitor_id persistente', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    await recordAdEvent('ad-99', 'click', 'pequemodas');
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/functions/v1/ads-feed'),
      expect.objectContaining({
        method: 'POST',
        keepalive: true,
        body: expect.stringContaining('"event":"click"'),
      }),
    );
    fetchSpy.mockRestore();
  });

  it('soporta vista previa QA (?ad_preview=) saltando espera/cooldown y filtra por dispositivo/idioma', () => {
    const ad = sampleAd({
      id: '11111111-1111-4111-8111-111111111111',
      delay_seconds: 30,
      target_devices: ['mobile'],
      target_langs: ['es'],
      frequency_mode: 'once',
    });
    markAdSeen(ad.id);
    expect(selectAdsForVisit([ad], { projectSlug: 'studiolexair', pathname: '/' }).floating).toBeNull();
    const qa = selectAdsForVisit([ad], { projectSlug: 'studiolexair', pathname: '/', qaPreviewId: ad.id });
    expect(qa.floating?.id).toBe(ad.id);
    expect(qa.floating?.delay_seconds).toBe(0);
  });

  it('consulta verificación real de proyectos en ads-feed?op=verify', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          checked_at: '2026-11-17T05:20:00Z',
          projects: [
            {
              slug: 'pequemodas',
              title: 'PequeModas-Juguetería',
              url: 'https://pequemodas.vercel.app/',
              http_status: 200,
              code_detected: true,
              code_method: 'html',
              last_seen_at: '2026-11-17T05:10:00Z',
              last_source: 'ads.js',
              hits_count: 1,
              impressions: 1,
              unique_users: 1,
              clicks: 0,
              status: 'connected',
              detail: 'Código en HTML + 1 pers.',
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const res = await verifyAdProjects();
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/functions/v1/ads-feed?op=verify'),
      expect.objectContaining({ method: 'GET' }),
    );
    expect(res?.projects[0]?.status).toBe('connected');
    expect(res?.projects[0]?.slug).toBe('pequemodas');
    fetchSpy.mockRestore();
  });
});
