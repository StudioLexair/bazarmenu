-- Success here means vulnerabilities REPRODUCED, not a secure application.
begin;
set local role anon;
do $$ begin
 if (select billing_json->>'tax_id' from public.bazar_businesses where slug='test-store-one') <> 'PRIVATE-ONE' then raise exception 'Unexpected baseline: public billing exposure not reproduced'; end if;
 raise notice 'BASELINE VULNERABLE: anon can read billing_json and balances';
end $$;
rollback;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$ declare b public.bazar_businesses; begin
 b:=public.bazar_sync_permanence('10000000-0000-4000-8000-000000000001');
 if b.owner_id<>'00000000-0000-4000-8000-000000000001' or b.bazr_credits<>500 then raise exception 'Unexpected baseline: cross-tenant sync not reproduced'; end if;
 if not has_table_privilege(current_user,'public.bazar_agent_settings','TRUNCATE') then raise exception 'Unexpected baseline: TRUNCATE grant absent'; end if;
 raise notice 'BASELINE VULNERABLE: cross-owner wallet sync and authenticated TRUNCATE';
end $$;
rollback;
begin;
set local role anon;
do $$ declare v_id uuid; begin
 v_id:=public.bazar_place_order('10000000-0000-4000-8000-000000000001','Buyer','1234567','recogida','','','[{"productId":"30000000-0000-4000-8000-000000000001","qty":999,"priceCup":0}]',0);
 if v_id is null then raise exception 'Unexpected baseline: tampered order not reproduced'; end if;
 raise notice 'BASELINE VULNERABLE: untrusted order total, no stock validation';
end $$;
rollback;
-- FIN-01/02/03 wallet ledger defects on the original schema.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
do $$ declare b public.bazar_businesses; begin
 b:=public.bazar_admin_set_wallets('10000000-0000-4000-8000-000000000001',800,6500,'baseline');
 if (select amount_cup from public.bazar_credit_ledger where business_id=b.id and kind='ajuste_admin') is distinct from 800::numeric then raise exception 'Unexpected baseline: adjustment delta recorded'; end if;
 if exists (select 1 from public.bazar_credit_ledger where business_id=b.id and kind='ajuste_admin' and wallet='baz') then raise exception 'Unexpected baseline: BAZ adjustment recorded'; end if;
 raise notice 'BASELINE VULNERABLE FIN-01: admin adjustment logs the final balance (800) instead of +100 BAZR and no -500 BAZ row';
end $$;
rollback;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$ declare b public.bazar_businesses; i int; begin
 perform public.bazar_consume_baz('10000000-0000-4000-8000-000000000001',0.01,'agent_catalog','retry');
 b:=public.bazar_consume_baz('10000000-0000-4000-8000-000000000001',0.01,'agent_catalog','retry');
 if b.baz_credits <> 6999.98 then raise exception 'Unexpected baseline: consume result %', b.baz_credits; end if;
 for i in 1..5 loop perform public.bazar_request_recharge('10000000-0000-4000-8000-000000000001',100); end loop;
 if (select count(*) from public.bazar_credit_ledger where kind='solicitud_recarga' and status='pendiente') <> 5 then raise exception 'Unexpected baseline: pending requests capped'; end if;
 raise notice 'BASELINE VULNERABLE FIN-02/03: client-chosen price (0.01 for a 150 BAZ action), retries debit twice, 5 identical pending recharge requests accepted';
end $$;
rollback;
