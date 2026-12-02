-- Bazar security invariants (read-only). Run as the database owner after EVERY deployment, migration, recovery or
-- backup restore:   psql "$DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -f infra/bazar/verify-security-invariants.sql
-- It changes nothing. It raises one error listing every violation, or prints "BAZAR SECURITY INVARIANTS OK".
-- A violation is never fixed by hand in production: write a corrective forward migration (docs/BAZAR-SECURITY-RECOVERY.md §8).
do $$
declare
  v text[] := '{}';
  r record;
  n bigint;
begin
  -- I-01 RLS enabled on every Bazar table.
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind in ('r', 'p') and (left(c.relname, 5) = 'bazar' or c.relname = 'profiles')
              and not c.relrowsecurity loop
    v := v || format('I-01 RLS disabled on %s', r.relname);
  end loop;

  -- I-02 anon never reads private tables (public data only through bazar_public_businesses and policies).
  for r in select t from unnest(array['bazar_businesses', 'bazar_orders', 'bazar_credit_ledger', 'bazar_wallet_operations',
                                      'bazar_agent_settings', 'bazar_wallet_exchanges', 'bazar_order_events', 'bazar_order_limits',
                                      'bazar_wallet_baselines', 'bazar_function_grants', 'bazar_api_contract', 'bazar_view_windows',
                                      'bazar_view_limits', 'bazar_data_repairs', 'profiles']) t
            where to_regclass('public.' || t) is not null and has_table_privilege('anon', 'public.' || t, 'SELECT') loop
    v := v || format('I-02 anon can SELECT %s', r.t);
  end loop;

  -- I-03 no TRUNCATE/REFERENCES/TRIGGER for API roles on Bazar tables (TRUNCATE bypasses RLS).
  for r in select c.relname, g.rolname, p.priv from pg_class c join pg_namespace n on n.oid = c.relnamespace
             cross join (values ('anon'), ('authenticated')) g(rolname) cross join (values ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) p(priv)
            where n.nspname = 'public' and c.relkind in ('r', 'p', 'v') and (left(c.relname, 5) = 'bazar' or c.relname = 'profiles')
              and has_table_privilege(g.rolname, c.oid, p.priv) loop
    v := v || format('I-03 %s has %s on %s', r.rolname, r.priv, r.relname);
  end loop;

  -- I-04 owners never write catalog, business or order rows directly (paid changes and status only through RPCs).
  for r in select t, p from unnest(array['bazar_businesses', 'bazar_products', 'bazar_store_categories', 'bazar_orders']) t
             cross join unnest(array['INSERT', 'UPDATE', 'DELETE']) p
            where has_table_privilege('authenticated', 'public.' || t, p) or has_table_privilege('anon', 'public.' || t, p) loop
    v := v || format('I-04 API role can %s on %s', r.p, r.t);
  end loop;

  -- I-05 functions that trust client amounts or e-mails must not exist.
  if to_regprocedure('public.bazar_consume_baz(uuid,numeric,text,text)') is not null then v := v || 'I-05 bazar_consume_baz (client amount) exists'::text; end if;
  if to_regprocedure('public.bazar_place_order(uuid,text,text,text,text,text,jsonb,numeric)') is not null then v := v || 'I-05 bazar_place_order with client total exists'::text; end if;
  if to_regprocedure('public.bazar_admin_set_wallets(uuid,numeric,numeric,text)') is not null then v := v || 'I-05 legacy bazar_admin_set_wallets exists'::text; end if;
  for r in select p.oid::regprocedure::text as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (left(p.proname, 5) = 'bazar' or p.proname = 'is_admin')
              and (p.prosrc ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' or p.prosrc ~* 'auth\.email\(\)') loop
    v := v || format('I-05 %s authorizes by e-mail address', r.sig);
  end loop;

  -- I-06 SECURITY DEFINER Bazar functions have a fixed search_path.
  for r in select p.oid::regprocedure::text as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prosecdef and (left(p.proname, 5) = 'bazar' or p.proname = 'is_admin')
              and not coalesce(p.proconfig, '{}') @> array['search_path=pg_catalog, public, pg_temp'] loop
    v := v || format('I-06 %s SECURITY DEFINER without fixed search_path', r.sig);
  end loop;

  -- I-07 anon may execute only the public allowlist.
  for r in select p.oid::regprocedure::text as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (left(p.proname, 5) = 'bazar' or p.proname = 'is_admin')
              and has_function_privilege('anon', p.oid, 'EXECUTE')
              and p.oid::regprocedure::text not in ('is_admin()', 'bazar_is_public_business(uuid)', 'bazar_can_manage_business(uuid)',
                    'bazar_place_order(uuid,text,text,text,text,text,jsonb,uuid)', 'bazar_increment_view(text)', 'bazar_api_contract()') loop
    v := v || format('I-07 anon can execute %s', r.sig);
  end loop;

  -- I-08 internal steps of the paid flow are not reachable by API roles.
  for r in select s from unnest(array['public.bazar__apply_changes(uuid,jsonb)', 'public.bazar__validate_changes(text,jsonb)',
                                      'public.bazar__record_operation(uuid,jsonb,jsonb)', 'public.bazar__claim_undo(uuid,uuid,uuid)']) s
            where to_regprocedure(s) is not null and (has_function_privilege('authenticated', to_regprocedure(s), 'EXECUTE')
                                                      or has_function_privilege('anon', to_regprocedure(s), 'EXECUTE')) loop
    v := v || format('I-08 API role can execute %s', r.s);
  end loop;

  -- I-09 the wallet baseline was captured once (reconciliation can detect new drift).
  if to_regclass('public.bazar_migration_markers') is null then
    v := v || 'I-09 wallet baseline marker missing (no markers table)'::text;
  else
    execute 'select count(*) from public.bazar_migration_markers where name = $1' into n using 'wallet_baseline_v1';
    if n = 0 then v := v || 'I-09 wallet baseline marker missing'::text; end if;
  end if;

  if cardinality(v) > 0 then
    raise exception 'BAZAR SECURITY INVARIANTS VIOLATED (%): %', cardinality(v), array_to_string(v, ' | ');
  end if;
  raise notice 'BAZAR SECURITY INVARIANTS OK';
end $$;
