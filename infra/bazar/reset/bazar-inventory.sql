-- BAZAR MENU | Window inventory (READ-ONLY: runs inside a read-only transaction and rolls back).
-- Run on the CORE and on the SERVICES database at the steps of docs/BAZAR-FINAL-RECOVERY-RUNBOOK.md that ask for an
-- inventory. Prints counts, fingerprints and the financial digest, then the exact -v values the reset needs:
--   psql "$DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -f infra/bazar/reset/bazar-inventory.sql
-- Report hygiene: the summary lines contain NO balances, NO e-mails and NO identifiers. The block marked
-- "OPERATOR TERMINAL ONLY" (pending recharge requests: wallet, amount, reference, age) is needed to run the cancellation script
-- and must not be copied into reports or tickets.
\set ON_ERROR_STOP on
begin transaction read only;

select to_regclass('public.bazar_businesses') is not null as inv_is_core,
       to_regclass('public.bazar_onboarding_events') is not null as inv_is_services \gset

\set fp_prefix inv_
\ir structure-fingerprint.sql

\if :inv_is_core
  \set fin_prefix inv_
  \ir financial-inventory.sql
  select to_regprocedure('public.bazar_wallet_reconciliation(uuid)') is not null as inv_has_recon,
         to_regprocedure('public.bazar_api_contract()') is not null as inv_migrated,
         to_regprocedure('public.bazar_admin_reject_recharge(uuid,uuid,text)') is not null as inv_has_reject \gset
  \if :inv_has_recon
    -- The reconciliation is admin/service only: emulate the service role for this read-only transaction.
    select set_config('request.jwt.claims', '{"role":"service_role"}', true) is not null as inv_claims_set \gset
    select count(*) filter (where drift <> 0 or chain_breaks <> 0 or not mirror_ok) as inv_recon_issues,
           count(*) as inv_recon_rows
      from public.bazar_wallet_reconciliation() \gset
    select set_config('request.jwt.claims', '', true) is not null as inv_claims_reset \gset
  \else
    \set inv_recon_issues 'n/a (schema before 002)'
    \set inv_recon_rows 'n/a'
  \endif
  \echo ''
  \echo '== BAZAR CORE INVENTORY (safe for the operations log: counts and digests only)'
  \echo 'fp_structure          ' :inv_fp_structure
  \echo 'fp_config             ' :inv_fp_config
  \echo 'schema migrated 001→007' :inv_migrated
  \echo 'reject RPC available  ' :inv_has_reject
  \echo 'auth users (all)      ' :inv_n_auth_users
  \echo 'bazar users           ' :inv_n_bazar_users
  \echo 'other auth users      ' :inv_n_other_auth_users
  \echo 'admins                ' :inv_n_admins
  \echo 'businesses            ' :inv_n_businesses
  \echo 'ledger rows           ' :inv_n_ledger_rows
  \echo 'pending recharges     ' :inv_n_pending_recharges
  \echo 'reconciliation issues ' :inv_recon_issues '(rows checked:' :inv_recon_rows ')'
  \echo 'fin_digest            ' :inv_fin_digest
  \echo ''
  \echo '== -v values for bazar-reset-core.sql (valid only on THIS schema state; re-run after any change)'
  \echo '-v expected_bazar_users=':inv_n_bazar_users' -v expected_auth_users=':inv_n_auth_users' -v expected_bazar_businesses=':inv_n_businesses' -v expected_ledger_rows=':inv_n_ledger_rows' -v expected_financial_digest=':inv_fin_digest
  \echo ''
  \echo '== OPERATOR TERMINAL ONLY: pending recharge requests (do NOT paste into reports)'
  select coalesce(to_jsonb(l) ->> 'wallet', '(no wallet column)') as wallet, l.amount_cup as amount, l.reference,
         date_part('day', now() - l.created_at)::int as age_days
    from public.bazar_credit_ledger l
   where l.kind = 'solicitud_recarga' and l.status = 'pendiente'
   order by l.created_at;
\elif :inv_is_services
  select (select count(*) from public.bazar_onboarding_events) as inv_onb,
         (select count(*) from public.bazar_support_tickets) as inv_tk,
         (select count(*) from public.bazar_support_messages) as inv_msg,
         (select count(*) from auth.users) as inv_auth \gset
  \echo ''
  \echo '== BAZAR SERVICES INVENTORY (counts and digests only)'
  \echo 'fp_structure          ' :inv_fp_structure
  \echo 'fp_config             ' :inv_fp_config
  \echo 'onboarding events     ' :inv_onb
  \echo 'support tickets       ' :inv_tk
  \echo 'support messages      ' :inv_msg
  \echo 'auth users (all)      ' :inv_auth
  \echo ''
  \echo '== -v values for bazar-reset-services.sql'
  \echo '-v expected_onboarding_events=':inv_onb' -v expected_support_tickets=':inv_tk
\else
  do $abort$ begin raise exception 'ABORT: not a Bazar database (neither core nor services tables found)'; end $abort$;
\endif

rollback;
\echo 'BAZAR INVENTORY DONE (read-only, rolled back)'
