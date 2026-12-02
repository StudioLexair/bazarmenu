-- Objects of ANOTHER application sharing the public schema (M-05). Created before the Bazar migrations;
-- the migrations must not change their privileges or settings.
create function public.other_app_ping() returns text language sql as $$ select 'pong' $$;
grant execute on function public.other_app_ping() to anon, authenticated;
create function public.other_app_definer() returns text language sql security definer set search_path = public as $$ select 'ok' $$;
grant execute on function public.other_app_definer() to authenticated;
create table public.other_app_notes(id serial primary key, body text);
grant select, truncate on public.other_app_notes to authenticated;
