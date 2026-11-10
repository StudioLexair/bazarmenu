-- =============================================================================
-- StudioLexair · Embajadores v2 (T25). Sobre migration_embajadores.sql (ya aplicada).
-- Idempotente.
--
-- 1) Tarjeta CUP completa guardada cifrada en Vault. La web nunca la muestra después de
--    guardarla. Solo el administrador puede copiarla, y únicamente cuando hay una comisión
--    aprobada pendiente de transferir (etapa 4). Cada copia queda registrada.
-- 2) Visitas por enlace ?ref=: id del navegador, huella del IP (hash con sal en Vault) y
--    user agent. El IP original no se guarda.
-- 3) Atribución automática: un prospecto que llega con código, o que visitó el enlace antes
--    desde el mismo navegador (30 días), queda vinculado al embajador y crea un referido en
--    la etapa 1 («Visitó el enlace / prospecto») sin registro manual.
-- =============================================================================

-- 0) Secreto para la huella de IP (solo dentro de la base) -----------------------
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'amb_ip_salt') then
    perform vault.create_secret(
      md5(random()::text || clock_timestamp()::text) || md5(gen_random_uuid()::text),
      'amb_ip_salt',
      'Sal para la huella de IP de las visitas de embajadores'
    );
  end if;
end
$$;

-- 1) Columnas de tarjeta ----------------------------------------------------------
alter table public.web_ambassadors add column if not exists card_secret uuid;
alter table public.web_ambassadors add column if not exists card_last4 text;
alter table public.web_ambassadors drop constraint if exists web_ambassadors_card_chk;
alter table public.web_ambassadors add constraint web_ambassadors_card_chk
  check (card_last4 is null or card_last4 ~ '^[0-9]{4}$');

-- Migra los últimos 4 de la columna anterior (si hubiera filas).
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'web_ambassadors' and column_name = 'last4_secret') then
    update public.web_ambassadors a
       set card_last4 = d.decrypted_secret
      from vault.decrypted_secrets d
     where d.id = a.last4_secret and a.card_last4 is null;
  end if;
end
$$;

-- Los secretos antiguos de últimos 4 se eliminan del todo (decisión v2: un solo secreto de tarjeta).
alter table public.web_ambassadors drop column if exists last4_secret;

-- 2) Visitas y registros de salida ------------------------------------------------
create table if not exists public.web_ambassador_visits (
  id           bigint generated always as identity primary key,
  ambassador_id uuid not null references public.web_ambassadors(id) on delete cascade,
  visitor_id   uuid not null,
  ip_hash      text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{64}$'),
  user_agent   text check (user_agent is null or char_length(user_agent) <= 200),
  created_at   timestamptz not null default now()
);
create index if not exists web_ambassador_visits_amb_idx on public.web_ambassador_visits (ambassador_id, created_at desc);
create index if not exists web_ambassador_visits_visitor_idx on public.web_ambassador_visits (visitor_id, created_at desc);
create index if not exists web_ambassador_visits_ip_idx on public.web_ambassador_visits (ip_hash, created_at desc);

create table if not exists public.web_payout_access_log (
  id            bigint generated always as identity primary key,
  ambassador_id uuid not null references public.web_ambassadors(id) on delete cascade,
  admin_id      uuid references auth.users(id) on delete set null,
  action        text not null check (action in ('copiar_tarjeta')),
  created_at    timestamptz not null default now()
);
create index if not exists web_payout_access_log_idx on public.web_payout_access_log (ambassador_id, created_at desc);

alter table public.web_leads add column if not exists visitor_id uuid;
alter table public.web_referrals add column if not exists lead_id uuid unique references public.web_leads(id) on delete set null;

alter table public.web_ambassador_visits enable row level security;
alter table public.web_payout_access_log enable row level security;
revoke all on public.web_ambassador_visits, public.web_payout_access_log from anon, authenticated;
grant select on public.web_ambassador_visits, public.web_payout_access_log to authenticated;
drop policy if exists "web_ambassador_visits: admin lee" on public.web_ambassador_visits;
create policy "web_ambassador_visits: admin lee" on public.web_ambassador_visits
  for select to authenticated using (public.is_admin());
drop policy if exists "web_payout_access_log: admin lee" on public.web_payout_access_log;
create policy "web_payout_access_log: admin lee" on public.web_payout_access_log
  for select to authenticated using (public.is_admin());

-- 3) Utilidades de tarjeta -------------------------------------------------------
create or replace function public.normalize_card(p text)
returns text
language sql
immutable
as $$
  select regexp_replace(coalesce(p, ''), '[[:space:]-]', '', 'g');
$$;

-- 4) Funciones de embajador (se recrean porque cambian firmas y columnas) ----------
drop function if exists public.register_ambassador(text, text, text, text);
drop function if exists public.update_ambassador_payout(text, text, text);
drop function if exists public.my_ambassador();

create or replace function public.register_ambassador(
  p_name text,
  p_phone text,
  p_holder text,
  p_card text
)
returns table(code text, full_name text, status text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_holder text := btrim(coalesce(p_holder, ''));
  v_card text := public.normalize_card(p_card);
  v_code text;
  v_phone_id uuid;
  v_holder_id uuid;
  v_card_id uuid;
begin
  if v_uid is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  if exists (select 1 from public.web_ambassadors a where a.user_id = v_uid) then
    raise exception 'ya_registrado' using errcode = 'P0001';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 120 or not public.lead_text_is_clean(v_name) then
    raise exception 'nombre_no_valido' using errcode = '22023';
  end if;
  if v_phone !~ '^[+()0-9 -]{6,25}$' or length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 6 then
    raise exception 'telefono_no_valido' using errcode = '22023';
  end if;
  if char_length(v_holder) < 3 or char_length(v_holder) > 80 or v_holder !~ '^[[:alpha:] .''-]+$' then
    raise exception 'titular_no_valido' using errcode = '22023';
  end if;
  if v_card !~ '^[0-9]{16}$' then
    raise exception 'tarjeta_no_valida' using errcode = '22023';
  end if;

  v_phone_id := vault.create_secret(v_phone, 'amb_phone_' || v_uid::text, 'Teléfono del embajador');
  v_holder_id := vault.create_secret(v_holder, 'amb_holder_' || v_uid::text, 'Titular de la tarjeta del embajador');
  v_card_id := vault.create_secret(v_card, 'amb_card_' || v_uid::text, 'Número de tarjeta CUP del embajador (cifrado)');
  v_code := public.ambassador_new_code();

  insert into public.web_ambassadors (user_id, code, full_name, phone_secret, holder_secret, card_secret, card_last4)
  values (v_uid, v_code, v_name, v_phone_id, v_holder_id, v_card_id, right(v_card, 4));

  return query select a.code, a.full_name, a.status from public.web_ambassadors a where a.user_id = v_uid;
end;
$$;

-- Datos del propio embajador. La tarjeta completa NUNCA sale aquí: solo los últimos 4 dígitos.
create or replace function public.my_ambassador()
returns table(code text, full_name text, status text, phone text, holder text, last4 text,
              referrals bigint, leads bigint, visits bigint, visitors bigint)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_row public.web_ambassadors%rowtype;
begin
  if auth.uid() is null then return; end if;
  select * into v_row from public.web_ambassadors a where a.user_id = auth.uid();
  if not found then return; end if;
  return query
    select v_row.code, v_row.full_name, v_row.status,
      (select d.decrypted_secret from vault.decrypted_secrets d where d.id = v_row.phone_secret),
      (select d.decrypted_secret from vault.decrypted_secrets d where d.id = v_row.holder_secret),
      v_row.card_last4,
      (select count(*) from public.web_referrals r where r.ambassador_id = v_row.id),
      (select count(*) from public.web_leads l where l.ambassador_code = v_row.code),
      (select count(*) from public.web_ambassador_visits v where v.ambassador_id = v_row.id),
      (select count(distinct v.visitor_id) from public.web_ambassador_visits v where v.ambassador_id = v_row.id);
end;
$$;

-- Actualiza teléfono, titular y tarjeta del propio embajador.
create or replace function public.update_ambassador_payout(p_phone text, p_holder text, p_card text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_row public.web_ambassadors%rowtype;
  v_phone text := btrim(coalesce(p_phone, ''));
  v_holder text := btrim(coalesce(p_holder, ''));
  v_card text := public.normalize_card(p_card);
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  select * into v_row from public.web_ambassadors a where a.user_id = auth.uid();
  if not found then raise exception 'no_registrado' using errcode = 'P0001'; end if;
  if v_phone !~ '^[+()0-9 -]{6,25}$' or length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 6 then
    raise exception 'telefono_no_valido' using errcode = '22023';
  end if;
  if char_length(v_holder) < 3 or char_length(v_holder) > 80 or v_holder !~ '^[[:alpha:] .''-]+$' then
    raise exception 'titular_no_valido' using errcode = '22023';
  end if;
  if v_card !~ '^[0-9]{16}$' then
    raise exception 'tarjeta_no_valida' using errcode = '22023';
  end if;
  perform vault.update_secret(v_row.phone_secret, v_phone);
  perform vault.update_secret(v_row.holder_secret, v_holder);
  perform vault.update_secret(v_row.card_secret, v_card);
  update public.web_ambassadors set card_last4 = right(v_card, 4) where id = v_row.id;
  return true;
end;
$$;

-- Datos para el administrador: titular, teléfono y últimos 4 (nunca el número completo).
create or replace function public.ambassador_payout_for_admin(p_ambassador uuid)
returns table(full_name text, phone text, holder text, last4 text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_row public.web_ambassadors%rowtype;
begin
  if not public.is_admin() then raise exception 'solo_admin' using errcode = '42501'; end if;
  select * into v_row from public.web_ambassadors a where a.id = p_ambassador;
  if not found then return; end if;
  return query
    select v_row.full_name,
      (select d.decrypted_secret from vault.decrypted_secrets d where d.id = v_row.phone_secret),
      (select d.decrypted_secret from vault.decrypted_secrets d where d.id = v_row.holder_secret),
      v_row.card_last4;
end;
$$;

-- El número completo solo para el administrador, y solo si hay una comisión aprobada pendiente
-- de transferir (etapa 4 sin transferencia enviada). Cada copia queda registrada.
create or replace function public.admin_card_number_for_transfer(p_ambassador uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_row public.web_ambassadors%rowtype;
  v_card text;
begin
  if not public.is_admin() then raise exception 'solo_admin' using errcode = '42501'; end if;
  select * into v_row from public.web_ambassadors a where a.id = p_ambassador;
  if not found then raise exception 'no_registrado' using errcode = 'P0001'; end if;
  if not exists (
    select 1 from public.web_referrals r
    where r.ambassador_id = p_ambassador and r.stage = 4 and r.paid_at is not null and r.transfer_sent_at is null
  ) then
    raise exception 'sin_pago_pendiente' using errcode = 'P0001';
  end if;
  select d.decrypted_secret into v_card from vault.decrypted_secrets d where d.id = v_row.card_secret;
  insert into public.web_payout_access_log (ambassador_id, admin_id, action)
  values (p_ambassador, auth.uid(), 'copiar_tarjeta');
  return v_card;
end;
$$;

-- 5) Visitas por enlace -----------------------------------------------------------
-- Llamada pública (la web la usa al entrar con ?ref=). No devuelve datos.
-- El IP se toma de la cabecera que pone el proxy de Supabase y se guarda solo como huella con sal.
create or replace function public.record_ambassador_visit(p_code text, p_visitor uuid, p_user_agent text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_amb uuid;
  v_ip text;
  v_hash text;
  v_salt text;
  v_recent integer;
begin
  select a.id into v_amb
    from public.web_ambassadors a
   where a.code = upper(btrim(coalesce(p_code, ''))) and a.status = 'activo';
  if v_amb is null or p_visitor is null then return false; end if;

  v_ip := nullif(btrim(split_part(
    coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ''), ',', 1)), '');
  if v_ip is not null then
    select d.decrypted_secret into v_salt from vault.decrypted_secrets d where d.name = 'amb_ip_salt';
    v_hash := encode(sha256(convert_to(v_ip || ':' || coalesce(v_salt, ''), 'UTF8')), 'hex');
    -- Freno simple contra abuso: muchas visitas desde la misma huella en una hora se descartan.
    -- El límite es alto porque muchos usuarios móviles comparten IP.
    select count(*) into v_recent from public.web_ambassador_visits
     where ip_hash = v_hash and created_at > now() - interval '1 hour';
    if v_recent >= 500 then return false; end if;
  end if;

  insert into public.web_ambassador_visits (ambassador_id, visitor_id, ip_hash, user_agent)
  values (v_amb, p_visitor, v_hash, left(btrim(coalesce(p_user_agent, '')), 200));
  return true;
end;
$$;

-- 6) Atribución de prospectos -----------------------------------------------------
-- Antes de guardar: si el prospecto no trae código, usa la primera visita de su navegador (30 días).
create or replace function public.web_leads_attribution()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.ambassador_code is null and new.visitor_id is not null then
    select a.code into new.ambassador_code
      from public.web_ambassador_visits v
      join public.web_ambassadors a on a.id = v.ambassador_id
     where v.visitor_id = new.visitor_id
       and v.created_at > now() - interval '30 days'
       and a.status = 'activo'
     order by v.created_at asc
     limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists web_leads_attribution on public.web_leads;
create trigger web_leads_attribution before insert on public.web_leads
  for each row execute function public.web_leads_attribution();

-- Después de guardar: crea el referido en la etapa 1. Nunca bloquea el guardado del prospecto.
create or replace function public.web_leads_to_referral()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_amb uuid;
begin
  if new.ambassador_code is null then return new; end if;
  select a.id into v_amb from public.web_ambassadors a where a.code = new.ambassador_code;
  if v_amb is null then return new; end if;
  begin
    insert into public.web_referrals (ambassador_id, client_name, client_business, note, stage, lead_id)
    values (
      v_amb,
      case when char_length(btrim(coalesce(new.name, ''))) >= 2 then btrim(new.name) else 'Prospecto web' end,
      nullif(btrim(coalesce(new.business, '')), ''),
      'Llegó por tu enlace',
      1,
      new.id
    )
    on conflict (lead_id) do nothing;
  exception when others then
    raise warning 'referido no creado para el prospecto %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists web_leads_referral on public.web_leads;
create trigger web_leads_referral after insert on public.web_leads
  for each row execute function public.web_leads_to_referral();

-- 7) Permisos ---------------------------------------------------------------------
revoke all on function public.normalize_card(text) from public;
revoke all on function public.register_ambassador(text, text, text, text) from public, anon;
revoke all on function public.my_ambassador() from public, anon;
revoke all on function public.update_ambassador_payout(text, text, text) from public, anon;
revoke all on function public.ambassador_payout_for_admin(uuid) from public, anon;
revoke all on function public.admin_card_number_for_transfer(uuid) from public, anon;
revoke all on function public.record_ambassador_visit(text, uuid, text) from public;
revoke all on function public.web_leads_attribution() from public, anon, authenticated;
revoke all on function public.web_leads_to_referral() from public, anon, authenticated;

grant execute on function public.register_ambassador(text, text, text, text) to authenticated;
grant execute on function public.my_ambassador() to authenticated;
grant execute on function public.update_ambassador_payout(text, text, text) to authenticated;
grant execute on function public.ambassador_payout_for_admin(uuid) to authenticated;
grant execute on function public.admin_card_number_for_transfer(uuid) to authenticated;
grant execute on function public.record_ambassador_visit(text, uuid, text) to anon, authenticated;
