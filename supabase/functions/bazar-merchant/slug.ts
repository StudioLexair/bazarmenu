/**
 * Canonical Bazar slug (L-01). Single TypeScript implementation shared by the SPA and the Edge Function; the SQL
 * function public.bazar__slugify implements the same steps and both are checked against tests/fixtures/slug-vectors.json.
 * Locale independent: Unicode NFKD, combining marks removed, ASCII-only lowercasing (no locale/collation rules),
 * every run of other characters becomes one "-", trimmed, at most 48 characters.
 */
export const BAZAR_SLUG_MAX = 48;

export function bazarSlugBase(raw: string): string {
  return String(raw ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[A-Z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 32))
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, BAZAR_SLUG_MAX)
    .replace(/-+$/g, '');
}
