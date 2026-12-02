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
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_phone text := regexp_replace(coalesce(p_customer_phone, ''), '[^0-9+]', '', 'g');
  v_address text := btrim(coalesce(p_delivery_address, ''));
  v_item jsonb;
  v_line record;
  v_lines jsonb := '[]'::jsonb;
  v_total numeric(12,2) := 0;
  v_line_total numeric(12,2);
begin
  if p_request_id is null then raise exception 'Referencia de pedido requerida.' using errcode = '22023'; end if;
  select * into v_order from public.bazar_orders where request_id = p_request_id;
  if found then
    if v_order.business_id <> p_business_id then raise exception 'Referencia de pedido ya utilizada.' using errcode = '22023'; end if;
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

  -- Claim the idempotency key first: a concurrent duplicate waits on the unique index and replays.
  begin
    insert into public.bazar_orders (business_id, customer_name, customer_phone, fulfillment, delivery_address, notes, items, total_cup, request_id, currency)
    values (p_business_id, left(v_name, 100), left(v_phone, 40), p_fulfillment,
            case when p_fulfillment = 'domicilio' then left(v_address, 300) else '' end,
            left(btrim(coalesce(p_notes, '')), 500), '[]'::jsonb, 0, p_request_id, 'CUP')
    returning * into v_order;
  exception when unique_violation then
    select * into v_order from public.bazar_orders where request_id = p_request_id;
    if v_order.business_id <> p_business_id then raise exception 'Referencia de pedido ya utilizada.' using errcode = '22023'; end if;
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
      'qty', v_line.qty, 'priceCup', v_product.price_cup, 'lineTotalCup', v_line_total)));
  end loop;

  update public.bazar_orders set items = v_lines, total_cup = v_total where id = v_order.id returning * into v_order;
  update public.bazar_businesses set orders_count = orders_count + 1 where id = p_business_id;
  return jsonb_build_object('order_id', v_order.id, 'total_cup', v_order.total_cup, 'currency', v_order.currency, 'items', v_order.items, 'replayed', false);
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
