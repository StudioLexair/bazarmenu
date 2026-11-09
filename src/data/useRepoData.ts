// Hooks de datos con patrón stale-while-revalidate:
// 1) Pinta al instante lo guardado en el navegador (o el respaldo en la primera visita).
// 2) En segundo plano pide Supabase con un límite de 4 s y, si responde, actualiza y guarda.
import { useEffect, useState } from 'react';
import { readCache, writeCache } from '../lib/cache';
import {
  FALLBACK_PLANS,
  FALLBACK_PROJECTS,
  NETWORK_TIMEOUT_MS,
  isPlanList,
  isProjectList,
  loadPlans,
  loadProjects,
  type LoadResult,
  type RepoPlan,
  type RepoProject,
} from './repo';

export function useCachedData<T>(
  key: string,
  fallback: T,
  isValid: (v: unknown) => v is T,
  loader: (signal: AbortSignal) => Promise<LoadResult<T>>,
): T {
  const [data, setData] = useState<T>(() => readCache(key, isValid) ?? fallback);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
    loader(controller.signal)
      .then((result) => {
        // Solo se aplica si Supabase respondió: el respaldo nunca sustituye datos ya guardados.
        if (alive && result.source === 'supabase') {
          setData(result.data);
          writeCache(key, result.data);
        }
      })
      .catch(() => undefined)
      .finally(() => clearTimeout(timer));
    return () => {
      alive = false;
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return data;
}

export function useProjects(): RepoProject[] {
  return useCachedData('web_projects', FALLBACK_PROJECTS, isProjectList, loadProjects);
}

export function usePlans(): RepoPlan[] {
  return useCachedData('web_plans', FALLBACK_PLANS, isPlanList, loadPlans);
}
