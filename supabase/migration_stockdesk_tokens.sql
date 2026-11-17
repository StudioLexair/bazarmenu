-- Tokens de activación multi-equipo y registro de máquinas para StockDesk Online
-- Dentro de la base de datos de Studio Lexair (sin tocar la base ni claves privadas nativas de StockDesk).

alter table public.web_collaborator_links
  add column if not exists stockdesk_plan text not null default 'esencial',
  add column if not exists stockdesk_max_devices integer not null default 2;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'web_collaborator_links_stockdesk_plan_chk'
  ) then
    alter table public.web_collaborator_links
      add constraint web_collaborator_links_stockdesk_plan_chk
      check (stockdesk_plan in ('esencial', 'profesional', 'negocio'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'web_collaborator_links_stockdesk_max_devices_chk'
  ) then
    alter table public.web_collaborator_links
      add constraint web_collaborator_links_stockdesk_max_devices_chk
      check (stockdesk_max_devices in (2, 6, 11));
  end if;
end $$;

create table if not exists public.web_stockdesk_devices (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  operator_user_id uuid references auth.users(id) on delete set null,
  device_fingerprint text not null,
  device_name text not null default 'Equipo principal',
  platform text not null default 'web',
  token_used text,
  active boolean not null default true,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (owner_user_id, device_fingerprint)
);

create index if not exists idx_web_stockdesk_devices_owner on public.web_stockdesk_devices (owner_user_id, active);
create index if not exists idx_web_stockdesk_devices_operator on public.web_stockdesk_devices (operator_user_id, active);

create table if not exists public.web_stockdesk_machine_tokens (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  token_code text not null unique,
  machine_label text not null default 'Equipo adicional',
  platform_hint text not null default 'any',
  signature_digest text not null,
  status text not null default 'pending' check (status in ('pending', 'activated', 'revoked')),
  activated_device_id uuid references public.web_stockdesk_devices(id) on delete set null,
  expires_at timestamptz not null default (now() + interval '30 days'),
  activated_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_web_stockdesk_tokens_owner on public.web_stockdesk_machine_tokens (owner_user_id, status, created_at desc);

alter table public.web_stockdesk_devices enable row level security;
alter table public.web_stockdesk_machine_tokens enable row level security;

drop policy if exists "stockdesk_devices_select_own" on public.web_stockdesk_devices;
create policy "stockdesk_devices_select_own"
on public.web_stockdesk_devices
for select
to authenticated
using (auth.uid() = owner_user_id or auth.uid() = operator_user_id or public.is_admin());

drop policy if exists "stockdesk_tokens_select_own" on public.web_stockdesk_machine_tokens;
create policy "stockdesk_tokens_select_own"
on public.web_stockdesk_machine_tokens
for select
to authenticated
using (auth.uid() = owner_user_id or public.is_admin());

create or replace function public.stockdesk_owner_is_active(p_owner_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_owner_uid is not null
    and (
      exists (
        select 1 from public.profiles pr
        where pr.id = p_owner_uid and pr.role = 'ADMIN'
      )
      or exists (
        select 1 from public.web_collaborator_links l
        where l.owner_user_id = p_owner_uid
          and coalesce(l.stockdesk_enabled, true) = true
          and coalesce(l.stockdesk_expires_at, l.created_at + interval '90 days') > now()
      )
    );
$$;

revoke all on function public.stockdesk_owner_is_active(uuid) from public;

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
      public.stockdesk_owner_is_active(p_uid)
      or exists (
        select 1 from public.web_stockdesk_devices d
        where d.operator_user_id = p_uid
          and d.active = true
          and public.stockdesk_owner_is_active(d.owner_user_id)
      )
    );
$$;

revoke all on function public.has_stockdesk_access(uuid) from public;
grant execute on function public.has_stockdesk_access(uuid) to authenticated;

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
      'reason', case when v_link.id is not null then 'collaborator' else 'admin' end,
      'role_scope', 'admin',
      'user_id', v_uid,
      'owner_user_id', v_uid,
      'email', v_email,
      'business_name', coalesce(nullif(v_link.business_name, ''), 'Studio Lexair Admin'),
      'plan_slug', coalesce(nullif(v_link.current_plan_slug, ''), 'sistema'),
      'stockdesk_plan', 'negocio',
      'max_devices', 11,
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

  -- Revisar si este usuario tiene una máquina activada por token de otro titular activo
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
$$;

revoke all on function public.stockdesk_access_status() from public;
grant execute on function public.stockdesk_access_status() to anon, authenticated;

create or replace function public.stockdesk_devices_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_status jsonb;
  v_owner_uid uuid;
  v_devices jsonb := '[]'::jsonb;
  v_tokens jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'Inicia sesión para consultar tus equipos y tokens.';
  end if;

  v_status := public.stockdesk_access_status();
  if coalesce((v_status->>'allowed')::boolean, false) = false then
    raise exception 'Tu cuenta no tiene acceso activo a StockDesk Online.';
  end if;

  v_owner_uid := coalesce((v_status->>'owner_user_id')::uuid, v_uid);

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'device_fingerprint', d.device_fingerprint,
    'device_name', d.device_name,
    'platform', d.platform,
    'token_used', d.token_used,
    'active', d.active,
    'last_seen_at', d.last_seen_at,
    'created_at', d.created_at,
    'is_owner_account', (d.operator_user_id is null or d.operator_user_id = d.owner_user_id)
  ) order by d.created_at asc), '[]'::jsonb)
  into v_devices
  from public.web_stockdesk_devices d
  where d.owner_user_id = v_owner_uid and d.active = true;

  if v_owner_uid = v_uid or public.is_admin() then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id,
      'token_code', t.token_code,
      'machine_label', t.machine_label,
      'platform_hint', t.platform_hint,
      'signature_digest', t.signature_digest,
      'status', t.status,
      'expires_at', t.expires_at,
      'activated_at', t.activated_at,
      'created_at', t.created_at
    ) order by t.created_at desc), '[]'::jsonb)
    into v_tokens
    from public.web_stockdesk_machine_tokens t
    where t.owner_user_id = v_owner_uid
      and t.status in ('pending', 'activated');
  end if;

  return jsonb_build_object(
    'status', v_status,
    'devices', v_devices,
    'tokens', v_tokens
  );
end;
$$;

revoke all on function public.stockdesk_devices_overview() from public;
grant execute on function public.stockdesk_devices_overview() to authenticated;

create or replace function public.stockdesk_register_current_device(
  p_fingerprint text,
  p_name text default 'Equipo principal',
  p_platform text default 'web'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_status jsonb;
  v_owner_uid uuid;
  v_fp text := left(btrim(coalesce(p_fingerprint, '')), 128);
  v_name text := left(coalesce(nullif(btrim(p_name), ''), 'Equipo web'), 80);
  v_plat text := left(coalesce(nullif(btrim(p_platform), ''), 'web'), 30);
  v_max integer;
  v_count integer;
  v_existing uuid;
begin
  if v_uid is null or v_fp = '' then
    raise exception 'Se requiere sesión e identificador de equipo.';
  end if;

  v_status := public.stockdesk_access_status();
  if coalesce((v_status->>'allowed')::boolean, false) = false then
    raise exception 'No tienes acceso activo para registrar este equipo.';
  end if;

  v_owner_uid := coalesce((v_status->>'owner_user_id')::uuid, v_uid);
  v_max := coalesce((v_status->>'max_devices')::integer, 2);

  select id into v_existing
  from public.web_stockdesk_devices
  where owner_user_id = v_owner_uid and device_fingerprint = v_fp;

  if v_existing is not null then
    update public.web_stockdesk_devices
    set active = true,
        device_name = v_name,
        platform = v_plat,
        last_seen_at = now()
    where id = v_existing;
  else
    select count(*)::integer into v_count
    from public.web_stockdesk_devices
    where owner_user_id = v_owner_uid and active = true;

    if v_count >= v_max then
      raise exception 'Alcanzaste el límite de % equipos activos para tu plan. Revoca un equipo inactivo o amplía tu plan.', v_max;
    end if;

    insert into public.web_stockdesk_devices (
      owner_user_id, operator_user_id, device_fingerprint, device_name, platform
    ) values (
      v_owner_uid, v_uid, v_fp, v_name, v_plat
    );
  end if;

  return public.stockdesk_devices_overview();
end;
$$;

revoke all on function public.stockdesk_register_current_device(text, text, text) from public;
grant execute on function public.stockdesk_register_current_device(text, text, text) to authenticated;

create or replace function public.stockdesk_issue_machine_token(
  p_label text default 'Equipo adicional',
  p_platform text default 'any'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_status jsonb;
  v_max integer;
  v_active_devices integer;
  v_pending_tokens integer;
  v_raw text;
  v_code text;
  v_label text := left(coalesce(nullif(btrim(p_label), ''), 'Equipo adicional'), 80);
  v_plat text := left(coalesce(nullif(btrim(p_platform), ''), 'any'), 30);
  v_exp timestamptz := now() + interval '30 days';
  v_digest text;
  v_row public.web_stockdesk_machine_tokens;
begin
  if v_uid is null then
    raise exception 'Inicia sesión para emitir tokens.';
  end if;

  v_status := public.stockdesk_access_status();
  if coalesce((v_status->>'allowed')::boolean, false) = false then
    raise exception 'Tu acceso a StockDesk no está activo.';
  end if;
  if coalesce(v_status->>'role_scope', '') = 'machine' then
    raise exception 'Solo la cuenta titular o administrador puede generar nuevos tokens de equipo.';
  end if;

  v_max := coalesce((v_status->>'max_devices')::integer, 2);

  select count(*)::integer into v_active_devices
  from public.web_stockdesk_devices
  where owner_user_id = v_uid and active = true;

  select count(*)::integer into v_pending_tokens
  from public.web_stockdesk_machine_tokens
  where owner_user_id = v_uid and status = 'pending' and expires_at > now();

  if (v_active_devices + v_pending_tokens) >= v_max then
    raise exception 'Cupo completo (%/% entre equipos activos y tokens pendientes). Revoca un token o equipo antes de emitir otro.', (v_active_devices + v_pending_tokens), v_max;
  end if;

  v_raw := upper(encode(extensions.gen_random_bytes(6), 'hex'));
  v_code := 'SDK-' || substr(v_raw, 1, 4) || '-' || substr(v_raw, 5, 4) || '-' || substr(v_raw, 9, 4);
  v_digest := encode(
    pg_catalog.sha256(convert_to(v_uid::text || '|' || v_code || '|' || v_max::text || '|' || to_char(v_exp, 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'UTF8')),
    'hex'
  );

  insert into public.web_stockdesk_machine_tokens (
    owner_user_id, token_code, machine_label, platform_hint, signature_digest, expires_at
  ) values (
    v_uid, v_code, v_label, v_plat, v_digest, v_exp
  )
  returning * into v_row;

  return jsonb_build_object(
    'token', row_to_json(v_row),
    'overview', public.stockdesk_devices_overview()
  );
end;
$$;

revoke all on function public.stockdesk_issue_machine_token(text, text) from public;
grant execute on function public.stockdesk_issue_machine_token(text, text) to authenticated;

create or replace function public.stockdesk_activate_machine_token(
  p_token text,
  p_fingerprint text,
  p_name text default '',
  p_platform text default 'web'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_token, '')));
  v_fp text := left(btrim(coalesce(p_fingerprint, '')), 128);
  v_plat text := left(coalesce(nullif(btrim(p_platform), ''), 'web'), 30);
  v_tok public.web_stockdesk_machine_tokens;
  v_name text;
  v_max integer := 2;
  v_count integer := 0;
  v_dev_id uuid;
begin
  if v_uid is null or v_fp = '' then
    raise exception 'Inicia sesión para activar este token en el equipo actual.';
  end if;

  select * into v_tok
  from public.web_stockdesk_machine_tokens
  where token_code = v_code
  for update;

  if not found then
    raise exception 'Token inválido o inexistente.';
  end if;
  if v_tok.status = 'revoked' then
    raise exception 'Este token fue revocado por el administrador del negocio.';
  end if;
  if v_tok.status = 'activated' then
    raise exception 'Este token ya fue utilizado en otro equipo.';
  end if;
  if v_tok.expires_at <= now() then
    raise exception 'Este token venció. Genera uno nuevo desde el panel titular.';
  end if;
  if not public.stockdesk_owner_is_active(v_tok.owner_user_id) then
    raise exception 'La licencia principal asociada a este token no está activa.';
  end if;

  select coalesce(
    (select greatest(2, coalesce(l.stockdesk_max_devices, 2))
     from public.web_collaborator_links l
     where l.owner_user_id = v_tok.owner_user_id
       and coalesce(l.stockdesk_enabled, true) = true
     order by coalesce(l.stockdesk_max_devices, 2) desc
     limit 1),
    case when exists (select 1 from public.profiles pr where pr.id = v_tok.owner_user_id and pr.role = 'ADMIN') then 11 else 2 end
  ) into v_max;

  select count(*)::integer into v_count
  from public.web_stockdesk_devices
  where owner_user_id = v_tok.owner_user_id
    and active = true
    and device_fingerprint <> v_fp;

  if v_count >= v_max then
    raise exception 'El negocio ya alcanzó el máximo de % equipos activos.', v_max;
  end if;

  v_name := left(coalesce(nullif(btrim(p_name), ''), v_tok.machine_label), 80);

  insert into public.web_stockdesk_devices (
    owner_user_id, operator_user_id, device_fingerprint, device_name, platform, token_used, active, last_seen_at
  ) values (
    v_tok.owner_user_id, v_uid, v_fp, v_name, v_plat, v_tok.token_code, true, now()
  )
  on conflict (owner_user_id, device_fingerprint)
  do update set
    operator_user_id = excluded.operator_user_id,
    device_name = excluded.device_name,
    platform = excluded.platform,
    token_used = excluded.token_used,
    active = true,
    last_seen_at = now()
  returning id into v_dev_id;

  update public.web_stockdesk_machine_tokens
  set status = 'activated',
      activated_device_id = v_dev_id,
      activated_at = now()
  where id = v_tok.id;

  return public.stockdesk_devices_overview();
end;
$$;

revoke all on function public.stockdesk_activate_machine_token(text, text, text, text) from public;
grant execute on function public.stockdesk_activate_machine_token(text, text, text, text) to authenticated;

create or replace function public.stockdesk_revoke_machine(p_device_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Inicia sesión para gestionar equipos.';
  end if;
  update public.web_stockdesk_devices
  set active = false
  where id = p_device_id
    and (owner_user_id = v_uid or public.is_admin());

  if not found then
    raise exception 'No tienes permiso o el equipo ya fue retirado.';
  end if;

  return public.stockdesk_devices_overview();
end;
$$;

revoke all on function public.stockdesk_revoke_machine(uuid) from public;
grant execute on function public.stockdesk_revoke_machine(uuid) to authenticated;

create or replace function public.stockdesk_revoke_token(p_token_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Inicia sesión para revocar tokens.';
  end if;
  update public.web_stockdesk_machine_tokens
  set status = 'revoked'
  where id = p_token_id
    and (owner_user_id = v_uid or public.is_admin());

  if not found then
    raise exception 'Token no encontrado o sin permisos.';
  end if;

  return public.stockdesk_devices_overview();
end;
$$;

revoke all on function public.stockdesk_revoke_token(uuid) from public;
grant execute on function public.stockdesk_revoke_token(uuid) to authenticated;
