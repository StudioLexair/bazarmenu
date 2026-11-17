-- ============================================================================
-- Studio Lexair · Anuncios v2: alcance de usuarios únicos (web_ad_reach),
-- frecuencia anti-repetición ('once' | 'cooldown' | 'session') y deduplicación
-- entre distintos proyectos.
-- ============================================================================

alter table public.web_ads
  add column if not exists unique_users bigint not null default 0,
  add column if not exists unique_clicks bigint not null default 0,
  add column if not exists frequency_mode text not null default 'cooldown',
  add column if not exists dedupe_across_projects boolean not null default true;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'web_ads_frequency_mode_check'
  ) then
    alter table public.web_ads
      add constraint web_ads_frequency_mode_check
      check (frequency_mode in ('once', 'cooldown', 'session'));
  end if;
end $$;

create table if not exists public.web_ad_reach (
  ad_id         uuid not null references public.web_ads(id) on delete cascade,
  visitor_key   text not null check (char_length(visitor_key) between 4 and 128),
  ip_hash       text,
  seen_count    integer not null default 0,
  click_count   integer not null default 0,
  last_project  text,
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  clicked_at    timestamptz,
  primary key (ad_id, visitor_key)
);

alter table public.web_ad_reach
  add column if not exists ip_hash text;

create index if not exists web_ad_reach_visitor_idx
  on public.web_ad_reach (visitor_key, last_seen_at desc);

create index if not exists web_ad_reach_ip_idx
  on public.web_ad_reach (ip_hash, last_seen_at desc);

alter table public.web_ad_reach enable row level security;

revoke all on public.web_ad_reach from anon, authenticated;
grant select on public.web_ad_reach to authenticated;

drop policy if exists "web_ad_reach: admin lee" on public.web_ad_reach;
create policy "web_ad_reach: admin lee" on public.web_ad_reach
  for select to authenticated using (public.is_admin());

-- Reemplaza el RPC anterior manteniendo compatibilidad.
drop function if exists public.record_ad_event(uuid, text);
drop function if exists public.record_ad_event(uuid, text, text, text);

create or replace function public.record_ad_event(
  p_ad_id uuid,
  p_event text,
  p_visitor_key text default null,
  p_project text default null,
  p_ip_hash text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean_visitor text;
  v_clean_ip text;
  v_seen_before integer;
  v_clicked_before timestamptz;
  v_is_active boolean;
begin
  if p_event not in ('impression', 'click') then
    raise exception 'Evento no válido';
  end if;

  select true into v_is_active
  from public.web_ads
  where id = p_ad_id
    and active = true
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now());

  if not coalesce(v_is_active, false) then
    return;
  end if;

  v_clean_ip := nullif(left(trim(coalesce(p_ip_hash, '')), 64), '');
  v_clean_visitor := coalesce(nullif(left(trim(coalesce(p_visitor_key, '')), 120), ''), v_clean_ip);

  if v_clean_visitor is not null then
    select seen_count, clicked_at
      into v_seen_before, v_clicked_before
      from public.web_ad_reach
      where ad_id = p_ad_id and visitor_key = v_clean_visitor
      for update;

    if not found then
      insert into public.web_ad_reach (
        ad_id, visitor_key, ip_hash, seen_count, click_count, last_project, first_seen_at, last_seen_at, clicked_at
      ) values (
        p_ad_id,
        v_clean_visitor,
        v_clean_ip,
        case when p_event = 'impression' then 1 else 0 end,
        case when p_event = 'click' then 1 else 0 end,
        nullif(left(trim(coalesce(p_project, '')), 60), ''),
        now(),
        now(),
        case when p_event = 'click' then now() else null end
      );

      update public.web_ads set
        impressions   = impressions + case when p_event = 'impression' then 1 else 0 end,
        unique_users  = unique_users + case when p_event = 'impression' then 1 else 0 end,
        clicks        = clicks + case when p_event = 'click' then 1 else 0 end,
        unique_clicks = unique_clicks + case when p_event = 'click' then 1 else 0 end
      where id = p_ad_id;
    else
      update public.web_ad_reach set
        ip_hash      = coalesce(v_clean_ip, ip_hash),
        seen_count   = seen_count + case when p_event = 'impression' then 1 else 0 end,
        click_count  = click_count + case when p_event = 'click' then 1 else 0 end,
        last_project = coalesce(nullif(left(trim(coalesce(p_project, '')), 60), ''), last_project),
        last_seen_at = now(),
        clicked_at   = coalesce(clicked_at, case when p_event = 'click' then now() else null end)
      where ad_id = p_ad_id and visitor_key = v_clean_visitor;

      update public.web_ads set
        impressions   = impressions + case when p_event = 'impression' then 1 else 0 end,
        unique_users  = unique_users + case when p_event = 'impression' and coalesce(v_seen_before, 0) = 0 then 1 else 0 end,
        clicks        = clicks + case when p_event = 'click' then 1 else 0 end,
        unique_clicks = unique_clicks + case when p_event = 'click' and v_clicked_before is null then 1 else 0 end
      where id = p_ad_id;
    end if;
  else
    update public.web_ads set
      impressions = impressions + case when p_event = 'impression' then 1 else 0 end,
      clicks      = clicks + case when p_event = 'click' then 1 else 0 end
    where id = p_ad_id;
  end if;
end;
$$;

revoke all on function public.record_ad_event(uuid, text, text, text, text) from public;
grant execute on function public.record_ad_event(uuid, text, text, text, text) to anon, authenticated;

-- Inicializar unique_users/unique_clicks en anuncios existentes si ya tuvieron impresiones/clics
update public.web_ads
set
  unique_users = greatest(unique_users, case when impressions > 0 then 1 else 0 end),
  unique_clicks = greatest(unique_clicks, case when clicks > 0 then 1 else 0 end)
where (impressions > 0 and unique_users = 0) or (clicks > 0 and unique_clicks = 0);
