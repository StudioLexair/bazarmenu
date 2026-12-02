/**
 * L-05: derive missing thumbnails in the owner's browser and store them with bounded retries.
 * - every pending product is processed (batches of BATCH), not only the first 20;
 * - a failed save is retried (RETRY_DELAYS_MS); if it still fails, those products are released so a later reload retries;
 * - a photo that cannot be decoded is not retried in this session (no loops).
 */
export const THUMB_BATCH = 20;
export const THUMB_RETRY_DELAYS_MS = [800, 2500] as const;

export interface ThumbCandidate { id: string; image_url?: string | null; thumb_url?: string | null }
export interface ThumbBackfillDeps {
  make: (imageUrl: string) => Promise<string | null>;
  save: (items: { id: string; thumb_url: string }[]) => Promise<unknown>;
  sleep?: (ms: number) => Promise<void>;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function backfillThumbnails(products: ThumbCandidate[], attempted: Set<string>, deps: ThumbBackfillDeps): Promise<Map<string, string>> {
  const sleep = deps.sleep ?? wait;
  const saved = new Map<string, string>();
  const pending = products.filter((p) => p.image_url && !p.thumb_url && !attempted.has(p.id));
  for (let i = 0; i < pending.length; i += THUMB_BATCH) {
    const batch = pending.slice(i, i + THUMB_BATCH);
    for (const p of batch) attempted.add(p.id);
    const items: { id: string; thumb_url: string }[] = [];
    for (const p of batch) {
      const thumb = await deps.make(String(p.image_url)).catch(() => null);
      if (thumb) items.push({ id: p.id, thumb_url: thumb });
    }
    if (!items.length) continue;
    for (let attempt = 0; ; attempt += 1) {
      try {
        await deps.save(items);
        break;
      } catch (error) {
        if (attempt >= THUMB_RETRY_DELAYS_MS.length) {
          for (const item of items) attempted.delete(item.id);
          throw error;
        }
        await sleep(THUMB_RETRY_DELAYS_MS[attempt]);
      }
    }
    for (const item of items) saved.set(item.id, item.thumb_url);
  }
  return saved;
}
