-- ============================================================================
-- Studio Lexair · Portal de colaboradores, analíticas, tickets y propuestas
-- Proyecto Supabase: ywrspyrplgwxkwdboaiz
-- Idempotente. No modifica web_projects, web_plans, web_leads ni las tablas del CRM.
-- Requiere is_admin() y set_updated_at() ya existentes (supabase_schema.sql).
-- ============================================================================

-- 0) GENERADOR DE CÓDIGOS (LEX-XXXX-XXXX, hexadecimal mayúsculas). Va antes de la tabla,
--    porque la tabla lo usa como valor por defecto.
create or replace function public.gen_invite_code()
returns text
language sql
volatile
set search_path = public
as $$
  select 'LEX-'
    || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 4))
    || '-'
    || upper(substr(md5(clock_timestamp()::text || random()::text || 'lx'), 1, 4));
$$;
grant execute on function public.gen_invite_code() to authenticated;

-- 1) VINCULACIÓN DE PROYECTOS CON CLIENTES (código secreto + estado del proyecto)
create table if not exists public.web_collaborator_links (
  id                  uuid primary key default gen_random_uuid(),
  project_id          uuid not null unique references public.web_projects(id) on delete cascade,
  invite_code         text not null unique default public.gen_invite_code()
                        check (invite_code ~ '^LEX-[A-F0-9]{4}-[A-F0-9]{4}$'),
  owner_user_id       uuid references auth.users(id) on delete set null,
  business_name       text not null default '' check (char_length(business_name) <= 80),
  current_plan_slug   text not null default 'basica'
                        check (current_plan_slug in ('basica', 'avanzada', 'bots', 'sistema', 'custom')),
  project_phase       smallint not null default 1 check (project_phase between 1 and 4),
  progress_percent    smallint not null default 0 check (progress_percent between 0 and 100),
  payment_status      text not null default 'pendiente'
                        check (payment_status in ('pendiente', 'parcial', 'pagado_total')),
  amount_paid_cup     integer not null default 0 check (amount_paid_cup >= 0),
  amount_total_cup    integer not null default 0 check (amount_total_cup >= 0),
  maintenance_active  boolean not null default false,
  revisions_used      integer not null default 0 check (revisions_used >= 0),
  revisions_total     integer not null default 3 check (revisions_total >= 0),
  apk_download_url    text check (apk_download_url is null or apk_download_url ~ '^https://'),
  deliverables_notes  text not null default '' check (char_length(deliverables_notes) <= 2000),
  views_count         integer not null default 0 check (views_count >= 0),
  whatsapp_clicks_count integer not null default 0 check (whatsapp_clicks_count >= 0),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists web_collaborator_links_owner_idx on public.web_collaborator_links (owner_user_id);

drop trigger if exists web_collaborator_links_updated_at on public.web_collaborator_links;
create trigger web_collaborator_links_updated_at before update on public.web_collaborator_links
  for each row execute function public.set_updated_at();

-- 2) EVENTOS DE ANALÍTICAS (visitas, clics a WhatsApp, aperturas en el repositorio)
create table if not exists public.web_analytics_events (
  id          bigint generated always as identity primary key,
  project_id  uuid not null references public.web_projects(id) on delete cascade,
  event_type  text not null check (event_type in ('view', 'whatsapp_click', 'viewer_open')),
  device_type text not null check (device_type in ('mobile', 'tablet', 'desktop')),
  referrer    text check (char_length(referrer) <= 300),
  created_at  timestamptz not null default now()
);

create index if not exists web_analytics_events_project_idx on public.web_analytics_events (project_id, created_at desc);

-- 3) TICKETS DE CLIENTES (ajustes, errores, mejoras y mantenimiento)
create table if not exists public.web_client_requests (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.web_projects(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  request_type text not null check (request_type in ('ajuste', 'error', 'upgrade_plan', 'mantenimiento', 'funcion_nueva')),
  title        text not null check (char_length(title) between 3 and 120),
  description  text not null default '' check (char_length(description) <= 1000),
  status       text not null default 'pendiente' check (status in ('pendiente', 'en_proceso', 'completado')),
  created_at   timestamptz not null default now()
);

create index if not exists web_client_requests_project_idx on public.web_client_requests (project_id, created_at desc);

-- 4) PROPUESTAS PERSONALIZADAS (/para/:slug)
create table if not exists public.web_custom_proposals (
  id                    uuid primary key default gen_random_uuid(),
  slug                  text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  business_name         text not null check (char_length(business_name) between 2 and 80),
  business_category     text not null default '' check (char_length(business_category) <= 60),
  custom_message        text not null default '' check (char_length(custom_message) <= 400),
  recommended_plan_slug text not null default 'avanzada'
                          check (recommended_plan_slug in ('basica', 'avanzada', 'bots', 'sistema')),
  demo_project_slug     text check (demo_project_slug is null or demo_project_slug ~ '^[a-z0-9-]{2,60}$'),
  discount_badge        text check (discount_badge is null or char_length(discount_badge) <= 40),
  views_count           integer not null default 0 check (views_count >= 0),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

drop trigger if exists web_custom_proposals_updated_at on public.web_custom_proposals;
create trigger web_custom_proposals_updated_at before update on public.web_custom_proposals
  for each row execute function public.set_updated_at();

-- 6) SEGURIDAD: RLS y permisos ------------------------------------------------
alter table public.web_collaborator_links enable row level security;
alter table public.web_analytics_events   enable row level security;
alter table public.web_client_requests    enable row level security;
alter table public.web_custom_proposals   enable row level security;

-- Las tablas nuevas no se exponen a anon ni a authenticated por defecto.
revoke all on public.web_collaborator_links, public.web_analytics_events,
              public.web_client_requests, public.web_custom_proposals from anon, authenticated;

-- El administrador gestiona todo desde /admin (is_admin()).
grant select, insert, update, delete on public.web_collaborator_links, public.web_client_requests,
  public.web_custom_proposals to authenticated;
grant select on public.web_analytics_events to authenticated;

drop policy if exists "links: admin todo" on public.web_collaborator_links;
create policy "links: admin todo" on public.web_collaborator_links
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "events: admin lee" on public.web_analytics_events;
create policy "events: admin lee" on public.web_analytics_events
  for select to authenticated using (public.is_admin());

drop policy if exists "requests: admin todo" on public.web_client_requests;
create policy "requests: admin todo" on public.web_client_requests
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "requests: dueno lee las suyas" on public.web_client_requests;
create policy "requests: dueno lee las suyas" on public.web_client_requests
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "proposals: admin todo" on public.web_custom_proposals;
create policy "proposals: admin todo" on public.web_custom_proposals
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 7) FUNCIONES INTERNAS (no ejecutables por clientes) -------------------------
create or replace function public.link_dashboard(l public.web_collaborator_links)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'link_id', l.id,
    'business_name', l.business_name,
    'project', (
      select jsonb_build_object(
        'slug', p.slug, 'title', p.title, 'description', p.description, 'project_url', p.project_url,
        'image_url', p.image_url, 'category', p.category, 'tags', p.tags, 'note', p.note,
        'embeddable', p.embeddable, 'featured', p.featured, 'active', p.active)
      from public.web_projects p where p.id = l.project_id),
    'plan', coalesce(
      (select jsonb_build_object('code', w.code, 'name', w.name, 'price_cup', w.price_cup)
         from public.web_plans w where w.code = l.current_plan_slug),
      jsonb_build_object('code', 'custom', 'name', 'Desarrollo a medida', 'price_cup', null)),
    'phase', l.project_phase,
    'phase_name', case l.project_phase
      when 1 then 'Análisis y definición' when 2 then 'Desarrollo' when 3 then 'Revisión y capacitación' else 'Entrega y cierre' end,
    'progress_percent', l.progress_percent,
    'payment', jsonb_build_object('status', l.payment_status, 'paid_cup', l.amount_paid_cup, 'total_cup', l.amount_total_cup),
    'maintenance_active', l.maintenance_active,
    'revisions', jsonb_build_object('used', l.revisions_used, 'total', l.revisions_total),
    'deliverables', jsonb_build_object(
      'unlocked', l.payment_status = 'pagado_total',
      'apk_download_url', case when l.payment_status = 'pagado_total' then l.apk_download_url end,
      'notes', case when l.payment_status = 'pagado_total' then l.deliverables_notes else '' end),
    'counters', jsonb_build_object('views', l.views_count, 'whatsapp_clicks', l.whatsapp_clicks_count),
    'updated_at', l.updated_at
  );
$$;

revoke all on function public.link_dashboard(public.web_collaborator_links) from public, anon, authenticated;

-- 8) RPC PARA CLIENTES (autenticados) -----------------------------------------

-- Canjea un código de vinculación: asigna el proyecto a la cuenta que lo canjea.
create or replace function public.claim_project_with_code(p_invite_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.web_collaborator_links;
  v_code text := upper(btrim(coalesce(p_invite_code, '')));
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión para vincular tu proyecto.';
  end if;
  select * into l from public.web_collaborator_links where invite_code = v_code for update;
  if not found then
    raise exception 'El código no es válido. Revísalo o pídele uno nuevo a Yolexis.';
  end if;
  if l.owner_user_id is not null and l.owner_user_id <> auth.uid() then
    raise exception 'Este código ya fue vinculado a otra cuenta.';
  end if;
  update public.web_collaborator_links set owner_user_id = auth.uid() where id = l.id returning * into l;
  return public.link_dashboard(l);
end;
$$;

-- Proyectos vinculados a la cuenta actual (sin código ni datos de otros clientes).
create or replace function public.my_collaborator_projects()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(public.link_dashboard(l) order by l.created_at), '[]'::jsonb)
  from public.web_collaborator_links l
  where l.owner_user_id = auth.uid();
$$;

-- Analíticas del proyecto del cliente: totales, dispositivos y serie diaria (zona horaria de Cuba).
create or replace function public.get_my_analytics(p_link_id uuid, p_days integer default 14)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_project uuid;
  v_days integer := least(greatest(coalesce(p_days, 14), 1), 90);
  v_today date := (now() at time zone 'America/Havana')::date;
  v_totals jsonb;
  v_daily jsonb;
begin
  select project_id into v_project from public.web_collaborator_links
    where id = p_link_id and owner_user_id = auth.uid();
  if v_project is null then
    raise exception 'No tienes acceso a este proyecto.';
  end if;

  select jsonb_build_object(
    'views', count(*) filter (where event_type = 'view'),
    'whatsapp_clicks', count(*) filter (where event_type = 'whatsapp_click'),
    'repo_opens', count(*) filter (where event_type = 'viewer_open'),
    'devices', jsonb_build_object(
      'mobile', count(*) filter (where event_type = 'view' and device_type = 'mobile'),
      'tablet', count(*) filter (where event_type = 'view' and device_type = 'tablet'),
      'desktop', count(*) filter (where event_type = 'view' and device_type = 'desktop')))
  into v_totals
  from public.web_analytics_events
  where project_id = v_project
    and (created_at at time zone 'America/Havana')::date > v_today - (v_days - 1);

  select coalesce(jsonb_agg(s.row_json order by s.day_ts), '[]'::jsonb) into v_daily
  from (
    select g.day_ts,
      jsonb_build_object(
        'day', to_char(g.day_ts, 'YYYY-MM-DD'),
        'views', count(e.id) filter (where e.event_type = 'view'),
        'whatsapp', count(e.id) filter (where e.event_type = 'whatsapp_click'),
        'repo', count(e.id) filter (where e.event_type = 'viewer_open')) as row_json
    from generate_series(v_today - (v_days - 1), v_today, interval '1 day') as g(day_ts)
    left join public.web_analytics_events e
      on e.project_id = v_project
     and (e.created_at at time zone 'America/Havana')::date = g.day_ts::date
    group by g.day_ts
  ) s;

  return v_totals || jsonb_build_object('daily', v_daily);
end;
$$;

-- Ticket o solicitud del cliente (ajuste, error, mejora o mantenimiento).
create or replace function public.submit_client_request(
  p_link_id uuid, p_type text, p_title text, p_description text default '')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión para enviar una solicitud.';
  end if;
  select project_id into v_project from public.web_collaborator_links
    where id = p_link_id and owner_user_id = auth.uid();
  if v_project is null then
    raise exception 'No tienes acceso a este proyecto.';
  end if;
  insert into public.web_client_requests (project_id, user_id, request_type, title, description)
  values (v_project, auth.uid(), p_type, btrim(p_title), btrim(coalesce(p_description, '')))
  returning id into v_id;
  return v_id;
end;
$$;

-- Estado público de un proyecto con su código (sin importes ni datos de contacto).
create or replace function public.project_status_by_code(p_invite_code text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select jsonb_build_object(
        'found', true,
        'business_name', l.business_name,
        'project_title', p.title,
        'phase', l.project_phase,
        'phase_name', case l.project_phase
          when 1 then 'Análisis y definición' when 2 then 'Desarrollo' when 3 then 'Revisión y capacitación' else 'Entrega y cierre' end,
        'progress_percent', l.progress_percent,
        'payment_status', l.payment_status)
       from public.web_collaborator_links l
       join public.web_projects p on p.id = l.project_id
       where l.invite_code = upper(btrim(coalesce(p_invite_code, '')))),
    jsonb_build_object('found', false));
$$;

-- 9) RPC PÚBLICAS (anon): eventos desde el repositorio y desde el sitio del cliente
create or replace function public.record_project_event(
  p_slug text, p_event text, p_device text default 'desktop', p_referrer text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid;
  v_device text := case when p_device in ('mobile', 'tablet', 'desktop') then p_device else 'desktop' end;
begin
  if p_event not in ('view', 'whatsapp_click', 'viewer_open') then
    raise exception 'Evento no válido.';
  end if;
  select id into v_project from public.web_projects where slug = p_slug and active;
  if v_project is null then
    return;
  end if;
  insert into public.web_analytics_events (project_id, event_type, device_type, referrer)
  values (v_project, p_event, v_device, left(p_referrer, 300));
  update public.web_collaborator_links set
    views_count = views_count + (case when p_event = 'view' then 1 else 0 end),
    whatsapp_clicks_count = whatsapp_clicks_count + (case when p_event = 'whatsapp_click' then 1 else 0 end)
  where project_id = v_project;
end;
$$;

-- Propuesta personalizada: devuelve sus datos y suma una visita (para que Yolexis lo vea en /admin).
create or replace function public.open_custom_proposal(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.web_custom_proposals;
  v_demo jsonb;
  v_plan jsonb;
begin
  select * into r from public.web_custom_proposals where slug = lower(btrim(coalesce(p_slug, '')));
  if not found then
    return null;
  end if;
  update public.web_custom_proposals set views_count = views_count + 1 where id = r.id;
  select jsonb_build_object('slug', p.slug, 'title', p.title, 'description', p.description,
      'project_url', p.project_url, 'image_url', p.image_url, 'embeddable', p.embeddable)
    into v_demo from public.web_projects p where p.slug = r.demo_project_slug and p.active;
  select jsonb_build_object('code', w.code, 'name', w.name, 'price_cup', w.price_cup)
    into v_plan from public.web_plans w where w.code = r.recommended_plan_slug;
  return jsonb_build_object(
    'slug', r.slug,
    'business_name', r.business_name,
    'business_category', r.business_category,
    'custom_message', r.custom_message,
    'discount_badge', r.discount_badge,
    'recommended_plan', v_plan,
    'demo', v_demo,
    'views_count', r.views_count + 1);
end;
$$;

-- Permisos de ejecución de cada RPC
revoke all on function public.claim_project_with_code(text), public.my_collaborator_projects(),
  public.get_my_analytics(uuid, integer), public.submit_client_request(uuid, text, text, text),
  public.project_status_by_code(text), public.record_project_event(text, text, text, text),
  public.open_custom_proposal(text) from public;

grant execute on function public.claim_project_with_code(text), public.my_collaborator_projects(),
  public.get_my_analytics(uuid, integer), public.submit_client_request(uuid, text, text, text)
  to authenticated;
grant execute on function public.project_status_by_code(text), public.record_project_event(text, text, text, text),
  public.open_custom_proposal(text) to anon, authenticated;
