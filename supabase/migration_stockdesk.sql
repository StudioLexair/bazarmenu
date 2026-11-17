-- Integración de Stock Desk 2 dentro de Studio Lexair:
-- 1) Control de acceso servidor-verificado exclusivo para compradores/colaboradores y ADMIN.
-- 2) Respaldo en la nube opcional por cuenta autorizada (web_stockdesk_snapshots).
-- 3) Activación de vista en vivo (#repositorio) apuntando a /stockdesk.

alter table public.web_collaborator_links
  add column if not exists stockdesk_enabled boolean not null default true;

create or replace function public.has_stockdesk_access(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_uid is not null
    and (
      exists (
        select 1 from public.profiles pr
        where pr.id = p_uid and pr.role = 'ADMIN'
      )
      or exists (
        select 1 from public.web_collaborator_links l
        where l.owner_user_id = p_uid
          and coalesce(l.stockdesk_enabled, true) = true
      )
    );
$$;

revoke all on function public.has_stockdesk_access(uuid) from public;
grant execute on function public.has_stockdesk_access(uuid) to authenticated;

create or replace function public.stockdesk_access_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_email text := '';
  v_link record;
  v_has_any_link boolean := false;
begin
  if v_uid is null then
    return jsonb_build_object(
      'allowed', false,
      'is_admin', false,
      'reason', 'unauthenticated',
      'user_id', null,
      'email', '',
      'business_name', '',
      'plan_slug', ''
    );
  end if;

  select exists (
    select 1 from public.profiles pr
    where pr.id = v_uid and pr.role = 'ADMIN'
  ) into v_is_admin;

  select coalesce(u.email, '') into v_email
  from auth.users u
  where u.id = v_uid;

  select l.id, l.business_name, l.current_plan_slug, l.payment_status, l.stockdesk_enabled
  into v_link
  from public.web_collaborator_links l
  where l.owner_user_id = v_uid
    and coalesce(l.stockdesk_enabled, true) = true
  order by l.updated_at desc nulls last, l.created_at desc
  limit 1;

  if v_is_admin or v_link.id is not null then
    return jsonb_build_object(
      'allowed', true,
      'is_admin', v_is_admin,
      'reason', case when v_is_admin and v_link.id is null then 'admin' else 'collaborator' end,
      'user_id', v_uid,
      'email', v_email,
      'business_name', coalesce(nullif(v_link.business_name, ''), case when v_is_admin then 'Studio Lexair Admin' else 'Colaborador Studio Lexair' end),
      'plan_slug', coalesce(nullif(v_link.current_plan_slug, ''), 'sistema'),
      'payment_status', coalesce(v_link.payment_status, case when v_is_admin then 'pagado_total' else 'pendiente' end)
    );
  end if;

  select exists (
    select 1 from public.web_collaborator_links l
    where l.owner_user_id = v_uid
  ) into v_has_any_link;

  return jsonb_build_object(
    'allowed', false,
    'is_admin', false,
    'reason', case when v_has_any_link then 'disabled_by_admin' else 'not_collaborator' end,
    'user_id', v_uid,
    'email', v_email,
    'business_name', '',
    'plan_slug', ''
  );
end;
$$;

revoke all on function public.stockdesk_access_status() from public;
grant execute on function public.stockdesk_access_status() to anon, authenticated;

-- Exponer stockdesk_enabled dentro del payload de link_dashboard sin alterar campos existentes.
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
    'stockdesk_enabled', coalesce(l.stockdesk_enabled, true),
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

-- Respaldo en la nube de Stock Desk para colaboradores autorizados.
create table if not exists public.web_stockdesk_snapshots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  business_name text not null default '',
  app_version text not null default '2.1.0',
  data_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.web_stockdesk_snapshots enable row level security;

drop policy if exists "stockdesk_snapshot_own_select" on public.web_stockdesk_snapshots;
create policy "stockdesk_snapshot_own_select"
on public.web_stockdesk_snapshots
for select
to authenticated
using (
  auth.uid() = user_id
  and public.has_stockdesk_access(auth.uid())
);

drop policy if exists "stockdesk_snapshot_own_insert" on public.web_stockdesk_snapshots;
create policy "stockdesk_snapshot_own_insert"
on public.web_stockdesk_snapshots
for insert
to authenticated
with check (
  auth.uid() = user_id
  and public.has_stockdesk_access(auth.uid())
);

drop policy if exists "stockdesk_snapshot_own_update" on public.web_stockdesk_snapshots;
create policy "stockdesk_snapshot_own_update"
on public.web_stockdesk_snapshots
for update
to authenticated
using (
  auth.uid() = user_id
  and public.has_stockdesk_access(auth.uid())
)
with check (
  auth.uid() = user_id
  and public.has_stockdesk_access(auth.uid())
);

drop policy if exists "stockdesk_snapshot_admin_select" on public.web_stockdesk_snapshots;
create policy "stockdesk_snapshot_admin_select"
on public.web_stockdesk_snapshots
for select
to authenticated
using (public.is_admin());

-- Activar el proyecto Stock Desk en el repositorio de Studio Lexair apuntando a /stockdesk (embebible).
update public.web_projects
set
  title = 'Stock Desk 2',
  description = 'Inventario, punto de venta, múltiples almacenes, finanzas, kardex y asistente IA en un mismo sistema. Acceso online exclusivo para clientes y colaboradores.',
  project_url = 'https://studiolexair.ddns.net/stockdesk',
  embeddable = true,
  featured = true,
  active = true,
  tags = array['Inventario', 'POS', 'Finanzas', 'Colaboradores'],
  note = 'Integrado en Studio Lexair (/stockdesk). Acceso online gratuito incluido al adquirir tu sistema o código de colaborador.'
where slug = 'stock-desk';
