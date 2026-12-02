-- BAZAR MENU | Post-reset verification (READ-ONLY; runs inside a read-only transaction).
-- Detects whether it is connected to the CORE or the SERVICES database and checks that no Bazar user data is left,
-- that RLS is still enabled on every Bazar table and that the structure is intact. Raises one error listing every
-- failure, otherwise prints "BAZAR RESET VERIFY OK". Run right after the reset, BEFORE recreating the admin account
-- (the admin sign-up legitimately creates a user, a profile and a business):
--   psql "$DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -v expected_fp_structure=<md5> \
--        -f infra/bazar/reset/bazar-reset-verify.sql
-- expected_fp_structure is MANDATORY: the approved value from the runbook (core after 001→007, services unchanged),
-- cross-checked with the one printed by the reset. Missing or different → FAIL (rc 3), never a silent pass.
-- On a database migrated 001→007 also run infra/bazar/verify-security-invariants.sql.
\set ON_ERROR_STOP on
\if :{?expected_fp_structure}
\else
  do $abort$ begin raise exception 'FAIL: pass -v expected_fp_structure=<md5> (mandatory; see docs/BAZAR-FINAL-RECOVERY-RUNBOOK.md)'; end $abort$;
\endif
begin transaction read only;

\echo '== structure fingerprint'
\set fp_prefix now_
\ir structure-fingerprint.sql
select (:'now_fp_structure' = :'expected_fp_structure') as fp_ok \gset
\if :fp_ok
  \echo 'PASS structure fingerprint equals the expected value'
\else
  \echo 'expected:' :expected_fp_structure 'found:' :now_fp_structure
  do $abort$ begin raise exception 'FAIL: structure fingerprint differs from the expected value'; end $abort$;
\endif

do $verify$
declare
  v_kind text;
  v_t text;
  v_n bigint;
  v_bad text := '';
  v_must_be_empty text[];
  v_required_fn text[];
begin
  if to_regclass('public.bazar_businesses') is not null then
    v_kind := 'core';
    v_must_be_empty := array['public.profiles', 'public.bazar_businesses', 'public.bazar_products',
      'public.bazar_store_categories', 'public.bazar_orders', 'public.bazar_order_events', 'public.bazar_credit_ledger',
      'public.bazar_wallet_exchanges', 'public.bazar_wallet_operations', 'public.bazar_wallet_baselines',
      'public.bazar_agent_settings', 'public.bazar_view_windows', 'public.bazar_provisioning_requests',
      'public.bazar_terms_acceptances', 'public.bazar_welcome_grants', 'public.bazar_signup_attempts',
      'public.bazar_data_repairs', 'auth.users', 'auth.identities', 'auth.sessions', 'auth.refresh_tokens',
      'auth.mfa_factors', 'auth.one_time_tokens', 'auth.flow_state'];
    -- Functions present both in the original schema and after 001→007.
    -- (bazar_consume_baz is intentionally absent after 001→007: replaced by bazar_charge_action.)
    v_required_fn := array['is_admin', 'bazar_place_order', 'bazar_exchange_wallets', 'bazar_request_recharge',
      'bazar_admin_apply_credit', 'bazar_increment_view', 'bazar_guard_business_update', 'set_updated_at'];
  elsif to_regclass('public.bazar_onboarding_events') is not null then
    v_kind := 'services';
    v_must_be_empty := array['public.bazar_onboarding_events', 'public.bazar_support_tickets',
      'public.bazar_support_messages'];
    v_required_fn := array['bazar_create_support_ticket'];
  else
    raise exception 'FAIL: not a Bazar database (neither core nor services tables found)';
  end if;
  raise notice 'database kind: %', v_kind;

  foreach v_t in array v_must_be_empty loop
    if to_regclass(v_t) is not null then
      execute format('select count(*) from %s', v_t) into v_n;
      raise notice '% %: %', case when v_n = 0 then 'PASS' else 'FAIL' end, v_t, v_n;
      if v_n <> 0 then v_bad := v_bad || format(' %s=%s', v_t, v_n); end if;
    end if;
  end loop;

  if v_kind = 'core' then
    if to_regclass('public.bazar_order_limits') is not null then
      execute 'select count(*) from public.bazar_order_limits where scope <> ''global''' into v_n;
      if v_n <> 0 then v_bad := v_bad || format(' bazar_order_limits(per-business)=%s', v_n); end if;
      execute 'select count(*) from public.bazar_order_limits where scope = ''global''' into v_n;
      if v_n <> 1 then v_bad := v_bad || format(' bazar_order_limits(global)=%s (expected 1)', v_n); end if;
    end if;
    if to_regclass('storage.objects') is not null then
      execute 'select count(*) from storage.objects' into v_n;
      if v_n <> 0 then v_bad := v_bad || format(' storage.objects=%s', v_n); end if;
    end if;
  end if;

  -- RLS must still be enabled on every Bazar table (and profiles).
  for v_t in
    select c.oid::regclass::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and (c.relname like 'bazar\_%' or c.relname = 'profiles')
      and not c.relrowsecurity
  loop
    v_bad := v_bad || format(' RLS-disabled:%s', v_t);
  end loop;

  foreach v_t in array v_required_fn loop
    if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                   where n.nspname = 'public' and p.proname = v_t) then
      v_bad := v_bad || format(' missing-function:%s', v_t);
    end if;
  end loop;

  if v_bad <> '' then
    raise exception 'BAZAR RESET VERIFY FAILED:%', v_bad;
  end if;
  raise notice 'BAZAR RESET VERIFY OK (%)', v_kind;
end
$verify$;

rollback;
\echo 'BAZAR RESET VERIFY OK'
