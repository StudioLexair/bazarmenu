-- BAZAR MENU | Controlled data reset — SERVICES project (onboarding events, support tickets and messages).
--
-- DESTRUCTIVE. Same prerequisites as bazar-reset-core.sql (verified backup, authorised window, explicit inventory):
--   psql "$SERVICES_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 \
--        -v expected_onboarding_events=1 -v expected_support_tickets=0 -f infra/bazar/reset/bazar-reset-services.sql
-- Re-running after success is a no-op with both expectations set to 0 (idempotent).
--
-- Deletes every row of the per-user Bazar tables of the services project (all of them reference Bazar owners /
-- businesses that the core reset removes): bazar_onboarding_events, bazar_support_tickets and, by cascade,
-- bazar_support_messages.
-- KEEPS: bazar_knowledge_articles (product content) and bazar_infrastructure_events (provisioning metadata: D1 ids,
-- wallet authority, project refs — no personal data). Never TRUNCATE, DDL, policies, grants or RLS; fingerprint-checked.
\set ON_ERROR_STOP on
\if :{?expected_onboarding_events}
\else
  do $abort$ begin raise exception 'ABORT: pass -v expected_onboarding_events=<n> (count approved in the impact report).'; end $abort$;
\endif
\if :{?expected_support_tickets}
\else
  do $abort$ begin raise exception 'ABORT: pass -v expected_support_tickets=<n> (count approved in the impact report).'; end $abort$;
\endif

begin;
set local lock_timeout = '10s';
set local statement_timeout = '300s';
select set_config('bazar_reset.expected_onboarding', :'expected_onboarding_events', true) as expected_onboarding,
       set_config('bazar_reset.expected_tickets', :'expected_support_tickets', true) as expected_tickets;

-- Concurrency: tickets/onboarding written meanwhile (Pages /api/support, old Edge) wait until the commit.
select to_regclass('public.bazar_onboarding_events') is not null and to_regclass('public.bazar_support_tickets') is not null
       and to_regclass('public.bazar_support_messages') is not null and to_regclass('public.bazar_businesses') is null as svc_ok \gset
\if :svc_ok
  lock table public.bazar_onboarding_events, public.bazar_support_tickets, public.bazar_support_messages in share row exclusive mode;
\endif

\echo '== structure fingerprint BEFORE'
\set fp_prefix before_
\ir structure-fingerprint.sql

do $reset$
declare
  v_exp_onb int := nullif(current_setting('bazar_reset.expected_onboarding'), '')::int;
  v_exp_tk int := nullif(current_setting('bazar_reset.expected_tickets'), '')::int;
  v_onb bigint;
  v_tk bigint;
  v_msg bigint;
begin
  if current_setting('transaction_read_only') = 'on' then
    raise exception 'ABORT: read-only transaction';
  end if;
  if to_regclass('public.bazar_onboarding_events') is null or to_regclass('public.bazar_support_tickets') is null
     or to_regclass('public.bazar_support_messages') is null then
    raise exception 'ABORT: this is not the Bazar SERVICES database';
  end if;
  if to_regclass('public.bazar_businesses') is not null then
    raise exception 'ABORT: public.bazar_businesses exists here — this looks like the CORE database; use bazar-reset-core.sql';
  end if;
  if v_exp_onb is null or v_exp_tk is null or v_exp_onb < 0 or v_exp_tk < 0 then
    raise exception 'ABORT: expected_onboarding_events / expected_support_tickets must be integers >= 0';
  end if;

  select count(*) into v_onb from public.bazar_onboarding_events;
  select count(*) into v_tk from public.bazar_support_tickets;
  select count(*) into v_msg from public.bazar_support_messages;
  if v_onb <> v_exp_onb or v_tk <> v_exp_tk then
    raise exception 'ABORT: inventory changed since the approved impact report (onboarding % / expected %, tickets % / expected %)',
      v_onb, v_exp_onb, v_tk, v_exp_tk;
  end if;
  raise notice 'before  onboarding_events: %, support_tickets: %, support_messages: %', v_onb, v_tk, v_msg;

  delete from public.bazar_support_messages;   -- explicit (also cascades from tickets)
  delete from public.bazar_support_tickets;
  delete from public.bazar_onboarding_events;

  select count(*) into v_onb from public.bazar_onboarding_events;
  select count(*) into v_tk from public.bazar_support_tickets;
  select count(*) into v_msg from public.bazar_support_messages;
  if v_onb + v_tk + v_msg <> 0 then
    raise exception 'ABORT (rolled back): rows left after reset (% / % / %)', v_onb, v_tk, v_msg;
  end if;
  raise notice 'after   onboarding_events: 0, support_tickets: 0, support_messages: 0';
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
\echo 'BAZAR SERVICES RESET COMMITTED'
\echo 'fp_structure' :before_fp_structure '(unchanged)'
\echo 'fp_config   ' :before_fp_config '(unchanged)'
