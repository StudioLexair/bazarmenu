-- Verificación real de conexión de proyectos en StudioLexair Ads
create table if not exists public.web_ad_project_pings (
  project text primary key,
  last_seen_at timestamptz not null default now(),
  last_source text not null default 'api',
  hits_count bigint not null default 1
);

alter table public.web_ad_project_pings enable row level security;

drop policy if exists web_ad_project_pings_admin_read on public.web_ad_project_pings;
create policy web_ad_project_pings_admin_read on public.web_ad_project_pings
  for select to authenticated using (public.is_admin());

create or replace function public.record_ad_ping(p_project text, p_source text default 'api')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_proj text := lower(regexp_replace(coalesce(p_project, ''), '[^a-z0-9-]', '', 'g'));
  v_src text := case when p_source in ('ads.js', 'api', 'app') then p_source else 'api' end;
begin
  if length(v_proj) < 2 or v_proj = 'all' then
    return;
  end if;
  insert into public.web_ad_project_pings (project, last_seen_at, last_source, hits_count)
  values (v_proj, now(), v_src, 1)
  on conflict (project) do update
    set last_seen_at = now(),
        last_source = case when excluded.last_source = 'ads.js' then 'ads.js' else web_ad_project_pings.last_source end,
        hits_count = web_ad_project_pings.hits_count + 1;
end;
$$;

revoke all on function public.record_ad_ping(text, text) from public, anon, authenticated;

-- Poblar historial inicial desde el tráfico ya registrado en web_ad_project_stats
insert into public.web_ad_project_pings (project, last_seen_at, last_source, hits_count)
select
  lower(project),
  max(updated_at),
  'ads.js',
  greatest(1, sum(impressions))
from public.web_ad_project_stats
where length(trim(project)) >= 2
group by lower(project)
on conflict (project) do update
  set last_seen_at = greatest(web_ad_project_pings.last_seen_at, excluded.last_seen_at),
      hits_count = greatest(web_ad_project_pings.hits_count, excluded.hits_count);
