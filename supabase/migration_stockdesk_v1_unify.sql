-- Unifica la ficha y campañas de StockDesk en Studio Lexair con el slug exacto 'stockdesk'
-- sin duplicar registros, conservando todos los anuncios y estadísticas existentes,
-- y agrega deduplicación segura de reintentos en record_ad_event (compatible con stockdesk-flutter).

update public.web_projects
set
  slug = 'stockdesk',
  title = 'StockDesk',
  description = 'Inventario, ventas, kardex, reportes y control para tu negocio en Android ARM64, Windows x64 y web comercial.',
  project_url = 'https://studiolexair.ddns.net/stockdesk',
  embeddable = true,
  featured = true,
  active = true,
  tags = array['Inventario', 'Ventas', 'Android', 'Windows'],
  note = 'Web comercial oficial de StockDesk integrada en Studio Lexair (/stockdesk). Cliente nativo conectado a StudioLexair Ads.'
where slug = 'stock-desk'
  and not exists (select 1 from public.web_projects where slug = 'stockdesk');

update public.web_projects
set
  title = 'StockDesk',
  description = 'Inventario, ventas, kardex, reportes y control para tu negocio en Android ARM64, Windows x64 y web comercial.',
  project_url = 'https://studiolexair.ddns.net/stockdesk',
  embeddable = true,
  featured = true,
  active = true,
  tags = array['Inventario', 'Ventas', 'Android', 'Windows'],
  note = 'Web comercial oficial de StockDesk integrada en Studio Lexair (/stockdesk). Cliente nativo conectado a StudioLexair Ads.'
where slug = 'stockdesk';

-- Normalizar slug legado 'stock-desk' -> 'stockdesk' en campañas existentes (sin crear anuncios ni reiniciar métricas).
update public.web_ads
set
  target_projects = (
    select coalesce(array_agg(distinct case when lower(t) = 'stock-desk' then 'stockdesk' else t end), array[]::text[])
    from unnest(target_projects) as t
  ),
  project_slug = case when lower(coalesce(project_slug, '')) = 'stock-desk' then 'stockdesk' else project_slug end
where 'stock-desk' = any(target_projects)
   or lower(coalesce(project_slug, '')) = 'stock-desk';

-- Apuntar el anuncio existente de StockDesk desde el dominio antiguo hacia /stockdesk en Studio Lexair.
update public.web_ads
set
  title = case when title in ('Stock Desk', 'Stock Desk 2') then 'StockDesk' else title end,
  target_url = 'https://studiolexair.ddns.net/stockdesk'
where target_url like '%stockdesk-lexair.vercel.app%';

-- Normalizar 'stock-desk' -> 'stockdesk' en alcance, estadísticas por proyecto y pings históricos sin perder cifras.
update public.web_ad_reach
set last_project = 'stockdesk'
where lower(coalesce(last_project, '')) = 'stock-desk';

insert into public.web_ad_project_stats (ad_id, project, impressions, unique_users, clicks, unique_clicks, updated_at)
select ad_id, 'stockdesk', impressions, unique_users, clicks, unique_clicks, updated_at
from public.web_ad_project_stats
where project = 'stock-desk'
on conflict (ad_id, project) do update set
  impressions   = public.web_ad_project_stats.impressions + excluded.impressions,
  unique_users  = public.web_ad_project_stats.unique_users + excluded.unique_users,
  clicks        = public.web_ad_project_stats.clicks + excluded.clicks,
  unique_clicks = public.web_ad_project_stats.unique_clicks + excluded.unique_clicks,
  updated_at    = greatest(public.web_ad_project_stats.updated_at, excluded.updated_at);

delete from public.web_ad_project_stats where project = 'stock-desk';

insert into public.web_ad_project_pings (project, last_seen_at, last_source, hits_count)
select 'stockdesk', last_seen_at, last_source, hits_count
from public.web_ad_project_pings
where project = 'stock-desk'
on conflict (project) do update set
  last_seen_at = greatest(public.web_ad_project_pings.last_seen_at, excluded.last_seen_at),
  last_source  = case when excluded.last_source = 'ads.js' then 'ads.js' else public.web_ad_project_pings.last_source end,
  hits_count   = public.web_ad_project_pings.hits_count + excluded.hits_count;

delete from public.web_ad_project_pings where project = 'stock-desk';

-- Normalizar alias en pings y en el registro de eventos con deduplicación segura de reintentos.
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
  if v_proj = 'stock-desk' then
    v_proj := 'stockdesk';
  end if;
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
  v_clean_proj text;
  v_seen_before integer;
  v_last_seen_before timestamptz;
  v_clicked_before timestamptz;
  v_is_active boolean;
  v_new_unique_user integer := 0;
  v_new_unique_click integer := 0;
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
  v_clean_proj := coalesce(nullif(left(lower(trim(coalesce(p_project, ''))), 60), ''), 'studiolexair');
  if v_clean_proj = 'stock-desk' then
    v_clean_proj := 'stockdesk';
  end if;

  if v_clean_visitor is not null then
    select seen_count, last_seen_at, clicked_at
      into v_seen_before, v_last_seen_before, v_clicked_before
      from public.web_ad_reach
      where ad_id = p_ad_id and visitor_key = v_clean_visitor
      for update;

    if not found then
      v_new_unique_user := case when p_event = 'impression' then 1 else 0 end;
      v_new_unique_click := case when p_event = 'click' then 1 else 0 end;
      insert into public.web_ad_reach (
        ad_id, visitor_key, ip_hash, seen_count, click_count, last_project, first_seen_at, last_seen_at, clicked_at
      ) values (
        p_ad_id,
        v_clean_visitor,
        v_clean_ip,
        case when p_event = 'impression' then 1 else 0 end,
        case when p_event = 'click' then 1 else 0 end,
        v_clean_proj,
        now(),
        now(),
        case when p_event = 'click' then now() else null end
      )
      on conflict (ad_id, visitor_key) do nothing;

      if not found then
        return;
      end if;
    else
      -- Deduplicación de reintentos (colas duraderas / red lenta):
      -- un reintento de clic o una impresión repetida en menos de 2 minutos no duplica métricas.
      if p_event = 'click' and v_clicked_before is not null and (now() - v_clicked_before) < interval '15 minutes' then
        return;
      end if;
      if p_event = 'impression' and coalesce(v_seen_before, 0) > 0 and v_last_seen_before is not null and (now() - v_last_seen_before) < interval '2 minutes' then
        return;
      end if;

      v_new_unique_user := case when p_event = 'impression' and coalesce(v_seen_before, 0) = 0 then 1 else 0 end;
      v_new_unique_click := case when p_event = 'click' and v_clicked_before is null then 1 else 0 end;
      update public.web_ad_reach set
        ip_hash      = coalesce(v_clean_ip, ip_hash),
        seen_count   = seen_count + case when p_event = 'impression' then 1 else 0 end,
        click_count  = click_count + case when p_event = 'click' then 1 else 0 end,
        last_project = v_clean_proj,
        last_seen_at = now(),
        clicked_at   = coalesce(clicked_at, case when p_event = 'click' then now() else null end)
      where ad_id = p_ad_id and visitor_key = v_clean_visitor;
    end if;

    update public.web_ads set
      impressions   = impressions + case when p_event = 'impression' then 1 else 0 end,
      unique_users  = unique_users + v_new_unique_user,
      clicks        = clicks + case when p_event = 'click' then 1 else 0 end,
      unique_clicks = unique_clicks + v_new_unique_click
    where id = p_ad_id;
  else
    update public.web_ads set
      impressions = impressions + case when p_event = 'impression' then 1 else 0 end,
      clicks      = clicks + case when p_event = 'click' then 1 else 0 end
    where id = p_ad_id;
  end if;

  insert into public.web_ad_project_stats (ad_id, project, impressions, unique_users, clicks, unique_clicks, updated_at)
  values (
    p_ad_id,
    v_clean_proj,
    case when p_event = 'impression' then 1 else 0 end,
    v_new_unique_user,
    case when p_event = 'click' then 1 else 0 end,
    v_new_unique_click,
    now()
  )
  on conflict (ad_id, project) do update set
    impressions   = web_ad_project_stats.impressions + case when p_event = 'impression' then 1 else 0 end,
    unique_users  = web_ad_project_stats.unique_users + v_new_unique_user,
    clicks        = web_ad_project_stats.clicks + case when p_event = 'click' then 1 else 0 end,
    unique_clicks = web_ad_project_stats.unique_clicks + v_new_unique_click,
    updated_at    = now();
end;
$$;
