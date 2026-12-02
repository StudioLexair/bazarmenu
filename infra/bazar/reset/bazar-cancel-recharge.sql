-- BAZAR MENU | Cancel ONE pending recharge request on the owner's decision (operator procedure, CORE project).
--
-- Mechanism: ONLY the existing, audited RPC public.bazar_admin_reject_recharge(request, operation, reason) introduced
-- by migration 002 (status 'pendiente' -> 'rechazado', one row in bazar_wallet_operations, no balance change). The
-- original production schema has NO cancellation function, so this script refuses to run before 002 — it never edits
-- the ledger directly. The RPC is executed in the name of the CURRENT admin account (auth.uid() = admin_user_id), whose
-- id is recorded as actor in bazar_wallet_operations; the operator's database session is recorded in the AUDIT line.
--
--   psql "$CORE_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 \
--        -v admin_user_id=<uuid of the current ADMIN> -v expected_pending_recharges=<n> \
--        -v request_wallet=<bazr|baz> -v request_amount=<amount of the request> \
--        -v operation_id=<new uuid, keep it: re-running with the same id is a no-op> \
--        -v reason='Cancelada por decisión del propietario (ventana de recuperación)' \
--        -f infra/bazar/reset/bazar-cancel-recharge.sql
--
-- Values come from bazar-inventory.sql ("OPERATOR TERMINAL ONLY" block) and must not be copied into reports.
-- Exactly one pending request must match wallet + amount (+ the optional -v request_reference=<BZR-…/BAZ-… reference
-- shown to the owner>, required when several pending requests share wallet and amount), otherwise ABORT (nothing changed).
-- Proves, inside ONE transaction (any failure rolls back): request now 'rechazado'; exactly one new
-- bazar_wallet_operations row (kind 'rechazo_recarga', actor = admin, request linked); the businesses' wallet columns,
-- the number of ledger rows and the number of applied ledger rows are unchanged; reconciliation issues unchanged (0).
\set ON_ERROR_STOP on
\if :{?admin_user_id}
\else
  do $abort$ begin raise exception 'ABORT: pass -v admin_user_id=<uuid of the current ADMIN account>'; end $abort$;
\endif
\if :{?expected_pending_recharges}
\else
  do $abort$ begin raise exception 'ABORT: pass -v expected_pending_recharges=<n> (printed by bazar-inventory.sql)'; end $abort$;
\endif
\if :{?request_wallet}
\else
  do $abort$ begin raise exception 'ABORT: pass -v request_wallet=<bazr|baz>'; end $abort$;
\endif
\if :{?request_amount}
\else
  do $abort$ begin raise exception 'ABORT: pass -v request_amount=<amount of the pending request>'; end $abort$;
\endif
\if :{?operation_id}
\else
  do $abort$ begin raise exception 'ABORT: pass -v operation_id=<new uuid> (idempotency key; keep it in the operations log)'; end $abort$;
\endif
\if :{?reason}
\else
  do $abort$ begin raise exception 'ABORT: pass -v reason=<text, at least 5 characters>'; end $abort$;
\endif
\if :{?request_reference}
\else
  \set request_reference ''
\endif

begin;
set local lock_timeout = '10s';
set local statement_timeout = '60s';
select set_config('bazar_cancel.admin', :'admin_user_id', true) as admin_user_id,
       set_config('bazar_cancel.expected_pending', :'expected_pending_recharges', true) as expected_pending,
       set_config('bazar_cancel.wallet', :'request_wallet', true) as request_wallet,
       set_config('bazar_cancel.amount', :'request_amount', true) is not null as amount_given,
       set_config('bazar_cancel.operation', :'operation_id', true) as operation_id,
       set_config('bazar_cancel.reason', :'reason', true) is not null as reason_given,
       set_config('bazar_cancel.reference', :'request_reference', true) as request_reference,
       set_config('bazar_cancel.done', 'no', true) as done;
-- Money and accounts are frozen while the decision is executed (writers wait until the commit).
lock table public.bazar_businesses, public.bazar_credit_ledger, public.profiles in share row exclusive mode;

do $pre$
declare
  v_admin uuid := current_setting('bazar_cancel.admin')::uuid;
  v_op uuid := current_setting('bazar_cancel.operation')::uuid;
  v_expected int := current_setting('bazar_cancel.expected_pending')::int;
  v_wallet text := lower(btrim(current_setting('bazar_cancel.wallet')));
  v_amount numeric := current_setting('bazar_cancel.amount')::numeric;
  v_ref text := nullif(btrim(current_setting('bazar_cancel.reference')), '');
  v_user jsonb;
  v_n bigint;
  v_req uuid;
begin
  if to_regclass('public.bazar_businesses') is null or to_regclass('public.profiles') is null then
    raise exception 'ABORT: this is not the Bazar CORE database';
  end if;
  if to_regprocedure('public.bazar_admin_reject_recharge(uuid,uuid,text)') is null or to_regclass('public.bazar_wallet_operations') is null then
    raise exception 'ABORT: bazar_admin_reject_recharge does not exist in this schema (it is created by migration 002). The original schema has no cancellation mechanism: apply 001→007 first; never edit the ledger by hand.';
  end if;
  if char_length(btrim(current_setting('bazar_cancel.reason'))) < 5 then
    raise exception 'ABORT: reason must have at least 5 characters';
  end if;
  -- Idempotent re-run: the same operation id already executed → no-op.
  if exists (select 1 from public.bazar_wallet_operations where id = v_op) then
    if exists (select 1 from public.bazar_wallet_operations o join public.bazar_credit_ledger l on l.id = o.request_ledger_id
               where o.id = v_op and o.kind = 'rechazo_recarga' and l.status = 'rechazado') then
      perform set_config('bazar_cancel.done', 'already', true);
      raise notice 'ALREADY DONE: operation % already cancelled its request; nothing changed', v_op;
      return;
    end if;
    raise exception 'ABORT: operation id % already exists for another purpose; use a new uuid', v_op;
  end if;
  -- The acting admin: existing, verified, not banned/deleted, ADMIN in profiles.
  select to_jsonb(u) into v_user from auth.users u where u.id = v_admin;
  if v_user is null then raise exception 'ABORT: admin auth user % does not exist', v_admin; end if;
  if v_user ->> 'email_confirmed_at' is null then raise exception 'ABORT: admin % has no verified e-mail', v_admin; end if;
  if (v_user ->> 'banned_until') is not null and (v_user ->> 'banned_until')::timestamptz > now() then
    raise exception 'ABORT: admin % is banned', v_admin;
  end if;
  if v_user ->> 'deleted_at' is not null then raise exception 'ABORT: admin % is deleted', v_admin; end if;
  if not exists (select 1 from public.profiles where id = v_admin and role = 'ADMIN') then
    raise exception 'ABORT: % is not ADMIN in public.profiles', v_admin;
  end if;
  -- The request: the inventory must still hold, and exactly one pending request must match wallet + amount.
  select count(*) into v_n from public.bazar_credit_ledger where kind = 'solicitud_recarga' and status = 'pendiente';
  if v_n <> v_expected then
    raise exception 'ABORT: % pending recharge request(s), expected %. Re-run bazar-inventory.sql.', v_n, v_expected;
  end if;
  select count(*) into v_n from public.bazar_credit_ledger
   where kind = 'solicitud_recarga' and status = 'pendiente' and wallet = v_wallet and amount_cup = v_amount
     and (v_ref is null or reference = v_ref);
  if v_n <> 1 then
    raise exception 'ABORT: % pending request(s) match wallet % and the given amount% (expected exactly 1). Nothing changed.',
      v_n, v_wallet, case when v_ref is null then ' (pass -v request_reference to disambiguate)' else ' and reference' end;
  end if;
  select id into v_req from public.bazar_credit_ledger
   where kind = 'solicitud_recarga' and status = 'pendiente' and wallet = v_wallet and amount_cup = v_amount
     and (v_ref is null or reference = v_ref);
  perform set_config('bazar_cancel.request', v_req::text, true);
  perform set_config('bazar_cancel.done', 'pending', true);
end
$pre$;

select current_setting('bazar_cancel.done') = 'pending' as cancel_needed \gset
\if :cancel_needed
  -- Snapshot BEFORE (inside the transaction, under the lock): wallets, ledger, applied rows, reconciliation issues.
  select md5(coalesce(string_agg(id::text || '|' || baz_credits || '|' || bazr_credits || '|' || credits_cup, ',' order by id), '')) as before_wallets,
         (select count(*) from public.bazar_credit_ledger) as before_ledger,
         (select count(*) from public.bazar_credit_ledger where status = 'aplicado') as before_applied,
         (select count(*) from public.bazar_wallet_operations) as before_ops
    from public.bazar_businesses \gset
  select set_config('request.jwt.claims', '{"role":"service_role"}', true) is not null as svc \gset
  select count(*) as before_recon from public.bazar_wallet_reconciliation() where drift <> 0 or chain_breaks <> 0 \gset
  select set_config('request.jwt.claims', '', true) is not null as svc_off \gset

  -- The existing RPC, in the name of the current admin (auth.uid() = admin_user_id).
  set local role authenticated;
  select set_config('request.jwt.claims', json_build_object('sub', current_setting('bazar_cancel.admin'), 'role', 'authenticated')::text, true) is not null as claims_on,
         set_config('request.jwt.claim.sub', current_setting('bazar_cancel.admin'), true) is not null as sub_on \gset
  select (public.bazar_admin_reject_recharge(current_setting('bazar_cancel.request')::uuid,
                                             current_setting('bazar_cancel.operation')::uuid,
                                             current_setting('bazar_cancel.reason'))).status as rpc_status \gset
  reset role;
  select set_config('request.jwt.claims', '', true) is not null as claims_off,
         set_config('request.jwt.claim.sub', '', true) is not null as sub_off \gset

  -- Proofs AFTER.
  select md5(coalesce(string_agg(id::text || '|' || baz_credits || '|' || bazr_credits || '|' || credits_cup, ',' order by id), '')) as after_wallets,
         (select count(*) from public.bazar_credit_ledger) as after_ledger,
         (select count(*) from public.bazar_credit_ledger where status = 'aplicado') as after_applied,
         (select count(*) from public.bazar_wallet_operations) as after_ops
    from public.bazar_businesses \gset
  select set_config('request.jwt.claims', '{"role":"service_role"}', true) is not null as svc2 \gset
  select count(*) as after_recon from public.bazar_wallet_reconciliation() where drift <> 0 or chain_breaks <> 0 \gset
  select set_config('request.jwt.claims', '', true) is not null as svc2_off \gset
  select :'rpc_status' = 'rechazado'
         and :'before_wallets' = :'after_wallets'
         and :before_ledger = :after_ledger
         and :before_applied = :after_applied
         and :after_ops = :before_ops + 1
         and :before_recon = :after_recon
         and exists (select 1 from public.bazar_wallet_operations o
                      where o.id = current_setting('bazar_cancel.operation')::uuid and o.kind = 'rechazo_recarga'
                        and o.actor_id = current_setting('bazar_cancel.admin')::uuid
                        and o.request_ledger_id = current_setting('bazar_cancel.request')::uuid)
         and (select status from public.bazar_credit_ledger where id = current_setting('bazar_cancel.request')::uuid) = 'rechazado'
         as cancel_proven \gset
  \if :cancel_proven
    \echo 'PASS request rejected; wallets, ledger rows and applied rows unchanged; one audited wallet operation; reconciliation unchanged'
  \else
    \echo 'status:' :rpc_status 'wallets same:' 'ledger' :before_ledger '->' :after_ledger 'applied' :before_applied '->' :after_applied 'ops' :before_ops '->' :after_ops 'recon' :before_recon '->' :after_recon
    do $abort$ begin raise exception 'ABORT (rolled back): the cancellation could not be proven free of money movement'; end $abort$;
  \endif
  do $audit$ begin
    raise notice 'AUDIT bazar-cancel-recharge at=% db_user=% session_user=% client=% operation=% request=% acting_admin=% wallet_moves=0',
      now(), current_user, session_user, coalesce(inet_client_addr()::text, 'local'), current_setting('bazar_cancel.operation'),
      current_setting('bazar_cancel.request'), current_setting('bazar_cancel.admin');
  end $audit$;
\endif

commit;
\echo 'BAZAR RECHARGE CANCELLATION DONE (keep the AUDIT line and the operation id in the operations log)'
