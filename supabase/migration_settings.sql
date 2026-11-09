-- Ajustes del sitio editables desde /admin (T24): tasa CUP/USD de referencia.
-- Idempotente. Lectura pública (la tasa es un dato informativo); escritura solo con is_admin().
-- Requiere is_admin() y set_updated_at() de supabase_schema.sql.

create table if not exists public.web_site_settings (
  key        text primary key check (key ~ '^[a-z_]{3,40}$'),
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  constraint web_site_settings_rate_range check (
    key <> 'usd_reference_cup'
    or (jsonb_typeof(value) = 'number' and (value #>> '{}')::numeric between 100 and 5000)
  )
);

drop trigger if exists web_site_settings_updated_at on public.web_site_settings;
create trigger web_site_settings_updated_at before update on public.web_site_settings
  for each row execute function public.set_updated_at();

alter table public.web_site_settings enable row level security;

revoke all on public.web_site_settings from anon, authenticated;
grant select on public.web_site_settings to anon, authenticated;
grant insert, update on public.web_site_settings to authenticated;

drop policy if exists "settings: lectura publica" on public.web_site_settings;
create policy "settings: lectura publica" on public.web_site_settings
  for select to anon, authenticated using (true);

drop policy if exists "settings: admin escribe" on public.web_site_settings;
create policy "settings: admin escribe" on public.web_site_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Valor inicial: tasa oficial BCC, segmento III (781 CUP por USD). Se cambia desde /admin.
insert into public.web_site_settings (key, value) values ('usd_reference_cup', '781'::jsonb)
  on conflict (key) do nothing;
