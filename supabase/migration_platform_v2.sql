-- StudioLexair Platform v2: Conversión, Editor slugs permanentes, Ads v3 (A/B + dispositivo + desglose por proyecto),
-- ecosistema de apps (versiones/SHA-256/descargas), alertas Telegram de contratos y auditoría admin.
-- Idempotente.

-- 1) Prospectos y cotizaciones: origen 'editor', agenda de seguimiento y vínculo de catálogo
alter table public.web_leads drop constraint if exists web_leads_source_check;
alter table public.web_leads add constraint web_leads_source_check
  check (source in ('plan', 'configurador', 'repositorio', 'contacto', 'formulario', 'editor'));

alter table public.web_leads
  add column if not exists follow_up_at timestamptz,
  add column if not exists follow_up_note text,
  add column if not exists catalog_slug text;

alter table public.web_quotes
  add column if not exists follow_up_at timestamptz,
  add column if not exists follow_up_note text,
  add column if not exists catalog_slug text,
  add column if not exists converted_contract_id uuid references public.web_contracts(id) on delete set null;

-- 2) Catálogos (/editor): enlaces permanentes vs prueba 24h + comprobación unificada contra proyectos del portafolio
alter table public.web_catalog_links
  add column if not exists is_permanent boolean not null default false;

create or replace function public.catalog_claim_link(p_owner uuid, p_expires timestamptz, p_slug text)
returns table (token text, shard smallint, expires_at timestamptz, created boolean, slug text)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token text;
  v_shard smallint;
  v_exp timestamptz;
  v_id uuid;
  v_perm boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('slug:' || p_slug, 0));

  if exists (select 1 from public.web_projects p where lower(p.slug) = lower(p_slug)) then
    raise exception 'slug_taken' using errcode = 'P0001';
  end if;

  -- Solo limpia nombres vencidos que no sean permanentes.
  delete from public.web_catalog_links l
  where l.slug = p_slug and l.is_permanent = false and l.expires_at <= now() and l.owner_id <> p_owner;

  if exists (select 1 from public.web_catalog_links l where l.slug = p_slug and l.owner_id <> p_owner) then
    raise exception 'slug_taken' using errcode = 'P0001';
  end if;

  select l.id, l.token, l.shard, l.expires_at, l.is_permanent
    into v_id, v_token, v_shard, v_exp, v_perm
  from public.web_catalog_links l
  where l.owner_id = p_owner and (l.is_permanent = true or l.expires_at > now())
  order by l.is_permanent desc, l.created_at desc
  limit 1;

  if found then
    update public.web_catalog_links set slug = p_slug where id = v_id;
    return query select v_token, v_shard, v_exp, false, p_slug;
    return;
  end if;

  delete from public.web_catalog_links l where l.slug = p_slug and l.owner_id = p_owner and l.is_permanent = false;

  v_shard := public.catalog_next_shard();
  v_token := 's' || lpad(v_shard::text, 2, '0') || '-'
    || translate(rtrim(encode(extensions.gen_random_bytes(18), 'base64'), '='), '+/', '-_');

  insert into public.web_catalog_links (owner_id, token, shard, expires_at, slug)
  values (p_owner, v_token, v_shard, p_expires, p_slug);

  return query select v_token, v_shard, p_expires, true, p_slug;
end;
$$;
revoke all on function public.catalog_claim_link(uuid, timestamptz, text) from public, anon, authenticated;

-- 3) Contratos: alerta inmediata a Telegram al firmarse
drop trigger if exists web_contracts_signed_bot_card on public.web_contracts;
create trigger web_contracts_signed_bot_card
  after update on public.web_contracts
  for each row
  when (old.status is distinct from new.status and new.status = 'firmado')
  execute function public.notify_bot_card('contrato_firmado');

-- 4) Ads v3: pruebas A/B, segmentación dispositivo/idioma y desglose por proyecto
alter table public.web_ads
  add column if not exists ab_group text,
  add column if not exists variant_label text not null default 'A',
  add column if not exists target_devices text[] not null default '{}'::text[],
  add column if not exists target_langs text[] not null default '{}'::text[];

create table if not exists public.web_ad_project_stats (
  ad_id         uuid not null references public.web_ads(id) on delete cascade,
  project       text not null check (char_length(project) between 1 and 60),
  impressions   bigint not null default 0,
  unique_users  bigint not null default 0,
  clicks        bigint not null default 0,
  unique_clicks bigint not null default 0,
  updated_at    timestamptz not null default now(),
  primary key (ad_id, project)
);

alter table public.web_ad_project_stats enable row level security;
revoke all on public.web_ad_project_stats from anon, authenticated;
grant select on public.web_ad_project_stats to authenticated;

drop policy if exists "web_ad_project_stats: admin lee" on public.web_ad_project_stats;
create policy "web_ad_project_stats: admin lee" on public.web_ad_project_stats
  for select to authenticated using (public.is_admin());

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

  if v_clean_visitor is not null then
    select seen_count, clicked_at
      into v_seen_before, v_clicked_before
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
      );
    else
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

revoke all on function public.record_ad_event(uuid, text, text, text, text) from public;
grant execute on function public.record_ad_event(uuid, text, text, text, text) to anon, authenticated;

-- 5) Versiones de apps nativas (AVS, Lexair Download, etc.), SHA-256 y descargas reales
create table if not exists public.web_app_releases (
  id              uuid primary key default gen_random_uuid(),
  app_slug        text not null check (app_slug ~ '^[a-z0-9-]{2,40}$'),
  app_name        text not null check (char_length(app_name) between 2 and 80),
  version         text not null check (char_length(version) between 1 and 40),
  platform        text not null check (platform in ('android', 'windows', 'web', 'extension')),
  status_label    text not null default 'disponible' check (status_label in ('disponible', 'en_desarrollo', 'beta')),
  download_url    text,
  sha256          text,
  file_size_label text,
  changelog       jsonb not null default '[]'::jsonb,
  downloads_count bigint not null default 0,
  interest_count  bigint not null default 0,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  unique (app_slug, version)
);

alter table public.web_app_releases enable row level security;
revoke all on public.web_app_releases from anon, authenticated;
grant select on public.web_app_releases to anon, authenticated;
grant insert, update, delete on public.web_app_releases to authenticated;

drop policy if exists "web_app_releases: lectura publica" on public.web_app_releases;
create policy "web_app_releases: lectura publica" on public.web_app_releases
  for select to anon, authenticated using (active or public.is_admin());

drop policy if exists "web_app_releases: admin escribe" on public.web_app_releases;
create policy "web_app_releases: admin escribe" on public.web_app_releases
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.web_app_releases (app_slug, app_name, version, platform, status_label, download_url, sha256, file_size_label, changelog, active)
values
  (
    'avs',
    'AVS · Segundo Espacio Android',
    '1.1.0',
    'android',
    'disponible',
    'https://studiolexair.ddns.net/downloads/AVS-1.1.0-release-signed.apk',
    '109a1b59e8563be91a1710d7e9de93d73c7856fa8bd70d8cd4148ba7e5ef837f',
    '5.4 MB',
    '["Compatibilidad verificada Android 10 a 16","Bloqueo rápido por huella o PIN al cambiar de espacio","APK firmado y ligero (5.4 MB)"]'::jsonb,
    true
  ),
  (
    'lexairdownload',
    'Lexair Download',
    '0.1.0-dev',
    'windows',
    'en_desarrollo',
    null,
    null,
    'En desarrollo',
    '["Interfaz modular para Windows y gestor de enlaces","Extensión de navegador en planificación","Paquete ZIP todavía sin lanzamiento"]'::jsonb,
    true
  )
on conflict (app_slug, version) do nothing;

create or replace function public.record_release_metric(p_app_slug text, p_event text default 'download')
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if p_event not in ('download', 'interest') then
    return;
  end if;
  select id into v_id
  from public.web_app_releases
  where app_slug = lower(trim(coalesce(p_app_slug, ''))) and active = true
  order by created_at desc
  limit 1;
  if not found then
    return;
  end if;
  update public.web_app_releases set
    downloads_count = downloads_count + case when p_event = 'download' then 1 else 0 end,
    interest_count  = interest_count + case when p_event = 'interest' then 1 else 0 end
  where id = v_id;
end;
$$;

revoke all on function public.record_release_metric(text, text) from public;
grant execute on function public.record_release_metric(text, text) to anon, authenticated;

-- 6) Auditoría de cambios administrativos
create table if not exists public.web_admin_audit (
  id          bigint generated always as identity primary key,
  actor_email text,
  section     text not null check (char_length(section) between 2 and 40),
  action      text not null check (char_length(action) between 2 and 60),
  detail      text not null default '' check (char_length(detail) <= 500),
  created_at  timestamptz not null default now()
);

create index if not exists web_admin_audit_created_idx on public.web_admin_audit (created_at desc);

alter table public.web_admin_audit enable row level security;
revoke all on public.web_admin_audit from anon, authenticated;
grant select, insert on public.web_admin_audit to authenticated;

drop policy if exists "web_admin_audit: admin lee" on public.web_admin_audit;
create policy "web_admin_audit: admin lee" on public.web_admin_audit
  for select to authenticated using (public.is_admin());

drop policy if exists "web_admin_audit: admin escribe" on public.web_admin_audit;
create policy "web_admin_audit: admin escribe" on public.web_admin_audit
  for insert to authenticated with check (public.is_admin());

-- 7) Reto mensual configurable de embajadores en web_site_settings
insert into public.web_site_settings (key, value)
values (
  'ambassador_monthly_goal',
  '{"active": false, "title": "Reto del mes", "target_paid": 3, "bonus_cup": 5000, "ends_label": "Fin de mes"}'::jsonb
)
on conflict (key) do nothing;

-- 8) Notificación de etapa de referido y monitoreo de cuotas / salud diaria
drop trigger if exists web_referrals_stage_bot_card on public.web_referrals;
create trigger web_referrals_stage_bot_card
  after update on public.web_referrals
  for each row
  when (old.stage is distinct from new.stage)
  execute function public.notify_bot_card('referido_etapa');

create or replace function public.get_infra_quota_snapshot()
returns jsonb
language plpgsql
security definer
set search_path = public, storage, pg_temp
as $$
declare
  v_db_bytes bigint;
  v_storage_bytes bigint;
begin
  select pg_database_size(current_database()) into v_db_bytes;
  select coalesce(sum((metadata->>'size')::bigint), 0) into v_storage_bytes from storage.objects;
  return jsonb_build_object(
    'db_bytes', v_db_bytes,
    'storage_bytes', v_storage_bytes
  );
end;
$$;
revoke all on function public.get_infra_quota_snapshot() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'studiolexair-health-check') then
    perform cron.unschedule('studiolexair-health-check');
  end if;
  perform cron.schedule(
    'studiolexair-health-check',
    '0 13 * * *',
    $cron$
      select net.http_post(
        url := 'https://ywrspyrplgwxkwdboaiz.supabase.co/functions/v1/telegram-agent?op=health',
        body := '{}'::jsonb,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-internal-secret', (select d.decrypted_secret from vault.decrypted_secrets d where d.name = 'telegram_internal_secret')
        ),
        timeout_milliseconds := 25000
      );
    $cron$
  );
exception when undefined_table or insufficient_privilege then
  null;
end $$;

