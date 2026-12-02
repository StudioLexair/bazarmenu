-- BAZAR MENU | Grant the ADMIN role to ONE verified account (operator procedure, core project, SQL console / psql).
--
-- Admin rights in Bazar come only from public.profiles.role = 'ADMIN' (read by public.is_admin() with auth.uid()).
-- No code path gives privileges by e-mail, by JWT metadata or by anything the browser sends, and no API role can write
-- public.profiles (anon/authenticated: SELECT own row only; nothing in the Edge Function or the migrations creates
-- profiles). Therefore an admin can only exist if an operator with database-owner access runs this script.
--
-- Procedure (docs/BAZAR-RESET-AND-VALIDATION-REPORT.md §8):
--   1. The future admin signs up through the normal app sign-up (new bazar-merchant Edge Function: e-mail confirmation
--      required) and clicks the confirmation link. No password is ever shared with the operator or written to a file.
--   2. The operator reads the user id from Supabase Dashboard → Authentication → Users (or auth.users) and runs:
--        psql "$CORE_DB_URL" --no-psqlrc -v ON_ERROR_STOP=1 -v admin_user_id=<uuid> -v admin_email=<email> \
--             -v expected_existing_admins=0 -f infra/bazar/reset/bazar-grant-admin.sql
--      admin_email is only an operator cross-check against auth.users for that id (it confers nothing).
--      expected_existing_admins must equal the current number of admins (0 right after the reset): an unexpected
--      admin, or a second run, aborts instead of silently adding one.
--   3. Keep the printed AUDIT line in the operations log (who, when, from where, which account).
-- Recovering admin access later (lost admin): same script, signing up / using another verified account, with
-- expected_existing_admins set to the current count. Revoking: update public.profiles set role = 'CLIENT' where id = …
\set ON_ERROR_STOP on
\if :{?admin_user_id}
\else
  do $abort$ begin raise exception 'ABORT: pass -v admin_user_id=<uuid>'; end $abort$;
\endif
\if :{?admin_email}
\else
  do $abort$ begin raise exception 'ABORT: pass -v admin_email=<email of that account>'; end $abort$;
\endif
\if :{?expected_existing_admins}
\else
  do $abort$ begin raise exception 'ABORT: pass -v expected_existing_admins=<current admin count>'; end $abort$;
\endif

begin;
set local lock_timeout = '10s';
select set_config('bazar_admin.user_id', :'admin_user_id', true) as admin_user_id,
       set_config('bazar_admin.email', :'admin_email', true) is not null as email_given,
       set_config('bazar_admin.expected', :'expected_existing_admins', true) as expected_existing_admins;

do $grant$
declare
  v_uid uuid := current_setting('bazar_admin.user_id')::uuid;
  v_email text := lower(btrim(current_setting('bazar_admin.email')));
  v_expected int := current_setting('bazar_admin.expected')::int;
  v_user jsonb;
  v_admins int;
begin
  if to_regclass('public.profiles') is null or to_regclass('public.bazar_businesses') is null then
    raise exception 'ABORT: this is not the Bazar CORE database';
  end if;
  select to_jsonb(u) into v_user from auth.users u where u.id = v_uid;
  if v_user is null then
    raise exception 'ABORT: auth user % does not exist', v_uid;
  end if;
  if lower(coalesce(v_user ->> 'email', '')) <> v_email then
    raise exception 'ABORT: the e-mail given does not match auth user % (operator cross-check)', v_uid;
  end if;
  if v_user ->> 'email_confirmed_at' is null then
    raise exception 'ABORT: the e-mail of % is not verified yet; the user must confirm it first', v_uid;
  end if;
  -- Columns that only exist in hosted GoTrue are read through jsonb so the script also runs on the local harness.
  if v_user ->> 'banned_until' is not null and (v_user ->> 'banned_until')::timestamptz > now() then
    raise exception 'ABORT: auth user % is banned', v_uid;
  end if;
  if v_user ->> 'deleted_at' is not null or coalesce((v_user ->> 'is_anonymous')::boolean, false)
     or coalesce((v_user ->> 'is_sso_user')::boolean, false) then
    raise exception 'ABORT: auth user % is deleted, anonymous or SSO', v_uid;
  end if;

  select count(*) into v_admins from public.profiles where role = 'ADMIN';
  if v_admins <> v_expected then
    raise exception 'ABORT: % admin account(s) exist, expected %. Review public.profiles before granting.', v_admins, v_expected;
  end if;
  if exists (select 1 from public.profiles where id = v_uid and role = 'ADMIN') then
    raise exception 'ABORT: % is already ADMIN', v_uid;
  end if;

  insert into public.profiles (id, role, email, account_status)
  values (v_uid, 'ADMIN', v_user ->> 'email', 'ACTIVE')
  on conflict (id) do update set role = 'ADMIN', account_status = 'ACTIVE', updated_at = now();

  select count(*) into v_admins from public.profiles where role = 'ADMIN';
  if v_admins <> v_expected + 1 then
    raise exception 'ABORT (rolled back): admin count is %, expected %', v_admins, v_expected + 1;
  end if;
  raise notice 'AUDIT bazar-grant-admin at=% db_user=% session_user=% client=% target=% admins_now=%',
    now(), current_user, session_user, coalesce(inet_client_addr()::text, 'local'), v_uid, v_admins;
end
$grant$;

commit;
\echo 'BAZAR ADMIN GRANTED (keep the AUDIT line above in the operations log)'
