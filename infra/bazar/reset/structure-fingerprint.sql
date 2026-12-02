-- Bazar structure + kept-configuration fingerprint (read-only; one row).
-- Included by bazar-reset-core.sql, bazar-reset-services.sql and bazar-reset-verify.sql with \ir after
-- \set fp_prefix <prefix> (the row is stored with \gset into :<prefix>fp_structure, ...). Runnable alone:
--   psql "$DB_URL" --no-psqlrc -At -f infra/bazar/reset/structure-fingerprint.sql
-- fp_structure  md5 of every function (body, SECURITY, search_path, ACL, owner), relation (RLS flags, ACL, owner), column,
--               constraint, index, policy, trigger, schema ACL and default ACL in public/auth/storage. A data reset must
--               leave it byte-identical: any difference means DDL, a policy, a grant or RLS changed.
-- fp_config     md5 of the rows of the configuration/contract tables that a reset KEEPS (tariffs, API contract, function
--               grant registry, legal versions, migration markers, global limits, knowledge base, infrastructure events,
--               auth/storage migration history). Tables that do not exist in this database are skipped.
-- n_*           human-readable counters for the report.
with ns as (
  select oid, nspname from pg_namespace where nspname in ('public', 'auth', 'storage')
), parts as (
  select 'P|' || ns.nspname || '|' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')|' || md5(p.prosrc)
         || '|' || p.prosecdef::text || '|' || coalesce(p.proconfig::text, '') || '|' || coalesce(p.proacl::text, '')
         || '|' || p.proowner::regrole::text || '|' || p.provolatile::text as item
  from pg_proc p join ns on ns.oid = p.pronamespace
  union all
  select 'R|' || ns.nspname || '|' || c.relname || '|' || c.relkind::text || '|' || c.relrowsecurity::text || '|'
         || c.relforcerowsecurity::text || '|' || coalesce(c.relacl::text, '') || '|' || c.relowner::regrole::text
  from pg_class c join ns on ns.oid = c.relnamespace
  where c.relkind in ('r', 'p', 'v', 'm', 'f')
  union all
  select 'A|' || ns.nspname || '|' || c.relname || '|' || a.attname || '|' || format_type(a.atttypid, a.atttypmod) || '|'
         || a.attnotnull::text || '|' || coalesce(pg_get_expr(d.adbin, d.adrelid), '') || '|' || coalesce(a.attacl::text, '')
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join ns on ns.oid = c.relnamespace and ns.nspname = 'public'
  left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  where c.relkind in ('r', 'p', 'v', 'm') and a.attnum > 0 and not a.attisdropped
  union all
  select 'K|' || ns.nspname || '|' || c.conrelid::regclass::text || '|' || c.conname || '|' || pg_get_constraintdef(c.oid)
  from pg_constraint c join ns on ns.oid = c.connamespace
  union all
  select 'I|' || schemaname || '|' || tablename || '|' || indexname || '|' || indexdef
  from pg_indexes where schemaname in ('public', 'auth', 'storage')
  union all
  select 'Y|' || schemaname || '|' || tablename || '|' || policyname || '|' || permissive || '|' || roles::text || '|' || cmd
         || '|' || coalesce(qual, '') || '|' || coalesce(with_check, '')
  from pg_policies where schemaname in ('public', 'auth', 'storage')
  union all
  select 'T|' || t.tgrelid::regclass::text || '|' || t.tgname || '|' || t.tgenabled::text || '|' || t.tgtype::text || '|'
         || t.tgfoid::regprocedure::text
  from pg_trigger t join pg_class c on c.oid = t.tgrelid join ns on ns.oid = c.relnamespace
  where not t.tgisinternal
  union all
  select 'S|' || nspname || '|' || coalesce(nspacl::text, '') || '|' || nspowner::regrole::text
  from pg_namespace where nspname in ('public', 'auth', 'storage')
  union all
  select 'D|' || coalesce(d.defaclnamespace::regnamespace::text, '-') || '|' || d.defaclrole::regrole::text || '|'
         || d.defaclobjtype::text || '|' || coalesce(d.defaclacl::text, '')
  from pg_default_acl d
), kept(tbl, filter) as (
  values ('public.bazar_action_costs', ''), ('public.bazar_api_contract', ''), ('public.bazar_function_grants', ''),
         ('public.bazar_legal_versions', ''), ('public.bazar_migration_markers', ''), ('public.bazar_view_limits', ''),
         ('public.bazar_order_limits', ' where scope = ''global'''), ('public.bazar_knowledge_articles', ''),
         ('public.bazar_infrastructure_events', ''), ('auth.schema_migrations', ''), ('storage.migrations', '')
), cfg as (
  select k.tbl, query_to_xml(format('select count(*) as n, md5(coalesce(string_agg(t::text, %L order by t::text), %L)) as h from %s t%s',
                                    chr(10), '', k.tbl, k.filter), false, true, '')::text as x
  from kept k where to_regclass(k.tbl) is not null
)
select md5(string_agg(item, chr(10) order by item)) as fp_structure,
       (select md5(coalesce(string_agg(tbl || '=' || x, chr(10) order by tbl), '')) from cfg) as fp_config,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public') as n_public_functions,
       (select count(*) from pg_policies where schemaname = 'public') as n_public_policies,
       (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind in ('r', 'p')) as n_public_tables,
       (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity) as n_public_tables_rls,
       (select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and not t.tgisinternal) as n_public_triggers
from parts
\if :{?fp_prefix}
\gset :fp_prefix
\else
\g
\endif
