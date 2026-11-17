-- StudioLexair Platform v3:
-- 1) Reseñas verificadas con enlace real a la web del cliente (owner_user_id + web_projects).
-- 2) Aprobación interactiva de fase por el colaborador (client_approved_phase).
-- 3) Podio mensual anónimo de embajadores (top_ambassadors_month).
-- 4) Segmentación por ruta en anuncios (web_ads.target_paths).
-- 5) Vigencia y cupos en propuestas personalizadas (/para/:slug).
-- 6) Historial público de disponibilidad y latencia (web_health_checks).
-- 7) Publicación Realtime segura para notificaciones en vivo.

-- 1) Reseñas con prueba visual real del proyecto del cliente
alter table public.web_reviews
  add column if not exists project_slug text not null default '',
  add column if not exists project_url text not null default '';

create or replace function public.submit_verified_review(
  p_rating integer,
  p_author_name text,
  p_business_name text,
  p_comment text
)
returns public.web_reviews
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_author text;
  v_business text;
  v_comment text;
  v_has_collab boolean := false;
  v_has_amb boolean := false;
  v_collab_biz text := '';
  v_proj_slug text := '';
  v_proj_url text := '';
  v_amb_name text := '';
  v_profile_name text := '';
  v_role text := 'Miembro StudioLexair';
  v_row public.web_reviews;
begin
  if v_uid is null then
    raise exception 'Debes iniciar sesión con una cuenta de StudioLexair para dejar una reseña.';
  end if;

  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Elige una valoración entre 1 y 5 estrellas.';
  end if;

  v_comment := regexp_replace(btrim(coalesce(p_comment, '')), '\s+', ' ', 'g');
  if char_length(v_comment) < 10 then
    raise exception 'Escribe al menos 10 caracteres contando tu experiencia.';
  end if;
  if char_length(v_comment) > 500 then
    v_comment := left(v_comment, 500);
  end if;

  select
    l.business_name,
    coalesce(p.slug, ''),
    coalesce(p.project_url, '')
  into v_collab_biz, v_proj_slug, v_proj_url
  from public.web_collaborator_links l
  left join public.web_projects p on p.id = l.project_id and p.active = true
  where l.owner_user_id = v_uid
  order by l.updated_at desc
  limit 1;
  v_has_collab := found;

  select full_name
    into v_amb_name
    from public.web_ambassadors
    where user_id = v_uid
    limit 1;
  v_has_amb := found;

  select full_name
    into v_profile_name
    from public.profiles
    where id = v_uid
    limit 1;

  if v_has_collab and v_has_amb then
    v_role := 'Cliente y Embajador';
  elsif v_has_collab then
    v_role := 'Cliente verificado';
  elsif v_has_amb then
    v_role := 'Embajador verificado';
  else
    v_role := 'Miembro StudioLexair';
  end if;

  v_author := btrim(coalesce(p_author_name, ''));
  if v_author = '' then
    v_author := coalesce(nullif(btrim(v_amb_name), ''), nullif(btrim(v_profile_name), ''), 'Cliente StudioLexair');
  end if;
  if char_length(v_author) < 2 or char_length(v_author) > 80 then
    raise exception 'Escribe tu nombre (entre 2 y 80 caracteres).';
  end if;

  v_business := left(btrim(coalesce(nullif(btrim(p_business_name), ''), v_collab_biz, '')), 90);

  insert into public.web_reviews (
    user_id, author_name, business_name, author_role, rating, comment, visible, project_slug, project_url
  ) values (
    v_uid, v_author, v_business, v_role, p_rating, v_comment, true, coalesce(v_proj_slug, ''), coalesce(v_proj_url, '')
  )
  on conflict (user_id) do update set
    author_name = excluded.author_name,
    business_name = excluded.business_name,
    author_role = excluded.author_role,
    rating = excluded.rating,
    comment = excluded.comment,
    project_slug = excluded.project_slug,
    project_url = excluded.project_url,
    updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.submit_verified_review(integer, text, text, text) from public, anon;
grant execute on function public.submit_verified_review(integer, text, text, text) to authenticated;

-- 2) Aprobación interactiva de fase en /colaboradores/panel
alter table public.web_collaborator_links
  add column if not exists client_approved_phase smallint not null default 0 check (client_approved_phase between 0 and 4),
  add column if not exists client_approved_at timestamptz;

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
    'client_approved_phase', l.client_approved_phase,
    'client_approved_at', l.client_approved_at,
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

create or replace function public.approve_collaborator_phase(p_link_id uuid, p_phase smallint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.web_collaborator_links;
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión para aprobar una fase.';
  end if;
  if p_phase is null or p_phase < 1 or p_phase > 4 then
    raise exception 'Fase no válida.';
  end if;

  update public.web_collaborator_links
     set client_approved_phase = greatest(client_approved_phase, least(p_phase, project_phase)),
         client_approved_at = now(),
         updated_at = now()
   where id = p_link_id
     and owner_user_id = auth.uid()
     and project_phase >= p_phase
  returning * into v_row;

  if not found then
    raise exception 'No tienes acceso o esa fase aún no está lista para aprobar.';
  end if;

  return public.link_dashboard(v_row);
end;
$$;
revoke all on function public.approve_collaborator_phase(uuid, smallint) from public, anon;
grant execute on function public.approve_collaborator_phase(uuid, smallint) to authenticated;

-- 3) Podio mensual anónimo de embajadores (sin datos personales)
create or replace function public.top_ambassadors_month()
returns table (
  rank_pos integer,
  initials text,
  code_hint text,
  paid_count integer
)
language sql
stable
security definer
set search_path = public
as $$
  with ranked as (
    select
      a.id,
      upper(
        coalesce(nullif(left(split_part(btrim(a.full_name), ' ', 1), 1), ''), 'E') || '.' ||
        coalesce(nullif(left(split_part(btrim(a.full_name), ' ', 2), 1), ''), 'L') || '.'
      ) as initials,
      '***' || right(a.code, 3) as code_hint,
      count(r.id)::integer as paid_count
    from public.web_ambassadors a
    join public.web_referrals r
      on r.ambassador_id = a.id
     and r.stage >= 4
     and r.paid_at >= date_trunc('month', now() at time zone 'America/Havana')
    where a.status = 'activo'
    group by a.id, a.full_name, a.code
    order by paid_count desc, min(r.paid_at) asc
    limit 5
  )
  select row_number() over (order by paid_count desc)::integer as rank_pos,
         initials, code_hint, paid_count
  from ranked;
$$;
revoke all on function public.top_ambassadors_month() from public;
grant execute on function public.top_ambassadors_month() to anon, authenticated;

-- 4) Anuncios v2: segmentación por ruta específica (p.ej. ['/planes', '/catalogo/plantilla'])
alter table public.web_ads
  add column if not exists target_paths text[] not null default '{}'::text[];

-- 5) Propuestas personalizadas: vigencia y cupos semanales
alter table public.web_custom_proposals
  add column if not exists valid_until timestamptz,
  add column if not exists weekly_slots smallint check (weekly_slots is null or weekly_slots between 1 and 20);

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
    'valid_until', r.valid_until,
    'weekly_slots', r.weekly_slots,
    'recommended_plan', v_plan,
    'demo', v_demo,
    'views_count', r.views_count + 1);
end;
$$;
revoke all on function public.open_custom_proposal(text) from public;
grant execute on function public.open_custom_proposal(text) to anon, authenticated;

-- 6) Historial público de disponibilidad y latencia
create table if not exists public.web_health_checks (
  id bigint generated always as identity primary key,
  ok boolean not null,
  avg_latency_ms integer not null check (avg_latency_ms >= 0),
  checked_projects integer not null default 0,
  down_projects text[] not null default '{}'::text[],
  checked_at timestamptz not null default now()
);
create index if not exists web_health_checks_checked_idx on public.web_health_checks (checked_at desc);

alter table public.web_health_checks enable row level security;
revoke all on public.web_health_checks from anon, authenticated;
grant select on public.web_health_checks to anon, authenticated;

drop policy if exists "web_health_checks_public_select" on public.web_health_checks;
create policy "web_health_checks_public_select"
  on public.web_health_checks
  for select
  using (true);

insert into public.web_health_checks (ok, avg_latency_ms, checked_projects, down_projects)
select true, 185, 9, '{}'::text[]
where not exists (select 1 from public.web_health_checks);

-- 7) Notificaciones Realtime para admin y portal de clientes
do $$
declare
  t text;
begin
  foreach t in array array['web_leads', 'web_quotes', 'web_contracts', 'web_client_requests', 'web_reviews'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
      when undefined_object then null;
    end;
  end loop;
end $$;
