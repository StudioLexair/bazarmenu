-- BAZAR MENU | Controlled data reset — CORE project (Bazar users, businesses, catalogue, orders, wallets, histories).
--
-- DESTRUCTIVE. Production use requires ALL of:
--   1. a verified backup taken minutes before (pg_dump -Fc + disposable restore + per-table md5), see
--      docs/BAZAR-RESET-AND-VALIDATION-REPORT.md §4 and §5;
--   2. the deployment window authorised by the owner, AFTER migrations 001→007 and the new bazar-merchant Edge Function
--      are deployed (the old Edge v2 auto-confirms sign-ups: deleting the owner while it is live lets anyone claim the
--      e-mail without verification);
--   3. the expected inventory passed explicitly, so an unexpected state aborts instead of deleting more than approved:
--        psql "$CORE_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 \
--             -v expected_bazar_users=1 -v expected_bazar_businesses=1 -f infra/bazar/reset/bazar-reset-core.sql
--      Re-running after success is a no-op with -v expected_bazar_users=0 -v expected_bazar_businesses=0 (idempotent).
--
-- What it does, in ONE transaction (any failure rolls everything back):
--   * Bazar users = auth users that have a public.profiles row or own a public.bazar_businesses row. Only those are
--     deleted; any other auth user is left untouched and reported (the verify script then flags it for manual review).
--   * Deletes those auth.users rows. ON DELETE CASCADE removes profiles, businesses and every business-owned row
--     (products, categories, orders, order events, credit ledger, wallet exchanges/operations/baselines, agent settings,
--     view windows, provisioning requests) plus auth identities, sessions, MFA, one-time tokens.
--   * Deletes the auth rows that reference those users WITHOUT a foreign key (refresh_tokens.user_id is varchar,
--     flow_state.user_id, audit_log_entries actor), which a cascade would leave behind.
--   * Deletes Bazar history rows that are not FK-bound or are SET NULL (terms acceptances, welcome grants, sign-up
--     attempts, data-repair log, per-business order-limit overrides) — only in tables that exist (original or 001→007).
--   * Never: TRUNCATE, DDL, policy/grant/RLS changes, ALTER, other schemas' data, storage tables (Supabase blocks direct
--     storage deletes; any Bazar object aborts the run and must be removed with the Storage API first).
--   * Proves it: the structure fingerprint (functions, policies, RLS, grants, triggers, constraints) and the kept
--     configuration fingerprint must be identical before and after, otherwise it rolls back.
\set ON_ERROR_STOP on
\if :{?expected_bazar_users}
\else
  do $abort$ begin raise exception 'ABORT: pass -v expected_bazar_users=<n> (count approved in the impact report).'; end $abort$;
\endif
\if :{?expected_bazar_businesses}
\else
  do $abort$ begin raise exception 'ABORT: pass -v expected_bazar_businesses=<n> (count approved in the impact report).'; end $abort$;
\endif

begin;
set local lock_timeout = '10s';
set local statement_timeout = '300s';
select set_config('bazar_reset.expected_users', :'expected_bazar_users', true) as expected_users,
       set_config('bazar_reset.expected_businesses', :'expected_bazar_businesses', true) as expected_businesses;

\echo '== structure fingerprint BEFORE'
\set fp_prefix before_
\ir structure-fingerprint.sql

do $reset$
declare
  v_ids uuid[];
  v_expected_users int := nullif(current_setting('bazar_reset.expected_users'), '')::int;
  v_expected_biz int := nullif(current_setting('bazar_reset.expected_businesses'), '')::int;
  v_biz int;
  v_n bigint;
  v_t text;
  v_bad text := '';
  -- Tables emptied by the auth.users cascade: they must be empty afterwards (checked, never force-deleted).
  v_cascaded text[] := array['public.profiles', 'public.bazar_businesses', 'public.bazar_products',
    'public.bazar_store_categories', 'public.bazar_orders', 'public.bazar_order_events', 'public.bazar_credit_ledger',
    'public.bazar_wallet_exchanges', 'public.bazar_wallet_operations', 'public.bazar_wallet_baselines',
    'public.bazar_agent_settings', 'public.bazar_view_windows', 'public.bazar_provisioning_requests'];
  -- Bazar history tables without a cascading FK: emptied explicitly with DELETE (only if the table exists).
  v_history text[] := array['public.bazar_terms_acceptances', 'public.bazar_welcome_grants',
    'public.bazar_signup_attempts', 'public.bazar_data_repairs'];
begin
  if current_setting('transaction_read_only') = 'on' then
    raise exception 'ABORT: read-only transaction';
  end if;
  if to_regclass('public.bazar_businesses') is null or to_regclass('public.profiles') is null then
    raise exception 'ABORT: this is not the Bazar CORE database (public.bazar_businesses/profiles missing)';
  end if;
  if v_expected_users is null or v_expected_biz is null or v_expected_users < 0 or v_expected_biz < 0 then
    raise exception 'ABORT: expected_bazar_users / expected_bazar_businesses must be integers >= 0';
  end if;

  select coalesce(array_agg(distinct u.id order by u.id), '{}') into v_ids
  from auth.users u
  where exists (select 1 from public.profiles p where p.id = u.id)
     or exists (select 1 from public.bazar_businesses b where b.owner_id = u.id);
  select count(*) into v_biz from public.bazar_businesses;

  if cardinality(v_ids) <> v_expected_users or v_biz <> v_expected_biz then
    raise exception 'ABORT: inventory changed since the approved impact report (bazar users % / expected %, businesses % / expected %). Re-run the inventory and take a new verified backup.',
      cardinality(v_ids), v_expected_users, v_biz, v_expected_biz;
  end if;
  if exists (select 1 from public.bazar_businesses b where not (b.owner_id = any (v_ids))) then
    raise exception 'ABORT: a business is owned by a user outside the Bazar user set';
  end if;

  -- Storage: Supabase forbids direct DELETE on storage tables (storage.protect_delete). Refuse to continue while any
  -- object belongs to a Bazar user or lives in a Bazar bucket; remove those with the Storage API, then re-run.
  if to_regclass('storage.objects') is not null then
    execute 'select count(*) from storage.objects o where o.owner = any ($1) or o.owner_id = any ($2)
               or o.bucket_id in (select b.id from storage.buckets b where b.id ilike ''bazar%'' or b.name ilike ''bazar%'')'
      into v_n using v_ids, (select coalesce(array_agg(x::text), '{}') from unnest(v_ids) x);
    if v_n > 0 then
      raise exception 'ABORT: % Bazar storage object(s) present; delete them with the Storage API first', v_n;
    end if;
  end if;

  raise notice 'BAZAR RESET: % bazar user(s), % business(es) in scope', cardinality(v_ids), v_biz;
  foreach v_t in array v_cascaded || v_history || array['auth.identities', 'auth.sessions', 'auth.refresh_tokens'] loop
    if to_regclass(v_t) is not null then
      execute format('select count(*) from %s', v_t) into v_n;
      raise notice 'before  %: %', v_t, v_n;
    end if;
  end loop;

  -- 1. Auth rows that reference the users without a foreign key (a cascade would leave them behind).
  if to_regclass('auth.refresh_tokens') is not null then
    execute 'delete from auth.refresh_tokens where user_id = any ($1)'
      using (select coalesce(array_agg(x::text), '{}') from unnest(v_ids) x);
  end if;
  if to_regclass('auth.flow_state') is not null then
    execute 'delete from auth.flow_state where user_id = any ($1)' using v_ids;
  end if;
  if to_regclass('auth.audit_log_entries') is not null then
    execute 'delete from auth.audit_log_entries where payload ->> ''actor_id'' = any ($1)
               or payload -> ''traits'' ->> ''user_id'' = any ($1)'
      using (select coalesce(array_agg(x::text), '{}') from unnest(v_ids) x);
  end if;

  -- 2. The users themselves; FK cascades remove profiles, businesses and all business-owned rows.
  delete from auth.users where id = any (v_ids);
  get diagnostics v_n = row_count;
  raise notice 'deleted auth.users: %', v_n;

  -- 3. Bazar history rows not bound by a cascading FK (only tables that exist in this schema version).
  foreach v_t in array v_history loop
    if to_regclass(v_t) is not null then
      execute format('delete from %s', v_t);
      get diagnostics v_n = row_count;
      raise notice 'deleted %: %', v_t, v_n;
    end if;
  end loop;
  if to_regclass('public.bazar_order_limits') is not null then
    -- Per-business overrides only; the global row is configuration and is kept.
    execute 'delete from public.bazar_order_limits where scope <> ''global''';
    get diagnostics v_n = row_count;
    raise notice 'deleted public.bazar_order_limits (per-business overrides): %', v_n;
  end if;

  -- 4. Post-conditions inside the transaction.
  foreach v_t in array v_cascaded || v_history loop
    if to_regclass(v_t) is not null then
      execute format('select count(*) from %s', v_t) into v_n;
      if v_n <> 0 then v_bad := v_bad || format(' %s=%s', v_t, v_n); end if;
    end if;
  end loop;
  select count(*) into v_n from auth.users where id = any (v_ids);
  if v_n <> 0 then v_bad := v_bad || format(' auth.users(bazar)=%s', v_n); end if;
  foreach v_t in array array['auth.identities', 'auth.sessions', 'auth.mfa_factors', 'auth.one_time_tokens'] loop
    if to_regclass(v_t) is not null then
      execute format('select count(*) from %s where user_id = any ($1)', v_t) into v_n using v_ids;
      if v_n <> 0 then v_bad := v_bad || format(' %s=%s', v_t, v_n); end if;
    end if;
  end loop;
  if to_regclass('auth.refresh_tokens') is not null then
    execute 'select count(*) from auth.refresh_tokens where user_id = any ($1)' into v_n
      using (select coalesce(array_agg(x::text), '{}') from unnest(v_ids) x);
    if v_n <> 0 then v_bad := v_bad || format(' auth.refresh_tokens=%s', v_n); end if;
  end if;
  if v_bad <> '' then
    raise exception 'ABORT (rolled back): rows left after reset:%', v_bad;
  end if;

  select count(*) into v_n from auth.users;
  if v_n <> 0 then
    raise notice 'NOTICE: % non-Bazar auth user(s) left untouched (no profile, no business) — review manually', v_n;
  end if;
end
$reset$;

\echo '== structure fingerprint AFTER'
\set fp_prefix after_
\ir structure-fingerprint.sql

select (:'before_fp_structure' = :'after_fp_structure') as fp_structure_same,
       (:'before_fp_config' = :'after_fp_config') as fp_config_same \gset
\if :fp_structure_same
\else
  do $abort$ begin raise exception 'ABORT (rolled back): structure fingerprint changed during the reset'; end $abort$;
\endif
\if :fp_config_same
\else
  do $abort$ begin raise exception 'ABORT (rolled back): kept configuration changed during the reset'; end $abort$;
\endif

commit;
\echo 'BAZAR CORE RESET COMMITTED'
\echo 'fp_structure' :before_fp_structure '(unchanged)'
\echo 'fp_config   ' :before_fp_config '(unchanged)'
