-- Exclusión mutua para tick. Preparada, NO aplicada automáticamente.
-- Antes de desplegar la función, ejecutar en entorno de pruebas y después en producción
-- solo con autorización. Sin caducidad automática: si una instancia muere, se necesita
-- intervención tras verificar que no queda ningún tick activo.
begin;
create table if not exists public.web_bot_tick_locks (
  lock_key text primary key check (lock_key = 'tick'),
  owner uuid not null,
  created_at timestamptz not null default now()
);
alter table public.web_bot_tick_locks enable row level security;
revoke all on public.web_bot_tick_locks from public, anon, authenticated;
grant select, insert, delete on public.web_bot_tick_locks to service_role;
commit;
