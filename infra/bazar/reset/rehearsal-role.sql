-- LOCAL REHEARSAL ONLY (never run on a hosted project). Creates the role bazar_reset_rehearsal on a local disposable
-- cluster so the reset is rehearsed with the same powers as the Supabase "postgres" role (read from production on
-- 2026-12-02): NOSUPERUSER, BYPASSRLS, owner privileges on public (inherits the local owner role), ACL grants on
-- auth/storage, and the same role memberships (pg_read_all_data, service_role, …). Role memberships are cluster-level
-- and are not part of a pg_dump, hence this helper. Requires the Supabase roles to exist (run before pg_restore).
--   psql "$LOCAL_ADMIN_URL" -v ON_ERROR_STOP=1 -f infra/bazar/reset/rehearsal-role.sql
do $$
declare r text;
begin
  if not exists (select 1 from pg_roles where rolname = 'bazar_reset_rehearsal') then
    create role bazar_reset_rehearsal login nosuperuser nocreatedb bypassrls inherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_privileged_role') then
    create role supabase_privileged_role nologin;
  end if;
  foreach r in array array['postgres', 'anon', 'authenticated', 'authenticator', 'service_role', 'pg_monitor',
                           'pg_read_all_data', 'pg_signal_backend', 'supabase_privileged_role'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('grant %I to bazar_reset_rehearsal', r);
    end if;
  end loop;
end $$;
select rolname, rolsuper, rolbypassrls from pg_roles where rolname = 'bazar_reset_rehearsal';
