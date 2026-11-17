// Capa de reseñas y valoraciones verificadas para cuentas reales de StudioLexair.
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
  rating: number;
  comment: string;
  visible: boolean;
  featured: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReviewSummary {
  count: number;
  average: number;
  countsByStar: [number, number, number, number, number];
}

export function summarizeReviews(reviews: WebReview[]): ReviewSummary {
  const countsByStar: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  let sum = 0;
  let valid = 0;
  for (const r of reviews) {
    const star = Math.round(Number(r.rating));
    if (star >= 1 && star <= 5) {
      countsByStar[star - 1] += 1;
      sum += star;
      valid += 1;
    }
  }
  const average = valid > 0 ? Math.round((sum / valid) * 10) / 10 : 0;
  return { count: valid, average, countsByStar };
}

export function formatReviewDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
}

export async function loadPublicReviews(signal?: AbortSignal): Promise<WebReview[]> {
  const sb = getSupabase();
  if (!sb) return [];
  let q = sb
    .from('web_reviews')
    .select('id, user_id, author_name, business_name, author_role, project_slug, project_url, rating, comment, visible, featured, created_at, updated_at')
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
    .select('id, user_id, author_name, business_name, author_role, project_slug, project_url, rating, comment, visible, featured, created_at, updated_at')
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
