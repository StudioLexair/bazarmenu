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
  perform public.bazar_consume_baz('10000000-0000-4000-8000-000000000001', 1, 'test');
  raise exception 'FAIL RPC-02: e-mail bypass consume';
exception when insufficient_privilege then raise notice 'PASS RPC-02 e-mail bypass removed (consume)';
end $$;
do $$ begin
  perform public.bazar_request_recharge('10000000-0000-4000-8000-000000000001', 100);
  raise exception 'FAIL RPC-02: e-mail bypass recharge';
exception when insufficient_privilege then raise notice 'PASS RPC-02 e-mail bypass removed (recharge)';
end $$;
select set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '{"email":"studio.lexair@gmail.com"}', true);
do $$ begin
  perform public.bazar_consume_baz('10000000-0000-4000-8000-000000000001', 1, 'test');
  raise exception 'FAIL RPC-02: null uid consume';
exception when insufficient_privilege then raise notice 'PASS RPC-02 null uid fails closed';
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-000000000003');
do $$ declare b public.bazar_businesses; begin
  b := public.bazar_consume_baz('10000000-0000-4000-8000-000000000001', 10, 'admin-test');
  if b.baz_credits <> 6990 then raise exception 'FAIL RPC-02: admin consume result %', b.baz_credits; end if;
  begin perform public.bazar_consume_baz(b.id, 'NaN'::numeric, 'x'); raise exception 'FAIL RPC-02: NaN accepted';
  exception when invalid_parameter_value then null; end;
  raise notice 'PASS RPC-02 admin role authorized, invalid amount rejected';
end $$;
rollback;

-- RPC-03 grants: no TRUNCATE/REFERENCES/TRIGGER for API roles, no anon wallet RPCs, fixed search_path.
do $$ declare r record; begin
  for r in select c.relname, g.rolname, p.priv from pg_class c join pg_namespace n on n.oid=c.relnamespace
             cross join (values ('anon'),('authenticated')) g(rolname) cross join (values ('TRUNCATE'),('REFERENCES'),('TRIGGER')) p(priv)
            where n.nspname='public' and c.relkind in ('r','v') and has_table_privilege(g.rolname, c.oid, p.priv) loop
    raise exception 'FAIL RPC-03: % has % on %', r.rolname, r.priv, r.relname;
  end loop;
  if has_function_privilege('anon','public.bazar_sync_permanence(uuid)','EXECUTE')
     or has_function_privilege('anon','public.bazar_consume_baz(uuid,numeric,text,text)','EXECUTE')
     or has_function_privilege('anon','public.bazar_admin_set_wallets(uuid,numeric,numeric,text)','EXECUTE')
  then raise exception 'FAIL RPC-03: anon can execute wallet RPC'; end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef
             and not coalesce(p.proconfig,'{}') @> array['search_path=pg_catalog, public, pg_temp'])
  then raise exception 'FAIL RPC-03: SECURITY DEFINER without fixed search_path'; end if;
  raise notice 'PASS RPC-03 grants and search_path';
end $$;

-- RPC-04 owner product update still works with trigger functions revoked from API roles.
begin; set local role authenticated; select pg_temp.as_user('00000000-0000-4000-8000-000000000001');
do $$ begin
  update public.bazar_products set title='Last item (edited)' where id='30000000-0000-4000-8000-000000000001';
  if not found then raise exception 'FAIL RPC-04: owner update failed'; end if;
  update public.bazar_products set title='hijack' where id='30000000-0000-4000-8000-000000000002';
  if found then raise exception 'FAIL RPC-04: cross-owner update'; end if;
  raise notice 'PASS RPC-04 owner CRUD with triggers';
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
  r2 := public.bazar_place_order('10000000-0000-4000-8000-000000000001','Buyer','+53 5555 5555','recogida','','',
    '[{"productId":"30000000-0000-4000-8000-000000000001","qty":1,"variant":"M"}]','40000000-0000-4000-8000-000000000001');
  if r2->>'order_id' <> r->>'order_id' or not (r2->>'replayed')::boolean then raise exception 'FAIL ORD-01: replay created new order'; end if;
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
