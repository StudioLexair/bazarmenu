-- Bazar security recovery 007: view counter cap (L-06) and legacy data cleanup before validating checks (L-07).
-- Idempotent and review-only like 001-006. No balance, ledger or order is touched.
begin;

-- L-06: anonymous callers could inflate views_count without limit. The database has no client address, so the cap is
-- per store and minute (configurable); the SPA also counts one view per store and browser session.
create table if not exists public.bazar_view_limits (
  id boolean primary key default true check (id),
  per_minute integer not null default 30 check (per_minute between 1 and 10000)
);
insert into public.bazar_view_limits (id) values (true) on conflict (id) do nothing;
create table if not exists public.bazar_view_windows (
  business_id uuid not null references public.bazar_businesses(id) on delete cascade,
  window_start timestamptz not null,
  hits integer not null check (hits > 0),
  primary key (business_id, window_start)
);
alter table public.bazar_view_limits enable row level security;
alter table public.bazar_view_windows enable row level security;
revoke all on public.bazar_view_limits, public.bazar_view_windows from public, anon, authenticated;
grant all on public.bazar_view_limits, public.bazar_view_windows to service_role;

create or replace function public.bazar_increment_view(p_slug text) returns void language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $function$
declare
  v_biz uuid;
  v_cap integer;
  v_hits integer;
begin
  select b.id into v_biz from public.bazar_businesses b
   where b.slug = lower(btrim(coalesce(p_slug, ''))) and b.status in ('activo', 'por_vencer');
  if v_biz is null then return; end if;
  select coalesce((select per_minute from public.bazar_view_limits where id), 30) into v_cap;
  -- Atomic per (store, minute): concurrent calls serialize on the row; beyond the cap the update matches nothing.
  insert into public.bazar_view_windows as w (business_id, window_start, hits) values (v_biz, date_trunc('minute', now()), 1)
  on conflict (business_id, window_start) do update set hits = w.hits + 1 where w.hits < v_cap
  returning w.hits into v_hits;
  if v_hits is null then return; end if;
  update public.bazar_businesses set views_count = views_count + 1 where id = v_biz;
  delete from public.bazar_view_windows where business_id = v_biz and window_start < now() - interval '1 hour';
end
$function$;

-- L-07: legacy rows with negative stock (audit: -2, oversold before 001) are repaired with an audit trail -> 0, then the
-- NOT VALID checks of 001 are validated. Negative prices cannot exist: core-schema already enforces a validated
-- bazar_products_price_cup_check, so validating bazar_products_price_nonnegative needs no data change.
create table if not exists public.bazar_data_repairs (
  id bigserial primary key,
  table_name text not null,
  row_id uuid not null,
  column_name text not null,
  old_value text,
  new_value text,
  reason text not null,
  repaired_at timestamptz not null default now()
);
alter table public.bazar_data_repairs enable row level security;
revoke all on public.bazar_data_repairs from public, anon, authenticated;
grant all on public.bazar_data_repairs to service_role;
grant usage, select on sequence public.bazar_data_repairs_id_seq to service_role;

insert into public.bazar_data_repairs (table_name, row_id, column_name, old_value, new_value, reason)
select 'bazar_products', id, 'stock_qty', stock_qty::text, '0', 'L-07 legacy negative stock'
  from public.bazar_products where stock_qty < 0;
update public.bazar_products set stock_qty = 0 where stock_qty < 0;


alter table public.bazar_products validate constraint bazar_products_stock_nonnegative;
alter table public.bazar_products validate constraint bazar_products_price_nonnegative;

select public.bazar__apply_function_grants();
commit;
