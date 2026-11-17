-- ============================================================================
-- Studio Lexair · Sistema centralizado de anuncios multi-proyecto (web_ads)
-- Permite crear desde /admin anuncios (imagen, GIF o vídeo; Storage o URL externa)
-- con formatos y reglas anti-molestia configurables para StudioLexair y externos.
-- ============================================================================

-- 1) TABLA PRINCIPAL DE ANUNCIOS ---------------------------------------------
create table if not exists public.web_ads (
  id                    uuid primary key default gen_random_uuid(),
  title                 text not null check (char_length(title) between 2 and 90),
  subtitle              text not null default '' check (char_length(subtitle) <= 240),
  badge                 text not null default '' check (char_length(badge) <= 32),
  media_type            text not null check (media_type in ('image', 'gif', 'video')),
  media_url             text not null check (media_url ~ '^(https://|/)'),
  poster_url            text check (poster_url is null or poster_url ~ '^(https://|/)'),
  cta_label             text not null default 'Ver más' check (char_length(cta_label) between 1 and 40),
  target_url            text not null check (target_url ~ '^(https://|/)'),
  project_slug          text check (project_slug is null or project_slug ~ '^[a-z0-9-]{2,60}$'),
  target_mode           text not null default 'all' check (target_mode in ('all', 'selected')),
  target_projects       text[] not null default '{}',
  placement             text not null default 'corner' check (placement in ('corner', 'banner', 'inline', 'modal')),
  position              text not null default 'bottom-right' check (position in ('bottom-right', 'bottom-left', 'top', 'bottom')),
  delay_seconds         integer not null default 6 check (delay_seconds between 0 and 120),
  cooldown_hours        integer not null default 24 check (cooldown_hours between 1 and 720),
  max_views_per_session integer not null default 1 check (max_views_per_session between 1 and 10),
  auto_hide_seconds     integer not null default 0 check (auto_hide_seconds between 0 and 300),
  muted                 boolean not null default true,
  exclude_paths         text[] not null default array['/admin', '/editor', '/contrato', '/checkout', '/pago'],
  priority              integer not null default 10,
  starts_at             timestamptz,
  ends_at               timestamptz,
  active                boolean not null default true,
  impressions           bigint not null default 0,
  clicks                bigint not null default 0,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index if not exists web_ads_active_idx
  on public.web_ads (active, priority desc, created_at desc);

drop trigger if exists web_ads_updated_at on public.web_ads;
create trigger web_ads_updated_at before update on public.web_ads
  for each row execute function public.set_updated_at();

-- 2) SEGURIDAD (RLS) ---------------------------------------------------------
alter table public.web_ads enable row level security;

revoke all on public.web_ads from anon, authenticated;
grant select on public.web_ads to anon, authenticated;
grant insert, update, delete on public.web_ads to authenticated;

drop policy if exists "web_ads: lectura publica vigentes" on public.web_ads;
create policy "web_ads: lectura publica vigentes" on public.web_ads
  for select to anon, authenticated
  using (
    active = true
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
  );

drop policy if exists "web_ads: admin todo" on public.web_ads;
create policy "web_ads: admin todo" on public.web_ads
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 3) CONTADOR SEGURO DE IMPRESIONES Y CLICS ----------------------------------
create or replace function public.record_ad_event(p_ad_id uuid, p_event text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_event = 'impression' then
    update public.web_ads
      set impressions = impressions + 1
      where id = p_ad_id
        and active = true
        and (starts_at is null or starts_at <= now())
        and (ends_at is null or ends_at > now());
  elsif p_event = 'click' then
    update public.web_ads
      set clicks = clicks + 1
      where id = p_ad_id
        and active = true
        and (starts_at is null or starts_at <= now())
        and (ends_at is null or ends_at > now());
  else
    raise exception 'Evento no válido';
  end if;
end;
$$;

revoke all on function public.record_ad_event(uuid, text) from public;
grant execute on function public.record_ad_event(uuid, text) to anon, authenticated;

-- 4) BUCKET DE STORAGE PÚBLICO PARA MULTIMEDIA (máx. 15 MB) ------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ads-media',
  'ads-media',
  true,
  15728640,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'video/mp4', 'video/webm']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "ads-media: lectura publica" on storage.objects;
create policy "ads-media: lectura publica" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'ads-media');

drop policy if exists "ads-media: admin inserta" on storage.objects;
create policy "ads-media: admin inserta" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'ads-media' and public.is_admin());

drop policy if exists "ads-media: admin actualiza" on storage.objects;
create policy "ads-media: admin actualiza" on storage.objects
  for update to authenticated
  using (bucket_id = 'ads-media' and public.is_admin())
  with check (bucket_id = 'ads-media' and public.is_admin());

drop policy if exists "ads-media: admin borra" on storage.objects;
create policy "ads-media: admin borra" on storage.objects
  for delete to authenticated
  using (bucket_id = 'ads-media' and public.is_admin());
