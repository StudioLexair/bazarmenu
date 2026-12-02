-- Bazar financial + account inventory (read-only; one row). CORE database only.
-- Included by bazar-inventory.sql, bazar-reset-core.sql and bazar-cancel-recharge.sql with \ir after
-- \set fin_prefix <prefix> (stored with \gset into :<prefix>fin_digest, ...). Runnable alone:
--   psql "$CORE_DB_URL" --no-psqlrc -At -f infra/bazar/reset/financial-inventory.sql
-- It prints NO balances, NO e-mails and NO identifiers: only counts and an md5 digest.
-- fin_digest            md5 over every wallet column of every business (baz_credits, bazr_credits, credits_cup) and
--                       every row of the ledger, wallet exchanges, wallet operations and wallet baselines (whichever
--                       exist in this schema version). Any money movement, request status change or new ledger row
--                       between the inventory and the reset changes it. The digest depends on the schema version, so
--                       compare it only with a value taken on the SAME schema (after 001→007 in the window).
-- n_auth_users          every auth.users row (Bazar or not).
-- n_bazar_users         auth users with a public.profiles row or owning a public.bazar_businesses row.
-- n_other_auth_users    the rest (never deleted by the reset; must be declared or the reset aborts).
-- n_admins              public.profiles with role ADMIN.
-- n_pending_recharges   ledger rows kind = 'solicitud_recarga' and status = 'pendiente' (the reset refuses > 0).
with money(tbl, prefix) as (
  values ('public.bazar_credit_ledger', 'L'), ('public.bazar_wallet_exchanges', 'X'),
         ('public.bazar_wallet_operations', 'O'), ('public.bazar_wallet_baselines', 'W')
), parts as (
  select m.prefix || '=' || query_to_xml(format('select count(*) as n, md5(coalesce(string_agg(t::text, %L order by t::text), %L)) as h from %s t',
                                                chr(10), '', m.tbl), false, true, '')::text as item
  from money m where to_regclass(m.tbl) is not null
  union all
  select 'B=' || coalesce(md5(string_agg(b.id::text || '|' || b.baz_credits::text || '|' || b.bazr_credits::text || '|'
                                         || b.credits_cup::text, chr(10) order by b.id)), '')
  from public.bazar_businesses b
)
select md5(string_agg(item, chr(10) order by item)) as fin_digest,
       (select count(*) from public.bazar_credit_ledger) as n_ledger_rows,
       (select count(*) from public.bazar_credit_ledger where kind = 'solicitud_recarga' and status = 'pendiente') as n_pending_recharges,
       (select count(*) from public.bazar_businesses) as n_businesses,
       (select count(*) from auth.users) as n_auth_users,
       (select count(*) from auth.users u where exists (select 1 from public.profiles p where p.id = u.id)
                                          or exists (select 1 from public.bazar_businesses b where b.owner_id = u.id)) as n_bazar_users,
       (select count(*) from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id)
                                          and not exists (select 1 from public.bazar_businesses b where b.owner_id = u.id)) as n_other_auth_users,
       (select count(*) from public.profiles where role = 'ADMIN') as n_admins
from parts
\if :{?fin_prefix}
\gset :fin_prefix
\else
\g
\endif
