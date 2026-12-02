-- Bazar security recovery 001: public/private separation, RPC authorization, grants, server-priced orders.
-- Review-only: apply in a controlled maintenance window AFTER a verified backup (see docs/BAZAR-SECURITY-RECOVERY.md).
-- Non-destructive: no rows, balances or images are deleted or rewritten. Constraints on legacy rows are NOT VALID.
begin;

-- ---------------------------------------------------------------------------
-- 0. Function privilege registry (M-04/M-05). Every migration registers the EXECUTE grants of its API functions and
--    calls bazar__apply_function_grants(). Re-applying any single migration re-applies the whole registry, so later
--    migrations never lose their grants. Only Bazar-owned functions (name prefix "bazar") are touched: functions of
--    other applications that share the public schema keep their privileges and their search_path.
-- ---------------------------------------------------------------------------
create table if not exists public.bazar_function_grants (
  signature text primary key,
  grantees text[] not null check (cardinality(grantees) > 0 and grantees <@ array['anon', 'authenticated']::text[]),
  note text not null default ''
);
alter table public.bazar_function_grants enable row level security;
revoke all on public.bazar_function_grants from public, anon, authenticated;
grant all on public.bazar_function_grants to service_role;

create or replace function public.bazar__apply_function_grants() returns void language plpgsql
set search_path = pg_catalog, public, pg_temp as $$
declare f record; g record;
begin
  for f in select p.oid::regprocedure::text as sig, p.prosecdef from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and left(p.proname, 5) = 'bazar' loop
    if f.prosecdef then execute format('alter function %s set search_path = pg_catalog, public, pg_temp', f.sig); end if;
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
  for g in select signature, grantees from public.bazar_function_grants order by signature loop
    if to_regprocedure(g.signature) is not null then
      execute format('grant execute on function %s to %s', to_regprocedure(g.signature)::text,
                     (select string_agg(quote_ident(r), ', ') from unnest(g.grantees) r));
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Authorization helpers (fail closed: NULL uid never authorizes).
-- ---------------------------------------------------------------------------
create or replace function public.bazar_can_manage_business(p_business_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, pg_temp as $$
  select auth.uid() is not null and exists (
    select 1 from public.bazar_businesses b
     where b.id = p_business_id and (b.owner_id = auth.uid() or public.is_admin()))
$$;

create or replace function public.bazar_is_public_business(p_business_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, pg_temp as $$
  select exists (
    select 1 from public.bazar_businesses b
     where b.id = p_business_id and b.is_listed
       and b.status in ('activo', 'por_vencer') and b.active_until > now())
$$;

-- ---------------------------------------------------------------------------
-- 2. Public business data only through an allowlisted view.
-- Excluded on purpose: owner_id, contact_email, billing_json, notifications_json, wallets,
-- rates, permanence dates, plan/status/listing flags, counters, referral and agent config.
-- ---------------------------------------------------------------------------
create or replace view public.bazar_public_businesses with (security_barrier = true) as
select id, slug, name, description, categories, catalog_mode, external_url, logo_url, cover_url,
       country, province, municipality, address, lat, lng, orders_phone, whatsapp_phone, calls_phone,
       phone_country, delivery_enabled, pickup_enabled, currency, usd_rate, currencies_json,
       schedule_text, marquee_text, verified, accent_color, specialty_badge, socials_json,
       store_style, created_at
  from public.bazar_businesses
 where is_listed and status in ('activo', 'por_vencer') and active_until > now();
comment on view public.bazar_public_businesses is
  'Allowlisted public storefront columns. Owner/admin rows must be read from bazar_businesses under RLS.';
revoke all on public.bazar_public_businesses from public, anon, authenticated;
grant select on public.bazar_public_businesses to anon, authenticated;

drop policy if exists "bazar_businesses: public active read" on public.bazar_businesses;
drop policy if exists "bazar_businesses: owner or admin read" on public.bazar_businesses;
create policy "bazar_businesses: owner or admin read" on public.bazar_businesses
  for select to authenticated using (owner_id = auth.uid() or public.is_admin());
revoke all on public.bazar_businesses from anon;
revoke insert, truncate, references, trigger on public.bazar_businesses from authenticated;

drop policy if exists "bazar_products: read" on public.bazar_products;
create policy "bazar_products: read" on public.bazar_products for select to anon, authenticated
  using ((active and public.bazar_is_public_business(business_id)) or public.bazar_can_manage_business(business_id));

drop policy if exists "bazar_store_categories: read" on public.bazar_store_categories;
create policy "bazar_store_categories: read" on public.bazar_store_categories for select to anon, authenticated
  using ((active and public.bazar_is_public_business(business_id)) or public.bazar_can_manage_business(business_id));

-- RLS is always on for Bazar tables (forward recovery re-enables it if it was ever switched off).
do $$ declare t text; begin
  for t in select c.oid::regclass::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind in ('r', 'p') and (left(c.relname, 5) = 'bazar' or c.relname = 'profiles') loop
    execute format('alter table %s enable row level security', t);
  end loop;
end $$;

-- TRUNCATE bypasses RLS: never grant it (or REFERENCES/TRIGGER) to API roles.
do $$ declare t text; begin
  -- Bazar tables only (M-05): tables of other applications in the shared schema are not touched.
  for t in select c.oid::regclass::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm') and (left(c.relname, 5) = 'bazar' or c.relname = 'profiles') loop
    execute format('revoke truncate, references, trigger on %s from anon, authenticated', t);
  end loop;
end $$;
revoke all on public.bazar_orders, public.bazar_credit_ledger, public.bazar_wallet_exchanges,
  public.bazar_agent_settings from anon;

-- ---------------------------------------------------------------------------
-- 3. Wallet/permanence RPCs: explicit owner/admin authorization, no e-mail bypass.
-- ---------------------------------------------------------------------------
create or replace function public.bazar_sync_permanence(p_business_id uuid)
returns public.bazar_businesses language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $function$
declare
  v_biz public.bazar_businesses;
  v_now timestamptz := now();
  v_days integer;
  v_rate numeric(12,2);
  v_deduct numeric(12,2);
  v_new_bazr numeric(12,2);
  v_until timestamptz;
  v_status text;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' and not public.bazar_can_manage_business(p_business_id) then
    raise exception 'Negocio no autorizado.' using errcode = '42501';
  end if;
  select * into v_biz from public.bazar_businesses where id = p_business_id for update;
  if not found then raise exception 'Negocio no encontrado.' using errcode = 'P0002'; end if;
  v_rate := greatest(coalesce(v_biz.bazr_daily_rate, 100), 1);
  if v_biz.status = 'suspendido' then return v_biz; end if;
  v_days := greatest(0, floor(extract(epoch from (v_now - coalesce(v_biz.last_deduction_at, v_biz.created_at))) / 86400)::integer);
  if v_days > 0 and coalesce(v_biz.bazr_credits, 0) > 0 then
    v_deduct := least(v_biz.bazr_credits, round((v_days * v_rate)::numeric, 2));
    v_new_bazr := greatest(0, round((v_biz.bazr_credits - v_deduct)::numeric, 2));
    if v_new_bazr <= 0 then
      v_until := v_now; v_status := 'pausado';
    else
      v_until := v_now + ((v_new_bazr / v_rate) * interval '1 day');
      v_status := case when (v_new_bazr / v_rate) <= 3 then 'por_vencer' else 'activo' end;
    end if;
    update public.bazar_businesses
       set bazr_credits = v_new_bazr, credits_cup = v_new_bazr, daily_rate_cup = v_rate,
           last_deduction_at = coalesce(v_biz.last_deduction_at, v_biz.created_at) + (v_days * interval '1 day'),
           active_until = v_until, status = v_status, updated_at = v_now
     where id = p_business_id returning * into v_biz;
    if v_deduct > 0 then
      insert into public.bazar_credit_ledger (business_id, wallet, kind, amount_cup, days_delta, balance_after_cup, cycle_id, reference, note, status)
      values (p_business_id, 'bazr', 'consumo_diario', -v_deduct, -v_days, v_new_bazr, 'consumo_bazr',
              'DIA-' || to_char(v_now, 'YYMMDD'), 'Consumo de permanencia (' || v_days || 'd × ' || v_rate || ' BAZR)', 'aplicado');
    end if;
  end if;
  return v_biz;
end;
$function$;

-- Interim hardening of the legacy wallet RPCs. Skipped once migration 002 has replaced them (bazar_wallet_operations
-- exists): re-applying 001 must never resurrect a signature that accepts an amount chosen by the client.
do $legacy$ begin
  if to_regclass('public.bazar_wallet_operations') is null then
    execute $def$
create or replace function public.bazar_consume_baz(p_business_id uuid, p_amount numeric, p_action text, p_note text default '')
returns public.bazar_businesses language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $function$
declare
  v_biz public.bazar_businesses;
  v_new_baz numeric(12,2);
  v_cost numeric(12,2);
begin
  if not public.bazar_can_manage_business(p_business_id) then
    raise exception 'Sin permisos sobre este negocio.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount::text in ('NaN', 'Infinity', '-Infinity') or p_amount < 0 or p_amount > 1000000 then
    raise exception 'Cantidad BAZ inválida.' using errcode = '22023';
  end if;
  select * into v_biz from public.bazar_businesses where id = p_business_id for update;
  if not found then raise exception 'Negocio no encontrado.' using errcode = 'P0002'; end if;
  v_cost := round(p_amount, 2);
  if v_cost = 0 then return v_biz; end if;
  if coalesce(v_biz.baz_credits, 0) < v_cost then
    raise exception 'Saldo BAZ insuficiente (disponible: % BAZ, requerido: % BAZ).', coalesce(v_biz.baz_credits, 0), v_cost;
  end if;
  v_new_baz := round((v_biz.baz_credits - v_cost)::numeric, 2);
  update public.bazar_businesses set baz_credits = v_new_baz, updated_at = now()
   where id = p_business_id returning * into v_biz;
  insert into public.bazar_credit_ledger (business_id, wallet, kind, amount_cup, days_delta, balance_after_cup, cycle_id, reference, note, status)
  values (p_business_id, 'baz', 'consumo_baz', -v_cost, 0, v_new_baz, left(coalesce(p_action, 'uso_plataforma'), 40),
          'BAZ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5)),
          left(coalesce(nullif(btrim(p_note), ''), coalesce(p_action, 'Uso de plataforma')), 240), 'aplicado');
  return v_biz;
end;
$function$
$def$;
    execute $def$
create or replace function public.bazar_request_recharge(p_business_id uuid, p_amount_cup numeric, p_cycle_id text default 'tokens_bazr', p_note text default '', p_wallet text default 'bazr')
returns public.bazar_credit_ledger language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $function$
declare
  v_biz public.bazar_businesses;
  v_days integer;
  v_ref text;
  v_row public.bazar_credit_ledger;
  v_wallet text;
begin
  if not public.bazar_can_manage_business(p_business_id) then
    raise exception 'Sin permisos.' using errcode = '42501';
  end if;
  select * into v_biz from public.bazar_businesses where id = p_business_id;
  if not found then raise exception 'Negocio no encontrado.' using errcode = 'P0002'; end if;
  if p_amount_cup is null or p_amount_cup::text in ('NaN', 'Infinity', '-Infinity')
     or p_amount_cup < 100 or p_amount_cup > 5000000 or p_amount_cup <> trunc(p_amount_cup, 2) then
    raise exception 'La cantidad mínima de compra es 100 tokens.' using errcode = '22023';
  end if;
  v_wallet := case when lower(coalesce(p_wallet, 'bazr')) = 'baz' then 'baz' else 'bazr' end;
  v_days := case when v_wallet = 'baz' then 0 else greatest(1, round(p_amount_cup / greatest(coalesce(v_biz.bazr_daily_rate, 100), 1))::integer) end;
  v_ref := (case when v_wallet = 'baz' then 'BAZ-' else 'BZR-' end) || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  insert into public.bazar_credit_ledger (business_id, wallet, kind, amount_cup, days_delta, balance_after_cup, cycle_id, reference, note, status)
  values (p_business_id, v_wallet, 'solicitud_recarga', round(p_amount_cup::numeric, 2), v_days,
          case when v_wallet = 'baz' then coalesce(v_biz.baz_credits, 0) else coalesce(v_biz.bazr_credits, 0) end,
          coalesce(p_cycle_id, 'tokens_bazr'), v_ref, left(btrim(coalesce(p_note, '')), 240), 'pendiente')
  returning * into v_row;
  return v_row;
end;
$function$
$def$;
  end if;
end $legacy$;

-- ---------------------------------------------------------------------------
-- 4. Orders: server prices, ownership, active product, variant, quantity, stock, idempotency.
-- ---------------------------------------------------------------------------
alter table public.bazar_orders add column if not exists request_id uuid;
alter table public.bazar_orders add column if not exists currency text not null default 'CUP';
create unique index if not exists bazar_orders_request_id_key on public.bazar_orders (request_id) where request_id is not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'bazar_products_stock_nonnegative') then
    alter table public.bazar_products add constraint bazar_products_stock_nonnegative
      check (stock_qty is null or stock_qty >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'bazar_products_price_nonnegative') then
    alter table public.bazar_products add constraint bazar_products_price_nonnegative
      check (price_cup >= 0) not valid;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4b. Anonymous order abuse protection (H-03), request fingerprint (L-02), controlled status changes (M-06).
-- ---------------------------------------------------------------------------
alter table public.bazar_orders add column if not exists request_hash text;
alter table public.bazar_orders add column if not exists customer_phone_hash text;
alter table public.bazar_orders add column if not exists stock_reserved boolean not null default false;
alter table public.bazar_orders add column if not exists stock_restored_at timestamptz;
create index if not exists bazar_orders_business_created_idx on public.bazar_orders (business_id, created_at desc);
create index if not exists bazar_orders_phone_created_idx on public.bazar_orders (business_id, customer_phone_hash, created_at desc)
  where customer_phone_hash is not null;
-- Orders created by bazar_place_order (request_id set) decremented stock; legacy orders never did.
update public.bazar_orders set stock_reserved = true where request_id is not null and not stock_reserved;

-- Configurable limits: scope 'global' or a business id (override). Server-only table (service_role / SQL console).
create table if not exists public.bazar_order_limits (
  scope text primary key check (scope = 'global' or scope ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  window_minutes integer not null check (window_minutes between 1 and 1440),
  max_orders_per_business integer not null check (max_orders_per_business between 1 and 10000),
  max_orders_per_phone integer not null check (max_orders_per_phone between 1 and 1000),
  max_units_per_product integer not null check (max_units_per_product between 1 and 99),
  updated_at timestamptz not null default now()
);
insert into public.bazar_order_limits (scope, window_minutes, max_orders_per_business, max_orders_per_phone, max_units_per_product)
values ('global', 60, 60, 5, 20)
on conflict (scope) do nothing;
alter table public.bazar_order_limits enable row level security;
revoke all on public.bazar_order_limits from public, anon, authenticated;
grant all on public.bazar_order_limits to service_role;

-- Status history (append-only for API roles: they can only read their own businesses' events).
create table if not exists public.bazar_order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.bazar_orders(id) on delete cascade,
  business_id uuid not null references public.bazar_businesses(id) on delete cascade,
  actor_id uuid,
  from_status text not null,
  to_status text not null,
  restocked jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists bazar_order_events_order_idx on public.bazar_order_events (order_id, id);
alter table public.bazar_order_events enable row level security;
drop policy if exists "bazar_order_events: owner or admin read" on public.bazar_order_events;
create policy "bazar_order_events: owner or admin read" on public.bazar_order_events
  for select to authenticated using (public.bazar_can_manage_business(business_id));
revoke all on public.bazar_order_events from public, anon, authenticated;
grant select on public.bazar_order_events to authenticated;
grant all on public.bazar_order_events to service_role;

-- M-06: orders are immutable for API roles; the only change is a status transition through bazar_set_order_status.
drop policy if exists "bazar_orders: owner update" on public.bazar_orders;
revoke insert, update, delete on public.bazar_orders from anon, authenticated;

-- Normalized phone identity: digits only, international prefix 00 removed, last 8 digits (+53 5555 1234 = 55551234).
create or replace function public.bazar__phone_key(p text) returns text language sql immutable
set search_path = pg_catalog, public, pg_temp as $$
  select right(regexp_replace(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '^00', ''), 8)
$$;

drop function if exists public.bazar_place_order(uuid, text, text, text, text, text, jsonb, numeric);
create or replace function public.bazar_place_order(
  p_business_id uuid, p_customer_name text, p_customer_phone text, p_fulfillment text,
  p_delivery_address text, p_notes text, p_items jsonb, p_request_id uuid)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $function$
declare
  v_biz public.bazar_businesses;
  v_order public.bazar_orders;
  v_product public.bazar_products;
  v_limits public.bazar_order_limits;
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_phone text := regexp_replace(coalesce(p_customer_phone, ''), '[^0-9+]', '', 'g');
  v_address text := btrim(coalesce(p_delivery_address, ''));
  v_phone_hash text;
  v_hash text;
  v_count integer;
  v_item jsonb;
  v_line record;
  v_lines jsonb := '[]'::jsonb;
  v_total numeric(12,2) := 0;
  v_line_total numeric(12,2);
begin
  if p_request_id is null then raise exception 'Referencia de pedido requerida.' using errcode = '22023'; end if;
  v_phone_hash := encode(sha256(convert_to('bazar-phone:' || public.bazar__phone_key(v_phone), 'UTF8')), 'hex');
  -- L-02: fingerprint of the normalized request; a reused request_id must carry the same content.
  v_hash := encode(sha256(convert_to(concat_ws('|', p_business_id::text, v_name, public.bazar__phone_key(v_phone),
      coalesce(p_fulfillment, ''), case when p_fulfillment = 'domicilio' then v_address else '' end, btrim(coalesce(p_notes, '')),
      (select coalesce(string_agg(x, ';' order by x), '') from (
         select lower(coalesce(e ->> 'productId', '')) || '/' || coalesce(btrim(e ->> 'variant'), '') || '/' || coalesce(e ->> 'qty', '') as x
           from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) e) s)), 'UTF8')), 'hex');
  select * into v_order from public.bazar_orders where request_id = p_request_id;
  if found then
    if v_order.business_id <> p_business_id then raise exception 'Referencia de pedido ya utilizada.' using errcode = '22023'; end if;
    if v_order.request_hash is not null and v_order.request_hash <> v_hash then
      raise exception 'Referencia de pedido ya utilizada con otro contenido.' using errcode = '22023';
    end if;
    return jsonb_build_object('order_id', v_order.id, 'total_cup', v_order.total_cup, 'currency', v_order.currency, 'items', v_order.items, 'replayed', true);
  end if;

  select * into v_biz from public.bazar_businesses where id = p_business_id;
  if not found or not (v_biz.is_listed and v_biz.status in ('activo', 'por_vencer') and v_biz.active_until > now()) then
    raise exception 'La tienda no está activa en este momento.' using errcode = '22023';
  end if;
  if char_length(v_name) not between 2 and 100 then raise exception 'Indica tu nombre.' using errcode = '22023'; end if;
  if char_length(regexp_replace(v_phone, '\D', '', 'g')) not between 6 and 20 then raise exception 'Indica un teléfono válido.' using errcode = '22023'; end if;
  if p_fulfillment is null or p_fulfillment not in ('domicilio', 'recogida') then raise exception 'Modalidad de entrega inválida.' using errcode = '22023'; end if;
  if p_fulfillment = 'domicilio' and not v_biz.delivery_enabled then raise exception 'Esta tienda no ofrece entrega a domicilio.' using errcode = '22023'; end if;
  if p_fulfillment = 'recogida' and not v_biz.pickup_enabled then raise exception 'Esta tienda no ofrece recogida.' using errcode = '22023'; end if;
  if p_fulfillment = 'domicilio' and char_length(v_address) < 5 then raise exception 'Indica la dirección de entrega.' using errcode = '22023'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'El carrito está vacío o tiene demasiados productos.' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object' or coalesce(v_item ->> 'productId', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or jsonb_typeof(v_item -> 'qty') is distinct from 'number'
       or (v_item ->> 'qty')::numeric <> trunc((v_item ->> 'qty')::numeric) or (v_item ->> 'qty')::numeric not between 1 and 99
       or (v_item ? 'variant' and jsonb_typeof(v_item -> 'variant') not in ('string', 'null')) then
      raise exception 'Producto o cantidad inválida en el carrito.' using errcode = '22023';
    end if;
  end loop;

  -- H-03: one order at a time per business, so the frequency limits below cannot be raced.
  perform pg_advisory_xact_lock(hashtextextended('bazar_order:' || p_business_id::text, 0));
  -- A concurrent duplicate that committed while we waited is a replay, never a new order nor a limit hit.
  select * into v_order from public.bazar_orders where request_id = p_request_id;
  if found then
    if v_order.business_id <> p_business_id then raise exception 'Referencia de pedido ya utilizada.' using errcode = '22023'; end if;
    if v_order.request_hash is not null and v_order.request_hash <> v_hash then
      raise exception 'Referencia de pedido ya utilizada con otro contenido.' using errcode = '22023';
    end if;
    return jsonb_build_object('order_id', v_order.id, 'total_cup', v_order.total_cup, 'currency', v_order.currency, 'items', v_order.items, 'replayed', true);
  end if;
  select * into v_limits from public.bazar_order_limits where scope = p_business_id::text;
  if not found then select * into v_limits from public.bazar_order_limits where scope = 'global'; end if;
  if not found then
    v_limits := row('global', 60, 60, 5, 20, now())::public.bazar_order_limits;
  end if;
  select count(*) into v_count from public.bazar_orders
   where business_id = p_business_id and created_at > now() - make_interval(mins => v_limits.window_minutes);
  if v_count >= v_limits.max_orders_per_business then
    raise exception 'Esta tienda ha recibido muchos pedidos en poco tiempo. Inténtalo de nuevo más tarde.' using errcode = '22023';
  end if;
  select count(*) into v_count from public.bazar_orders
   where business_id = p_business_id and customer_phone_hash = v_phone_hash
     and created_at > now() - make_interval(mins => v_limits.window_minutes);
  if v_count >= v_limits.max_orders_per_phone then
    raise exception 'Ya enviaste varios pedidos seguidos a esta tienda. Espera un poco o contacta directamente con la tienda.' using errcode = '22023';
  end if;

  -- Claim the idempotency key first: a concurrent duplicate waits on the unique index and replays.
  begin
    insert into public.bazar_orders (business_id, customer_name, customer_phone, fulfillment, delivery_address, notes, items, total_cup,
                                     request_id, currency, request_hash, customer_phone_hash, stock_reserved)
    values (p_business_id, left(v_name, 100), left(v_phone, 40), p_fulfillment,
            case when p_fulfillment = 'domicilio' then left(v_address, 300) else '' end,
            left(btrim(coalesce(p_notes, '')), 500), '[]'::jsonb, 0, p_request_id, 'CUP', v_hash, v_phone_hash, true)
    returning * into v_order;
  exception when unique_violation then
    select * into v_order from public.bazar_orders where request_id = p_request_id;
    if v_order.business_id <> p_business_id then raise exception 'Referencia de pedido ya utilizada.' using errcode = '22023'; end if;
    if v_order.request_hash is not null and v_order.request_hash <> v_hash then
      raise exception 'Referencia de pedido ya utilizada con otro contenido.' using errcode = '22023';
    end if;
    return jsonb_build_object('order_id', v_order.id, 'total_cup', v_order.total_cup, 'currency', v_order.currency, 'items', v_order.items, 'replayed', true);
  end;

  -- Lock every referenced product in a deterministic order to avoid deadlocks.
  perform 1 from public.bazar_products
   where id in (select (value ->> 'productId')::uuid from jsonb_array_elements(p_items))
   order by id for update;

  for v_line in
    select (value ->> 'productId')::uuid as product_id, nullif(btrim(coalesce(value ->> 'variant', '')), '') as variant,
           sum((value ->> 'qty')::integer) as qty
      from jsonb_array_elements(p_items) group by 1, 2 order by 1, 2
  loop
    select * into v_product from public.bazar_products where id = v_line.product_id;
    if not found or v_product.business_id <> p_business_id or not v_product.active then
      raise exception 'Un producto ya no está disponible.' using errcode = '22023';
    end if;
    if v_line.qty > 99 then raise exception 'Cantidad máxima por producto: 99.' using errcode = '22023'; end if;
    if v_line.qty > v_limits.max_units_per_product then
      raise exception 'Cantidad máxima por producto en un pedido: %.', v_limits.max_units_per_product using errcode = '22023';
    end if;
    if cardinality(v_product.variants) > 0 then
      if v_line.variant is null or not (v_line.variant = any (v_product.variants)) then
        raise exception 'Elige una variante válida para %.', v_product.title using errcode = '22023';
      end if;
    elsif v_line.variant is not null then
      raise exception '% no tiene variantes.', v_product.title using errcode = '22023';
    end if;
    if v_product.stock_qty is not null then
      update public.bazar_products set stock_qty = stock_qty - v_line.qty
       where id = v_product.id and stock_qty >= v_line.qty;
      if not found then raise exception 'Stock insuficiente para %.', v_product.title using errcode = '22023'; end if;
    end if;
    v_line_total := round(v_product.price_cup * v_line.qty, 2);
    v_total := v_total + v_line_total;
    v_lines := v_lines || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'productId', v_product.id, 'title', v_product.title, 'variant', v_line.variant,
      'qty', v_line.qty, 'priceCup', v_product.price_cup, 'lineTotalCup', v_line_total,
      -- Units actually taken from stock: the only quantity a cancellation may give back.
      'reservedQty', case when v_product.stock_qty is not null then v_line.qty end)));
  end loop;

  update public.bazar_orders set items = v_lines, total_cup = v_total where id = v_order.id returning * into v_order;
  update public.bazar_businesses set orders_count = orders_count + 1 where id = p_business_id;
  return jsonb_build_object('order_id', v_order.id, 'total_cup', v_order.total_cup, 'currency', v_order.currency, 'items', v_order.items, 'replayed', false);
end;
$function$;

-- Owner/admin status change. Cancellation returns the reserved units exactly once (row lock + stock_restored_at);
-- a cancelled order is final; every change is recorded in bazar_order_events.
create or replace function public.bazar_set_order_status(p_order_id uuid, p_status text)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $function$
declare
  v_order public.bazar_orders;
  v_line jsonb;
  v_restocked jsonb := '[]'::jsonb;
  v_allowed text[];
begin
  if p_status is null or p_status not in ('pendiente', 'confirmado', 'entregado', 'cancelado') then
    raise exception 'Estado de pedido no válido.' using errcode = '22023';
  end if;
  select * into v_order from public.bazar_orders where id = p_order_id for update;
  if not found or not public.bazar_can_manage_business(v_order.business_id) then
    raise exception 'Pedido no encontrado.' using errcode = '42501';
  end if;
  if v_order.status = p_status then
    return jsonb_build_object('order_id', v_order.id, 'status', v_order.status, 'changed', false, 'restocked', '[]'::jsonb);
  end if;
  v_allowed := case v_order.status
    when 'pendiente' then array['confirmado', 'entregado', 'cancelado']
    when 'confirmado' then array['pendiente', 'entregado', 'cancelado']
    when 'entregado' then array['confirmado']
    else array[]::text[] end;
  if not (p_status = any (v_allowed)) then
    raise exception '%', case when v_order.status = 'cancelado' then 'Un pedido cancelado no se puede reabrir.'
                              when p_status = 'cancelado' then 'Un pedido entregado no se puede cancelar.'
                              else 'Cambio de estado no permitido.' end using errcode = '22023';
  end if;
  if p_status = 'cancelado' and v_order.stock_reserved and v_order.stock_restored_at is null then
    perform 1 from public.bazar_products
     where business_id = v_order.business_id
       and id in (select (l ->> 'productId')::uuid from jsonb_array_elements(v_order.items) l where l ? 'reservedQty')
     order by id for update;
    for v_line in select l from jsonb_array_elements(v_order.items) l where l ? 'reservedQty' loop
      update public.bazar_products set stock_qty = stock_qty + (v_line ->> 'reservedQty')::integer
       where id = (v_line ->> 'productId')::uuid and business_id = v_order.business_id and stock_qty is not null;
      if found then
        v_restocked := v_restocked || jsonb_build_array(jsonb_build_object('productId', v_line ->> 'productId', 'qty', (v_line ->> 'reservedQty')::integer));
      end if;
    end loop;
    update public.bazar_orders set stock_restored_at = now() where id = v_order.id;
  end if;
  update public.bazar_orders set status = p_status where id = v_order.id;
  insert into public.bazar_order_events (order_id, business_id, actor_id, from_status, to_status, restocked)
  values (v_order.id, v_order.business_id, auth.uid(), v_order.status, p_status, v_restocked);
  return jsonb_build_object('order_id', v_order.id, 'status', p_status, 'changed', true, 'restocked', v_restocked);
end;
$function$;


-- ---------------------------------------------------------------------------
-- 5. Function hardening: fixed search_path and least-privilege EXECUTE, scoped to Bazar functions (registry, section 0).
-- ---------------------------------------------------------------------------
-- is_admin() is the Bazar role helper of the canonical schema; fix its search_path explicitly (it is not "bazar"-prefixed).
alter function public.is_admin() set search_path = pg_catalog, public, pg_temp;
insert into public.bazar_function_grants (signature, grantees, note) values
  ('public.bazar_is_public_business(uuid)', array['anon', 'authenticated'], 'policy helper'),
  ('public.bazar_can_manage_business(uuid)', array['anon', 'authenticated'], 'policy helper'),
  ('public.bazar_place_order(uuid,text,text,text,text,text,jsonb,uuid)', array['anon', 'authenticated'], 'public checkout'),
  ('public.bazar_increment_view(text)', array['anon', 'authenticated'], 'public view counter'),
  ('public.bazar_set_order_status(uuid,text)', array['authenticated'], 'owner/admin order status (M-06, H-03)'),
  ('public.bazar_sync_permanence(uuid)', array['authenticated'], 'owner/admin'),
  ('public.bazar_exchange_wallets(uuid,text,numeric,uuid)', array['authenticated'], 'owner')
on conflict (signature) do update set grantees = excluded.grantees, note = excluded.note;
-- Legacy wallet signatures are replaced by migration 002; registered only while they still exist.
do $$ declare f text; begin
  foreach f in array array['public.bazar_consume_baz(uuid,numeric,text,text)', 'public.bazar_request_recharge(uuid,numeric,text,text,text)',
                           'public.bazar_admin_apply_credit(uuid,numeric,text,text,uuid,text)', 'public.bazar_admin_set_wallets(uuid,numeric,numeric,text)'] loop
    if to_regprocedure(f) is not null and not exists (select 1 from pg_proc where oid = to_regprocedure(f) and prosrc like '%BAZAR_LEGACY_STUB%') then
      insert into public.bazar_function_grants (signature, grantees, note) values (f, array['authenticated'], 'legacy, replaced by 002')
      on conflict (signature) do nothing;
    end if;
  end loop;
end $$;
select public.bazar__apply_function_grants();

commit;
