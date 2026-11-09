import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { writeCache, readCache } from '../lib/cache';
import { useCachedData } from './useRepoData';

const isNumbers = (v: unknown): v is number[] => Array.isArray(v) && v.every((x) => typeof x === 'number');

beforeEach(() => localStorage.clear());

describe('datos con caché (stale-while-revalidate)', () => {
  it('muestra al instante lo guardado mientras pide datos nuevos', async () => {
    writeCache('demo', [1, 2]);
    let resolveNetwork: (v: { data: number[]; source: 'supabase' }) => void = () => undefined;
    const loader = vi.fn(() => new Promise<{ data: number[]; source: 'supabase' }>((r) => (resolveNetwork = r)));
    const { result } = renderHook(() => useCachedData('demo', [0], isNumbers, loader));
    expect(result.current).toEqual([1, 2]);
    expect(loader).toHaveBeenCalledTimes(1);
    await act(async () => resolveNetwork({ data: [3, 4, 5], source: 'supabase' }));
    await waitFor(() => expect(result.current).toEqual([3, 4, 5]));
    expect(readCache('demo', isNumbers)).toEqual([3, 4, 5]);
  });

  it('si la red falla, conserva lo que ya se ve y no lo sustituye por el respaldo', async () => {
    writeCache('demo', [7]);
    const loader = vi.fn(async () => ({ data: [0], source: 'respaldo' as const }));
    const { result } = renderHook(() => useCachedData('demo', [0], isNumbers, loader));
    await waitFor(() => expect(loader).toHaveBeenCalled());
    expect(result.current).toEqual([7]);
    expect(readCache('demo', isNumbers)).toEqual([7]);
  });

  it('en la primera visita pinta el respaldo y luego los datos de la base', async () => {
    const loader = vi.fn(async () => ({ data: [9], source: 'supabase' as const }));
    const { result } = renderHook(() => useCachedData('nuevo', [0], isNumbers, loader));
    expect(result.current).toEqual([0]);
    await waitFor(() => expect(result.current).toEqual([9]));
  });
});
