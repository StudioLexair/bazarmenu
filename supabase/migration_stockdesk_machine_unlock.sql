-- Desbloqueo directo de máquinas/cajas con token SDK-XXXX-XXXX-XXXX y verificación servidor-side
-- sin requerir correo ni contraseña del titular en cada caja registradora.
-- También alinea los metadatos de stockdesk_devices_overview.

CREATE OR REPLACE FUNCTION public.stockdesk_activate_machine_token(
  p_token text,
  p_fingerprint text,
  p_name text DEFAULT '',
  p_platform text DEFAULT 'web'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_token, '')));
  v_fp text := left(btrim(coalesce(p_fingerprint, '')), 128);
  v_plat text := left(coalesce(nullif(btrim(p_platform), ''), 'web'), 30);
  v_tok public.web_stockdesk_machine_tokens;
  v_name text;
  v_max integer := 2;
  v_plan text := 'esencial';
  v_biz text := 'StockDesk Negocio';
  v_plan_slug text := 'sistema';
  v_exp timestamptz := null;
  v_days integer := null;
  v_count integer := 0;
  v_dev_id uuid;
  v_link record;
BEGIN
  IF v_code = '' OR v_fp = '' THEN
    RAISE EXCEPTION 'Escribe un token SDK-XXXX-XXXX-XXXX válido.';
  END IF;

  SELECT * INTO v_tok
  FROM public.web_stockdesk_machine_tokens
  WHERE token_code = v_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Token inválido o inexistente.';
  END IF;
  IF v_tok.status = 'revoked' THEN
    RAISE EXCEPTION 'Este token fue revocado por el administrador del negocio.';
  END IF;
  IF v_tok.status = 'activated' THEN
    RAISE EXCEPTION 'Este token ya fue utilizado en otro equipo.';
  END IF;
  IF v_tok.expires_at <= now() THEN
    RAISE EXCEPTION 'Este token venció. Genera uno nuevo desde el panel titular.';
  END IF;
  IF NOT public.stockdesk_owner_is_active(v_tok.owner_user_id) THEN
    RAISE EXCEPTION 'La licencia principal asociada a este token no está activa.';
  END IF;

  SELECT
    l.business_name,
    l.current_plan_slug,
    coalesce(l.stockdesk_plan, 'esencial') AS stockdesk_plan,
    coalesce(l.stockdesk_max_devices, 2) AS stockdesk_max_devices,
    coalesce(l.stockdesk_expires_at, l.created_at + interval '90 days') AS effective_expires_at
  INTO v_link
  FROM public.web_collaborator_links l
  WHERE l.owner_user_id = v_tok.owner_user_id
    AND coalesce(l.stockdesk_enabled, true) = true
  ORDER BY coalesce(l.stockdesk_max_devices, 2) DESC, l.updated_at DESC NULLS LAST
  LIMIT 1;

  IF FOUND THEN
    v_max := greatest(2, coalesce(v_link.stockdesk_max_devices, 2));
    v_plan := coalesce(nullif(v_link.stockdesk_plan, ''), 'esencial');
    v_biz := coalesce(nullif(v_link.business_name, ''), 'StockDesk Negocio');
    v_plan_slug := coalesce(nullif(v_link.current_plan_slug, ''), 'sistema');
    v_exp := v_link.effective_expires_at;
  ELSIF EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = v_tok.owner_user_id AND pr.role = 'ADMIN') THEN
    v_max := 11;
    v_plan := 'negocio';
    v_biz := 'Studio Lexair Admin';
  END IF;

  SELECT count(*)::integer INTO v_count
  FROM public.web_stockdesk_devices
  WHERE owner_user_id = v_tok.owner_user_id
    AND active = true
    AND device_fingerprint <> v_fp;

  IF v_count >= v_max THEN
    RAISE EXCEPTION 'El negocio ya alcanzó el máximo de % equipos activos.', v_max;
  END IF;

  v_name := left(coalesce(nullif(btrim(p_name), ''), v_tok.machine_label), 80);

  INSERT INTO public.web_stockdesk_devices (
    owner_user_id, operator_user_id, device_fingerprint, device_name, platform, token_used, active, last_seen_at
  ) VALUES (
    v_tok.owner_user_id, v_uid, v_fp, v_name, v_plat, v_tok.token_code, true, now()
  )
  ON CONFLICT (owner_user_id, device_fingerprint)
  DO UPDATE SET
    operator_user_id = coalesce(EXCLUDED.operator_user_id, public.web_stockdesk_devices.operator_user_id),
    device_name = EXCLUDED.device_name,
    platform = EXCLUDED.platform,
    token_used = EXCLUDED.token_used,
    active = true,
    last_seen_at = now()
  RETURNING id INTO v_dev_id;

  UPDATE public.web_stockdesk_machine_tokens
  SET status = 'activated',
      activated_device_id = v_dev_id,
      activated_at = now()
  WHERE id = v_tok.id;

  SELECT count(*)::integer INTO v_count
  FROM public.web_stockdesk_devices
  WHERE owner_user_id = v_tok.owner_user_id AND active = true;

  IF v_exp IS NOT NULL THEN
    v_days := greatest(1, ceil(extract(epoch FROM (v_exp - now())) / 86400.0)::integer);
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'allowed', true,
    'is_admin', false,
    'is_trial', v_exp IS NOT NULL,
    'reason', 'machine_token',
    'role_scope', 'machine',
    'user_id', coalesce(v_uid, v_dev_id),
    'owner_user_id', v_tok.owner_user_id,
    'device_id', v_dev_id,
    'device_fingerprint', v_fp,
    'device_name', v_name,
    'token_used', v_tok.token_code,
    'email', coalesce((SELECT email FROM auth.users WHERE id = v_uid), ''),
    'business_name', v_biz,
    'plan_slug', v_plan_slug,
    'stockdesk_plan', v_plan,
    'max_devices', v_max,
    'active_devices', v_count,
    'expires_at', v_exp,
    'days_remaining', v_days
  );
END;
$$;

REVOKE ALL ON FUNCTION public.stockdesk_activate_machine_token(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.stockdesk_activate_machine_token(text, text, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.stockdesk_machine_status(
  p_token text,
  p_fingerprint text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text := upper(btrim(coalesce(p_token, '')));
  v_fp text := left(btrim(coalesce(p_fingerprint, '')), 128);
  v_dev public.web_stockdesk_devices;
  v_link record;
  v_max integer := 2;
  v_plan text := 'esencial';
  v_biz text := 'StockDesk Negocio';
  v_plan_slug text := 'sistema';
  v_exp timestamptz := null;
  v_days integer := null;
  v_count integer := 0;
BEGIN
  IF v_code = '' OR v_fp = '' THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'unauthenticated');
  END IF;

  SELECT * INTO v_dev
  FROM public.web_stockdesk_devices d
  WHERE d.token_used = v_code
    AND d.device_fingerprint = v_fp
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'machine_not_found');
  END IF;

  IF v_dev.active = false THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'device_revoked');
  END IF;

  IF NOT public.stockdesk_owner_is_active(v_dev.owner_user_id) THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'owner_expired');
  END IF;

  UPDATE public.web_stockdesk_devices SET last_seen_at = now() WHERE id = v_dev.id;

  SELECT
    l.business_name,
    l.current_plan_slug,
    coalesce(l.stockdesk_plan, 'esencial') AS stockdesk_plan,
    coalesce(l.stockdesk_max_devices, 2) AS stockdesk_max_devices,
    coalesce(l.stockdesk_expires_at, l.created_at + interval '90 days') AS effective_expires_at
  INTO v_link
  FROM public.web_collaborator_links l
  WHERE l.owner_user_id = v_dev.owner_user_id
    AND coalesce(l.stockdesk_enabled, true) = true
  ORDER BY coalesce(l.stockdesk_max_devices, 2) DESC, l.updated_at DESC NULLS LAST
  LIMIT 1;

  IF FOUND THEN
    v_max := greatest(2, coalesce(v_link.stockdesk_max_devices, 2));
    v_plan := coalesce(nullif(v_link.stockdesk_plan, ''), 'esencial');
    v_biz := coalesce(nullif(v_link.business_name, ''), 'StockDesk Negocio');
    v_plan_slug := coalesce(nullif(v_link.current_plan_slug, ''), 'sistema');
    v_exp := v_link.effective_expires_at;
  ELSIF EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = v_dev.owner_user_id AND pr.role = 'ADMIN') THEN
    v_max := 11;
    v_plan := 'negocio';
    v_biz := 'Studio Lexair Admin';
  END IF;

  SELECT count(*)::integer INTO v_count
  FROM public.web_stockdesk_devices
  WHERE owner_user_id = v_dev.owner_user_id AND active = true;

  IF v_exp IS NOT NULL THEN
    v_days := greatest(1, ceil(extract(epoch FROM (v_exp - now())) / 86400.0)::integer);
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'is_admin', false,
    'is_trial', v_exp IS NOT NULL,
    'reason', 'machine_token',
    'role_scope', 'machine',
    'user_id', v_dev.id,
    'owner_user_id', v_dev.owner_user_id,
    'device_id', v_dev.id,
    'device_fingerprint', v_fp,
    'device_name', v_dev.device_name,
    'token_used', v_code,
    'email', '',
    'business_name', v_biz,
    'plan_slug', v_plan_slug,
    'stockdesk_plan', v_plan,
    'max_devices', v_max,
    'active_devices', v_count,
    'expires_at', v_exp,
    'days_remaining', v_days
  );
END;
$$;

REVOKE ALL ON FUNCTION public.stockdesk_machine_status(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.stockdesk_machine_status(text, text) TO anon, authenticated;
