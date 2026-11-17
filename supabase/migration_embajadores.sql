-- =============================================================================
-- StudioLexair · Programa de embajadores (T25, idea 1)
-- Idempotente. Ejecutar en el SQL Editor de Supabase o con la API de gestión.
--
-- Reglas:
--  - Rango por clientes con pago real. La comisión de cada cliente es el importe
--    del rango que alcanza el embajador al aprobar ese pago:
--      0-2 pagados: 6.000 CUP · 3 pagados: 7.000 · 6: 8.000 · 10: 9.000 · 15: 10.000 (configurable en /admin).
--  - La comisión solo se aprueba cuando el administrador marca «Cliente pagó» (etapa 4).
--    El embajador no puede cambiar etapas: no tiene permiso de escritura en web_referrals.
--  - Datos de pago: teléfono, titular y últimos 4 dígitos de la tarjeta, cifrados con Vault.
--    El número completo de la tarjeta nunca llega a la base de datos.
--  - Etapas: 1 Prospecto · 2 En contacto · 3 Contrató (pendiente de pago) ·
--    4 Cliente pagó (comisión aprobada) · 5 Comisión enviada por transferencia.
-- =============================================================================

-- 0) Rangos ---------------------------------------------------------------------
create or replace function public.ambassador_tier(p_paid integer)
returns integer
language sql
immutable
as $$
  select case
    when p_paid >= 15 then 5000
    when p_paid >= 10 then 4500
    when p_paid >= 6 then 4000
    when p_paid >= 3 then 3500
    else 3000
  end;
$$;

create or replace function public.ambassador_rank(p_paid integer)
returns smallint
language sql
immutable
as $$
  select case
    when p_paid >= 15 then 5
    when p_paid >= 10 then 4
    when p_paid >= 6 then 3
    when p_paid >= 3 then 2
    else 1
  end::smallint;
$$;

-- 1) Embajadores ----------------------------------------------------------------
create table if not exists public.web_ambassadors (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null unique references auth.users(id) on delete cascade,
  code         text not null unique check (code ~ '^EMB-[A-HJ-NP-Z2-9]{6}$'),
  full_name    text not null check (char_length(full_name) between 2 and 120),
  phone_secret uuid,
  holder_secret uuid,
  last4_secret uuid,
  status       text not null default 'activo' check (status in ('activo', 'pausado')),
  created_at   timestamptz not null default now(),
  constraint web_ambassadors_text_chk check (public.lead_text_is_clean(full_name))
);

create index if not exists web_ambassadors_created_idx on public.web_ambassadors (created_at desc);

create or replace function public.ambassador_new_code()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text;
  i integer;
  tries integer := 0;
begin
  loop
    c := 'EMB-';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + (get_byte(uuid_send(gen_random_uuid()), 0) % 32), 1);
    end loop;
    exit when not exists (select 1 from public.web_ambassadors a where a.code = c);
    tries := tries + 1;
    if tries > 10 then raise exception 'codigo_no_disponible'; end if;
  end loop;
  return c;
end;
$$;

-- 2) Clientes referidos ---------------------------------------------------------
create table if not exists public.web_referrals (
  id               uuid primary key default gen_random_uuid(),
  ambassador_id    uuid not null references public.web_ambassadors(id) on delete cascade,
  client_name      text not null check (char_length(client_name) between 2 and 120),
  client_business  text check (char_length(client_business) <= 120),
  note             text check (char_length(note) <= 300),
  stage            smallint not null default 1 check (stage between 1 and 5),
  paid_at          timestamptz,
  commission_cup   integer check (commission_cup > 0),
  transfer_sent_at timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint web_referrals_paid_chk check (
    (stage >= 4) = (paid_at is not null) and (paid_at is null) = (commission_cup is null)
  ),
  constraint web_referrals_transfer_chk check (transfer_sent_at is null or stage = 5),
  constraint web_referrals_text_chk check (
    public.lead_text_is_clean(client_name) and public.lead_text_is_clean(coalesce(client_business, ''))
    and public.lead_text_is_clean(coalesce(note, ''))
  )
);

create index if not exists web_referrals_ambassador_idx on public.web_referrals (ambassador_id, created_at desc);

drop trigger if exists web_referrals_updated_at on public.web_referrals;
create trigger web_referrals_updated_at before update on public.web_referrals
  for each row execute function public.set_updated_at();

-- Calcula la comisión al aprobar el pago y la limpia si la etapa retrocede.
create or replace function public.web_referrals_stage_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_paid integer;
begin
  if new.stage >= 4 then
    if old.paid_at is null then
      select count(*) into v_paid
      from public.web_referrals r
      where r.ambassador_id = new.ambassador_id and r.paid_at is not null and r.id <> new.id;
      new.paid_at := now();
      new.commission_cup := public.ambassador_tier(v_paid + 1);
    end if;
  else
    new.paid_at := null;
    new.commission_cup := null;
    new.transfer_sent_at := null;
  end if;
  if new.stage = 5 and new.transfer_sent_at is null then
    new.transfer_sent_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists web_referrals_stage on public.web_referrals;
create trigger web_referrals_stage before update on public.web_referrals
  for each row execute function public.web_referrals_stage_guard();

-- 3) Vínculo desde prospectos (contador por código, sin datos personales) -----
alter table public.web_leads add column if not exists ambassador_code text
  references public.web_ambassadors(code) on update cascade on delete set null;
alter table public.web_leads drop constraint if exists web_leads_ambassador_code_chk;
alter table public.web_leads add constraint web_leads_ambassador_code_chk
  check (ambassador_code is null or ambassador_code ~ '^EMB-[A-HJ-NP-Z2-9]{6}$');
create index if not exists web_leads_ambassador_idx on public.web_leads (ambassador_code);

-- 4) Seguridad ------------------------------------------------------------------
alter table public.web_ambassadors enable row level security;
alter table public.web_referrals enable row level security;

revoke all on public.web_ambassadors, public.web_referrals from anon, authenticated;
grant select, update on public.web_ambassadors to authenticated;
grant select, update, delete on public.web_referrals to authenticated;

drop policy if exists "web_ambassadors: dueño lee" on public.web_ambassadors;
create policy "web_ambassadors: dueño lee" on public.web_ambassadors
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "web_ambassadors: admin todo" on public.web_ambassadors;
create policy "web_ambassadors: admin todo" on public.web_ambassadors
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "web_referrals: dueño lee" on public.web_referrals;
create policy "web_referrals: dueño lee" on public.web_referrals
  for select to authenticated using (
    exists (select 1 from public.web_ambassadors a where a.id = ambassador_id and a.user_id = auth.uid())
  );
drop policy if exists "web_referrals: admin todo" on public.web_referrals;
create policy "web_referrals: admin todo" on public.web_referrals
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 5) Funciones ------------------------------------------------------------------
-- Alta del embajador (solo sesión iniciada). Guarda los datos de pago cifrados.
create or replace function public.register_ambassador(
  p_name text,
  p_phone text,
  p_holder text,
  p_last4 text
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
  v_code text;
  v_phone_id uuid;
  v_holder_id uuid;
  v_last4_id uuid;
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
  if coalesce(p_last4, '') !~ '^[0-9]{4}$' then
    raise exception 'ultimos_4_no_validos' using errcode = '22023';
  end if;

  v_phone_id := vault.create_secret(v_phone, 'amb_phone_' || v_uid::text, 'Teléfono del embajador');
  v_holder_id := vault.create_secret(v_holder, 'amb_holder_' || v_uid::text, 'Titular de la tarjeta del embajador');
  v_last4_id := vault.create_secret(p_last4, 'amb_last4_' || v_uid::text, 'Últimos 4 dígitos del embajador');
  v_code := public.ambassador_new_code();

  insert into public.web_ambassadors (user_id, code, full_name, phone_secret, holder_secret, last4_secret)
  values (v_uid, v_code, v_name, v_phone_id, v_holder_id, v_last4_id);

  return query select a.code, a.full_name, a.status from public.web_ambassadors a where a.user_id = v_uid;
end;
$$;

-- Datos del propio embajador (descifrados solo para su dueño).
create or replace function public.my_ambassador()
returns table(code text, full_name text, status text, phone text, holder text, last4 text, referrals bigint, leads bigint)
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
      (select d.decrypted_secret from vault.decrypted_secrets d where d.id = v_row.last4_secret),
      (select count(*) from public.web_referrals r where r.ambassador_id = v_row.id),
      (select count(*) from public.web_leads l where l.ambassador_code = v_row.code);
end;
$$;

-- Actualiza los datos de pago del propio embajador.
create or replace function public.update_ambassador_payout(p_phone text, p_holder text, p_last4 text)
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
  if coalesce(p_last4, '') !~ '^[0-9]{4}$' then
    raise exception 'ultimos_4_no_validos' using errcode = '22023';
  end if;
  perform vault.update_secret(v_row.phone_secret, v_phone);
  perform vault.update_secret(v_row.holder_secret, v_holder);
  perform vault.update_secret(v_row.last4_secret, p_last4);
  return true;
end;
$$;

-- Alta de un cliente referido por el propio embajador (siempre en etapa 1).
create or replace function public.add_referral(p_client text, p_business text, p_note text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_amb public.web_ambassadors%rowtype;
  v_id uuid;
  v_client text := btrim(coalesce(p_client, ''));
  v_business text := nullif(btrim(coalesce(p_business, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  select * into v_amb from public.web_ambassadors a where a.user_id = auth.uid();
  if not found then raise exception 'no_registrado' using errcode = 'P0001'; end if;
  if char_length(v_client) < 2 or char_length(v_client) > 120 then
    raise exception 'cliente_no_valido' using errcode = '22023';
  end if;
  insert into public.web_referrals (ambassador_id, client_name, client_business, note)
  values (v_amb.id, v_client, v_business, v_note)
  returning id into v_id;
  return v_id;
end;
$$;

-- Comprueba un código de embajador (lo usa la web al entrar con ?ref=). Devuelve solo true/false.
create or replace function public.ambassador_exists(p_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.web_ambassadors a
    where a.code = upper(btrim(coalesce(p_code, ''))) and a.status = 'activo'
  );
$$;

-- Datos de pago para el administrador (solo admin). Se usan para enviar la transferencia.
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
      (select d.decrypted_secret from vault.decrypted_secrets d where d.id = v_row.last4_secret);
end;
$$;

revoke all on function public.ambassador_new_code() from public;
revoke all on function public.web_referrals_stage_guard() from public;
revoke all on function public.register_ambassador(text, text, text, text) from public, anon;
revoke all on function public.my_ambassador() from public, anon;
revoke all on function public.update_ambassador_payout(text, text, text) from public, anon;
revoke all on function public.add_referral(text, text, text) from public, anon;
revoke all on function public.ambassador_payout_for_admin(uuid) from public, anon;
revoke all on function public.ambassador_exists(text) from public;
grant execute on function public.register_ambassador(text, text, text, text) to authenticated;
grant execute on function public.my_ambassador() to authenticated;
grant execute on function public.update_ambassador_payout(text, text, text) to authenticated;
grant execute on function public.add_referral(text, text, text) to authenticated;
grant execute on function public.ambassador_payout_for_admin(uuid) to authenticated;
grant execute on function public.ambassador_exists(text) to anon, authenticated;

-- Comprobación (solo lectura):
-- select code, full_name, status from public.web_ambassadors order by created_at desc limit 10;
