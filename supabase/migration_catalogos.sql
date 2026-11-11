-- Catálogo temporal de 24 h (enlace por usuario).
-- Supabase guarda quién tiene enlace, en qué base D1 está (shard 1..10) y cuándo caduca.
-- El contenido del catálogo vive en Cloudflare D1 (lexair-shard-01 .. lexair-shard-10).
-- Reparto round robin: contador de secuencia módulo 10.

create table if not exists public.web_catalog_links (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  token text not null unique,
  shard smallint not null check (shard between 1 and 10),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists web_catalog_links_owner_idx on public.web_catalog_links (owner_id, expires_at desc);

alter table public.web_catalog_links enable row level security;
drop policy if exists "dueño lee su enlace" on public.web_catalog_links;
create policy "dueño lee su enlace" on public.web_catalog_links
  for select to authenticated using (auth.uid() = owner_id);
-- Sin políticas de escritura: solo la función de servidor (service role) crea o borra enlaces.

create sequence if not exists public.catalog_rr_seq;

create or replace function public.catalog_next_shard()
returns smallint
language sql
security definer
set search_path = public
as $$
  select (((nextval('public.catalog_rr_seq') - 1) % 10) + 1)::smallint;
$$;
revoke all on function public.catalog_next_shard() from public, anon, authenticated;

-- Limpieza de filas vencidas de Supabase (cada hora). El contenido de D1 se borra en la función.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'catalog-links-expire') then
    perform cron.unschedule('catalog-links-expire');
  end if;
end $$;
select cron.schedule('catalog-links-expire', '0 * * * *',
  $$ delete from public.web_catalog_links where expires_at < now() - interval '1 day' $$);
