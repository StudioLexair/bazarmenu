// Capa de reseñas y valoraciones verificadas para cuentas reales de StudioLexair.
import { AMBASSADOR_TIERS } from './ambassadors';
import { getSupabase } from './supabase';

export type ReviewRole = 'Cliente verificado' | 'Embajador verificado' | 'Cliente y Embajador' | 'Miembro StudioLexair' | string;

export interface WebReview {
  id: string;
  user_id: string;
  author_name: string;
  business_name: string;
  author_role: ReviewRole;
  project_slug?: string;
  project_url?: string;
  ambassador_rank?: number;
  ambassador_tier_name?: string;
  verified_account?: boolean;
  rating: number;
  comment: string;
  visible: boolean;
  featured: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReviewSummary {
  count: number;
  verifiedCount: number;
  average: number;
  countsByStar: [number, number, number, number, number];
}

export function isVerifiedReview(rev: Pick<WebReview, 'verified_account' | 'author_role'>): boolean {
  if (typeof rev.verified_account === 'boolean') return rev.verified_account;
  return /verificad|cliente|embajador/i.test(rev.author_role || '');
}

export function reviewAmbassadorRank(rev: Pick<WebReview, 'ambassador_rank' | 'ambassador_tier_name' | 'author_role'>): {
  rank: number;
  name: string;
} | null {
  const rank = Number(rev.ambassador_rank || 0);
  if (rank >= 1 && rank <= 5) {
    const fallbackName = AMBASSADOR_TIERS.find((t) => t.rank === rank)?.name ?? `Rango ${rank}`;
    return { rank, name: (rev.ambassador_tier_name || '').trim() || fallbackName };
  }
  if (/embajador/i.test(rev.author_role || '') && (rev.ambassador_tier_name || '').trim()) {
    const matched = AMBASSADOR_TIERS.find((t) => t.name.toLowerCase() === rev.ambassador_tier_name!.trim().toLowerCase());
    return { rank: matched?.rank ?? 1, name: rev.ambassador_tier_name!.trim() };
  }
  return null;
}

export function authorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function summarizeReviews(reviews: WebReview[]): ReviewSummary {
  const countsByStar: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  let sum = 0;
  let valid = 0;
  let verifiedCount = 0;
  for (const r of reviews) {
    const star = Math.round(Number(r.rating));
    if (star >= 1 && star <= 5) {
      countsByStar[star - 1] += 1;
      sum += star;
      valid += 1;
      if (isVerifiedReview(r)) verifiedCount += 1;
    }
  }
  const average = valid > 0 ? Math.round((sum / valid) * 10) / 10 : 0;
  return { count: valid, verifiedCount, average, countsByStar };
}

export function formatReviewDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
}

const REVIEW_SELECT =
  'id, user_id, author_name, business_name, author_role, project_slug, project_url, ambassador_rank, ambassador_tier_name, verified_account, rating, comment, visible, featured, created_at, updated_at';

export async function loadPublicReviews(signal?: AbortSignal): Promise<WebReview[]> {
  const sb = getSupabase();
  if (!sb) return [];
  let q = sb
    .from('web_reviews')
    .select(REVIEW_SELECT)
    .eq('visible', true)
    .order('featured', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(30);
  if (signal) q = q.abortSignal(signal);
  const { data, error } = await q;
  if (error || !Array.isArray(data)) return [];
  return data as WebReview[];
}

export async function loadMyReview(userId: string): Promise<WebReview | null> {
  const sb = getSupabase();
  if (!sb || !userId) return null;
  const { data, error } = await sb
    .from('web_reviews')
    .select(REVIEW_SELECT)
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as WebReview;
}

export async function submitVerifiedReview(input: {
  rating: number;
  authorName: string;
  businessName: string;
  comment: string;
}): Promise<WebReview> {
  const sb = getSupabase();
  if (!sb) throw new Error('El servicio de reseñas no está disponible ahora.');
  const rating = Math.round(Number(input.rating));
  if (rating < 1 || rating > 5) throw new Error('Elige una valoración entre 1 y 5 estrellas.');
  const authorName = input.authorName.trim();
  if (authorName.length < 2) throw new Error('Escribe tu nombre (mínimo 2 caracteres).');
  const comment = input.comment.trim();
  if (comment.length < 10) throw new Error('Escribe al menos 10 caracteres contando tu experiencia.');

  const { data, error } = await sb.rpc('submit_verified_review', {
    p_rating: rating,
    p_author_name: authorName,
    p_business_name: input.businessName.trim(),
    p_comment: comment,
  });
  if (error || !data) {
    throw new Error(error?.message || 'No pudimos guardar tu reseña. Verifica tu sesión e inténtalo de nuevo.');
  }
  return data as WebReview;
}
