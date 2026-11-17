-- Limita el acceso gratuito de StockDesk Online para colaboradores de Studio Lexair a 3 meses (90 días)
-- dentro de la base de datos de Studio Lexair (sin tocar la base ni las claves de firma propias de StockDesk).

alter table public.web_collaborator_links
  add column if not exists stockdesk_expires_at timestamptz;

update public.web_collaborator_links
set stockdesk_expires_at = created_at + interval '90 days'
where stockdesk_expires_at is null
  and owner_user_id is not null;

create or replace function public.claim_project_with_code(p_invite_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.web_collaborator_links;
  v_code text := upper(btrim(coalesce(p_invite_code, '')));
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión para vincular tu proyecto.';
  end if;
  select * into l from public.web_collaborator_links where invite_code = v_code for update;
  if not found then
    raise exception 'El código no es válido. Revísalo o pídele uno nuevo a Yolexis.';
  end if;
  if l.owner_user_id is not null and l.owner_user_id <> auth.uid() then
    raise exception 'Este código ya fue vinculado a otra cuenta.';
  end if;
  update public.web_collaborator_links
  set
    owner_user_id = auth.uid(),
    stockdesk_expires_at = coalesce(stockdesk_expires_at, now() + interval '90 days')
  where id = l.id
  returning * into l;
  return public.link_dashboard(l);
end;
$$;

create or replace function public.has_stockdesk_access(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_uid is not null
    and (
      exists (
        select 1 from public.profiles pr
        where pr.id = p_uid and pr.role = 'ADMIN'
      )
      or exists (
        select 1 from public.web_collaborator_links l
        where l.owner_user_id = p_uid
          and coalesce(l.stockdesk_enabled, true) = true
          and coalesce(l.stockdesk_expires_at, l.created_at + interval '90 days') > now()
      )
    );
$$;

create or replace function public.stockdesk_access_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_email text := '';
  v_link record;
  v_expired_link record;
  v_has_any_link boolean := false;
  v_exp timestamptz;
  v_days integer := null;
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
    coalesce(l.stockdesk_expires_at, l.created_at + interval '90 days') as effective_expires_at
  into v_link
  from public.web_collaborator_links l
  where l.owner_user_id = v_uid
    and coalesce(l.stockdesk_enabled, true) = true
    and coalesce(l.stockdesk_expires_at, l.created_at + interval '90 days') > now()
  order by effective_expires_at desc, l.updated_at desc nulls last, l.created_at desc
  limit 1;

  if v_is_admin then
    return jsonb_build_object(
      'allowed', true,
      'is_admin', true,
      'is_trial', false,
      'reason', case when v_link.id is not null then 'collaborator' else 'admin' end,
      'user_id', v_uid,
      'email', v_email,
      'business_name', coalesce(nullif(v_link.business_name, ''), 'Studio Lexair Admin'),
      'plan_slug', coalesce(nullif(v_link.current_plan_slug, ''), 'sistema'),
      'payment_status', coalesce(v_link.payment_status, 'pagado_total'),
      'expires_at', null,
      'days_remaining', null
    );
  end if;

  if v_link.id is not null then
    v_exp := v_link.effective_expires_at;
    v_days := greatest(1, ceil(extract(epoch from (v_exp - now())) / 86400.0)::integer);
    return jsonb_build_object(
      'allowed', true,
      'is_admin', false,
      'is_trial', true,
      'reason', 'collaborator',
      'user_id', v_uid,
      'email', v_email,
      'business_name', coalesce(nullif(v_link.business_name, ''), 'Colaborador Studio Lexair'),
      'plan_slug', coalesce(nullif(v_link.current_plan_slug, ''), 'sistema'),
      'payment_status', coalesce(v_link.payment_status, 'pendiente'),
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
    'expires_at', null,
    'days_remaining', null
  );
end;
$$;
