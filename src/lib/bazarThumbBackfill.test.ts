import { describe, expect, it, vi } from 'vitest';
import { backfillThumbnails, THUMB_BATCH, THUMB_RETRY_DELAYS_MS } from './bazarThumbBackfill';

const product = (i: number, extra: Record<string, string | null> = {}) => ({ id: `p${i}`, image_url: `data:image/png;base64,${i}`, thumb_url: null, ...extra });
const make = async (url: string) => `thumb:${url.slice(-2)}`;
const sleep = vi.fn(async () => undefined);

describe('thumbnail backfill retry (L-05)', () => {
  it('retries a transient save failure and stores each thumbnail once', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(1);
    const attempted = new Set<string>();
    const saved = await backfillThumbnails([product(1), product(2)], attempted, { make, save, sleep });
    expect(save).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(THUMB_RETRY_DELAYS_MS[0]);
    expect([...saved.keys()]).toEqual(['p1', 'p2']);
    expect(attempted).toEqual(new Set(['p1', 'p2']));
  });

  it('after the last retry fails, releases the products so a later reload retries them', async () => {
    const save = vi.fn().mockRejectedValue(new Error('down'));
    const attempted = new Set<string>();
    await expect(backfillThumbnails([product(1)], attempted, { make, save, sleep })).rejects.toThrow('down');
    expect(save).toHaveBeenCalledTimes(THUMB_RETRY_DELAYS_MS.length + 1);
    expect(attempted.has('p1')).toBe(false);
    const ok = vi.fn().mockResolvedValue(1);
    const saved = await backfillThumbnails([product(1)], attempted, { make, save: ok, sleep });
    expect(saved.get('p1')).toBe('thumb:,1');
  });

  it('processes every pending product in batches, not only the first batch', async () => {
    const save = vi.fn().mockResolvedValue(1);
    const list = Array.from({ length: THUMB_BATCH + 5 }, (_, i) => product(i + 10));
    const saved = await backfillThumbnails(list, new Set(), { make, save, sleep });
    expect(save).toHaveBeenCalledTimes(2);
    expect(saved.size).toBe(THUMB_BATCH + 5);
  });

  it('does not retry undecodable photos or products that already have a thumbnail', async () => {
    const save = vi.fn().mockResolvedValue(1);
    const attempted = new Set<string>();
    const broken = vi.fn(async () => null);
    await backfillThumbnails([product(1), product(2, { thumb_url: 'x' }), product(3, { image_url: null })], attempted, { make: broken, save, sleep });
    expect(save).not.toHaveBeenCalled();
    expect(broken).toHaveBeenCalledTimes(1);
    await backfillThumbnails([product(1)], attempted, { make: broken, save, sleep });
    expect(broken).toHaveBeenCalledTimes(1);
  });
});
