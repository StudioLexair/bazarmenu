-- Bazar security recovery 003: verified, atomic and rate-limited merchant provisioning; versioned legal acceptance.
-- * A business is created only for a session whose e-mail GoTrue has verified (auth.users.email_confirmed_at).
-- * One transaction: business + welcome ledger + default category + acceptance + idempotency record. No partial rows.
-- * Welcome bonus once per owner (existing owners are backfilled as already granted), per-owner business limits.
-- * Administrative starter balances by ROLE (profiles.role = 'ADMIN'), never by e-mail.
-- Non-destructive: no existing business, balance or ledger row is modified.
begin;

-- ---------------------------------------------------------------------------
-- 1. Legal versions and acceptance records.
-- ---------------------------------------------------------------------------
create table if not exists public.bazar_legal_versions (
  kind text primary key check (kind in ('terms', 'privacy')),
  version text not null check (version ~ '^\d{4}-\d{2}-\d{2}$'),
  path text not null,
  published_at timestamptz not null default now()
);
insert into public.bazar_legal_versions (kind, version, path) values
  ('terms', '2026-12-01', '/condiciones'), ('privacy', '2026-12-01', '/privacidad')
on conflict (kind) do nothing;
alter table public.bazar_legal_versions enable row level security;
drop policy if exists "bazar_legal_versions: public read" on public.bazar_legal_versions;
create policy "bazar_legal_versions: public read" on public.bazar_legal_versions for select to anon, authenticated using (true);
revoke all on public.bazar_legal_versions from public, anon, authenticated;
grant select on public.bazar_legal_versions to anon, authenticated;
grant all on public.bazar_legal_versions to service_role;

create table if not exists public.bazar_terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  business_id uuid references public.bazar_businesses(id) on delete set null,
  terms_version text not null,
  privacy_version text not null,
  context text not null check (context in ('registro', 'nuevo_negocio', 'actualizacion')),
  accepted_at timestamptz not null default now()
);
create index if not exists bazar_terms_acceptances_owner_idx on public.bazar_terms_acceptances (owner_id, accepted_at desc);
alter table public.bazar_terms_acceptances enable row level security;
drop policy if exists "bazar_terms_acceptances: owner or admin read" on public.bazar_terms_acceptances;
create policy "bazar_terms_acceptances: owner or admin read" on public.bazar_terms_acceptances
  for select to authenticated using (owner_id = auth.uid() or public.is_admin());
revoke all on public.bazar_terms_acceptances from public, anon, authenticated;
grant select on public.bazar_terms_acceptances to authenticated;
grant all on public.bazar_terms_acceptances to service_role;

-- ---------------------------------------------------------------------------
-- 2. Provisioning bookkeeping (server-only tables).
-- ---------------------------------------------------------------------------
create table if not exists public.bazar_provisioning_requests (
  id uuid primary key,
  owner_id uuid not null,
  business_id uuid not null references public.bazar_businesses(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists bazar_provisioning_requests_owner_idx on public.bazar_provisioning_requests (owner_id, created_at desc);

create table if not exists public.bazar_welcome_grants (
  owner_id uuid primary key,
  business_id uuid references public.bazar_businesses(id) on delete set null,
  granted_at timestamptz not null default now()
);
-- Owners who already have a business already received their welcome balance.
insert into public.bazar_welcome_grants (owner_id, business_id, granted_at)
select distinct on (owner_id) owner_id, id, created_at from public.bazar_businesses where owner_id is not null
 order by owner_id, created_at
on conflict (owner_id) do nothing;

create table if not exists public.bazar_signup_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null check (char_length(ip_hash) between 16 and 128),
  email_hash text not null check (char_length(email_hash) between 16 and 128),
  created_at timestamptz not null default now()
);
create index if not exists bazar_signup_attempts_ip_idx on public.bazar_signup_attempts (ip_hash, created_at desc);
create index if not exists bazar_signup_attempts_email_idx on public.bazar_signup_attempts (email_hash, created_at desc);

do $$ declare t text; begin
  foreach t in array array['bazar_provisioning_requests', 'bazar_welcome_grants', 'bazar_signup_attempts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Helpers.
-- ---------------------------------------------------------------------------
-- Canonical slug (L-01): same steps as supabase/functions/bazar-merchant/slug.ts, independent of the database
-- locale/collation (NFKD, combining marks removed, ASCII-only lowercasing). Verified against tests/fixtures/slug-vectors.json.
create or replace function public.bazar__slugify(p text) returns text language sql immutable
set search_path = pg_catalog, public, pg_temp as $$
  select btrim(left(btrim(regexp_replace(
           translate(regexp_replace(normalize(coalesce(p, ''), NFKD), '[\u0300-\u036f]', '', 'g'),
                     'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'),
           '[^a-z0-9]+', '-', 'g'), '-'), 48), '-')
$$;

create or replace function public.bazar__slug_allowed(p text) returns boolean language sql immutable
set search_path = pg_catalog, public, pg_temp as $$
  select p ~ '^[a-z0-9][a-z0-9-]{1,47}$' and right(p, 1) <> '-' and not (p = any (array[
    'registro', 'acceder', 'login', 'panel', 'admin', 'tienda', 'bienvenida', 'ayuda', 'planes', 'condiciones', 'privacidad',
    'api', 'soporte', 'todos', 'bazar', 'studiolexair', 'lexair', 'www', 'static', 'assets', 'legal', 'verificar']))
$$;

-- Service-only signup throttle: records the attempt and says whether it is allowed.
-- Limits: 5 attempts per IP hash per hour, 3 per e-mail hash per 24 h.
create or replace function public.bazar_signup_throttle(p_ip_hash text, p_email_hash text)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare v_ip integer; v_email integer;
begin
  if not public.bazar__is_service() then raise exception 'Solo servicio.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('bazar_signup:' || coalesce(p_ip_hash, ''), 0));
  -- Retention: throttle fingerprints are kept at most 7 days (documented in the privacy policy).
  delete from public.bazar_signup_attempts where created_at < now() - interval '7 days';
  insert into public.bazar_signup_attempts (ip_hash, email_hash) values (p_ip_hash, p_email_hash);
  select count(*) into v_ip from public.bazar_signup_attempts where ip_hash = p_ip_hash and created_at > now() - interval '1 hour';
  select count(*) into v_email from public.bazar_signup_attempts where email_hash = p_email_hash and created_at > now() - interval '24 hours';
  return v_ip <= 5 and v_email <= 3;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Atomic provisioning.
-- ---------------------------------------------------------------------------
create or replace function public.bazar_provision_business(p_request_id uuid, p_payload jsonb, p_terms_version text, p_privacy_version text)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $function$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_confirmed timestamptz;
  v_admin boolean;
  v_existing public.bazar_provisioning_requests;
  v_biz public.bazar_businesses;
  v_owned integer;
  v_recent integer;
  v_name text;
  v_custom_slug boolean;
  v_slug text;
  v_category text;
  v_mode text;
  v_url text;
  v_phone text;
  v_welcome boolean;
  v_bazr numeric(12,2) := 0;
  v_baz numeric(12,2) := 0;
  v_op uuid;
begin
  if v_uid is null then raise exception 'Inicia sesión para crear tu negocio.' using errcode = '42501'; end if;
  if p_request_id is null then raise exception 'Referencia de solicitud requerida.' using errcode = '22023'; end if;
  select lower(email), email_confirmed_at into v_email, v_confirmed from auth.users where id = v_uid;
  if not found or v_confirmed is null then
    raise exception 'Confirma tu correo electrónico antes de crear el negocio.' using errcode = '42501';
  end if;
  -- H-02: accounts created AFTER this migration by the previous Edge Function (admin createUser with email_confirm=true,
  -- metadata role=bazar_merchant, confirmed at creation) never proved ownership of the e-mail: no business, no bonus.
  if exists (select 1 from auth.users u, public.bazar_migration_markers m
              where u.id = v_uid and m.name = 'registration_v2' and u.created_at > m.applied_at
                and coalesce(u.raw_user_meta_data ->> 'role', '') = 'bazar_merchant'
                and u.email_confirmed_at - u.created_at < interval '5 seconds') then
    raise exception 'No pudimos verificar el correo de esta cuenta. Escríbenos desde Ayuda para activarla.' using errcode = '42501';
  end if;
  -- One provisioning at a time per owner: limits and the welcome bonus cannot be raced.
  perform pg_advisory_xact_lock(hashtextextended('bazar_provision:' || v_uid::text, 0));

  select * into v_existing from public.bazar_provisioning_requests where id = p_request_id;
  if found then
    if v_existing.owner_id <> v_uid then raise exception 'Referencia de solicitud ya utilizada.' using errcode = '22023'; end if;
    select * into v_biz from public.bazar_businesses where id = v_existing.business_id;
    -- A replay reports whether this business is the one that received the (single) welcome bonus.
    return (to_jsonb(v_biz) - 'agent_config_json') || jsonb_build_object('replayed', true,
      'welcome_bonus', exists (select 1 from public.bazar_welcome_grants g where g.owner_id = v_uid and g.business_id = v_biz.id));
  end if;

  if p_terms_version is distinct from (select version from public.bazar_legal_versions where kind = 'terms')
     or p_privacy_version is distinct from (select version from public.bazar_legal_versions where kind = 'privacy') then
    raise exception 'Las condiciones o la política de privacidad cambiaron. Revísalas y acéptalas de nuevo.' using errcode = '22023';
  end if;

  v_admin := public.is_admin();
  select count(*) into v_owned from public.bazar_businesses where owner_id = v_uid;
  if not v_admin then
    if v_owned >= 3 then
      raise exception 'Has alcanzado el máximo de 3 negocios por cuenta. Escríbenos si necesitas más.' using errcode = '22023';
    end if;
    select count(*) into v_recent from public.bazar_provisioning_requests where owner_id = v_uid and created_at > now() - interval '24 hours';
    if v_recent >= 2 then
      raise exception 'Puedes crear como máximo 2 negocios cada 24 horas.' using errcode = '22023';
    end if;
  end if;

  v_name := btrim(coalesce(p_payload ->> 'name', ''));
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Escribe el nombre de tu negocio (2 a 80 caracteres).' using errcode = '22023';
  end if;
  v_custom_slug := nullif(btrim(coalesce(p_payload ->> 'slug', '')), '') is not null;
  v_slug := public.bazar__slugify(case when v_custom_slug then p_payload ->> 'slug' else v_name end);
  if not public.bazar__slug_allowed(v_slug) then
    if v_custom_slug then raise exception 'Ese enlace no está disponible. Usa letras, números y guiones.' using errcode = '22023'; end if;
    v_slug := 'tienda-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  end if;
  if exists (select 1 from public.bazar_businesses where slug = v_slug) then
    if v_custom_slug then raise exception 'El enlace /% ya está en uso. Elige otro nombre o agrega tu ciudad.', v_slug using errcode = '22023'; end if;
    v_slug := btrim(left(v_slug, 40), '-') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4);
  end if;
  v_category := coalesce(nullif(left(btrim(coalesce(p_payload ->> 'category', '')), 60), ''), 'Tienda general');
  v_mode := case when p_payload ->> 'catalog_mode' = 'external' then 'external' else 'bazar' end;
  v_url := case when v_mode = 'external' then btrim(coalesce(p_payload ->> 'external_url', '')) else '' end;
  if v_mode = 'external' and (v_url !~* '^https?://[^\s/]+\.[^\s]+$' or char_length(v_url) > 500) then
    raise exception 'Escribe una dirección web válida que empiece con https://.' using errcode = '22023';
  end if;
  v_phone := left(btrim(coalesce(p_payload ->> 'phone', '')), 32);
  if char_length(regexp_replace(v_phone, '\D', '', 'g')) < 6 then
    raise exception 'Escribe un número de teléfono o WhatsApp válido.' using errcode = '22023';
  end if;

  -- Welcome balance exactly once per owner. ADMIN role keeps the administrative starter balance (by role, not e-mail).
  insert into public.bazar_welcome_grants (owner_id) values (v_uid) on conflict (owner_id) do nothing returning true into v_welcome;
  v_welcome := coalesce(v_welcome, false);
  if v_welcome then
    v_bazr := case when v_admin then 75000 else 700 end;
    v_baz := case when v_admin then 750000 else 7000 end;
  end if;

  -- Businesses can only be created here (see bazar__guard_business_insert).
  perform set_config('bazar.provisioning', 'on', true);
  begin
    insert into public.bazar_businesses (owner_id, slug, name, description, categories, catalog_mode, external_url, country, province,
      municipality, orders_phone, whatsapp_phone, contact_email, plan_tier, credits_cup, daily_rate_cup, bazr_credits, bazr_daily_rate,
      baz_credits, store_style, trial_ends_at, active_until, last_deduction_at, status, verified, is_listed, referral_code)
    values (v_uid, v_slug, v_name, left(btrim(coalesce(p_payload ->> 'description', '')), 1200), array[v_category], v_mode, v_url,
      coalesce(nullif(left(btrim(coalesce(p_payload ->> 'country', '')), 60), ''), 'Cuba'),
      coalesce(nullif(left(btrim(coalesce(p_payload ->> 'province', '')), 60), ''), 'Villa Clara'),
      left(btrim(coalesce(p_payload ->> 'municipality', '')), 80), v_phone, v_phone, v_email, 'bazar', v_bazr, 100, v_bazr, 100,
      v_baz, 'clasico', now() + ((v_bazr / 100) * interval '1 day'), now() + ((v_bazr / 100) * interval '1 day'), now(),
      case when v_bazr > 0 then 'activo' else 'pausado' end, false, true,
      'BZ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)))
    returning * into v_biz;
  exception when unique_violation then
    raise exception 'El enlace /% ya está en uso. Elige otro nombre o agrega tu ciudad.', v_slug using errcode = '22023';
  end;
  perform set_config('bazar.provisioning', 'off', true);

  if v_welcome then
    update public.bazar_welcome_grants set business_id = v_biz.id where owner_id = v_uid;
    v_op := gen_random_uuid();
    insert into public.bazar_wallet_operations (id, business_id, actor_id, kind, action, baz_delta, bazr_delta, note)
    values (v_op, v_biz.id, v_uid, 'bienvenida', 'alta', v_baz, v_bazr, 'Saldo inicial de bienvenida');
    insert into public.bazar_credit_ledger (business_id, wallet, kind, amount_cup, days_delta, balance_after_cup, cycle_id, reference, note, status, operation_id)
    values (v_biz.id, 'bazr', 'bono_prueba', v_bazr, round(v_bazr / 100)::integer, v_bazr, 'prueba_7d',
            case when v_admin then 'ADMIN-BAZR' else 'BIENVENIDA-700-BAZR' end,
            case when v_admin then 'Saldo administrador · 75,000 BAZR de permanencia' else 'Bono de bienvenida · 700 BAZR (7 días a 100 BAZR/día)' end,
            'aplicado', v_op),
           (v_biz.id, 'baz', 'bono_baz', v_baz, 0, v_baz, 'alta_baz', case when v_admin then 'ADMIN-BAZ' else 'BAZ-INICIAL' end,
            case when v_admin then 'Saldo administrador · 750,000 BAZ de uso y Modo Agente' else 'Bono inicial · 7,000 BAZ (1 BAZR = 10 BAZ)' end,
            'aplicado', v_op);
  end if;
  if v_mode = 'bazar' then
    insert into public.bazar_store_categories (business_id, name, sort_order, active) values (v_biz.id, 'Destacados', 0, true);
  end if;
  insert into public.bazar_provisioning_requests (id, owner_id, business_id) values (p_request_id, v_uid, v_biz.id);
  insert into public.bazar_terms_acceptances (owner_id, business_id, terms_version, privacy_version, context)
  values (v_uid, v_biz.id, p_terms_version, p_privacy_version, case when v_owned = 0 then 'registro' else 'nuevo_negocio' end);

  return (to_jsonb(v_biz) - 'agent_config_json') || jsonb_build_object('replayed', false, 'welcome_bonus', v_welcome);
end;
$function$;

-- Re-accepting updated legal texts for an existing account (recorded, versioned).
create or replace function public.bazar_accept_legal(p_terms_version text, p_privacy_version text)
returns public.bazar_terms_acceptances language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare v_row public.bazar_terms_acceptances;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.' using errcode = '42501'; end if;
  if p_terms_version is distinct from (select version from public.bazar_legal_versions where kind = 'terms')
     or p_privacy_version is distinct from (select version from public.bazar_legal_versions where kind = 'privacy') then
    raise exception 'Versión de condiciones no vigente.' using errcode = '22023';
  end if;
  insert into public.bazar_terms_acceptances (owner_id, terms_version, privacy_version, context)
  values (auth.uid(), p_terms_version, p_privacy_version, 'actualizacion') returning * into v_row;
  return v_row;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Grants.
-- ---------------------------------------------------------------------------
-- H-02: a business can only be created through bazar_provision_business (verified e-mail, welcome bonus once,
-- server balances). Blocks the previous Edge Function, which inserted businesses and balances directly as
-- service_role, and any other API role. The database owner (migrations, SQL console) is not affected.
create or replace function public.bazar__guard_business_insert() returns trigger language plpgsql
set search_path = pg_catalog, public, pg_temp as $$
begin
  if current_user in ('anon', 'authenticated', 'service_role')
     and coalesce(current_setting('bazar.provisioning', true), '') <> 'on' then
    raise exception 'El alta de negocios requiere la versión actual de Bazar. Recarga la página e inténtalo de nuevo.' using errcode = 'PT426';
  end if;
  return new;
end $$;
drop trigger if exists bazar_guard_business_insert on public.bazar_businesses;
create trigger bazar_guard_business_insert before insert on public.bazar_businesses
  for each row execute function public.bazar__guard_business_insert();

-- Moment from which accounts auto-confirmed by the previous Edge Function are rejected (first application only).
insert into public.bazar_migration_markers (name, detail)
values ('registration_v2', jsonb_build_object('note', 'verified-email provisioning only'))
on conflict (name) do nothing;

insert into public.bazar_function_grants (signature, grantees, note) values
  ('public.bazar_provision_business(uuid,jsonb,text,text)', array['authenticated'], 'verified owner provisioning'),
  ('public.bazar_accept_legal(text,text)', array['authenticated'], 'legal re-acceptance')
on conflict (signature) do update set grantees = excluded.grantees, note = excluded.note;
-- bazar_signup_throttle, bazar__slugify and bazar__slug_allowed stay service-only (no registry entry).
select public.bazar__apply_function_grants();

commit;
