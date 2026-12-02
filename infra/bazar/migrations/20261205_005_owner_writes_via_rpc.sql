-- Bazar security recovery 005 (C6 / M-01): owners no longer write businesses, products or categories directly.
-- Paid changes (bazar_action_costs) only go through bazar_apply_paid_changes (server price, ledger, idempotent).
-- Operations that were historically free stay free (no tariff exists for them) and go through ownership-checked RPCs:
--   stock +1/-1, product delete, category delete; admin verify/suspend has its own admin-only RPC.
-- No price is created or changed here. Idempotent; review-only like 001-004 (see docs/BAZAR-SECURITY-RECOVERY.md).
begin;

-- ---------------------------------------------------------------------------
-- 1. Free (class A) owner operations.
-- ---------------------------------------------------------------------------
-- Stock +1/-1 from the panel: exactly one unit, never below zero, row-locked so it composes with concurrent orders.
-- For an unlimited product (stock NULL) the panel historically started tracking at 1 (+1) or 10 (-1): p_if_unlimited.
create or replace function public.bazar_adjust_stock(p_product_id uuid, p_delta integer, p_if_unlimited integer default null)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $function$
declare
  v_product public.bazar_products;
  v_new integer;
begin
  if p_delta is null or p_delta not in (-1, 1) then
    raise exception 'Solo se puede sumar o restar una unidad. Para otros cambios edita el producto.' using errcode = '22023';
  end if;
  select * into v_product from public.bazar_products where id = p_product_id for update;
  if not found or not public.bazar_can_manage_business(v_product.business_id) then
    raise exception 'Producto no encontrado.' using errcode = '42501';
  end if;
  if v_product.stock_qty is null then
    if p_if_unlimited is null or p_if_unlimited not in (1, 10) then
      raise exception 'El producto no controla existencias.' using errcode = '22023';
    end if;
    v_new := p_if_unlimited;
  else
    v_new := greatest(0, v_product.stock_qty + p_delta);
  end if;
  update public.bazar_products set stock_qty = v_new where id = v_product.id;
  return jsonb_build_object('product_id', v_product.id, 'stock_qty', v_new);
end;
$function$;

create or replace function public.bazar_delete_product(p_product_id uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $function$
declare v_business uuid;
begin
  select business_id into v_business from public.bazar_products where id = p_product_id for update;
  if not found or not public.bazar_can_manage_business(v_business) then
    raise exception 'Producto no encontrado.' using errcode = '42501';
  end if;
  delete from public.bazar_products where id = p_product_id;
end;
$function$;

create or replace function public.bazar_delete_category(p_category_id uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $function$
declare v_business uuid;
begin
  select business_id into v_business from public.bazar_store_categories where id = p_category_id for update;
  if not found or not public.bazar_can_manage_business(v_business) then
    raise exception 'Categoría no encontrada.' using errcode = '42501';
  end if;
  -- Products keep existing: the foreign key sets store_category_id to NULL.
  delete from public.bazar_store_categories where id = p_category_id;
end;
$function$;

-- Admin-only flags (verified, suspended/active). Not reachable by owners.
create or replace function public.bazar_admin_set_business_flags(p_business_id uuid, p_verified boolean default null, p_status text default null)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $function$
declare v_biz public.bazar_businesses;
begin
  if not public.is_admin() then raise exception 'Solo administración puede cambiar este estado.' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('activo', 'suspendido') then
    raise exception 'Estado no permitido.' using errcode = '22023';
  end if;
  update public.bazar_businesses
     set verified = coalesce(p_verified, verified), status = coalesce(p_status, status)
   where id = p_business_id
  returning * into v_biz;
  if not found then raise exception 'Negocio no encontrado.' using errcode = '22023'; end if;
  return jsonb_build_object('id', v_biz.id, 'verified', v_biz.verified, 'status', v_biz.status);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 2. Remove direct owner writes (M-01). Reads are unchanged (owner/admin read policies of 001).
-- ---------------------------------------------------------------------------
drop policy if exists "bazar_businesses: owner write" on public.bazar_businesses;
drop policy if exists "bazar_products: owner all" on public.bazar_products;
drop policy if exists "bazar_store_categories: owner all" on public.bazar_store_categories;
revoke insert, update, delete on public.bazar_businesses from anon, authenticated;
revoke insert, update, delete on public.bazar_products from anon, authenticated;
revoke insert, update, delete on public.bazar_store_categories from anon, authenticated;
-- bazar_agent_settings (private agent configuration, no tariff, no financial effect) keeps its owner policy.

insert into public.bazar_function_grants (signature, grantees, note) values
  ('public.bazar_adjust_stock(uuid,integer,integer)', array['authenticated'], 'owner stock +1/-1 (free, class A)'),
  ('public.bazar_delete_product(uuid)', array['authenticated'], 'owner product delete (free, class A)'),
  ('public.bazar_delete_category(uuid)', array['authenticated'], 'owner category delete (free, class A)'),
  ('public.bazar_admin_set_business_flags(uuid,boolean,text)', array['authenticated'], 'admin (role checked inside)')
on conflict (signature) do update set grantees = excluded.grantees, note = excluded.note;
select public.bazar__apply_function_grants();

commit;
