-- Actualización v4 de Studio Lexair (idempotente sobre ywrspyrplgwxkwdboaiz):
-- 1) Descuentos/eventos y precios USD en web_plans (Studio Lexair).
-- 2) Tokens de descuento configurables (1 uso, N usos, ilimitado, caducidad, por plataforma/plan).
-- 3) Metadata de proyecto, plan y descuento en web_contracts.
-- 4) Eliminación completa de embajadores (y opcionalmente su cuenta si no es ADMIN).
-- 5) Acceso maestro ilimitado del ADMIN en StockDesk y comprobación rápida de rol.

ALTER TABLE public.web_plans
  ADD COLUMN IF NOT EXISTS price_usd numeric(10, 2),
  ADD COLUMN IF NOT EXISTS discount_percent integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_cup integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_starts_at timestamptz,
  ADD COLUMN IF NOT EXISTS discount_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS discount_label text;

ALTER TABLE public.web_contracts
  ADD COLUMN IF NOT EXISTS project_name text,
  ADD COLUMN IF NOT EXISTS plan_code text,
  ADD COLUMN IF NOT EXISTS discount_token text,
  ADD COLUMN IF NOT EXISTS discount_cup integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS original_total_cup integer;

CREATE TABLE IF NOT EXISTS public.web_discount_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  title text NOT NULL,
  platform text NOT NULL DEFAULT 'all' CHECK (platform IN ('studiolexair', 'stockdesk', 'all')),
  discount_type text NOT NULL DEFAULT 'porcentaje' CHECK (discount_type IN ('porcentaje', 'monto_fijo')),
  discount_value integer NOT NULL CHECK (discount_value > 0),
  applies_to_plans text[] NOT NULL DEFAULT ARRAY[]::text[],
  usage_mode text NOT NULL DEFAULT 'single' CHECK (usage_mode IN ('single', 'multi', 'unlimited')),
  max_uses integer CHECK (max_uses IS NULL OR max_uses >= 1),
  uses_count integer NOT NULL DEFAULT 0,
  starts_at timestamptz,
  expires_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.web_discount_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "web_discount_tokens: admin todo" ON public.web_discount_tokens;
CREATE POLICY "web_discount_tokens: admin todo" ON public.web_discount_tokens
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE OR REPLACE FUNCTION public.validate_discount_token(
  p_code text,
  p_platform text DEFAULT 'studiolexair',
  p_plan_code text DEFAULT null
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_row public.web_discount_tokens%rowtype;
BEGIN
  IF v_code = '' THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'empty', 'message', 'Escribe un token de descuento.');
  END IF;

  SELECT * INTO v_row FROM public.web_discount_tokens WHERE upper(code) = v_code LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'not_found', 'message', 'Token de descuento no encontrado.');
  END IF;

  IF NOT v_row.active THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'inactive', 'message', 'Este token fue desactivado.');
  END IF;

  IF v_row.starts_at IS NOT NULL AND v_row.starts_at > now() THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'not_started', 'message', 'Este token aún no inicia su vigencia.');
  END IF;

  IF v_row.expires_at IS NOT NULL AND v_row.expires_at <= now() THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'expired', 'message', 'Este token ya caducó.');
  END IF;

  IF v_row.usage_mode = 'single' AND v_row.uses_count >= 1 THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'exhausted', 'message', 'Este token de un solo uso ya fue utilizado.');
  END IF;

  IF v_row.usage_mode = 'multi' AND v_row.max_uses IS NOT NULL AND v_row.uses_count >= v_row.max_uses THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'exhausted', 'message', 'Este token alcanzó el máximo de usos permitidos.');
  END IF;

  IF p_platform IS NOT NULL AND v_row.platform <> 'all' AND v_row.platform <> p_platform THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'wrong_platform', 'message', 'Este token no aplica para esta plataforma.');
  END IF;

  IF p_plan_code IS NOT NULL AND array_length(v_row.applies_to_plans, 1) > 0 AND NOT (p_plan_code = ANY(v_row.applies_to_plans)) THEN
    RETURN jsonb_build_object('valid', false, 'reason', 'wrong_plan', 'message', 'Este token no aplica para el plan seleccionado.');
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'id', v_row.id,
    'code', v_row.code,
    'title', v_row.title,
    'platform', v_row.platform,
    'discount_type', v_row.discount_type,
    'discount_value', v_row.discount_value,
    'usage_mode', v_row.usage_mode,
    'max_uses', v_row.max_uses,
    'uses_count', v_row.uses_count,
    'expires_at', v_row.expires_at,
    'applies_to_plans', v_row.applies_to_plans
  );
END
$function$;

CREATE OR REPLACE FUNCTION public.redeem_discount_token(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_check jsonb;
  v_row public.web_discount_tokens%rowtype;
BEGIN
  v_check := public.validate_discount_token(v_code, NULL, NULL);
  IF coalesce((v_check->>'valid')::boolean, false) = false THEN
    RETURN v_check;
  END IF;

  UPDATE public.web_discount_tokens
  SET uses_count = uses_count + 1, updated_at = now()
  WHERE upper(code) = v_code
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'valid', true,
    'redeemed', true,
    'code', v_row.code,
    'uses_count', v_row.uses_count
  );
END
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_contract_meta(
  p_contract_id uuid,
  p_project_name text DEFAULT null,
  p_plan_code text DEFAULT null,
  p_discount_token text DEFAULT null,
  p_discount_cup integer DEFAULT 0,
  p_original_total_cup integer DEFAULT null
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'no_autorizado'; END IF;
  UPDATE public.web_contracts
  SET
    project_name = nullif(btrim(coalesce(p_project_name, '')), ''),
    plan_code = nullif(btrim(coalesce(p_plan_code, '')), ''),
    discount_token = nullif(upper(btrim(coalesce(p_discount_token, ''))), ''),
    discount_cup = greatest(0, coalesce(p_discount_cup, 0)),
    original_total_cup = p_original_total_cup
  WHERE id = p_contract_id;
END
$function$;

CREATE OR REPLACE FUNCTION public.admin_delete_ambassador(
  p_ambassador_id uuid,
  p_delete_account boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_amb public.web_ambassadors%rowtype;
  v_is_target_admin boolean := false;
  v_account_deleted boolean := false;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'no_autorizado'; END IF;

  SELECT * INTO v_amb FROM public.web_ambassadors WHERE id = p_ambassador_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'embajador_no_encontrado'; END IF;

  DELETE FROM public.web_referrals WHERE ambassador_id = p_ambassador_id;
  DELETE FROM public.web_ambassador_visits WHERE ambassador_id = p_ambassador_id;
  DELETE FROM public.web_ambassadors WHERE id = p_ambassador_id;

  IF p_delete_account AND v_amb.user_id IS NOT NULL THEN
    SELECT exists(SELECT 1 FROM public.profiles p WHERE p.id = v_amb.user_id AND p.role = 'ADMIN')
      INTO v_is_target_admin;
    IF NOT v_is_target_admin THEN
      DELETE FROM public.web_collaborator_links WHERE owner_user_id = v_amb.user_id;
      DELETE FROM public.profiles WHERE id = v_amb.user_id;
      DELETE FROM auth.users WHERE id = v_amb.user_id;
      v_account_deleted := true;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'ambassador_id', p_ambassador_id,
    'code', v_amb.code,
    'account_deleted', v_account_deleted
  );
END
$function$;

CREATE OR REPLACE FUNCTION public.stockdesk_access_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_email text := '';
  v_link record;
  v_device record;
  v_expired_link record;
  v_has_any_link boolean := false;
  v_exp timestamptz;
  v_days integer := null;
  v_max_devices integer := 2;
  v_plan text := 'esencial';
  v_active_devices integer := 0;
begin
  if v_uid is null then
    return jsonb_build_object(
      'allowed', false,
      'is_admin', false,
      'is_trial', false,
      'reason', 'unauthenticated',
      'user_id', null,
      'email', '',
      'business_name', '',
      'plan_slug', '',
      'stockdesk_plan', 'esencial',
      'max_devices', 2,
      'active_devices', 0,
      'expires_at', null,
      'days_remaining', null
    );
  end if;

  select exists (
    select 1 from public.profiles pr
    where pr.id = v_uid and pr.role = 'ADMIN'
  ) into v_is_admin;

  select coalesce(u.email, '') into v_email
  from auth.users u
  where u.id = v_uid;

  select
    l.id,
    l.business_name,
    l.current_plan_slug,
    l.payment_status,
    l.stockdesk_enabled,
    coalesce(l.stockdesk_plan, 'esencial') as stockdesk_plan,
    coalesce(l.stockdesk_max_devices, 2) as stockdesk_max_devices,
    coalesce(l.stockdesk_expires_at, l.created_at + interval '90 days') as effective_expires_at
  into v_link
  from public.web_collaborator_links l
  where l.owner_user_id = v_uid
    and coalesce(l.stockdesk_enabled, true) = true
    and coalesce(l.stockdesk_expires_at, l.created_at + interval '90 days') > now()
  order by effective_expires_at desc, l.updated_at desc nulls last, l.created_at desc
  limit 1;

  if v_is_admin then
    select count(*)::integer into v_active_devices
    from public.web_stockdesk_devices d
    where d.owner_user_id = v_uid and d.active = true;

    return jsonb_build_object(
      'allowed', true,
      'is_admin', true,
      'is_trial', false,
      'reason', 'admin',
      'role_scope', 'admin',
      'user_id', v_uid,
      'owner_user_id', v_uid,
      'email', v_email,
      'business_name', coalesce(nullif(v_link.business_name, ''), 'Studio Lexair Admin'),
      'plan_slug', coalesce(nullif(v_link.current_plan_slug, ''), 'sistema'),
      'stockdesk_plan', 'negocio',
      'max_devices', 999,
      'active_devices', v_active_devices,
      'payment_status', coalesce(v_link.payment_status, 'pagado_total'),
      'expires_at', null,
      'days_remaining', null
    );
  end if;

  if v_link.id is not null then
    v_exp := v_link.effective_expires_at;
    v_days := greatest(1, ceil(extract(epoch from (v_exp - now())) / 86400.0)::integer);
    v_plan := v_link.stockdesk_plan;
    v_max_devices := v_link.stockdesk_max_devices;

    select count(*)::integer into v_active_devices
    from public.web_stockdesk_devices d
    where d.owner_user_id = v_uid and d.active = true;

    return jsonb_build_object(
      'allowed', true,
      'is_admin', false,
      'is_trial', true,
      'reason', 'collaborator',
      'role_scope', 'owner',
      'user_id', v_uid,
      'owner_user_id', v_uid,
      'email', v_email,
      'business_name', coalesce(nullif(v_link.business_name, ''), 'Colaborador Studio Lexair'),
      'plan_slug', coalesce(nullif(v_link.current_plan_slug, ''), 'sistema'),
      'stockdesk_plan', v_plan,
      'max_devices', v_max_devices,
      'active_devices', v_active_devices,
      'payment_status', coalesce(v_link.payment_status, 'pendiente'),
      'expires_at', v_exp,
      'days_remaining', v_days
    );
  end if;

  select
    d.owner_user_id,
    d.device_name,
    l.business_name,
    l.current_plan_slug,
    coalesce(l.stockdesk_plan, 'esencial') as stockdesk_plan,
    coalesce(l.stockdesk_max_devices, 2) as stockdesk_max_devices,
    coalesce(l.stockdesk_expires_at, l.created_at + interval '90 days') as effective_expires_at
  into v_device
  from public.web_stockdesk_devices d
  left join public.web_collaborator_links l
    on l.owner_user_id = d.owner_user_id
   and coalesce(l.stockdesk_enabled, true) = true
  where d.operator_user_id = v_uid
    and d.active = true
    and public.stockdesk_owner_is_active(d.owner_user_id)
  order by d.last_seen_at desc
  limit 1;

  if v_device.owner_user_id is not null then
    v_exp := v_device.effective_expires_at;
    v_days := case when v_exp is null then null else greatest(1, ceil(extract(epoch from (v_exp - now())) / 86400.0)::integer) end;
    select count(*)::integer into v_active_devices
    from public.web_stockdesk_devices d
    where d.owner_user_id = v_device.owner_user_id and d.active = true;

    return jsonb_build_object(
      'allowed', true,
      'is_admin', false,
      'is_trial', v_exp is not null,
      'reason', 'machine_token',
      'role_scope', 'machine',
      'user_id', v_uid,
      'owner_user_id', v_device.owner_user_id,
      'email', v_email,
      'business_name', coalesce(nullif(v_device.business_name, ''), 'Equipo StockDesk'),
      'plan_slug', coalesce(nullif(v_device.current_plan_slug, ''), 'sistema'),
      'stockdesk_plan', coalesce(v_device.stockdesk_plan, 'esencial'),
      'max_devices', coalesce(v_device.stockdesk_max_devices, 2),
      'active_devices', v_active_devices,
      'expires_at', v_exp,
      'days_remaining', v_days
    );
  end if;

  select
    l.id,
    l.business_name,
    coalesce(l.stockdesk_expires_at, l.created_at + interval '90 days') as effective_expires_at
  into v_expired_link
  from public.web_collaborator_links l
  where l.owner_user_id = v_uid
    and coalesce(l.stockdesk_enabled, true) = true
  order by effective_expires_at desc
  limit 1;

  if v_expired_link.id is not null then
    return jsonb_build_object(
      'allowed', false,
      'is_admin', false,
      'is_trial', true,
      'reason', 'trial_expired',
      'user_id', v_uid,
      'email', v_email,
      'business_name', coalesce(nullif(v_expired_link.business_name, ''), ''),
      'plan_slug', '',
      'stockdesk_plan', 'esencial',
      'max_devices', 2,
      'active_devices', 0,
      'expires_at', v_expired_link.effective_expires_at,
      'days_remaining', 0
    );
  end if;

  select exists (
    select 1 from public.web_collaborator_links l
    where l.owner_user_id = v_uid
  ) into v_has_any_link;

  return jsonb_build_object(
    'allowed', false,
    'is_admin', false,
    'is_trial', false,
    'reason', case when v_has_any_link then 'disabled_by_admin' else 'not_collaborator' end,
    'user_id', v_uid,
    'email', v_email,
    'business_name', '',
    'plan_slug', '',
    'stockdesk_plan', 'esencial',
    'max_devices', 2,
    'active_devices', 0,
    'expires_at', null,
    'days_remaining', null
  );
end;
$function$;

GRANT EXECUTE ON FUNCTION public.validate_discount_token(text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_discount_token(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_contract_meta(uuid, text, text, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_ambassador(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.stockdesk_access_status() TO anon, authenticated;
