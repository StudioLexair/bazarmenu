-- Reseñas v2: rango de embajador en vivo y estado de cuenta verificada en web_reviews.
-- Idempotente y seguro sobre migration_reviews.sql + migration_platform_v3.sql.

ALTER TABLE public.web_reviews
  ADD COLUMN IF NOT EXISTS ambassador_rank smallint NOT NULL DEFAULT 0 CHECK (ambassador_rank BETWEEN 0 AND 5),
  ADD COLUMN IF NOT EXISTS ambassador_tier_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS verified_account boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.ambassador_tier_name(p_paid integer)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH cfg AS (
    SELECT value
    FROM public.web_site_settings
    WHERE key = 'ambassador_tiers'
    LIMIT 1
  ),
  tiers AS (
    SELECT
      (e->>'minPaid')::integer AS min_paid,
      btrim(e->>'name') AS tier_name
    FROM cfg, jsonb_array_elements(cfg.value) AS e
  )
  SELECT coalesce(
    (SELECT tier_name FROM tiers WHERE greatest(0, coalesce(p_paid, 0)) >= min_paid ORDER BY min_paid DESC LIMIT 1),
    CASE
      WHEN coalesce(p_paid, 0) >= 15 THEN 'Máximo Élite'
      WHEN coalesce(p_paid, 0) >= 10 THEN 'Oro'
      WHEN coalesce(p_paid, 0) >= 6 THEN 'Plata'
      WHEN coalesce(p_paid, 0) >= 3 THEN 'Bronce'
      ELSE 'Inicial'
    END
  );
$$;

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
  v_amb_id uuid := null;
  v_amb_paid integer := 0;
  v_amb_rank smallint := 0;
  v_amb_tier_name text := '';
  v_collab_biz text := '';
  v_proj_slug text := '';
  v_proj_url text := '';
  v_amb_name text := '';
  v_profile_name text := '';
  v_role text := 'Miembro StudioLexair';
  v_verified boolean := false;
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

  SELECT
    l.business_name,
    coalesce(p.slug, ''),
    coalesce(p.project_url, '')
  INTO v_collab_biz, v_proj_slug, v_proj_url
  FROM public.web_collaborator_links l
  LEFT JOIN public.web_projects p ON p.id = l.project_id AND p.active = true
  WHERE l.owner_user_id = v_uid
  ORDER BY l.updated_at DESC
  LIMIT 1;
  v_has_collab := FOUND;

  SELECT a.id, a.full_name
    INTO v_amb_id, v_amb_name
    FROM public.web_ambassadors a
    WHERE a.user_id = v_uid
    LIMIT 1;
  v_has_amb := FOUND;

  IF v_has_amb AND v_amb_id IS NOT NULL THEN
    SELECT count(*)::integer
      INTO v_amb_paid
      FROM public.web_referrals r
      WHERE r.ambassador_id = v_amb_id AND r.stage >= 4;
    v_amb_rank := public.ambassador_rank(v_amb_paid);
    v_amb_tier_name := public.ambassador_tier_name(v_amb_paid);
  END IF;

  SELECT full_name
    INTO v_profile_name
    FROM public.profiles
    WHERE id = v_uid
    LIMIT 1;

  IF v_has_collab AND v_has_amb THEN
    v_role := 'Cliente y Embajador';
    v_verified := true;
  ELSIF v_has_collab THEN
    v_role := 'Cliente verificado';
    v_verified := true;
  ELSIF v_has_amb THEN
    v_role := 'Embajador verificado';
    v_verified := true;
  ELSE
    v_role := 'Miembro StudioLexair';
    v_verified := false;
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
    user_id, author_name, business_name, author_role, rating, comment, visible,
    project_slug, project_url, ambassador_rank, ambassador_tier_name, verified_account
  ) VALUES (
    v_uid, v_author, v_business, v_role, p_rating, v_comment, true,
    coalesce(v_proj_slug, ''), coalesce(v_proj_url, ''), v_amb_rank, coalesce(v_amb_tier_name, ''), v_verified
  )
  ON CONFLICT (user_id) DO UPDATE SET
    author_name = EXCLUDED.author_name,
    business_name = EXCLUDED.business_name,
    author_role = EXCLUDED.author_role,
    rating = EXCLUDED.rating,
    comment = EXCLUDED.comment,
    project_slug = EXCLUDED.project_slug,
    project_url = EXCLUDED.project_url,
    ambassador_rank = EXCLUDED.ambassador_rank,
    ambassador_tier_name = EXCLUDED.ambassador_tier_name,
    verified_account = EXCLUDED.verified_account,
    updated_at = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_verified_review(integer, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_verified_review(integer, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.sync_review_ambassador_rank()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amb_id uuid := coalesce(NEW.ambassador_id, OLD.ambassador_id);
  v_uid uuid;
  v_paid integer := 0;
BEGIN
  IF v_amb_id IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT user_id INTO v_uid FROM public.web_ambassadors WHERE id = v_amb_id LIMIT 1;
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT count(*)::integer INTO v_paid FROM public.web_referrals WHERE ambassador_id = v_amb_id AND stage >= 4;
  UPDATE public.web_reviews
  SET
    ambassador_rank = public.ambassador_rank(v_paid),
    ambassador_tier_name = public.ambassador_tier_name(v_paid),
    verified_account = true
  WHERE user_id = v_uid;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS web_referrals_sync_review_rank_tg ON public.web_referrals;
CREATE TRIGGER web_referrals_sync_review_rank_tg
AFTER INSERT OR UPDATE OF stage OR DELETE ON public.web_referrals
FOR EACH ROW EXECUTE FUNCTION public.sync_review_ambassador_rank();

-- Backfill de reseñas ya publicadas
WITH amb_stats AS (
  SELECT
    a.user_id,
    count(r.*) FILTER (WHERE r.stage >= 4)::integer AS paid_count
  FROM public.web_ambassadors a
  LEFT JOIN public.web_referrals r ON r.ambassador_id = a.id
  GROUP BY a.user_id
),
collab_users AS (
  SELECT DISTINCT owner_user_id AS user_id
  FROM public.web_collaborator_links
  WHERE owner_user_id IS NOT NULL
)
UPDATE public.web_reviews w
SET
  verified_account = (
    EXISTS (SELECT 1 FROM amb_stats s WHERE s.user_id = w.user_id)
    OR EXISTS (SELECT 1 FROM collab_users c WHERE c.user_id = w.user_id)
    OR w.author_role IN ('Cliente verificado', 'Embajador verificado', 'Cliente y Embajador')
  ),
  ambassador_rank = coalesce((SELECT public.ambassador_rank(s.paid_count) FROM amb_stats s WHERE s.user_id = w.user_id), 0),
  ambassador_tier_name = coalesce((SELECT public.ambassador_tier_name(s.paid_count) FROM amb_stats s WHERE s.user_id = w.user_id), '');
