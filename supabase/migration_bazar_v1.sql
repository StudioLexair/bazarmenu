-- ============================================================================
-- Studio Lexair · Bazar Studio Lexair (/bazar) + Créditos de Permanencia
-- Tablas: bazar_businesses, bazar_store_categories, bazar_products,
--         bazar_orders, bazar_credit_ledger
-- ============================================================================

create table if not exists public.bazar_businesses (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references auth.users(id) on delete cascade,
  slug              text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}$'),
  name              text not null check (char_length(name) between 2 and 80),
  description       text not null default '' check (char_length(description) <= 1200),
  categories        text[] not null default array['Tienda general']::text[],
  catalog_mode      text not null default 'bazar' check (catalog_mode in ('bazar', 'external')),
  external_url      text not null default '',
  logo_url          text not null default '',
  cover_url         text not null default '',
  country           text not null default 'Cuba',
  province          text not null default 'Villa Clara',
  municipality      text not null default '',
  address           text not null default '',
  lat               double precision not null default 22.4069,
  lng               double precision not null default -79.9647,
  orders_phone      text not null default '',
  whatsapp_phone    text not null default '',
  contact_email     text not null default '',
  delivery_enabled  boolean not null default true,
  pickup_enabled    boolean not null default true,
  currency          text not null default 'CUP',
  usd_rate          numeric(10,2) not null default 920,
  schedule_text     text not null default 'Lun–Sáb 9:00 a.m. – 6:00 p.m.',
  marquee_text      text not null default '',
  plan_tier         text not null default 'bazar' check (plan_tier in ('bazar', 'unica_bazar', 'pago_unico')),
  credits_cup       numeric(10,2) not null default 583.33 check (credits_cup >= 0),
  daily_rate_cup    numeric(10,2) not null default 83.33 check (daily_rate_cup > 0),
  trial_ends_at     timestamptz not null default (now() + interval '7 days'),
  active_until      timestamptz not null default (now() + interval '7 days'),
  last_deduction_at timestamptz not null default now(),
  status            text not null default 'activo' check (status in ('activo', 'por_vencer', 'pausado', 'suspendido')),
  verified          boolean not null default false,
  is_listed         boolean not null default true,
  views_count       integer not null default 0,
  orders_count      integer not null default 0,
  referral_code     text unique,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists bazar_businesses_owner_idx on public.bazar_businesses (owner_id, created_at desc);
create index if not exists bazar_businesses_active_idx on public.bazar_businesses (is_listed, status, active_until desc);

drop trigger if exists bazar_businesses_updated_at on public.bazar_businesses;
create trigger bazar_businesses_updated_at before update on public.bazar_businesses
  for each row execute function public.set_updated_at();

create table if not exists public.bazar_store_categories (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.bazar_businesses(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists bazar_store_categories_biz_idx on public.bazar_store_categories (business_id, sort_order, created_at);

create table if not exists public.bazar_products (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references public.bazar_businesses(id) on delete cascade,
  store_category_id uuid references public.bazar_store_categories(id) on delete set null,
  bazar_category    text not null default 'Tienda general',
  title             text not null check (char_length(title) between 1 and 120),
  description       text not null default '' check (char_length(description) <= 800),
  price_cup         numeric(12,2) not null default 0 check (price_cup >= 0),
  compare_price_cup numeric(12,2),
  currency          text not null default 'CUP',
  image_url         text not null default '',
  stock_qty         integer,
  variants          text[] not null default '{}'::text[],
  is_featured       boolean not null default false,
  active            boolean not null default true,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists bazar_products_biz_idx on public.bazar_products (business_id, active, sort_order, created_at desc);
create index if not exists bazar_products_featured_idx on public.bazar_products (is_featured, active) where is_featured = true and active = true;

drop trigger if exists bazar_products_updated_at on public.bazar_products;
create trigger bazar_products_updated_at before update on public.bazar_products
  for each row execute function public.set_updated_at();

create table if not exists public.bazar_orders (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.bazar_businesses(id) on delete cascade,
  customer_name    text not null check (char_length(customer_name) between 1 and 100),
  customer_phone   text not null default '' check (char_length(customer_phone) <= 40),
  fulfillment      text not null default 'domicilio' check (fulfillment in ('domicilio', 'recogida')),
  delivery_address text not null default '' check (char_length(delivery_address) <= 300),
  notes            text not null default '' check (char_length(notes) <= 500),
  items            jsonb not null default '[]'::jsonb,
  total_cup        numeric(12,2) not null default 0,
  status           text not null default 'pendiente' check (status in ('pendiente', 'confirmado', 'entregado', 'cancelado')),
  created_at       timestamptz not null default now()
);
create index if not exists bazar_orders_biz_idx on public.bazar_orders (business_id, created_at desc);

create table if not exists public.bazar_credit_ledger (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references public.bazar_businesses(id) on delete cascade,
  kind              text not null check (kind in ('bono_prueba', 'recarga', 'consumo_diario', 'ajuste_admin', 'referido', 'solicitud_recarga')),
  amount_cup        numeric(10,2) not null,
  days_delta        integer not null default 0,
  balance_after_cup numeric(10,2) not null default 0,
  cycle_id          text,
  reference         text not null default '',
  note              text not null default '',
  status            text not null default 'aplicado' check (status in ('aplicado', 'pendiente', 'rechazado')),
  created_at        timestamptz not null default now()
);
create index if not exists bazar_credit_ledger_biz_idx on public.bazar_credit_ledger (business_id, created_at desc);

-- ============================================================================
-- RLS y Permisos
-- ============================================================================
alter table public.bazar_businesses       enable row level security;
alter table public.bazar_store_categories enable row level security;
alter table public.bazar_products         enable row level security;
alter table public.bazar_orders           enable row level security;
alter table public.bazar_credit_ledger    enable row level security;

revoke all on public.bazar_businesses, public.bazar_store_categories, public.bazar_products, public.bazar_orders, public.bazar_credit_ledger from anon, authenticated;

-- bazar_businesses
grant select on public.bazar_businesses to anon, authenticated;
grant insert, update, delete on public.bazar_businesses to authenticated;

drop policy if exists "bazar_businesses: public active read" on public.bazar_businesses;
create policy "bazar_businesses: public active read" on public.bazar_businesses
  for select to anon, authenticated
  using ((is_listed = true and status in ('activo', 'por_vencer') and active_until > now()) or owner_id = auth.uid() or public.is_admin());

drop policy if exists "bazar_businesses: owner write" on public.bazar_businesses;
create policy "bazar_businesses: owner write" on public.bazar_businesses
  for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "bazar_businesses: owner insert" on public.bazar_businesses;
create policy "bazar_businesses: owner insert" on public.bazar_businesses
  for insert to authenticated
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "bazar_businesses: admin delete" on public.bazar_businesses;
create policy "bazar_businesses: admin delete" on public.bazar_businesses
  for delete to authenticated
  using (public.is_admin());

-- bazar_store_categories
grant select on public.bazar_store_categories to anon, authenticated;
grant insert, update, delete on public.bazar_store_categories to authenticated;

drop policy if exists "bazar_store_categories: read" on public.bazar_store_categories;
create policy "bazar_store_categories: read" on public.bazar_store_categories
  for select to anon, authenticated
  using (
    active = true
    or exists (select 1 from public.bazar_businesses b where b.id = business_id and (b.owner_id = auth.uid() or public.is_admin()))
  );

drop policy if exists "bazar_store_categories: owner all" on public.bazar_store_categories;
create policy "bazar_store_categories: owner all" on public.bazar_store_categories
  for all to authenticated
  using (exists (select 1 from public.bazar_businesses b where b.id = business_id and (b.owner_id = auth.uid() or public.is_admin())))
  with check (exists (select 1 from public.bazar_businesses b where b.id = business_id and (b.owner_id = auth.uid() or public.is_admin())));

-- bazar_products
grant select on public.bazar_products to anon, authenticated;
grant insert, update, delete on public.bazar_products to authenticated;

drop policy if exists "bazar_products: read" on public.bazar_products;
create policy "bazar_products: read" on public.bazar_products
  for select to anon, authenticated
  using (
    (active = true and exists (select 1 from public.bazar_businesses b where b.id = business_id and b.is_listed = true and b.status in ('activo', 'por_vencer') and b.active_until > now()))
    or exists (select 1 from public.bazar_businesses b where b.id = business_id and (b.owner_id = auth.uid() or public.is_admin()))
  );

drop policy if exists "bazar_products: owner all" on public.bazar_products;
create policy "bazar_products: owner all" on public.bazar_products
  for all to authenticated
  using (exists (select 1 from public.bazar_businesses b where b.id = business_id and (b.owner_id = auth.uid() or public.is_admin())))
  with check (exists (select 1 from public.bazar_businesses b where b.id = business_id and (b.owner_id = auth.uid() or public.is_admin())));

-- bazar_orders
grant select, update on public.bazar_orders to authenticated;

drop policy if exists "bazar_orders: owner read" on public.bazar_orders;
create policy "bazar_orders: owner read" on public.bazar_orders
  for select to authenticated
  using (exists (select 1 from public.bazar_businesses b where b.id = business_id and (b.owner_id = auth.uid() or public.is_admin())));

drop policy if exists "bazar_orders: owner update" on public.bazar_orders;
create policy "bazar_orders: owner update" on public.bazar_orders
  for update to authenticated
  using (exists (select 1 from public.bazar_businesses b where b.id = business_id and (b.owner_id = auth.uid() or public.is_admin())))
  with check (exists (select 1 from public.bazar_businesses b where b.id = business_id and (b.owner_id = auth.uid() or public.is_admin())));

-- bazar_credit_ledger
grant select on public.bazar_credit_ledger to authenticated;

drop policy if exists "bazar_credit_ledger: owner read" on public.bazar_credit_ledger;
create policy "bazar_credit_ledger: owner read" on public.bazar_credit_ledger
  for select to authenticated
  using (exists (select 1 from public.bazar_businesses b where b.id = business_id and (b.owner_id = auth.uid() or public.is_admin())));

-- ============================================================================
-- Funciones RPC del Sistema de Créditos de Permanencia, Pedidos y Visitas
-- ============================================================================

-- 1) Sincroniza consumo diario de créditos de permanencia para un negocio
create or replace function public.bazar_sync_permanence(p_business_id uuid)
returns public.bazar_businesses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_biz public.bazar_businesses;
  v_days integer;
  v_deduct numeric(10,2);
  v_new_credits numeric(10,2);
  v_rate numeric(10,2);
  v_until timestamptz;
  v_status text;
begin
  select * into v_biz from public.bazar_businesses where id = p_business_id for update;
  if not found then
    raise exception 'Negocio no encontrado.';
  end if;
  if v_biz.owner_id <> auth.uid() and not public.is_admin() then
    raise exception 'Sin permisos sobre este negocio.';
  end if;

  if v_biz.status = 'suspendido' then
    return v_biz;
  end if;

  v_rate := greatest(coalesce(v_biz.daily_rate_cup, 83.33), 1);
  v_days := greatest(0, floor(extract(epoch from (now() - v_biz.last_deduction_at)) / 86400)::integer);
  v_new_credits := v_biz.credits_cup;

  if v_days >= 1 and v_biz.credits_cup > 0 then
    v_deduct := least(v_biz.credits_cup, round((v_days * v_rate)::numeric, 2));
    v_new_credits := greatest(0, round((v_biz.credits_cup - v_deduct)::numeric, 2));

    update public.bazar_businesses
       set credits_cup = v_new_credits,
           last_deduction_at = case
             when v_new_credits <= 0 then now()
             else v_biz.last_deduction_at + make_interval(days => v_days)
           end
     where id = p_business_id;

    insert into public.bazar_credit_ledger (business_id, kind, amount_cup, days_delta, balance_after_cup, note, status)
    values (
      p_business_id,
      'consumo_diario',
      -v_deduct,
      -v_days,
      v_new_credits,
      'Consumo de permanencia (' || v_days || case when v_days = 1 then ' día)' else ' días)' end,
      'aplicado'
    );
  end if;

  if v_new_credits <= 0 then
    v_until := now();
    v_status := 'pausado';
  else
    v_until := now() + ((v_new_credits / v_rate) * interval '1 day');
    if (v_new_credits / v_rate) <= 3 then
      v_status := 'por_vencer';
    else
      v_status := 'activo';
    end if;
  end if;

  update public.bazar_businesses
     set active_until = v_until,
         status = v_status,
         updated_at = now()
   where id = p_business_id
  returning * into v_biz;

  return v_biz;
end;
$$;
revoke all on function public.bazar_sync_permanence(uuid) from public, anon;
grant execute on function public.bazar_sync_permanence(uuid) to authenticated;

-- 2) Solicitud de recarga por el dueño del negocio (genera referencia y registra asiento pendiente)
create or replace function public.bazar_request_recharge(
  p_business_id uuid,
  p_amount_cup numeric,
  p_cycle_id text default 'libre',
  p_note text default ''
)
returns public.bazar_credit_ledger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_biz public.bazar_businesses;
  v_days integer;
  v_ref text;
  v_row public.bazar_credit_ledger;
begin
  select * into v_biz from public.bazar_businesses where id = p_business_id;
  if not found then raise exception 'Negocio no encontrado.'; end if;
  if v_biz.owner_id <> auth.uid() and not public.is_admin() then
    raise exception 'Sin permisos.';
  end if;
  if p_amount_cup is null or p_amount_cup < 100 or p_amount_cup > 250000 then
    raise exception 'El monto de recarga debe ser entre 100 y 250.000 CUP.';
  end if;

  v_days := case coalesce(p_cycle_id, 'libre')
    when 'mensual' then 30
    when 'trimestral' then 90
    when 'semestral' then 180
    when 'anual' then 365
    else greatest(1, round(p_amount_cup / greatest(v_biz.daily_rate_cup, 1))::integer)
  end;
  v_ref := 'BZ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.bazar_credit_ledger (
    business_id, kind, amount_cup, days_delta, balance_after_cup, cycle_id, reference, note, status
  ) values (
    p_business_id,
    'solicitud_recarga',
    round(p_amount_cup::numeric, 2),
    v_days,
    v_biz.credits_cup,
    coalesce(p_cycle_id, 'libre'),
    v_ref,
    left(btrim(coalesce(p_note, '')), 240),
    'pendiente'
  ) returning * into v_row;

  return v_row;
end;
$$;
revoke all on function public.bazar_request_recharge(uuid, numeric, text, text) from public, anon;
grant execute on function public.bazar_request_recharge(uuid, numeric, text, text) to authenticated;

-- 3) Acreditación directa o aprobación de recarga por Studio Lexair (solo Admin)
create or replace function public.bazar_admin_apply_credit(
  p_business_id uuid,
  p_amount_cup numeric,
  p_cycle_id text default 'libre',
  p_note text default '',
  p_request_id uuid default null
)
returns public.bazar_businesses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_biz public.bazar_businesses;
  v_new_credits numeric(10,2);
  v_new_rate numeric(10,2);
  v_days integer;
  v_until timestamptz;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador de Studio Lexair puede acreditar saldo.';
  end if;

  v_biz := public.bazar_sync_permanence(p_business_id);

  v_new_rate := case coalesce(p_cycle_id, 'libre')
    when 'trimestral' then 75.00
    when 'semestral' then 69.44
    when 'anual' then 61.64
    when 'mensual' then 83.33
    else v_biz.daily_rate_cup
  end;

  v_new_credits := greatest(0, round((v_biz.credits_cup + p_amount_cup)::numeric, 2));
  v_days := round(p_amount_cup / greatest(v_new_rate, 1))::integer;

  if v_new_credits <= 0 then
    v_until := now();
  else
    v_until := now() + ((v_new_credits / v_new_rate) * interval '1 day');
  end if;

  update public.bazar_businesses
     set credits_cup = v_new_credits,
         daily_rate_cup = v_new_rate,
         active_until = v_until,
         last_deduction_at = now(),
         status = case when v_new_credits <= 0 then 'pausado' when (v_new_credits / v_new_rate) <= 3 then 'por_vencer' else 'activo' end,
         updated_at = now()
   where id = p_business_id
  returning * into v_biz;

  if p_request_id is not null then
    update public.bazar_credit_ledger
       set status = 'aplicado',
           balance_after_cup = v_new_credits
     where id = p_request_id and business_id = p_business_id;
  end if;

  insert into public.bazar_credit_ledger (
    business_id, kind, amount_cup, days_delta, balance_after_cup, cycle_id, note, status
  ) values (
    p_business_id,
    case when p_amount_cup >= 0 then 'recarga' else 'ajuste_admin' end,
    round(p_amount_cup::numeric, 2),
    v_days,
    v_new_credits,
    coalesce(p_cycle_id, 'libre'),
    coalesce(nullif(btrim(p_note), ''), 'Acreditación de permanencia Studio Lexair'),
    'aplicado'
  );

  return v_biz;
end;
$$;
revoke all on function public.bazar_admin_apply_credit(uuid, numeric, text, text, uuid) from public, anon;
grant execute on function public.bazar_admin_apply_credit(uuid, numeric, text, text, uuid) to authenticated;

-- 4) Registro público de visitas y pedidos en tiendas del Bazar
create or replace function public.bazar_increment_view(p_slug text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.bazar_businesses
     set views_count = views_count + 1
   where slug = lower(btrim(coalesce(p_slug, '')))
     and status in ('activo', 'por_vencer');
$$;
revoke all on function public.bazar_increment_view(text) from public;
grant execute on function public.bazar_increment_view(text) to anon, authenticated;

create or replace function public.bazar_place_order(
  p_business_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_fulfillment text,
  p_delivery_address text,
  p_notes text,
  p_items jsonb,
  p_total_cup numeric
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_active boolean;
begin
  select (is_listed = true and status in ('activo', 'por_vencer') and active_until > now())
    into v_active
    from public.bazar_businesses
   where id = p_business_id;

  if not coalesce(v_active, false) then
    raise exception 'La tienda no está activa en este momento.';
  end if;

  insert into public.bazar_orders (
    business_id, customer_name, customer_phone, fulfillment, delivery_address, notes, items, total_cup
  ) values (
    p_business_id,
    left(btrim(coalesce(p_customer_name, 'Cliente')), 100),
    left(btrim(coalesce(p_customer_phone, '')), 40),
    case when p_fulfillment = 'recogida' then 'recogida' else 'domicilio' end,
    left(btrim(coalesce(p_delivery_address, '')), 300),
    left(btrim(coalesce(p_notes, '')), 500),
    coalesce(p_items, '[]'::jsonb),
    greatest(0, round(coalesce(p_total_cup, 0)::numeric, 2))
  ) returning id into v_id;

  update public.bazar_businesses
     set orders_count = orders_count + 1
   where id = p_business_id;

  return v_id;
end;
$$;
revoke all on function public.bazar_place_order(uuid, text, text, text, text, text, jsonb, numeric) from public;
grant execute on function public.bazar_place_order(uuid, text, text, text, text, text, jsonb, numeric) to anon, authenticated;
