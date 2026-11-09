// Hooks de datos del portal. Muestran primero lo guardado (caché local) y después
// piden la versión en vivo. Estados: loading (sin datos), live (en vivo), cached (sin red, dato guardado), error.
import { useCallback, useEffect, useRef, useState } from 'react';
import { readCache, writeCache } from '../lib/cache';
import {
  isAnalytics,
  isCollabList,
  loadAnalytics,
  loadMyProjects,
  loadMyRequests,
  type AnalyticsData,
  type ClientRequest,
  type CollabProject,
} from '../lib/collab';
import type { ProposalData } from '../lib/collab';
import type { RepoProject, ProjectCategory } from './repo';

export type LiveStatus = 'loading' | 'live' | 'cached' | 'error';

export function useLive<T>(
  key: string | null,
  initial: T,
  isValid: (value: unknown) => value is T,
  loader: () => Promise<T>,
): { data: T; status: LiveStatus; reload: () => void } {
  const [data, setData] = useState<T>(() => (key ? readCache(key, isValid) : null) ?? initial);
  const [status, setStatus] = useState<LiveStatus>(key ? 'loading' : 'error');
  const [tick, setTick] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    if (!key) return;
    let alive = true;
    setStatus('loading');
    loaderRef.current()
      .then((value) => {
        if (!alive) return;
        writeCache(key, value);
        setData(value);
        setStatus('live');
      })
      .catch(() => {
        if (!alive) return;
        setStatus(key && readCache(key, isValid) ? 'cached' : 'error');
      });
    return () => {
      alive = false;
    };
    // isValid es una función estable definida fuera del componente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, status, reload };
}

export function useCollabProjects(userId: string | null) {
  return useLive<CollabProject[]>(userId ? `colab:projects:${userId}` : null, [], isCollabList, loadMyProjects);
}

export function useAnalytics(linkId: string | null, days = 14) {
  return useLive<AnalyticsData | null>(
    linkId ? `colab:analytics:${linkId}:${days}` : null,
    null,
    (v): v is AnalyticsData | null => v === null || isAnalytics(v),
    () => loadAnalytics(linkId as string, days),
  );
}

const isRequestList = (v: unknown): v is ClientRequest[] => Array.isArray(v);

export function useRequests(userId: string | null) {
  return useLive<ClientRequest[]>(userId ? `colab:requests:${userId}` : null, [], isRequestList, loadMyRequests);
}

const isProposal = (v: unknown): v is ProposalData | null =>
  v === null || (typeof v === 'object' && v !== null && typeof (v as ProposalData).business_name === 'string');

export function useProposal(slug: string | null, loader: (slug: string) => Promise<ProposalData | null>) {
  return useLive<ProposalData | null>(slug ? `proposal:${slug}` : null, null, isProposal, () => loader(slug as string));
}

/** Convierte un resumen de proyecto (portal o propuesta) al formato que usa el visor. */
export function repoProjectFromSummary(p: {
  slug: string;
  title: string;
  description: string;
  project_url: string;
  image_url: string | null;
  embeddable: boolean;
  category?: string;
  tags?: string[];
  note?: string | null;
}): RepoProject {
  return {
    id: p.slug,
    slug: p.slug,
    title: p.title,
    description: p.description,
    project_url: p.project_url,
    image_url: p.image_url,
    category: (p.category ?? 'Web Básica') as ProjectCategory,
    tags: p.tags ?? [],
    note: p.note ?? null,
    embeddable: p.embeddable,
    featured: false,
    active: true,
    sort_order: 0,
  };
}
