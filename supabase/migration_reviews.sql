-- Reseñas y valoraciones verificadas por cuentas reales de StudioLexair.
-- Solo usuarios autenticados pueden crear o actualizar su propia reseña (1 por cuenta).
-- Cualquier visitante puede leer únicamente las reseñas marcadas como visible = true.

CREATE TABLE IF NOT EXISTS public.web_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name text NOT NULL CHECK (char_length(btrim(author_name)) BETWEEN 2 AND 80),
  business_name text NOT NULL DEFAULT '' CHECK (char_length(business_name) <= 90),
  author_role text NOT NULL DEFAULT 'Miembro StudioLexair',
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL CHECK (char_length(btrim(comment)) BETWEEN 10 AND 500),
  visible boolean NOT NULL DEFAULT true,
  featured boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS web_reviews_public_idx
  ON public.web_reviews (visible, featured DESC, created_at DESC);

ALTER TABLE public.web_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "web_reviews_select" ON public.web_reviews;
CREATE POLICY "web_reviews_select"
  ON public.web_reviews
  FOR SELECT
  USING (
    visible = true
    OR auth.uid() = user_id
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "web_reviews_admin_update" ON public.web_reviews;
CREATE POLICY "web_reviews_admin_update"
  ON public.web_reviews
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "web_reviews_admin_delete" ON public.web_reviews;
CREATE POLICY "web_reviews_admin_delete"
  ON public.web_reviews
  FOR DELETE
  USING (public.is_admin());

REVOKE ALL ON public.web_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.web_reviews TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.web_reviews TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_verified_review(
  p_rating integer,
  p_author_name text,
  p_business_name text,
  p_comment text
)
RETURNS public.web_reviews
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_author text;
  v_business text;
  v_comment text;
  v_has_collab boolean := false;
  v_has_amb boolean := false;
  v_collab_biz text := '';
  v_amb_name text := '';
  v_profile_name text := '';
  v_role text := 'Miembro StudioLexair';
  v_row public.web_reviews;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión con una cuenta de StudioLexair para dejar una reseña.';
  END IF;

  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'Elige una valoración entre 1 y 5 estrellas.';
  END IF;

  v_comment := regexp_replace(btrim(coalesce(p_comment, '')), '\s+', ' ', 'g');
  IF char_length(v_comment) < 10 THEN
    RAISE EXCEPTION 'Escribe al menos 10 caracteres contando tu experiencia.';
  END IF;
  IF char_length(v_comment) > 500 THEN
    v_comment := left(v_comment, 500);
  END IF;

  SELECT business_name
    INTO v_collab_biz
    FROM public.web_collaborator_links
    WHERE collaborator_user_id = v_uid
    ORDER BY updated_at DESC
    LIMIT 1;
  v_has_collab := FOUND;

  SELECT full_name
    INTO v_amb_name
    FROM public.web_ambassadors
    WHERE user_id = v_uid
    LIMIT 1;
  v_has_amb := FOUND;

  SELECT full_name
    INTO v_profile_name
    FROM public.profiles
    WHERE id = v_uid
    LIMIT 1;

  IF v_has_collab AND v_has_amb THEN
    v_role := 'Cliente y Embajador';
  ELSIF v_has_collab THEN
    v_role := 'Cliente verificado';
  ELSIF v_has_amb THEN
    v_role := 'Embajador verificado';
  ELSE
    v_role := 'Miembro StudioLexair';
  END IF;

  v_author := btrim(coalesce(p_author_name, ''));
  IF v_author = '' THEN
    v_author := coalesce(nullif(btrim(v_amb_name), ''), nullif(btrim(v_profile_name), ''), 'Cliente StudioLexair');
  END IF;
  IF char_length(v_author) < 2 OR char_length(v_author) > 80 THEN
    RAISE EXCEPTION 'Escribe tu nombre (entre 2 y 80 caracteres).';
  END IF;

  v_business := left(btrim(coalesce(nullif(btrim(p_business_name), ''), v_collab_biz, '')), 90);

  INSERT INTO public.web_reviews (
    user_id, author_name, business_name, author_role, rating, comment, visible
  ) VALUES (
    v_uid, v_author, v_business, v_role, p_rating, v_comment, true
  )
  ON CONFLICT (user_id) DO UPDATE SET
    author_name = EXCLUDED.author_name,
    business_name = EXCLUDED.business_name,
    author_role = EXCLUDED.author_role,
    rating = EXCLUDED.rating,
    comment = EXCLUDED.comment,
    updated_at = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_verified_review(integer, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_verified_review(integer, text, text, text) TO authenticated;
