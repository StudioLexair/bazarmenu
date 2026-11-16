-- Exclusión mutua para tick con recuperación automática tras TTL (120 s por defecto).
-- Estado: aplicado en producción junto con migration_audit_fixes.sql.
begin;
create table if not exists public.web_bot_tick_locks (
  lock_key text primary key check (lock_key = 'tick'),
  owner uuid not null,
  created_at timestamptz not null default now()
);
alter table public.web_bot_tick_locks enable row level security;
revoke all on public.web_bot_tick_locks from public, anon, authenticated;
grant select, insert, delete on public.web_bot_tick_locks to service_role;

create or replace function public.acquire_bot_tick_lock(
  p_owner uuid,
  p_ttl_seconds integer default 120
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  insert into public.web_bot_tick_locks (lock_key, owner, created_at)
  values ('tick', p_owner, now())
  on conflict (lock_key) do update
    set owner = excluded.owner,
        created_at = now()
    where web_bot_tick_locks.created_at < now() - make_interval(secs => greatest(p_ttl_seconds, 10))
  returning owner into v_owner;

  return coalesce(v_owner = p_owner, false);
end;
$$;

revoke all on function public.acquire_bot_tick_lock(uuid, integer) from public, anon, authenticated;
grant execute on function public.acquire_bot_tick_lock(uuid, integer) to service_role;
commit;
