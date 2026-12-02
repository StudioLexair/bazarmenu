import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('../lib/supabase', () => ({ SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '', getSupabase: () => ({ rpc }) }));
const reload = vi.fn(async () => undefined);
vi.mock('../lib/lazyRetry', () => ({ clearServiceWorkerCachesAndReload: () => reload() }));

import { BAZAR_CLIENT_CONTRACT, checkBazarApiContract } from '../lib/apiContract';
import { BazarVersionGuard } from './BazarVersionGuard';

describe('client/API contract check (C2)', () => {
  beforeEach(() => { rpc.mockReset(); reload.mockReset(); });

  it('reports reload only when the server requires a newer client', async () => {
    rpc.mockResolvedValueOnce({ data: { contract: 2, min_client: BAZAR_CLIENT_CONTRACT }, error: null });
    await expect(checkBazarApiContract()).resolves.toBe('ok');
    rpc.mockResolvedValueOnce({ data: { contract: 3, min_client: BAZAR_CLIENT_CONTRACT + 1 }, error: null });
    await expect(checkBazarApiContract()).resolves.toBe('reload');
    expect(rpc).toHaveBeenCalledWith('bazar_api_contract');
  });

  it('never blocks on errors, offline or malformed answers', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'not found' } });
    await expect(checkBazarApiContract()).resolves.toBe('unknown');
    rpc.mockRejectedValueOnce(new Error('offline'));
    await expect(checkBazarApiContract()).resolves.toBe('unknown');
    rpc.mockResolvedValueOnce({ data: { min_client: 'x' }, error: null });
    await expect(checkBazarApiContract()).resolves.toBe('unknown');
  });

  it('shows a blocking reload dialog for an incompatible tab and reloads on demand', async () => {
    rpc.mockResolvedValue({ data: { contract: 3, min_client: 3 }, error: null });
    render(<BazarVersionGuard />);
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Hay una nueva versión de Bazar');
    await act(async () => { screen.getByRole('button', { name: 'Recargar ahora' }).click(); });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('renders nothing for a compatible tab', async () => {
    rpc.mockResolvedValue({ data: { contract: 2, min_client: 2 }, error: null });
    const { container } = render(<BazarVersionGuard />);
    await act(async () => { await Promise.resolve(); });
    expect(container).toBeEmptyDOMElement();
  });
});
