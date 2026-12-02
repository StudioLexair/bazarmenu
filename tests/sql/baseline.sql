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
