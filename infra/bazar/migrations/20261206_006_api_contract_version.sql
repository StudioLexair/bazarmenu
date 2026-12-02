-- Bazar security recovery 006 (C2 / H-02): client/API contract version.
-- The current SPA (contract 2) reads bazar_api_contract() on start, when the tab becomes visible again and every
-- few minutes; when min_client is higher than its own contract it blocks the screen and asks for a reload.
-- A future contract migration only has to raise min_client (see docs/BAZAR-SECURITY-RECOVERY.md, expand-contract).
--
-- Tabs of the PREVIOUS SPA (contract 1, before this deployment) cannot run this check. They are made harmless by
-- the server instead of by adapters: their RPCs no longer exist (bazar_consume_baz, 5-argument request_recharge,
-- old admin credit/set wallets, 8-argument place_order) and their direct table writes are revoked (005), so they
-- fail closed without charging, crediting or writing anything. Overloaded v1 adapters/stubs were evaluated and
-- rejected: they make positional calls with untyped literals to the current functions ambiguous or route them to
-- the stub (reproduced by the regression suite at security.sql ORD-01 and WAL-04).
-- Idempotent; review-only like 001-005.
begin;

create table if not exists public.bazar_api_contract (
  id boolean primary key default true check (id),
  contract integer not null check (contract > 0),
  min_client integer not null check (min_client > 0 and min_client <= contract),
  updated_at timestamptz not null default now()
);
-- First application only: a later contract migration raises the values and re-running 006 must not lower them.
insert into public.bazar_api_contract (id, contract, min_client) values (true, 2, 2)
on conflict (id) do nothing;
alter table public.bazar_api_contract enable row level security;
revoke all on public.bazar_api_contract from public, anon, authenticated;
grant all on public.bazar_api_contract to service_role;

create or replace function public.bazar_api_contract() returns jsonb language sql stable security definer
set search_path = pg_catalog, public, pg_temp as $$
  select coalesce((select jsonb_build_object('contract', contract, 'min_client', min_client) from public.bazar_api_contract),
                  jsonb_build_object('contract', 2, 'min_client', 2))
$$;

insert into public.bazar_function_grants (signature, grantees, note) values
  ('public.bazar_api_contract()', array['anon', 'authenticated'], 'client contract version (no data)')
on conflict (signature) do update set grantees = excluded.grantees, note = excluded.note;
select public.bazar__apply_function_grants();

commit;
