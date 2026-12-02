import { useCallback, useMemo, useRef } from 'react';
import { newBazarOperationId } from './bazar';

/**
 * Stable operation id per intended change. Retrying the same intent after an uncertain failure reuses the id,
 * so the server replays instead of charging twice; a different intent gets a fresh id.
 */
export function useBazarOperation() {
  const current = useRef<{ key: string; id: string } | null>(null);
  const idFor = useCallback((intent: unknown) => {
    const key = JSON.stringify(intent);
    if (current.current?.key !== key) current.current = { key, id: newBazarOperationId() };
    return current.current.id;
  }, []);
  const settle = useCallback(() => {
    current.current = null;
  }, []);
  return useMemo(() => ({ idFor, settle }), [idFor, settle]);
}
