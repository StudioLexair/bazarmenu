-- Recovery regression suite. Each block raises on failure; writes are rolled back.
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p_uid text, p_email text default null) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_uid, true),
         set_config('request.jwt.claims', jsonb_build_object('sub', p_uid, 'email', p_email, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.as_user(text,text) to anon, authenticated;
create function pg_temp.expect_order_error(p_items jsonb, p_expected text, p_fulfillment text default 'recogida', p_address text default '') returns void language plpgsql as $$
begin
  perform public.bazar_place_order('10000000-0000-4000-8000-000000000001','Buyer','+53 5555 5555',p_fulfillment,p_address,'',p_items,gen_random_uuid());
  raise exception 'FAIL ORD-02: accepted %', p_items;
exception when invalid_parameter_value then
  if sqlerrm not like '%' || p_expected || '%' then raise exception 'FAIL ORD-02: wrong error "%" for %', sqlerrm, p_items; end if;
end $$;
grant execute on function pg_temp.expect_order_error(jsonb,text,text,text) to anon, authenticated;

-- PRIV-01 anon cannot read the private table at all.
begin; set local role anon;
do $$ begin
  perform 1 from public.bazar_businesses limit 1;
  raise exception 'FAIL PRIV-01: anon read bazar_businesses';
exception when insufficient_privilege then raise notice 'PASS PRIV-01 anon denied on bazar_businesses';
end $$;
rollback;

-- PRIV-02 public view: allowlisted columns, active+listed rows only.
begin; set local role anon;
do $$ declare n int; begin
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='bazar_public_businesses'
     and column_name in ('owner_id','billing_json','contact_email','notifications_json','baz_credits','bazr_credits','credits_cup','agent_config_json','referral_code','active_until','status'))
  then raise exception 'FAIL PRIV-02: private column exposed by public view'; end if;
  select count(*) into n from public.bazar_public_businesses where slug in ('test-store-one','test-store-two');
  if n <> 2 then raise exception 'FAIL PRIV-02: expected 2 public stores, got %', n; end if;
  if exists (select 1 from public.bazar_public_businesses where slug='hidden-store') then raise exception 'FAIL PRIV-02: unlisted store public'; end if;
  if exists (select 1 from public.bazar_products where id in ('30000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000004'))
  then raise exception 'FAIL PRIV-02: hidden/inactive product public'; end if;
  if not exists (select 1 from public.bazar_products where id='30000000-0000-4000-8000-000000000001') then raise exception 'FAIL PRIV-02: public product missing'; end if;
  raise notice 'PASS PRIV-02 public view allowlist and visibility';
end $$;
rollback;

-- PRIV-03 owner reads only own private rows; admin reads all.
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
do $$ begin
  if exists (select 1 from public.bazar_businesses where id='10000000-0000-4000-8000-000000000001') then raise exception 'FAIL PRIV-03: cross-owner private read'; end if;
  if (select count(*) from public.bazar_businesses) <> 2 then raise exception 'FAIL PRIV-03: owner should see own 2 rows'; end if;
  if exists (select 1 from public.bazar_products where id='30000000-0000-4000-8000-000000000004') then raise exception 'FAIL PRIV-03: other owner inactive product'; end if;
  if not exists (select 1 from public.bazar_products where id='30000000-0000-4000-8000-000000000003') then raise exception 'FAIL PRIV-03: own hidden product missing'; end if;
  raise notice 'PASS PRIV-03 owner isolation';
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
do $$ begin
  if (select count(*) from public.bazar_businesses) <> 3 then raise exception 'FAIL PRIV-03: admin should see all'; end if;
  raise notice 'PASS PRIV-03 admin read';
end $$;
rollback;

-- RPC-01 sync_permanence: cross-owner denied, owner allowed and charged exactly once per elapsed day.
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
do $$ begin
  perform public.bazar_sync_permanence('10000000-0000-4000-8000-000000000001');
  raise exception 'FAIL RPC-01: cross-owner sync allowed';
exception when insufficient_privilege then raise notice 'PASS RPC-01 cross-owner sync denied';
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ declare b public.bazar_businesses; begin
  b := public.bazar_sync_permanence('10000000-0000-4000-8000-000000000001');
  if b.bazr_credits <> 500 then raise exception 'FAIL RPC-01: expected 500 BAZR, got %', b.bazr_credits; end if;
  b := public.bazar_sync_permanence('10000000-0000-4000-8000-000000000001');
  if b.bazr_credits <> 500 then raise exception 'FAIL RPC-01: second sync charged again'; end if;
  if (select count(*) from public.bazar_credit_ledger where business_id=b.id and kind='consumo_diario') <> 1 then raise exception 'FAIL RPC-01: ledger rows'; end if;
  raise notice 'PASS RPC-01 owner sync charged once with ledger';
end $$;
rollback;

-- RPC-02 e-mail claim no longer authorizes; NULL uid fails closed; admin authorized by role.
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000002', 'studio.lexair@gmail.com');
do $$ begin
  perform public.bazar_charge_action('10000000-0000-4000-8000-000000000001', 'save_info', gen_random_uuid(), 'test');
  raise exception 'FAIL RPC-02: e-mail bypass consume';
exception when insufficient_privilege then raise notice 'PASS RPC-02 e-mail bypass removed (consume)';
end $$;
do $$ begin
  perform public.bazar_request_recharge('10000000-0000-4000-8000-000000000001', 100, 'bazr', gen_random_uuid());
  raise exception 'FAIL RPC-02: e-mail bypass recharge';
exception when insufficient_privilege then raise notice 'PASS RPC-02 e-mail bypass removed (recharge)';
end $$;
select set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '{"email":"studio.lexair@gmail.com"}', true);
do $$ begin
  perform public.bazar_charge_action('10000000-0000-4000-8000-000000000001', 'save_info', gen_random_uuid(), 'test');
  raise exception 'FAIL RPC-02: null uid consume';
exception when insufficient_privilege then raise notice 'PASS RPC-02 null uid fails closed';
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
do $$ declare r jsonb; begin
  r := public.bazar_charge_action('10000000-0000-4000-8000-000000000001', 'save_info', gen_random_uuid(), 'admin-test');
  if (r->>'baz_balance')::numeric <> 6990 then raise exception 'FAIL RPC-02: admin consume result %', r; end if;
  begin perform public.bazar_request_recharge('10000000-0000-4000-8000-000000000001', 'NaN'::numeric, 'bazr', gen_random_uuid()); raise exception 'FAIL RPC-02: NaN accepted';
  exception when invalid_parameter_value then null; end;
  raise notice 'PASS RPC-02 admin role authorized, invalid amount rejected';
end $$;
rollback;

-- RPC-03 grants: no TRUNCATE/REFERENCES/TRIGGER for API roles, no anon wallet RPCs, fixed search_path.
do $$ declare r record; begin
  for r in select c.relname, g.rolname, p.priv from pg_class c join pg_namespace n on n.oid=c.relnamespace
             cross join (values ('anon'),('authenticated')) g(rolname) cross join (values ('TRUNCATE'),('REFERENCES'),('TRIGGER')) p(priv)
            where n.nspname='public' and c.relkind in ('r','v') and (left(c.relname,5)='bazar' or c.relname='profiles')
              and has_table_privilege(g.rolname, c.oid, p.priv) loop
    raise exception 'FAIL RPC-03: % has % on %', r.rolname, r.priv, r.relname;
  end loop;
  if has_function_privilege('anon','public.bazar_sync_permanence(uuid)','EXECUTE')
     or has_function_privilege('anon','public.bazar_charge_action(uuid,text,uuid,text)','EXECUTE')
     or has_function_privilege('anon','public.bazar_apply_paid_changes(uuid,text,uuid,jsonb,text)','EXECUTE')
     or has_function_privilege('anon','public.bazar_admin_set_wallets(uuid,numeric,numeric,numeric,numeric,uuid,text)','EXECUTE')
     or has_function_privilege('anon','public.bazar_admin_apply_credit(uuid,numeric,text,uuid,uuid,text,text)','EXECUTE')
     or has_function_privilege('anon','public.bazar_request_recharge(uuid,numeric,text,uuid,text,text)','EXECUTE')
     or has_function_privilege('authenticated','public.bazar__existing_operation(uuid,uuid,text,text)','EXECUTE')
     or to_regprocedure('public.bazar_consume_baz(uuid,numeric,text,text)') is not null
  then raise exception 'FAIL RPC-03: anon can execute wallet RPC'; end if;
  -- Scope (M-05): Bazar functions and the Bazar role helper; other applications' functions are deliberately untouched (MIG-01).
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef
             and (left(p.proname,5)='bazar' or p.proname='is_admin')
             and not coalesce(p.proconfig,'{}') @> array['search_path=pg_catalog, public, pg_temp'])
  then raise exception 'FAIL RPC-03: SECURITY DEFINER without fixed search_path'; end if;
  raise notice 'PASS RPC-03 grants and search_path';
end $$;

-- RPC-04 owner product edit still works with trigger functions revoked from API roles; cross-owner edit blocked.
-- Spec change (C6/M-01): owners no longer UPDATE bazar_products directly; the edit goes through the paid RPC.
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ declare r jsonb; begin
  begin
    update public.bazar_products set title='free edit' where id='30000000-0000-4000-8000-000000000001';
    raise exception 'FAIL RPC-04: direct owner update allowed (unpaid edit)';
  exception when insufficient_privilege then null;
  end;
  r := public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_product', gen_random_uuid(),
         '{"products":[{"id":"30000000-0000-4000-8000-000000000001","set":{"title":"Last item (edited)","image_url":"data:image/png;base64,AA=="}}]}', 'rpc-04');
  if (select title from public.bazar_products where id='30000000-0000-4000-8000-000000000001') <> 'Last item (edited)' then raise exception 'FAIL RPC-04: owner edit failed'; end if;
  if (select updated_at from public.bazar_products where id='30000000-0000-4000-8000-000000000001') < now() then raise exception 'FAIL RPC-04: updated_at trigger'; end if;
  begin
    perform public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_product', gen_random_uuid(),
         '{"products":[{"id":"30000000-0000-4000-8000-000000000002","set":{"title":"hijack"}}]}', 'rpc-04');
    raise exception 'FAIL RPC-04: cross-owner product edited through own business';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000002', 'save_product', gen_random_uuid(),
         '{"products":[{"id":"30000000-0000-4000-8000-000000000002","set":{"title":"hijack"}}]}', 'rpc-04');
    raise exception 'FAIL RPC-04: cross-owner business edited';
  exception when insufficient_privilege then null;
  end;
  if (select title from public.bazar_products where id='30000000-0000-4000-8000-000000000002') <> 'Other store' then raise exception 'FAIL RPC-04: cross-owner change persisted'; end if;
  raise notice 'PASS RPC-04 owner product edit via paid RPC with triggers; direct and cross-owner edits denied';
end $$;
rollback;

-- ORD-01 server price, variant, stock, ownership, active, idempotent replay, atomic rollback.
begin; set local role anon;
do $$ declare r jsonb; r2 jsonb; begin
  r := public.bazar_place_order('10000000-0000-4000-8000-000000000001','Buyer','+53 5555 5555','recogida','','',
    '[{"productId":"30000000-0000-4000-8000-000000000001","qty":1,"variant":"M","priceCup":0,"title":"FREE"},{"productId":"30000000-0000-4000-8000-000000000005","qty":2}]',
    '40000000-0000-4000-8000-000000000001');
  if (r->>'total_cup')::numeric <> 200 then raise exception 'FAIL ORD-01: total %', r->>'total_cup'; end if;
  if r->'items'->0->>'title' <> 'Last item' or (r->'items'->0->>'priceCup')::numeric <> 100 then raise exception 'FAIL ORD-01: client title/price trusted'; end if;
  -- Retry of the same request (same content; client-only fields such as priceCup/title and item order do not count).
  r2 := public.bazar_place_order('10000000-0000-4000-8000-000000000001','Buyer','+53 5555 5555','recogida','','',
    '[{"productId":"30000000-0000-4000-8000-000000000005","qty":2},{"productId":"30000000-0000-4000-8000-000000000001","qty":1,"variant":"M"}]','40000000-0000-4000-8000-000000000001');
  if r2->>'order_id' <> r->>'order_id' or not (r2->>'replayed')::boolean then raise exception 'FAIL ORD-01: replay created new order'; end if;
  -- L-02 (spec change): the same request_id with DIFFERENT content is a controlled error, never a silent replay.
  begin
    perform public.bazar_place_order('10000000-0000-4000-8000-000000000001','Buyer','+53 5555 5555','recogida','','',
      '[{"productId":"30000000-0000-4000-8000-000000000001","qty":1,"variant":"M"}]','40000000-0000-4000-8000-000000000001');
    raise exception 'FAIL ORD-04: different content replayed the original order';
  exception when invalid_parameter_value then
    if sqlerrm not like '%otro contenido%' then raise exception 'FAIL ORD-04: wrong error %', sqlerrm; end if;
  end;
  begin
    perform public.bazar_place_order('10000000-0000-4000-8000-000000000001','Otro','+53 5555 5555','recogida','','',
      '[{"productId":"30000000-0000-4000-8000-000000000005","qty":2},{"productId":"30000000-0000-4000-8000-000000000001","qty":1,"variant":"M"}]','40000000-0000-4000-8000-000000000001');
    raise exception 'FAIL ORD-04: different customer replayed the original order';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.bazar_place_order('10000000-0000-4000-8000-000000000002','Buyer','+53 5555 5555','recogida','','',
      '[{"productId":"30000000-0000-4000-8000-000000000005","qty":2},{"productId":"30000000-0000-4000-8000-000000000001","qty":1,"variant":"M"}]','40000000-0000-4000-8000-000000000001');
    raise exception 'FAIL ORD-04: another business reused the request id';
  exception when invalid_parameter_value then
    if sqlerrm not like '%ya utilizada%' then raise exception 'FAIL ORD-04: wrong error %', sqlerrm; end if;
  end;
  raise notice 'PASS ORD-04 request fingerprint: same content replays, different content / other business rejected (L-02)';
  raise notice 'PASS ORD-01 server pricing and idempotent replay';
end $$;
reset role;
do $$ begin
  if (select stock_qty from public.bazar_products where id='30000000-0000-4000-8000-000000000001') <> 0 then raise exception 'FAIL ORD-01: stock not decremented once'; end if;
  if (select count(*) from public.bazar_orders where request_id='40000000-0000-4000-8000-000000000001') <> 1 then raise exception 'FAIL ORD-01: duplicate order'; end if;
  if (select orders_count from public.bazar_businesses where id='10000000-0000-4000-8000-000000000001') <> 1 then raise exception 'FAIL ORD-01: orders_count'; end if;
  raise notice 'PASS ORD-01 stock decremented exactly once';
end $$;
rollback;

begin; set local role anon;
do $$ begin
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000001","qty":1}]','variante');
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000001","qty":1,"variant":"XXL"}]','variante');
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000005","qty":1,"variant":"M"}]','no tiene variantes');
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000001","qty":2,"variant":"M"}]','Stock insuficiente');
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000001","qty":999,"variant":"M"}]','cantidad');
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000001","qty":0.5,"variant":"M"}]','cantidad');
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000002","qty":1}]','no está disponible');
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000004","qty":1}]','no está disponible');
  perform pg_temp.expect_order_error('[]','vacío');
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000005","qty":1}]','dirección','domicilio','');
  -- Atomic rollback: first line valid (unlimited), second fails stock → nothing persists.
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000005","qty":1},{"productId":"30000000-0000-4000-8000-000000000001","qty":5,"variant":"L"}]','Stock insuficiente');
  raise notice 'PASS ORD-02 variant/stock/quantity/ownership/active/address validation';
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.bazar_orders) then raise exception 'FAIL ORD-02: rejected order persisted'; end if;
  if (select stock_qty from public.bazar_products where id='30000000-0000-4000-8000-000000000001') <> 1 then raise exception 'FAIL ORD-02: stock changed on failure'; end if;
  raise notice 'PASS ORD-02 failed orders rolled back atomically';
end $$;
rollback;
-- Unlisted store cannot receive orders.
begin; set local role anon;
do $$ begin
  perform public.bazar_place_order('10000000-0000-4000-8000-000000000003','Buyer','+53 5555 5555','recogida','','',
    '[{"productId":"30000000-0000-4000-8000-000000000003","qty":1}]',gen_random_uuid());
  raise exception 'FAIL ORD-03: hidden store accepted order';
exception when invalid_parameter_value then raise notice 'PASS ORD-03 inactive store rejected';
end $$;
rollback;

-- ===========================================================================
-- H-03 / M-06: order frequency limits, unit cap, stock, status transitions with single restock.
-- ===========================================================================
create function pg_temp.order_as_anon(p_biz text, p_phone text, p_items jsonb, p_name text default 'Buyer') returns jsonb language plpgsql as $$
begin
  return public.bazar_place_order(p_biz::uuid, p_name, p_phone, 'recogida', '', '', p_items, gen_random_uuid());
end $$;
grant execute on function pg_temp.order_as_anon(text,text,jsonb,text) to anon, authenticated;

-- ORD-05 per-phone limit: formatting tricks on the same number do not reset the counter; error is generic.
begin;
update public.bazar_order_limits set max_orders_per_phone = 2, max_orders_per_business = 50 where scope = 'global';
set local role anon;
do $$ declare p jsonb := '[{"productId":"30000000-0000-4000-8000-000000000005","qty":1}]'; begin
  perform pg_temp.order_as_anon('10000000-0000-4000-8000-000000000001', '+53 5555 1234', p);
  perform pg_temp.order_as_anon('10000000-0000-4000-8000-000000000001', '0053-5555-1234', p, 'Otro nombre');
  begin
    perform pg_temp.order_as_anon('10000000-0000-4000-8000-000000000001', '(55) 55 12 34', p, 'Tercero');
    raise exception 'FAIL ORD-05: third order from the same phone accepted';
  exception when invalid_parameter_value then
    if sqlerrm not like 'Ya enviaste varios pedidos%' or sqlerrm ~ '[0-9]' then raise exception 'FAIL ORD-05: error not generic: %', sqlerrm; end if;
  end;
  begin
    perform pg_temp.order_as_anon('10000000-0000-4000-8000-000000000001', '+1 (305) 5555-1234', p, 'Cuarto');
    raise exception 'FAIL ORD-05: other country prefix bypassed the phone limit';
  exception when invalid_parameter_value then null;
  end;
  -- A different phone, or the same phone in another store, is not affected.
  perform pg_temp.order_as_anon('10000000-0000-4000-8000-000000000001', '+53 5555 9876', p);
  perform pg_temp.order_as_anon('10000000-0000-4000-8000-000000000002', '+53 5555 1234', '[{"productId":"30000000-0000-4000-8000-000000000002","qty":1}]');
  raise notice 'PASS ORD-05 per-phone order limit (normalized phone hash, generic error, scoped per store)';
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.bazar_orders where customer_phone_hash is null or customer_phone_hash ~ '5555') then
    raise exception 'FAIL ORD-05: phone hash missing or not hashed'; end if;
end $$;
rollback;

-- ORD-06 per-business limit across many different phones (no reliance on IP or phone alone).
begin;
update public.bazar_order_limits set max_orders_per_phone = 5, max_orders_per_business = 3 where scope = 'global';
set local role anon;
do $$ declare p jsonb := '[{"productId":"30000000-0000-4000-8000-000000000005","qty":1}]'; i int; begin
  for i in 1..3 loop perform pg_temp.order_as_anon('10000000-0000-4000-8000-000000000001', '+53 5000 000' || i, p); end loop;
  begin
    perform pg_temp.order_as_anon('10000000-0000-4000-8000-000000000001', '+53 5000 0009', p);
    raise exception 'FAIL ORD-06: business limit exceeded';
  exception when invalid_parameter_value then
    if sqlerrm not like 'Esta tienda ha recibido muchos pedidos%' then raise exception 'FAIL ORD-06: wrong error %', sqlerrm; end if;
  end;
  raise notice 'PASS ORD-06 per-business order limit in the window';
end $$;
reset role;
-- A per-business override replaces the global value; orders outside the window no longer count.
insert into public.bazar_order_limits values ('10000000-0000-4000-8000-000000000001', 60, 4, 5, 20, now());
set local role anon;
do $$ begin
  if pg_temp.order_as_anon('10000000-0000-4000-8000-000000000001', '+53 5000 0010', '[{"productId":"30000000-0000-4000-8000-000000000005","qty":1}]') is null then
    raise exception 'FAIL ORD-06: per-business override not applied'; end if;
end $$;
reset role;
update public.bazar_orders set created_at = now() - interval '2 hours';
set local role anon;
do $$ begin
  if pg_temp.order_as_anon('10000000-0000-4000-8000-000000000001', '+53 5000 0011', '[{"productId":"30000000-0000-4000-8000-000000000005","qty":1}]') is null then
    raise exception 'FAIL ORD-06: orders outside the window still counted'; end if;
  raise notice 'PASS ORD-06 per-business override and sliding window';
end $$;
rollback;

-- ORD-07 configurable unit cap per product and order (also when split across lines); stock exhausted; never negative.
begin;
update public.bazar_order_limits set max_units_per_product = 3 where scope = 'global';
update public.bazar_products set stock_qty = 4 where id = '30000000-0000-4000-8000-000000000001';
set local role anon;
do $$ begin
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000005","qty":4}]', 'Cantidad máxima por producto en un pedido: 3');
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000005","qty":2},{"productId":"30000000-0000-4000-8000-000000000005","qty":2}]', 'Cantidad máxima por producto en un pedido');
  perform pg_temp.order_as_anon('10000000-0000-4000-8000-000000000001', '+53 5100 0001', '[{"productId":"30000000-0000-4000-8000-000000000001","qty":3,"variant":"M"}]');
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000001","qty":2,"variant":"L"}]', 'Stock insuficiente');
  perform pg_temp.order_as_anon('10000000-0000-4000-8000-000000000001', '+53 5100 0002', '[{"productId":"30000000-0000-4000-8000-000000000001","qty":1,"variant":"L"}]');
  perform pg_temp.expect_order_error('[{"productId":"30000000-0000-4000-8000-000000000001","qty":1,"variant":"L"}]', 'Stock insuficiente');
  raise notice 'PASS ORD-07 unit cap per product/order and stock exhaustion';
end $$;
reset role;
do $$ begin
  if (select stock_qty from public.bazar_products where id='30000000-0000-4000-8000-000000000001') <> 0 then raise exception 'FAIL ORD-07: stock not 0'; end if;
  if exists (select 1 from public.bazar_products where stock_qty < 0) then raise exception 'FAIL ORD-07: negative stock'; end if;
end $$;
rollback;

-- ORD-08 status RPC: anon denied, other owner denied, owner cancel restocks once, repeat/reopen rejected, history kept.
begin;
set local role anon;
create temp table ord08 as select (pg_temp.order_as_anon('10000000-0000-4000-8000-000000000001', '+53 5200 0001',
  '[{"productId":"30000000-0000-4000-8000-000000000001","qty":1,"variant":"M"},{"productId":"30000000-0000-4000-8000-000000000005","qty":2}]')->>'order_id')::uuid as id;
do $$ begin
  perform public.bazar_set_order_status((select id from ord08), 'cancelado');
  raise exception 'FAIL ORD-08: anon changed order status';
exception when insufficient_privilege then null;
end $$;
reset role; grant select on ord08 to authenticated;
set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
do $$ begin
  perform public.bazar_set_order_status((select id from ord08), 'cancelado');
  raise exception 'FAIL ORD-08: other owner cancelled the order';
exception when insufficient_privilege then null;
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ declare r jsonb; begin
  if (select stock_qty from public.bazar_products where id='30000000-0000-4000-8000-000000000001') <> 0 then raise exception 'FAIL ORD-08: setup stock'; end if;
  r := public.bazar_set_order_status((select id from ord08), 'confirmado');
  r := public.bazar_set_order_status((select id from ord08), 'cancelado');
  if not (r->>'changed')::boolean or jsonb_array_length(r->'restocked') <> 1 then raise exception 'FAIL ORD-08: cancel result %', r; end if;
  if (select stock_qty from public.bazar_products where id='30000000-0000-4000-8000-000000000001') <> 1 then raise exception 'FAIL ORD-08: not restocked'; end if;
  r := public.bazar_set_order_status((select id from ord08), 'cancelado');
  if (r->>'changed')::boolean then raise exception 'FAIL ORD-08: repeated cancel changed state'; end if;
  if (select stock_qty from public.bazar_products where id='30000000-0000-4000-8000-000000000001') <> 1 then raise exception 'FAIL ORD-08: restocked twice'; end if;
  begin perform public.bazar_set_order_status((select id from ord08), 'pendiente'); raise exception 'FAIL ORD-08: cancelled order reopened';
  exception when invalid_parameter_value then null; end;
  begin perform public.bazar_set_order_status((select id from ord08), 'pagado'); raise exception 'FAIL ORD-08: unknown status';
  exception when invalid_parameter_value then null; end;
  if (select count(*) from public.bazar_order_events where order_id = (select id from ord08)) <> 2 then raise exception 'FAIL ORD-08: history'; end if;
  if (select string_agg(from_status || '>' || to_status, ',' order by id) from public.bazar_order_events where order_id = (select id from ord08))
     <> 'pendiente>confirmado,confirmado>cancelado' then raise exception 'FAIL ORD-08: history content'; end if;
  raise notice 'PASS ORD-08 status RPC: ownership, single restock (unlimited stock untouched), final cancel, audit history';
end $$;
reset role;
do $$ begin
  if (select stock_qty from public.bazar_products where id='30000000-0000-4000-8000-000000000005') is not null then raise exception 'FAIL ORD-08: unlimited stock changed'; end if;
  if (select actor_id from public.bazar_order_events where order_id = (select id from ord08) order by id desc limit 1) <> '00000000-0000-4000-8000-000000000001' then
    raise exception 'FAIL ORD-08: actor not recorded'; end if;
end $$;
rollback;

-- ORD-09 delivered orders cannot be cancelled; legacy orders (no stock reservation) are never restocked; admin allowed.
begin;
insert into public.bazar_orders (id, business_id, customer_name, customer_phone, fulfillment, items, total_cup, status)
values ('40000000-0000-4000-8000-0000000000aa', '10000000-0000-4000-8000-000000000001', 'Legacy', '+5355550000', 'recogida',
        '[{"productId":"30000000-0000-4000-8000-000000000001","qty":1,"reservedQty":1}]', 100, 'pendiente');
set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
do $$ declare r jsonb; begin
  r := public.bazar_set_order_status('40000000-0000-4000-8000-0000000000aa', 'cancelado');
  if jsonb_array_length(r->'restocked') <> 0 then raise exception 'FAIL ORD-09: legacy order restocked'; end if;
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ declare v uuid; begin
  v := (public.bazar_place_order('10000000-0000-4000-8000-000000000001','Buyer','+53 5300 0001','recogida','','',
        '[{"productId":"30000000-0000-4000-8000-000000000001","qty":1,"variant":"M"}]',gen_random_uuid())->>'order_id')::uuid;
  perform public.bazar_set_order_status(v, 'entregado');
  begin perform public.bazar_set_order_status(v, 'cancelado'); raise exception 'FAIL ORD-09: delivered order cancelled';
  exception when invalid_parameter_value then null; end;
  raise notice 'PASS ORD-09 delivered not cancellable, legacy orders not restocked, admin authorized';
end $$;
reset role;
do $$ begin
  if (select stock_qty from public.bazar_products where id='30000000-0000-4000-8000-000000000001') <> 0 then raise exception 'FAIL ORD-09: stock %', (select stock_qty from public.bazar_products where id='30000000-0000-4000-8000-000000000001'); end if;
end $$;
rollback;

-- ORD-10 (M-06) owners read their orders but cannot write them directly (amounts, items, phone, ids, status, delete).
begin;
set local role anon;
create temp table ord10 as select (pg_temp.order_as_anon('10000000-0000-4000-8000-000000000001', '+53 5400 0001',
  '[{"productId":"30000000-0000-4000-8000-000000000005","qty":1}]')->>'order_id')::uuid as id;
reset role; grant select on ord10 to authenticated;
set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ declare stmt text; begin
  if (select count(*) from public.bazar_orders where id = (select id from ord10)) <> 1 then raise exception 'FAIL ORD-10: owner cannot read own order'; end if;
  foreach stmt in array array[
    'update public.bazar_orders set total_cup = 1',
    'update public.bazar_orders set items = ''[]''::jsonb',
    'update public.bazar_orders set customer_phone = ''+0''',
    'update public.bazar_orders set request_id = gen_random_uuid()',
    'update public.bazar_orders set business_id = ''10000000-0000-4000-8000-000000000002''',
    'update public.bazar_orders set status = ''cancelado''',
    'delete from public.bazar_orders',
    'insert into public.bazar_orders (business_id, customer_name, customer_phone, fulfillment, items, total_cup) values (''10000000-0000-4000-8000-000000000001'',''x'',''1'',''recogida'',''[]'',0)',
    'insert into public.bazar_order_events (order_id, business_id, from_status, to_status) select id, ''10000000-0000-4000-8000-000000000001'', ''x'', ''y'' from ord10'] loop
    begin execute stmt; raise exception 'FAIL ORD-10: allowed: %', stmt;
    exception when insufficient_privilege then null; end;
  end loop;
  raise notice 'PASS ORD-10 owner order writes denied (total, items, phone, ids, status, delete, insert, history)';
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
do $$ begin
  if exists (select 1 from public.bazar_orders) or exists (select 1 from public.bazar_order_events) then raise exception 'FAIL ORD-10: other owner reads orders'; end if;
  raise notice 'PASS ORD-10 other owner sees no orders or history';
end $$;
rollback;

-- ===========================================================================
-- Wallet ledger (migration 002). Seed: store one = 700 BAZR / 7000 BAZ, last deduction 2 days ago.
-- ===========================================================================
create function pg_temp.expect_error(p_sql text, p_state text, p_like text, p_label text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'FAIL %: accepted', p_label;
exception when others then
  if sqlerrm like 'FAIL %' then raise; end if;
  if sqlstate <> p_state or sqlerrm not like '%' || p_like || '%' then
    raise exception 'FAIL %: wrong error % "%"', p_label, sqlstate, sqlerrm;
  end if;
end $$;
grant execute on function pg_temp.expect_error(text,text,text,text) to anon, authenticated;

-- WAL-01 admin adjustment: signed per-wallet deltas, mandatory reason/reference, optimistic check, idempotent replay.
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
do $$ declare b public.bazar_businesses; n int; begin
  b := public.bazar_admin_set_wallets('10000000-0000-4000-8000-000000000001', 800, 6500, 700, 7000,
        '60000000-0000-4000-8000-000000000001', 'Corrección de prueba');
  if b.bazr_credits <> 800 or b.baz_credits <> 6500 or b.credits_cup <> 800 then raise exception 'FAIL WAL-01: balances %/%', b.bazr_credits, b.baz_credits; end if;
  if (select amount_cup from public.bazar_credit_ledger where operation_id='60000000-0000-4000-8000-000000000001' and wallet='bazr') is distinct from 100
     or (select balance_after_cup from public.bazar_credit_ledger where operation_id='60000000-0000-4000-8000-000000000001' and wallet='bazr') is distinct from 800
  then raise exception 'FAIL WAL-01: BAZR delta row'; end if;
  if (select amount_cup from public.bazar_credit_ledger where operation_id='60000000-0000-4000-8000-000000000001' and wallet='baz') is distinct from -500
     or (select balance_after_cup from public.bazar_credit_ledger where operation_id='60000000-0000-4000-8000-000000000001' and wallet='baz') is distinct from 6500
  then raise exception 'FAIL WAL-01: BAZ delta row'; end if;
  b := public.bazar_admin_set_wallets('10000000-0000-4000-8000-000000000001', 800, 6500, 700, 7000,
        '60000000-0000-4000-8000-000000000001', 'Corrección de prueba');
  select count(*) into n from public.bazar_credit_ledger where business_id=b.id and kind='ajuste_admin';
  if n <> 2 or b.baz_credits <> 6500 then raise exception 'FAIL WAL-01: replay wrote again (% rows)', n; end if;
  perform pg_temp.expect_error($q$select public.bazar_admin_set_wallets('10000000-0000-4000-8000-000000000001', 900, 6500, 800, 6500, '60000000-0000-4000-8000-000000000001', 'otra cosa')$q$, '22023', 'otros valores', 'WAL-01 reused reference');
  perform pg_temp.expect_error($q$select public.bazar_admin_set_wallets('10000000-0000-4000-8000-000000000001', 900, 6500, 700, 7000, gen_random_uuid(), 'Saldo viejo')$q$, '22023', 'saldo cambió', 'WAL-01 stale expected');
  perform pg_temp.expect_error($q$select public.bazar_admin_set_wallets('10000000-0000-4000-8000-000000000001', 900, 6500, 800, 6500, null, 'Sin referencia')$q$, '22023', 'Referencia', 'WAL-01 null reference');
  perform pg_temp.expect_error($q$select public.bazar_admin_set_wallets('10000000-0000-4000-8000-000000000001', 900, 6500, 800, 6500, gen_random_uuid(), '')$q$, '22023', 'motivo', 'WAL-01 empty reason');
  perform pg_temp.expect_error($q$select public.bazar_admin_set_wallets('10000000-0000-4000-8000-000000000001', -1, 6500, 800, 6500, gen_random_uuid(), 'Negativo')$q$, '22023', 'inválidos', 'WAL-01 negative');
  perform pg_temp.expect_error($q$select public.bazar_admin_set_wallets('10000000-0000-4000-8000-000000000001', 'NaN', 6500, 800, 6500, gen_random_uuid(), 'NaN test')$q$, '22023', 'inválidos', 'WAL-01 NaN');
  perform pg_temp.expect_error($q$select public.bazar_admin_set_wallets('10000000-0000-4000-8000-000000000001', 'Infinity', 6500, 800, 6500, gen_random_uuid(), 'Inf test')$q$, '22023', 'inválidos', 'WAL-01 Infinity');
  perform pg_temp.expect_error($q$select public.bazar_admin_set_wallets('10000000-0000-4000-8000-000000000001', 1.001, 6500, 800, 6500, gen_random_uuid(), 'Decimales')$q$, '22023', 'inválidos', 'WAL-01 precision');
  raise notice 'PASS WAL-01 admin adjustment records signed per-wallet deltas, idempotent, validated';
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ begin
  perform pg_temp.expect_error($q$select public.bazar_admin_set_wallets('10000000-0000-4000-8000-000000000001', 9999, 9999, 800, 6500, gen_random_uuid(), 'Owner intenta')$q$, '42501', 'administración', 'WAL-01 owner');
  raise notice 'PASS WAL-01 owner cannot adjust wallets';
end $$;
rollback;

-- WAL-02 paid action: server price, mandatory reference, idempotent, no negative balance, cross-owner denied.
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ declare r jsonb; n int; begin
  r := public.bazar_charge_action('10000000-0000-4000-8000-000000000001', 'agent_catalog', '60000000-0000-4000-8000-000000000002', 'Catálogo');
  if (r->>'cost_baz')::numeric <> 150 or (r->>'baz_balance')::numeric <> 6850 or (r->>'replayed')::boolean then raise exception 'FAIL WAL-02: first charge %', r; end if;
  r := public.bazar_charge_action('10000000-0000-4000-8000-000000000001', 'agent_catalog', '60000000-0000-4000-8000-000000000002', 'Catálogo');
  if not (r->>'replayed')::boolean or (r->>'baz_balance')::numeric <> 6850 then raise exception 'FAIL WAL-02: replay charged again %', r; end if;
  select count(*) into n from public.bazar_credit_ledger where operation_id='60000000-0000-4000-8000-000000000002';
  if n <> 1 then raise exception 'FAIL WAL-02: % ledger rows', n; end if;
  perform pg_temp.expect_error($q$select public.bazar_charge_action('10000000-0000-4000-8000-000000000001', 'save_info', '60000000-0000-4000-8000-000000000002')$q$, '22023', 'otra operación', 'WAL-02 reference reuse');
  perform pg_temp.expect_error($q$select public.bazar_charge_action('10000000-0000-4000-8000-000000000001', 'save_info', null)$q$, '22023', 'Referencia', 'WAL-02 null reference');
  perform pg_temp.expect_error($q$select public.bazar_charge_action('10000000-0000-4000-8000-000000000001', 'free_money', gen_random_uuid())$q$, '22023', 'no reconocida', 'WAL-02 unknown action');
  perform pg_temp.expect_error($q$select public.bazar_charge_action('10000000-0000-4000-8000-000000000002', 'save_info', gen_random_uuid())$q$, '42501', 'permisos', 'WAL-02 cross-owner');
  if to_regprocedure('public.bazar_consume_baz(uuid,numeric,text,text)') is not null then raise exception 'FAIL WAL-02: client-priced debit still exists'; end if;
end $$;
reset role;
update public.bazar_businesses set baz_credits = 140 where id = '10000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
  perform pg_temp.expect_error($q$select public.bazar_charge_action('10000000-0000-4000-8000-000000000001', 'agent_catalog', gen_random_uuid())$q$, '22023', 'insuficiente', 'WAL-02 insufficient');
  if (select baz_credits from public.bazar_businesses where id='10000000-0000-4000-8000-000000000001') is distinct from 140 then raise exception 'FAIL WAL-02: balance changed on rejection'; end if;
  raise notice 'PASS WAL-02 server-priced idempotent debit, no negative balance, cross-owner denied';
end $$;
rollback;

-- WAL-03 paid change: debit and change commit together; failure leaves no charge; allowlist and stale-proposal checks.
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ declare r jsonb; v_id uuid; begin
  r := public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_product', '60000000-0000-4000-8000-000000000003',
        '{"products":[{"set":{"title":"Nuevo pagado","price_cup":25,"variants":["S"],"stock_qty":3}}]}', 'Producto');
  v_id := (r->'result'->'created_product_ids'->>0)::uuid;
  if (r->>'baz_balance')::numeric <> 6990 or not exists (select 1 from public.bazar_products where id=v_id and title='Nuevo pagado' and price_cup=25 and currency='CUP')
  then raise exception 'FAIL WAL-03: change/charge %', r; end if;
  if r->'business' ? 'agent_config_json' then raise exception 'FAIL WAL-03: agent config leaked'; end if;
  r := public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_product', '60000000-0000-4000-8000-000000000003',
        '{"products":[{"set":{"title":"Nuevo pagado","price_cup":25}}]}', 'Producto');
  if not (r->>'replayed')::boolean or (select count(*) from public.bazar_products where title='Nuevo pagado') is distinct from 1 then raise exception 'FAIL WAL-03: replay duplicated product'; end if;
  -- Failure inside the change (negative price violates constraint) rolls back the debit too.
  begin
    perform public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_product', '60000000-0000-4000-8000-000000000004',
            '{"products":[{"set":{"title":"Malo","price_cup":-5}}]}', 'Producto');
    raise exception 'FAIL WAL-03: invalid product accepted';
  exception when check_violation then null; end;
  if (select baz_credits from public.bazar_businesses where id='10000000-0000-4000-8000-000000000001') is distinct from 6990
     or exists (select 1 from public.bazar_wallet_operations where id='60000000-0000-4000-8000-000000000004')
     or not exists (select 1 from public.bazar_wallet_operations where id='60000000-0000-4000-8000-000000000003')
  then raise exception 'FAIL WAL-03: charged although the change failed'; end if;
  perform pg_temp.expect_error($q$select public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_info', gen_random_uuid(), '{"business":{"baz_credits":999999}}')$q$, '22023', 'no permite modificar', 'WAL-03 wallet field');
  perform pg_temp.expect_error($q$select public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'agent_prices', gen_random_uuid(), '{"products":[{"id":"30000000-0000-4000-8000-000000000005","set":{"title":"x"}}]}')$q$, '22023', 'no permite modificar', 'WAL-03 key outside action');
  perform pg_temp.expect_error($q$select public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'agent_prices', gen_random_uuid(), '{"products":[{"id":"30000000-0000-4000-8000-000000000005","set":{"price_cup":60},"expect":{"price_cup":49}}]}')$q$, '22023', 'cambió', 'WAL-03 stale proposal');
  perform pg_temp.expect_error($q$select public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'agent_prices', gen_random_uuid(), '{"products":[{"id":"30000000-0000-4000-8000-000000000002","set":{"price_cup":1}}]}')$q$, '22023', 'no encontrado', 'WAL-03 foreign product');
  perform pg_temp.expect_error($q$select public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_product', gen_random_uuid(), '{"products":[{"set":{"title":"x","store_category_id":"20000000-0000-4000-8000-000000000099"}}]}')$q$, '22023', 'Categoría', 'WAL-03 foreign category');
  if (select baz_credits from public.bazar_businesses where id='10000000-0000-4000-8000-000000000001') is distinct from 6990 then raise exception 'FAIL WAL-03: rejected proposals charged'; end if;
  r := public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'agent_prices', '60000000-0000-4000-8000-000000000005',
        '{"products":[{"id":"30000000-0000-4000-8000-000000000005","set":{"price_cup":60},"expect":{"price_cup":50}}]}', 'Precios');
  if (select price_cup from public.bazar_products where id='30000000-0000-4000-8000-000000000005') is distinct from 60 or (r->>'baz_balance')::numeric <> 6890 then raise exception 'FAIL WAL-03: price change %', r; end if;
  raise notice 'PASS WAL-03 atomic paid changes: no charge on failure, allowlists, stale-proposal and ownership checks';
end $$;
-- Compensation: undo restores the previous values exactly once and never deletes rows.
do $$ declare r jsonb; begin
  r := public.bazar_undo_operation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000005', '60000000-0000-4000-8000-000000000006');
  if (select price_cup from public.bazar_products where id='30000000-0000-4000-8000-000000000005') is distinct from 50 then raise exception 'FAIL WAL-03: undo price'; end if;
  r := public.bazar_undo_operation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000005', '60000000-0000-4000-8000-000000000006');
  if not (r->>'replayed')::boolean then raise exception 'FAIL WAL-03: undo replay'; end if;
  perform pg_temp.expect_error($q$select public.bazar_undo_operation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000005', gen_random_uuid())$q$, '22023', 'ya se deshizo', 'WAL-03 double undo');
  r := public.bazar_undo_operation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003', gen_random_uuid());
  if (select active from public.bazar_products where title='Nuevo pagado') or not exists (select 1 from public.bazar_products where title='Nuevo pagado')
  then raise exception 'FAIL WAL-03: undo of creation must hide, not delete'; end if;
  if (select baz_credits from public.bazar_businesses where id='10000000-0000-4000-8000-000000000001') is distinct from 6890 then raise exception 'FAIL WAL-03: undo touched balance'; end if;
  raise notice 'PASS WAL-03 undo compensates once, hides created rows, does not touch balances';
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
do $$ begin
  perform pg_temp.expect_error($q$select public.bazar_undo_operation('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003', gen_random_uuid())$q$, '42501', 'permisos', 'WAL-03 cross-owner undo');
  raise notice 'PASS WAL-03 cross-owner undo denied';
end $$;
rollback;

-- WAL-04 recharge requests: backend limits, mandatory reference, idempotent, pending cap.
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ declare a public.bazar_credit_ledger; b public.bazar_credit_ledger; begin
  perform pg_temp.expect_error($q$select public.bazar_request_recharge('10000000-0000-4000-8000-000000000001', 99, 'bazr', gen_random_uuid())$q$, '22023', 'entre 100', 'WAL-04 below min');
  perform pg_temp.expect_error($q$select public.bazar_request_recharge('10000000-0000-4000-8000-000000000001', 5000000.01, 'bazr', gen_random_uuid())$q$, '22023', 'entre 100', 'WAL-04 above max');
  perform pg_temp.expect_error($q$select public.bazar_request_recharge('10000000-0000-4000-8000-000000000001', 100, 'bazr', null)$q$, '22023', 'Referencia', 'WAL-04 null reference');
  perform pg_temp.expect_error($q$select public.bazar_request_recharge('10000000-0000-4000-8000-000000000001', 100, 'cup', gen_random_uuid())$q$, '22023', 'Billetera', 'WAL-04 wallet');
  a := public.bazar_request_recharge('10000000-0000-4000-8000-000000000001', 100, 'bazr', '61000000-0000-4000-8000-000000000001');
  b := public.bazar_request_recharge('10000000-0000-4000-8000-000000000001', 100, 'bazr', '61000000-0000-4000-8000-000000000001');
  if a.id <> b.id or (select count(*) from public.bazar_credit_ledger where kind='solicitud_recarga') is distinct from 1 then raise exception 'FAIL WAL-04: replay duplicated request'; end if;
  perform pg_temp.expect_error($q$select public.bazar_request_recharge('10000000-0000-4000-8000-000000000001', 200, 'bazr', '61000000-0000-4000-8000-000000000001')$q$, '22023', 'ya utilizada', 'WAL-04 reference reuse');
  perform public.bazar_request_recharge('10000000-0000-4000-8000-000000000001', 1000, 'baz', '61000000-0000-4000-8000-000000000002');
  perform public.bazar_request_recharge('10000000-0000-4000-8000-000000000001', 300, 'bazr', '61000000-0000-4000-8000-000000000003');
  perform pg_temp.expect_error($q$select public.bazar_request_recharge('10000000-0000-4000-8000-000000000001', 100, 'bazr', gen_random_uuid())$q$, '22023', 'pendientes', 'WAL-04 pending cap');
  perform pg_temp.expect_error($q$select public.bazar_request_recharge('10000000-0000-4000-8000-000000000002', 100, 'bazr', gen_random_uuid())$q$, '42501', 'permisos', 'WAL-04 cross-owner');
  raise notice 'PASS WAL-04 recharge limits enforced server-side, idempotent, pending cap';
end $$;

-- WAL-05 approval applies exactly once (10x BAZ bonus preserved), rejection is final, elapsed permanence charged first.
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
do $$ declare b public.bazar_businesses; v_req uuid; v_baz_req uuid; v_third uuid; begin
  select id into v_req from public.bazar_credit_ledger where idempotency_key='61000000-0000-4000-8000-000000000001';
  select id into v_baz_req from public.bazar_credit_ledger where idempotency_key='61000000-0000-4000-8000-000000000002';
  select id into v_third from public.bazar_credit_ledger where idempotency_key='61000000-0000-4000-8000-000000000003';
  b := public.bazar_admin_apply_credit('10000000-0000-4000-8000-000000000001', 100, 'bazr', '62000000-0000-4000-8000-000000000001', v_req, '', 'Aprobada');
  -- 700 - 2 days × 100 = 500, + 100 = 600 BAZR; 7000 + 1000 bonus = 8000 BAZ.
  if b.bazr_credits <> 600 or b.baz_credits <> 8000 then raise exception 'FAIL WAL-05: approval balances %/%', b.bazr_credits, b.baz_credits; end if;
  b := public.bazar_admin_apply_credit('10000000-0000-4000-8000-000000000001', 100, 'bazr', '62000000-0000-4000-8000-000000000001', v_req, '', 'Aprobada');
  if b.bazr_credits <> 600 or b.baz_credits <> 8000 then raise exception 'FAIL WAL-05: replay credited again'; end if;
  perform pg_temp.expect_error(format($q$select public.bazar_admin_apply_credit('10000000-0000-4000-8000-000000000001', 100, 'bazr', gen_random_uuid(), %L)$q$, v_req), '22023', 'ya fue procesada', 'WAL-05 double approval');
  perform pg_temp.expect_error($q$select public.bazar_admin_apply_credit('10000000-0000-4000-8000-000000000001', 100, 'bazr', null)$q$, '22023', 'Referencia', 'WAL-05 null reference');
  perform pg_temp.expect_error(format($q$select public.bazar_admin_apply_credit('10000000-0000-4000-8000-000000000001', 1000, 'baz', gen_random_uuid(), %L)$q$, v_req), '22023', 'no válida', 'WAL-05 mismatched request');
  perform public.bazar_admin_reject_recharge(v_baz_req, '62000000-0000-4000-8000-000000000002', 'Pago no recibido');
  perform public.bazar_admin_reject_recharge(v_baz_req, '62000000-0000-4000-8000-000000000002', 'Pago no recibido');
  perform pg_temp.expect_error(format($q$select public.bazar_admin_apply_credit('10000000-0000-4000-8000-000000000001', 1000, 'baz', gen_random_uuid(), %L)$q$, v_baz_req), '22023', 'ya fue procesada', 'WAL-05 approve rejected');
  perform pg_temp.expect_error(format($q$select public.bazar_admin_reject_recharge(%L, gen_random_uuid(), 'Motivo largo')$q$, v_req), '22023', 'ya fue procesada', 'WAL-05 reject applied');
  b := public.bazar_admin_apply_credit('10000000-0000-4000-8000-000000000001', 250, 'baz', '62000000-0000-4000-8000-000000000003', null, '', 'Recarga directa');
  if b.baz_credits <> 8250 or b.bazr_credits <> 600 then raise exception 'FAIL WAL-05: direct BAZ credit'; end if;
  if (select status from public.bazar_credit_ledger where id=v_req) is distinct from 'aplicado' or (select status from public.bazar_credit_ledger where id=v_baz_req) is distinct from 'rechazado'
     or (select status from public.bazar_credit_ledger where id=v_third) is distinct from 'pendiente' then raise exception 'FAIL WAL-05: request states'; end if;
  raise notice 'PASS WAL-05 approval exactly once with 10x bonus, rejection final, references mandatory';
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ begin
  perform pg_temp.expect_error($q$select public.bazar_admin_apply_credit('10000000-0000-4000-8000-000000000001', 100, 'bazr', gen_random_uuid())$q$, '42501', 'administrador', 'WAL-05 owner credit');
  perform pg_temp.expect_error($q$select * from public.bazar_wallet_reconciliation()$q$, '42501', 'administración', 'WAL-06 owner reconciliation');
  raise notice 'PASS WAL-05 owner cannot credit or read reconciliation';
end $$;

-- WAL-06 reconciliation: after every kind of movement, baseline + Σ deltas = balance and the running chain matches.
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ begin
  perform public.bazar_exchange_wallets('10000000-0000-4000-8000-000000000001', 'bazr', 10, '63000000-0000-4000-8000-000000000001');
  perform public.bazar_exchange_wallets('10000000-0000-4000-8000-000000000001', 'baz', 55.5, '63000000-0000-4000-8000-000000000002');
  perform public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_info', gen_random_uuid(), '{"business":{"marquee_text":"Hola"}}');
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
do $$ declare r record; n int := 0; begin
  perform public.bazar_admin_set_wallets(b.id, b.bazr_credits + 1, b.baz_credits - 2, b.bazr_credits, b.baz_credits, gen_random_uuid(), 'Ajuste de conciliación')
     from public.bazar_businesses b where b.id = '10000000-0000-4000-8000-000000000002';
  perform public.bazar_sync_permanence('10000000-0000-4000-8000-000000000001');
  for r in select * from public.bazar_wallet_reconciliation() loop
    n := n + 1;
    -- The hidden seed store keeps legacy column defaults (credits_cup 583.33 vs 70 BAZR): mirror is reported, not a ledger drift.
    if r.drift <> 0 or r.chain_breaks <> 0 or (r.business_id <> '10000000-0000-4000-8000-000000000003' and not r.mirror_ok) then
      raise exception 'FAIL WAL-06: % % balance % expected % breaks %', r.business_id, r.wallet, r.balance, r.expected, r.chain_breaks;
    end if;
  end loop;
  if n <> 6 then raise exception 'FAIL WAL-06: % wallets reconciled', n; end if;
  raise notice 'PASS WAL-06 every wallet reconciles (balance = baseline + Σ deltas, running chain intact)';
end $$;
reset role;
update public.bazar_businesses set baz_credits = baz_credits + 1 where id = '10000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
  if (select drift from public.bazar_wallet_reconciliation('10000000-0000-4000-8000-000000000001') where wallet='baz') is distinct from 1 then
    raise exception 'FAIL WAL-06: unrecorded balance change not detected';
  end if;
  raise notice 'PASS WAL-06 reconciliation detects a balance change without ledger delta';
end $$;
rollback;

-- =====================================================================================================
-- P2 registration / provisioning (migration 003). GoTrue itself (e-mail delivery, JWT signing) is not
-- available here: auth.users.email_confirmed_at stands for "GoTrue verified this e-mail".
-- =====================================================================================================
create or replace function pg_temp.provision(p_req text, p_payload jsonb, p_terms text default '2026-12-01') returns jsonb language sql as $$
  select public.bazar_provision_business(p_req::uuid, p_payload, p_terms, '2026-12-01')
$$;
grant execute on function pg_temp.provision(text,jsonb,text) to authenticated;
create or replace function pg_temp.expect_provision_error(p_req text, p_payload jsonb, p_expected text, p_terms text default '2026-12-01')
returns void language plpgsql as $$
begin
  perform public.bazar_provision_business(p_req::uuid, p_payload, p_terms, '2026-12-01');
  raise exception 'FAIL REG: accepted % (expected "%")', p_payload, p_expected;
exception when invalid_parameter_value or insufficient_privilege then
  if sqlerrm not like '%' || p_expected || '%' then raise exception 'FAIL REG: wrong error "%" (expected "%")', sqlerrm, p_expected; end if;
end $$;
grant execute on function pg_temp.expect_provision_error(text,jsonb,text,text) to authenticated;

-- REG-01 an unverified e-mail cannot provision anything.
begin;
insert into auth.users(id,email,email_confirmed_at) values ('00000000-0000-4000-8000-000000000004','new@test.invalid',null);
set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000004');
select pg_temp.expect_provision_error('70000000-0000-4000-8000-000000000001', '{"name":"Nueva tienda","phone":"+53 5555 1234"}', 'Confirma tu correo');
reset role;
do $$ begin
  if exists (select 1 from public.bazar_businesses where owner_id = '00000000-0000-4000-8000-000000000004')
     or exists (select 1 from public.bazar_welcome_grants where owner_id = '00000000-0000-4000-8000-000000000004') then
    raise exception 'FAIL REG-01: rows created for an unverified account';
  end if;
  raise notice 'PASS REG-01 unverified e-mail cannot provision (no business, no bonus)';
end $$;
rollback;

-- REG-02..04 verified provisioning is atomic, idempotent, bonus once, limited.
begin;
insert into auth.users(id,email,email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000004','new@test.invalid',now()),
  ('00000000-0000-4000-8000-000000000005','late@test.invalid',now()),
  ('00000000-0000-4000-8000-000000000006','studio.lexair@gmail.com',now());
set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000004');
do $$ declare r jsonb; again jsonb; v_id uuid; begin
  r := pg_temp.provision('70000000-0000-4000-8000-000000000002', '{"name":"Nueva Tienda Ñandú","phone":"+53 5555 1234","category":"Moda","agent_config_json":{"x":1},"baz_credits":999999}');
  v_id := (r ->> 'id')::uuid;
  if (r ->> 'welcome_bonus')::boolean is not true or (r ->> 'replayed')::boolean or (r ->> 'baz_credits')::numeric <> 7000
     or (r ->> 'bazr_credits')::numeric <> 700 or r ->> 'status' <> 'activo' or r ->> 'slug' <> 'nueva-tienda-nandu' or r ? 'agent_config_json'
     or r ->> 'owner_id' <> '00000000-0000-4000-8000-000000000004' or r ->> 'contact_email' <> 'new@test.invalid' then
    raise exception 'FAIL REG-02: unexpected business %', r;
  end if;
  again := pg_temp.provision('70000000-0000-4000-8000-000000000002', '{"name":"Otra cosa","phone":"+53 5555 1234"}');
  if (again ->> 'id')::uuid <> v_id or (again ->> 'replayed')::boolean is not true then raise exception 'FAIL REG-02: replay created %', again; end if;
  if (select count(*) from public.bazar_businesses where owner_id = auth.uid()) <> 1 then raise exception 'FAIL REG-02: duplicate business'; end if;
  raise notice 'PASS REG-02 verified owner provisioned atomically (700 BAZR + 7000 BAZ), client balances ignored, replay returns the same business';
end $$;
reset role; select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
do $$ declare v_id uuid := (select id from public.bazar_businesses where owner_id = '00000000-0000-4000-8000-000000000004'); begin
  if (select count(*) from public.bazar_credit_ledger where business_id = v_id and operation_id is not null) <> 2
     or (select count(*) from public.bazar_store_categories where business_id = v_id and name = 'Destacados') <> 1
     or (select count(*) from public.bazar_terms_acceptances where business_id = v_id and terms_version = '2026-12-01' and context = 'registro') <> 1
     or (select count(*) from public.bazar_provisioning_requests where business_id = v_id) <> 1
     or (select business_id from public.bazar_welcome_grants where owner_id = '00000000-0000-4000-8000-000000000004') <> v_id
     or exists (select 1 from public.bazar_wallet_reconciliation(v_id) where drift <> 0 or chain_breaks <> 0 or not mirror_ok) then
    raise exception 'FAIL REG-02: ledger/category/acceptance/reconciliation incomplete';
  end if;
  raise notice 'PASS REG-02 welcome ledger, default category and versioned legal acceptance written in the same transaction; wallet reconciles';
end $$;
set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000004');
do $$ declare r jsonb; begin
  r := pg_temp.provision('70000000-0000-4000-8000-000000000003', '{"name":"Segunda tienda","phone":"+53 5555 1234"}');
  if (r ->> 'welcome_bonus')::boolean or (r ->> 'baz_credits')::numeric <> 0 or (r ->> 'bazr_credits')::numeric <> 0 or r ->> 'status' <> 'pausado' then
    raise exception 'FAIL REG-03: second business received a bonus %', r;
  end if;
  if (pg_temp.provision('70000000-0000-4000-8000-000000000002', '{"name":"x","phone":"+53 5555 1234"}') ->> 'welcome_bonus')::boolean is not true
     or (pg_temp.provision('70000000-0000-4000-8000-000000000003', '{"name":"x","phone":"+53 5555 1234"}') ->> 'welcome_bonus')::boolean then
    raise exception 'FAIL REG-03: replay misreports which business received the welcome bonus';
  end if;
  perform pg_temp.expect_provision_error('70000000-0000-4000-8000-000000000004', '{"name":"Tercera tienda","phone":"+53 5555 1234"}', 'cada 24 horas');
  raise notice 'PASS REG-03 welcome bonus once per owner (replays report it truthfully); at most 2 new businesses per 24 h';
end $$;
-- Owner 2 already had businesses before 003 (backfilled welcome grant) and owns 2 of the seed stores.
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
do $$ declare r jsonb; begin
  r := pg_temp.provision('70000000-0000-4000-8000-000000000005', '{"name":"Tercera de owner2","phone":"+53 5555 1234"}');
  if (r ->> 'welcome_bonus')::boolean or (r ->> 'baz_credits')::numeric <> 0 then raise exception 'FAIL REG-04: existing owner got a second bonus %', r; end if;
  perform pg_temp.expect_provision_error('70000000-0000-4000-8000-000000000006', '{"name":"Cuarta de owner2","phone":"+53 5555 1234"}', 'máximo de 3 negocios');
  perform pg_temp.expect_provision_error('70000000-0000-4000-8000-000000000002', '{"name":"Robada","phone":"+53 5555 1234"}', 'ya utilizada');
  raise notice 'PASS REG-04 existing owners never get a second bonus; 3 businesses per account; request ids cannot be reused across owners';
end $$;
-- Validation failures leave nothing behind (the bonus is not consumed).
select pg_temp.as_user('00000000-0000-4000-8000-000000000005');
do $$ declare r jsonb; begin
  perform pg_temp.expect_provision_error('70000000-0000-4000-8000-000000000007', '{"name":"Tienda","phone":"12"}', 'teléfono');
  perform pg_temp.expect_provision_error('70000000-0000-4000-8000-000000000007', '{"name":"X","phone":"+53 5555 1234"}', 'nombre');
  perform pg_temp.expect_provision_error('70000000-0000-4000-8000-000000000007', '{"name":"Tienda","slug":"test-store-one","phone":"+53 5555 1234"}', 'ya está en uso');
  perform pg_temp.expect_provision_error('70000000-0000-4000-8000-000000000007', '{"name":"Tienda","slug":"admin","phone":"+53 5555 1234"}', 'no está disponible');
  perform pg_temp.expect_provision_error('70000000-0000-4000-8000-000000000007', '{"name":"Tienda","catalog_mode":"external","external_url":"javascript:alert(1)","phone":"+53 5555 1234"}', 'https://');
  perform pg_temp.expect_provision_error('70000000-0000-4000-8000-000000000007', '{"name":"Tienda","phone":"+53 5555 1234"}', 'cambiaron', '2020-01-01');
  perform pg_temp.expect_provision_error(null, '{"name":"Tienda","phone":"+53 5555 1234"}', 'Referencia');
  if exists (select 1 from public.bazar_businesses where owner_id = auth.uid()) then raise exception 'FAIL REG-05: partial business'; end if;
  r := pg_temp.provision('70000000-0000-4000-8000-000000000007', '{"name":"Test store one","phone":"+53 5555 1234"}');
  if (r ->> 'welcome_bonus')::boolean is not true or r ->> 'slug' = 'test-store-one' or r ->> 'slug' !~ '^test-store-one-[0-9a-f]{4}$' then
    raise exception 'FAIL REG-05: bonus consumed by a failed attempt or slug collision not resolved %', r;
  end if;
  raise notice 'PASS REG-05 validation (phone, name, taken/reserved slug, URL scheme, legal version, request id) rejects without partial rows; auto slug de-duplicated';
end $$;
-- Administrative starter balance by role, never by e-mail.
select pg_temp.as_user('00000000-0000-4000-8000-000000000006');
do $$ declare r jsonb; begin
  r := pg_temp.provision('70000000-0000-4000-8000-000000000008', '{"name":"Correo famoso","phone":"+53 5555 1234"}');
  if (r ->> 'baz_credits')::numeric <> 7000 then raise exception 'FAIL REG-06: e-mail granted admin balance %', r; end if;
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
do $$ declare r jsonb; begin
  r := pg_temp.provision('70000000-0000-4000-8000-000000000009', '{"name":"Tienda admin","phone":"+53 5555 1234"}');
  if (r ->> 'baz_credits')::numeric <> 750000 or (r ->> 'bazr_credits')::numeric <> 75000 then raise exception 'FAIL REG-06: admin role ignored %', r; end if;
  raise notice 'PASS REG-06 administrative starter balance decided by profiles.role, not by e-mail';
end $$;
rollback;

-- REG-07 signup throttle is service-only and limits per IP and per e-mail.
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ begin
  perform public.bazar_signup_throttle(repeat('a', 64), repeat('b', 64));
  raise exception 'FAIL REG-07: authenticated user can call the throttle';
exception when insufficient_privilege then raise notice 'PASS REG-07 throttle not callable by users';
end $$;
reset role; set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$ declare i integer; ok boolean; begin
  for i in 1..5 loop
    ok := public.bazar_signup_throttle(repeat('a', 64), md5(i::text) || md5(i::text));
    if not ok then raise exception 'FAIL REG-07: attempt % from one IP rejected', i; end if;
  end loop;
  if public.bazar_signup_throttle(repeat('a', 64), repeat('f', 64)) then raise exception 'FAIL REG-07: 6th attempt per IP accepted'; end if;
  for i in 1..3 loop
    ok := public.bazar_signup_throttle(md5(i::text) || md5(i::text), repeat('e', 64));
    if not ok then raise exception 'FAIL REG-07: e-mail attempt % rejected', i; end if;
  end loop;
  if public.bazar_signup_throttle(repeat('c', 64), repeat('e', 64)) then raise exception 'FAIL REG-07: 4th attempt per e-mail accepted'; end if;
  raise notice 'PASS REG-07 signup throttle: 5 per IP per hour, 3 per e-mail per 24 h';
end $$;
rollback;

-- REG-08 grants: provisioning bookkeeping is private; legal versions are public; acceptances owner-only.
begin; set local role anon;
do $$ begin
  if (select count(*) from public.bazar_legal_versions) <> 2 then raise exception 'FAIL REG-08: legal versions not public'; end if;
  begin perform public.bazar_provision_business(gen_random_uuid(), '{}', '2026-12-01', '2026-12-01');
        raise exception 'FAIL REG-08: anon can provision';
  exception when insufficient_privilege then null; end;
end $$;
reset role; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ declare t text; begin
  foreach t in array array['bazar_welcome_grants', 'bazar_signup_attempts', 'bazar_provisioning_requests'] loop
    begin execute format('select 1 from public.%I limit 1', t); raise exception 'FAIL REG-08: % readable', t;
    exception when insufficient_privilege then null; end;
  end loop;
  begin insert into public.bazar_terms_acceptances (owner_id, terms_version, privacy_version, context)
        values (auth.uid(), '2026-12-01', '2026-12-01', 'registro');
        raise exception 'FAIL REG-08: direct acceptance insert';
  exception when insufficient_privilege then null; end;
  perform public.bazar_accept_legal('2026-12-01', '2026-12-01');
  if (select count(*) from public.bazar_terms_acceptances) <> 1 then raise exception 'FAIL REG-08: acceptance not visible to owner'; end if;
  raise notice 'PASS REG-08 provisioning tables private, legal versions public, acceptance recorded only through the versioned RPC';
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
do $$ begin
  if (select count(*) from public.bazar_terms_acceptances) <> 0 then raise exception 'FAIL REG-08: other owner acceptance visible'; end if;
end $$;
rollback;

-- =====================================================================================================
-- P4 thumbnails and on-demand full images (migration 004).
-- =====================================================================================================
begin;
update public.bazar_products set image_url = 'data:image/jpeg;base64,' || repeat('A', 200000) where id = '30000000-0000-4000-8000-000000000001';
do $$ begin
  if not (select has_image from public.bazar_products where id = '30000000-0000-4000-8000-000000000001')
     or (select has_image from public.bazar_products where id = '30000000-0000-4000-8000-000000000005') then
    raise exception 'FAIL IMG-01: has_image does not reflect image_url';
  end if;
end $$;
set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ declare v_baz numeric; v_ledger integer; n integer; begin
  select baz_credits into v_baz from public.bazar_businesses where id = '10000000-0000-4000-8000-000000000001';
  select count(*) into v_ledger from public.bazar_credit_ledger where business_id = '10000000-0000-4000-8000-000000000001';
  n := public.bazar_set_product_thumbs('10000000-0000-4000-8000-000000000001', jsonb_build_array(
    jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'thumb_url', 'data:image/webp;base64,UklGRg=='),
    jsonb_build_object('id', '30000000-0000-4000-8000-000000000005', 'thumb_url', 'data:image/webp;base64,UklGRg=='),
    jsonb_build_object('id', '30000000-0000-4000-8000-000000000002', 'thumb_url', 'data:image/webp;base64,UklGRg==')));
  if n <> 1 then raise exception 'FAIL IMG-02: % thumbnails stored (expected only the own product with an image)', n; end if;
  if (select baz_credits from public.bazar_businesses where id = '10000000-0000-4000-8000-000000000001') <> v_baz
     or (select count(*) from public.bazar_credit_ledger where business_id = '10000000-0000-4000-8000-000000000001') <> v_ledger then
    raise exception 'FAIL IMG-02: thumbnails must be free';
  end if;
  begin
    perform public.bazar_set_product_thumbs('10000000-0000-4000-8000-000000000001', jsonb_build_array(
      jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'thumb_url', 'javascript:alert(1)')));
    raise exception 'FAIL IMG-02: non-image thumbnail accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.bazar_set_product_thumbs('10000000-0000-4000-8000-000000000001', jsonb_build_array(
      jsonb_build_object('id', '30000000-0000-4000-8000-000000000001', 'thumb_url', 'data:image/webp;base64,' || repeat('A', 20000))));
    raise exception 'FAIL IMG-02: oversized thumbnail accepted';
  exception when invalid_parameter_value then null; end;
  raise notice 'PASS IMG-02 owner stores free, validated thumbnails only for own products that have an image';
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
do $$ begin
  perform public.bazar_set_product_thumbs('10000000-0000-4000-8000-000000000001', '[]'::jsonb);
  raise exception 'FAIL IMG-02: cross-owner thumbnails';
exception when insufficient_privilege then raise notice 'PASS IMG-02 cross-owner thumbnails denied';
end $$;
reset role; set local role anon;
do $$ begin
  if has_function_privilege('anon', 'public.bazar_set_product_thumbs(uuid,jsonb)', 'EXECUTE') then
    raise exception 'FAIL IMG-02: anon can execute bazar_set_product_thumbs';
  end if;
end $$;
do $$ declare r record; begin
  select thumb_url, has_image, char_length(image_url) as full_len into r from public.bazar_products where id = '30000000-0000-4000-8000-000000000001';
  if r.thumb_url <> 'data:image/webp;base64,UklGRg==' or not r.has_image or r.full_len < 200000 then
    raise exception 'FAIL IMG-01: public list/detail columns wrong %', r;
  end if;
  raise notice 'PASS IMG-01 public lists read the small thumbnail + has_image; the full Base64 image is preserved and readable on demand';
end $$;
reset role; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ begin
  perform public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_product', gen_random_uuid(),
    jsonb_build_object('products', jsonb_build_array(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001',
      'set', jsonb_build_object('image_url', 'data:image/png;base64,QUJD')))), 'nueva foto');
  if (select thumb_url from public.bazar_products where id = '30000000-0000-4000-8000-000000000001') <> '' then
    raise exception 'FAIL IMG-03: stale thumbnail kept after the image changed';
  end if;
  perform public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_product', gen_random_uuid(),
    jsonb_build_object('products', jsonb_build_array(jsonb_build_object('id', '30000000-0000-4000-8000-000000000001',
      'set', jsonb_build_object('title', 'Solo título')))), 'título');
  raise notice 'PASS IMG-03 changing a product image clears its thumbnail (regenerated by the owner, never stale)';
end $$;
rollback;

-- ===========================================================================
-- C6 / M-01: no direct owner writes; paid changes only through the charged RPC; free operations through RPCs.
-- ===========================================================================
-- PAY-01 every direct write path of the owner is closed (businesses, products, categories, internal apply step).
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ declare stmt text; begin
  foreach stmt in array array[
    'update public.bazar_businesses set name = ''Gratis'' where id = ''10000000-0000-4000-8000-000000000001''',
    'update public.bazar_businesses set is_listed = false where id = ''10000000-0000-4000-8000-000000000001''',
    'insert into public.bazar_products (business_id, title, price_cup) values (''10000000-0000-4000-8000-000000000001'', ''Gratis'', 1)',
    'update public.bazar_products set price_cup = 1 where id = ''30000000-0000-4000-8000-000000000001''',
    'delete from public.bazar_products where id = ''30000000-0000-4000-8000-000000000001''',
    'insert into public.bazar_store_categories (business_id, name) values (''10000000-0000-4000-8000-000000000001'', ''Gratis'')',
    'update public.bazar_store_categories set name = ''Gratis'' where id = ''20000000-0000-4000-8000-000000000001''',
    'delete from public.bazar_store_categories where id = ''20000000-0000-4000-8000-000000000001''',
    'select public.bazar__apply_changes(''10000000-0000-4000-8000-000000000001'', ''{"business":{"name":"Gratis"}}'')',
    'select public.bazar__validate_changes(''save_info'', ''{}'')',
    'select public.bazar__record_operation(gen_random_uuid(), ''{}'', null)',
    'select public.bazar__claim_undo(''10000000-0000-4000-8000-000000000001'', gen_random_uuid(), gen_random_uuid())'] loop
    begin execute stmt; raise exception 'FAIL PAY-01: allowed: %', stmt;
    exception when insufficient_privilege then null; end;
  end loop;
  if (select baz_credits from public.bazar_businesses where id = '10000000-0000-4000-8000-000000000001') <> 7000 then raise exception 'FAIL PAY-01: balance changed'; end if;
  raise notice 'PASS PAY-01 direct owner writes and internal apply/validate/record/claim steps denied (no free paid edits)';
end $$;
rollback;

-- PAY-02 paid operations charge the server tariff once, write the ledger and apply atomically (save_info, save_category, save_product).
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ declare r jsonb; op uuid := gen_random_uuid(); n int; begin
  r := public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_info', op, '{"business":{"name":"Nombre pagado"}}', 'pay-02');
  r := public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_info', op, '{"business":{"name":"Nombre pagado"}}', 'pay-02');
  if not (r->>'replayed')::boolean then raise exception 'FAIL PAY-02: retry charged again'; end if;
  r := public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_category', gen_random_uuid(), '{"categories":[{"set":{"name":"Nueva"}}]}', 'pay-02');
  r := public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_product', gen_random_uuid(), '{"products":[{"set":{"title":"Nuevo","price_cup":10}}]}', 'pay-02');
  if (select baz_credits from public.bazar_businesses where id = '10000000-0000-4000-8000-000000000001') <> 6970 then raise exception 'FAIL PAY-02: expected 3 x 10 BAZ'; end if;
  if (select name from public.bazar_businesses where id = '10000000-0000-4000-8000-000000000001') <> 'Nombre pagado' then raise exception 'FAIL PAY-02: not applied'; end if;
  select count(*) into n from public.bazar_credit_ledger where business_id = '10000000-0000-4000-8000-000000000001' and amount_cup = -10 and wallet = 'baz';
  if n <> 3 then raise exception 'FAIL PAY-02: % ledger rows', n; end if;
  -- A change that is not allowed for the action is rejected before any debit.
  begin
    perform public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'agent_stock', gen_random_uuid(), '{"products":[{"id":"30000000-0000-4000-8000-000000000001","set":{"price_cup":1}}]}', 'pay-02');
    raise exception 'FAIL PAY-02: price change through agent_stock';
  exception when invalid_parameter_value then null; end;
  if (select baz_credits from public.bazar_businesses where id = '10000000-0000-4000-8000-000000000001') <> 6970 then raise exception 'FAIL PAY-02: charged for a rejected change'; end if;
  raise notice 'PASS PAY-02 paid edits: server tariff, one ledger row each, idempotent retry, disallowed fields rejected before debit';
end $$;
rollback;

-- PAY-03 free stock +1/-1: one unit only, never negative, ownership, no charge, unlimited handling.
begin;
update public.bazar_products set stock_qty = 1 where id = '30000000-0000-4000-8000-000000000001';
set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ declare r jsonb; begin
  r := public.bazar_adjust_stock('30000000-0000-4000-8000-000000000001', -1);
  r := public.bazar_adjust_stock('30000000-0000-4000-8000-000000000001', -1);
  if (r->>'stock_qty')::int <> 0 then raise exception 'FAIL PAY-03: stock went below zero %', r; end if;
  r := public.bazar_adjust_stock('30000000-0000-4000-8000-000000000001', 1);
  if (r->>'stock_qty')::int <> 1 then raise exception 'FAIL PAY-03: +1'; end if;
  perform pg_temp.expect_error($q$select public.bazar_adjust_stock('30000000-0000-4000-8000-000000000001', 50)$q$, '22023', 'una unidad', 'PAY-03 large delta');
  perform pg_temp.expect_error($q$select public.bazar_adjust_stock('30000000-0000-4000-8000-000000000001', -50)$q$, '22023', 'una unidad', 'PAY-03 large negative');
  perform pg_temp.expect_error($q$select public.bazar_adjust_stock('30000000-0000-4000-8000-000000000002', 1)$q$, '42501', 'no encontrado', 'PAY-03 cross-owner');
  perform pg_temp.expect_error($q$select public.bazar_adjust_stock('30000000-0000-4000-8000-000000000005', 1)$q$, '22023', 'no controla', 'PAY-03 unlimited without start value');
  perform pg_temp.expect_error($q$select public.bazar_adjust_stock('30000000-0000-4000-8000-000000000005', 1, 5000)$q$, '22023', 'no controla', 'PAY-03 arbitrary start value');
  r := public.bazar_adjust_stock('30000000-0000-4000-8000-000000000005', 1, 1);
  if (r->>'stock_qty')::int <> 1 then raise exception 'FAIL PAY-03: unlimited start'; end if;
  if (select baz_credits from public.bazar_businesses where id = '10000000-0000-4000-8000-000000000001') <> 7000 then raise exception 'FAIL PAY-03: free operation charged'; end if;
  raise notice 'PASS PAY-03 stock +1/-1 free, clamped at 0, single unit only, ownership enforced';
end $$;
reset role; set local role anon;
do $$ begin perform public.bazar_adjust_stock('30000000-0000-4000-8000-000000000001', 1); raise exception 'FAIL PAY-03: anon adjusted stock';
exception when insufficient_privilege then null; end $$;
rollback;

-- PAY-04 free deletes with ownership; category delete keeps products (category set to NULL).
begin;
update public.bazar_products set store_category_id = '20000000-0000-4000-8000-000000000001' where id = '30000000-0000-4000-8000-000000000005';
set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000002');
do $$ begin
  perform pg_temp.expect_error($q$select public.bazar_delete_product('30000000-0000-4000-8000-000000000001')$q$, '42501', 'no encontrado', 'PAY-04 cross-owner product');
  perform pg_temp.expect_error($q$select public.bazar_delete_category('20000000-0000-4000-8000-000000000001')$q$, '42501', 'no encontrada', 'PAY-04 cross-owner category');
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ begin
  perform public.bazar_delete_category('20000000-0000-4000-8000-000000000001');
  perform public.bazar_delete_product('30000000-0000-4000-8000-000000000004');
  if exists (select 1 from public.bazar_products where id = '30000000-0000-4000-8000-000000000004') then raise exception 'FAIL PAY-04: product not deleted'; end if;
  if (select store_category_id from public.bazar_products where id = '30000000-0000-4000-8000-000000000005') is not null then raise exception 'FAIL PAY-04: product lost with category'; end if;
  if (select baz_credits from public.bazar_businesses where id = '10000000-0000-4000-8000-000000000001') <> 7000 then raise exception 'FAIL PAY-04: free delete charged'; end if;
  raise notice 'PASS PAY-04 product/category delete free, ownership enforced, products survive category delete';
end $$;
rollback;

-- PAY-05 admin flags: admin only; owners cannot verify or reactivate themselves.
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ begin
  perform pg_temp.expect_error($q$select public.bazar_admin_set_business_flags('10000000-0000-4000-8000-000000000001', true, null)$q$, '42501', 'administración', 'PAY-05 owner verify');
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
do $$ declare r jsonb; begin
  r := public.bazar_admin_set_business_flags('10000000-0000-4000-8000-000000000001', true, 'suspendido');
  if not (r->>'verified')::boolean or r->>'status' <> 'suspendido' then raise exception 'FAIL PAY-05: %', r; end if;
  perform pg_temp.expect_error($q$select public.bazar_admin_set_business_flags('10000000-0000-4000-8000-000000000001', null, 'pausado')$q$, '22023', 'no permitido', 'PAY-05 status');
  raise notice 'PASS PAY-05 admin-only verify/suspend RPC';
end $$;
rollback;

-- ===========================================================================
-- L-03: an operation_id of business A can never be reused (charged, credited or undone) for business B.
-- ===========================================================================
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
do $$ declare r jsonb; b public.bazar_businesses; begin
  r := public.bazar_charge_action('10000000-0000-4000-8000-000000000001', 'save_info', '63000000-0000-4000-8000-000000000001', 'l-03');
  perform pg_temp.expect_error($q$select public.bazar_charge_action('10000000-0000-4000-8000-000000000002', 'save_info', '63000000-0000-4000-8000-000000000001', 'l-03')$q$, '22023', 'utilizada', 'L-03 charge_action cross-business');
  b := public.bazar_admin_apply_credit('10000000-0000-4000-8000-000000000001', 100, 'bazr', '63000000-0000-4000-8000-000000000002', null, '', 'l-03');
  perform pg_temp.expect_error($q$select public.bazar_admin_apply_credit('10000000-0000-4000-8000-000000000002', 100, 'bazr', '63000000-0000-4000-8000-000000000002', null, '', 'l-03')$q$, '22023', 'utilizada', 'L-03 admin_apply_credit cross-business');
  perform pg_temp.expect_error($q$select public.bazar_admin_apply_credit('10000000-0000-4000-8000-000000000002', 100, 'bazr', '63000000-0000-4000-8000-000000000001', null, '', 'l-03')$q$, '22023', 'utilizada', 'L-03 credit reusing a charge id of another business');
  r := public.bazar_apply_paid_changes('10000000-0000-4000-8000-000000000001', 'save_info', '63000000-0000-4000-8000-000000000003', '{"business":{"name":"L03"}}', 'l-03');
  perform pg_temp.expect_error($q$select public.bazar_undo_operation('10000000-0000-4000-8000-000000000002', '63000000-0000-4000-8000-000000000003', gen_random_uuid())$q$, '22023', 'no se puede deshacer', 'L-03 undo of A operation through B');
  r := public.bazar_undo_operation('10000000-0000-4000-8000-000000000001', '63000000-0000-4000-8000-000000000003', '63000000-0000-4000-8000-000000000004');
  perform pg_temp.expect_error($q$select public.bazar_undo_operation('10000000-0000-4000-8000-000000000002', '63000000-0000-4000-8000-000000000003', '63000000-0000-4000-8000-000000000004')$q$, '22023', '', 'L-03 undo id of A replayed for B');
  if (select baz_credits from public.bazar_businesses where id = '10000000-0000-4000-8000-000000000002') <> 7000
     or (select bazr_credits from public.bazar_businesses where id = '10000000-0000-4000-8000-000000000002') <> 700 then raise exception 'FAIL L-03: business B balance changed'; end if;
  if exists (select 1 from public.bazar_wallet_operations where business_id = '10000000-0000-4000-8000-000000000002') then raise exception 'FAIL L-03: operation recorded for B'; end if;
  raise notice 'PASS L-03 operation ids are bound to their business (charge, admin credit, undo)';
end $$;
rollback;

-- ===========================================================================
-- C2 / H-02: transition. Calls of the PREVIOUS SPA/Edge (contract 1) fail closed against the new schema.
-- ===========================================================================
-- TRN-01 v1 RPC calls exactly as the previous SPA sent them (named arguments, like PostgREST): no function, no effect.
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ begin
  perform pg_temp.expect_error($q$select public.bazar_consume_baz(p_business_id => '10000000-0000-4000-8000-000000000001', p_amount => 1, p_action => 'save_product', p_note => 'v1')$q$, '42883', 'does not exist', 'TRN-01 consume_baz v1');
  perform pg_temp.expect_error($q$select public.bazar_request_recharge(p_business_id => '10000000-0000-4000-8000-000000000001', p_amount_cup => 100, p_cycle_id => 'tokens_bazr', p_note => '', p_wallet => 'bazr')$q$, '42883', 'does not exist', 'TRN-01 request_recharge v1');
  if (select baz_credits from public.bazar_businesses where id = '10000000-0000-4000-8000-000000000001') <> 7000
     or exists (select 1 from public.bazar_credit_ledger where business_id = '10000000-0000-4000-8000-000000000001') then raise exception 'FAIL TRN-01: v1 call had an effect'; end if;
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
do $$ begin
  perform pg_temp.expect_error($q$select public.bazar_admin_apply_credit(p_business_id => '10000000-0000-4000-8000-000000000001', p_amount_cup => 100, p_cycle_id => 'tokens_bazr', p_note => '', p_request_id => null, p_wallet => 'bazr')$q$, '42883', 'does not exist', 'TRN-01 admin_apply_credit v1');
  perform pg_temp.expect_error($q$select public.bazar_admin_set_wallets(p_business_id => '10000000-0000-4000-8000-000000000001', p_bazr => 1, p_baz => 1, p_note => 'v1')$q$, '42883', 'does not exist', 'TRN-01 admin_set_wallets v1');
end $$;
reset role; set local role anon;
do $$ begin
  perform pg_temp.expect_error($q$select public.bazar_place_order(p_business_id => '10000000-0000-4000-8000-000000000001', p_customer_name => 'Old tab', p_customer_phone => '+53 5555 0000', p_fulfillment => 'recogida', p_delivery_address => '', p_notes => '', p_items => '[{"productId":"30000000-0000-4000-8000-000000000005","title":"x","qty":1,"priceCup":0}]', p_total_cup => 0)$q$, '42883', 'does not exist', 'TRN-01 place_order v1');
  begin perform 1 from public.bazar_businesses limit 1; raise exception 'FAIL TRN-01: v1 storefront read of bazar_businesses';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.bazar_orders) or exists (select 1 from public.bazar_wallet_operations) then raise exception 'FAIL TRN-01: v1 calls left rows'; end if;
  raise notice 'PASS TRN-01 v1 SPA calls (consume_baz, recharge, admin credit/set, priced checkout, direct read) fail closed without effect';
end $$;
rollback;

-- TRN-02 the previous Edge Function inserted businesses and balances directly as service_role: blocked by the database.
begin;
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-4000-8000-0000000000e1', 'old-edge@test.invalid', now());
set local role service_role;
do $$ begin
  insert into public.bazar_businesses (owner_id, slug, name, bazr_credits, baz_credits, credits_cup, active_until)
  values ('00000000-0000-4000-8000-0000000000e1', 'old-edge-store', 'Old edge', 75000, 750000, 75000, now() + interval '750 days');
  raise exception 'FAIL TRN-02: old Edge direct business insert accepted';
exception when sqlstate 'PT426' then raise notice 'PASS TRN-02 direct business inserts by service_role (previous Edge) rejected; no bonus outside provisioning';
end $$;
reset role; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ begin
  insert into public.bazar_businesses (owner_id, slug, name) values ('00000000-0000-4000-8000-000000000001', 'x-owner', 'x');
  raise exception 'FAIL TRN-02: owner insert accepted';
exception when insufficient_privilege or sqlstate 'PT426' then null;
end $$;
rollback;

-- TRN-03 accounts auto-confirmed by the previous Edge AFTER the cutover cannot provision (no unverified business/bonus);
-- verified accounts created after the cutover and accounts without the old marker are unaffected.
begin;
insert into auth.users (id, email, email_confirmed_at, created_at, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000e2', 'autoconfirmed@test.invalid', now(), now(), '{"role":"bazar_merchant","full_name":"x"}'),
  ('00000000-0000-4000-8000-0000000000e3', 'verified-later@test.invalid', now() + interval '3 minutes', now(), '{"full_name":"y","terms_version":"2026-12-01"}'),
  ('00000000-0000-4000-8000-0000000000e4', 'old-before@test.invalid', now() - interval '20 days', now() - interval '20 days', '{"role":"bazar_merchant"}');
update public.bazar_migration_markers set applied_at = now() - interval '1 day' where name = 'registration_v2';
set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-0000000000e2');
do $$ begin
  perform pg_temp.provision('70000000-0000-4000-8000-0000000000e2', '{"name":"Cuenta sin verificar","phone":"+53 5555 1111"}');
  raise exception 'FAIL TRN-03: auto-confirmed old-Edge account provisioned';
exception when insufficient_privilege then
  if sqlerrm not like 'No pudimos verificar el correo%' then raise exception 'FAIL TRN-03: wrong error %', sqlerrm; end if;
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e3');
do $$ begin
  if (pg_temp.provision('70000000-0000-4000-8000-0000000000e3', '{"name":"Cuenta verificada","phone":"+53 5555 2222"}') ->> 'baz_credits')::numeric <> 7000 then
    raise exception 'FAIL TRN-03: verified account did not receive the standard welcome balance'; end if;
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e4');
do $$ begin
  if (pg_temp.provision('70000000-0000-4000-8000-0000000000e4', '{"name":"Cuenta antigua","phone":"+53 5555 3333"}') ->> 'id') is null then
    raise exception 'FAIL TRN-03: pre-cutover account blocked'; end if;
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.bazar_businesses where owner_id = '00000000-0000-4000-8000-0000000000e2')
     or exists (select 1 from public.bazar_welcome_grants where owner_id = '00000000-0000-4000-8000-0000000000e2') then raise exception 'FAIL TRN-03: business or bonus for unverified account'; end if;
  if (select count(*) from public.bazar_businesses where owner_id in ('00000000-0000-4000-8000-0000000000e3', '00000000-0000-4000-8000-0000000000e4')) <> 2 then raise exception 'FAIL TRN-03: legitimate accounts blocked'; end if;
  raise notice 'PASS TRN-03 old-Edge auto-confirmed accounts after cutover rejected; verified and pre-cutover accounts provision normally';
end $$;
rollback;

-- TRN-04 the current SPA can read the contract version (no data, no table access).
begin; set local role anon;
do $$ declare c jsonb := public.bazar_api_contract(); begin
  if (c->>'contract')::int <> 2 or (c->>'min_client')::int <> 2 then raise exception 'FAIL TRN-04: contract %', c; end if;
  begin perform 1 from public.bazar_api_contract; raise exception 'FAIL TRN-04: anon reads contract table';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS TRN-04 contract version readable by the SPA (contract 2, min_client 2)';
end $$;
rollback;

-- ===========================================================================
-- L-06 view counter cap, L-07 legacy cleanup
-- ===========================================================================
-- VIEW-01 anonymous view inflation is capped per store and minute; unknown slugs are ignored; other stores unaffected.
begin;
update public.bazar_view_limits set per_minute = 5;
delete from public.bazar_view_windows;
create temp table v0 as select id, views_count from public.bazar_businesses;
grant select on v0 to anon;
set local role anon;
do $$ begin
  for i in 1..40 loop perform public.bazar_increment_view('test-store-one'); end loop;
  perform public.bazar_increment_view('TEST-STORE-TWO ');
  perform public.bazar_increment_view('no-such-store');
  perform public.bazar_increment_view(null);
end $$;
reset role;
do $$ begin
  if (select b.views_count - v0.views_count from public.bazar_businesses b join v0 using (id) where id = '10000000-0000-4000-8000-000000000001') <> 5 then
    raise exception 'FAIL VIEW-01: cap not applied'; end if;
  if (select b.views_count - v0.views_count from public.bazar_businesses b join v0 using (id) where id = '10000000-0000-4000-8000-000000000002') <> 1 then
    raise exception 'FAIL VIEW-01: other store not counted independently'; end if;
  if (select sum(b.views_count - v0.views_count) from public.bazar_businesses b join v0 using (id)) <> 6 then raise exception 'FAIL VIEW-01: unexpected increments'; end if;
  raise notice 'PASS VIEW-01 40 anonymous views in one minute counted as 5 (cap); other store counted separately; unknown/null slug ignored';
end $$;
set local role anon;
do $$ begin
  begin perform 1 from public.bazar_view_windows; raise exception 'FAIL VIEW-01: anon reads view windows'; exception when insufficient_privilege then null; end;
  begin update public.bazar_view_limits set per_minute = 10000; raise exception 'FAIL VIEW-01: anon changes the cap'; exception when insufficient_privilege then null; end;
end $$;
rollback;

-- STOCK-01 legacy negative stock repaired once with an audit trail; checks validated; stock never negative.
do $$ begin
  if (select stock_qty from public.bazar_products where id = '30000000-0000-4000-8000-0000000000f1') <> 0 then raise exception 'FAIL STOCK-01: negative stock not repaired'; end if;
  if (select count(*) from public.bazar_data_repairs where row_id = '30000000-0000-4000-8000-0000000000f1') <> 1 then
    raise exception 'FAIL STOCK-01: repairs not logged exactly once (migrations ran twice)'; end if;
  if exists (select 1 from public.bazar_data_repairs where row_id = '30000000-0000-4000-8000-0000000000f1' and (old_value <> '-2' or new_value <> '0')) then raise exception 'FAIL STOCK-01: audit values'; end if;
  if exists (select 1 from pg_constraint where conname in ('bazar_products_stock_nonnegative', 'bazar_products_price_nonnegative') and not convalidated) then
    raise exception 'FAIL STOCK-01: checks not validated'; end if;
  begin update public.bazar_products set stock_qty = -1 where id = '30000000-0000-4000-8000-0000000000f1'; raise exception 'FAIL STOCK-01: negative stock accepted';
  exception when check_violation then null; end;
  raise notice 'PASS STOCK-01 legacy stock -2 -> 0, logged once in bazar_data_repairs; both checks validated; negative stock rejected';
end $$;
