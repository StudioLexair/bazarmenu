-- =============================================================================
-- StudioLexair · Correcciones de auditoría (idempotente)
-- 1) Precios y distintivo único en web_plans ('Más popular' solo en avanzada).
-- 2) Lock atómico con TTL (120 s) para telegram-agent tick (acquire_bot_tick_lock).
-- 3) Timeout de 20 s en el cron catalog-purge (evita timeout de 5 s en pg_net).
-- 4) Zona horaria America/Havana en quote_new_folio().
-- 5) Principio de mínimo privilegio: web_catalog_links, TRUNCATE/TRIGGER/REFERENCES
--    y EXECUTE en funciones SECURITY DEFINER / triggers en el esquema public.
-- =============================================================================

-- 1) web_plans: alinear precios oficiales y quitar distintivo duplicado en sistema
update public.web_plans set price_cup = 36000, badge = null where code = 'basica';
update public.web_plans set price_cup = 45000, badge = 'Más popular' where code = 'avanzada';
update public.web_plans set price_cup = 54000, badge = null where code = 'bots';
update public.web_plans set price_cup = 68500, badge = null where code = 'sistema';

-- 2) Lock de tick con recuperación automática tras TTL
create or replace function public.acquire_bot_tick_lock(
  p_owner uuid,
  p_ttl_seconds integer default 120
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  insert into public.web_bot_tick_locks (lock_key, owner, created_at)
  values ('tick', p_owner, now())
  on conflict (lock_key) do update
    set owner = excluded.owner,
        created_at = now()
    where web_bot_tick_locks.created_at < now() - make_interval(secs => greatest(p_ttl_seconds, 10))
  returning owner into v_owner;

  return coalesce(v_owner = p_owner, false);
end;
$$;

revoke all on function public.acquire_bot_tick_lock(uuid, integer) from public, anon, authenticated;
grant execute on function public.acquire_bot_tick_lock(uuid, integer) to service_role;

-- 3) Cron catalog-purge: ampliar timeout de pg_net de 5000 ms a 20000 ms
select cron.unschedule('catalog-purge') where exists (select 1 from cron.job where jobname = 'catalog-purge');
select cron.schedule('catalog-purge', '5 * * * *', $$
  select net.http_post(
    url := 'https://ywrspyrplgwxkwdboaiz.supabase.co/functions/v1/catalog-links?action=purge',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-purge-key', (select decrypted_secret from vault.decrypted_secrets where name = 'catalog_purge_key')),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$$);

-- 4) quote_new_folio(): año comercial consistente con America/Havana
create or replace function public.quote_new_folio()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  f text;
  i integer;
  tries integer := 0;
begin
  loop
    f := 'COT-' || to_char(now() at time zone 'America/Havana', 'YYYY') || '-';
    for i in 1..6 loop
      f := f || substr(alphabet, 1 + (get_byte(uuid_send(gen_random_uuid()), 0) % 32), 1);
    end loop;
    exit when not exists (select 1 from public.web_quotes q where q.folio = f);
    tries := tries + 1;
    if tries > 10 then raise exception 'folio_no_disponible'; end if;
  end loop;
  return f;
end;
$$;

-- 5) Endurecimiento de privilegios en tablas y funciones públicas
revoke all on table public.web_catalog_links from public, anon, authenticated;
grant select on table public.web_catalog_links to authenticated;

revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

-- Funciones reservadas a usuarios autenticados / administración (no anon)
revoke all on function public.admin_create_contract(text, text, text, integer, integer, jsonb, jsonb, text, text) from public, anon;
revoke all on function public.admin_set_telegram_chat(text) from public, anon;
revoke all on function public.admin_telegram_status() from public, anon;
revoke all on function public.claim_project_with_code(text) from public, anon;
revoke all on function public.client_respond_proposal(uuid, text) from public, anon;
revoke all on function public.convert_lead_to_client_project(uuid, text) from public, anon;
revoke all on function public.get_my_analytics(uuid, integer) from public, anon;
revoke all on function public.my_collaborator_projects() from public, anon;
revoke all on function public.notify_admins(text, text, text) from public, anon;
revoke all on function public.report_privacy_event(text) from public, anon;
revoke all on function public.submit_client_request(uuid, text, text, text) from public, anon;

grant execute on function public.admin_create_contract(text, text, text, integer, integer, jsonb, jsonb, text, text) to authenticated;
grant execute on function public.admin_set_telegram_chat(text) to authenticated;
grant execute on function public.admin_telegram_status() to authenticated;
grant execute on function public.claim_project_with_code(text) to authenticated;
grant execute on function public.client_respond_proposal(uuid, text) to authenticated;
grant execute on function public.convert_lead_to_client_project(uuid, text) to authenticated;
grant execute on function public.get_my_analytics(uuid, integer) to authenticated;
grant execute on function public.my_collaborator_projects() to authenticated;
grant execute on function public.notify_admins(text, text, text) to authenticated;
grant execute on function public.report_privacy_event(text) to authenticated;
grant execute on function public.submit_client_request(uuid, text, text, text) to authenticated;

-- Funciones internas y triggers: no invocables por API pública (anon ni authenticated)
revoke all on function public.quote_new_folio() from public, anon, authenticated;
revoke all on function public.audit_row_change() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.notify_admins_new_profile() from public, anon, authenticated;
revoke all on function public.notify_client_file_event() from public, anon, authenticated;
revoke all on function public.notify_client_project_update() from public, anon, authenticated;
revoke all on function public.notify_client_proposal_event() from public, anon, authenticated;
revoke all on function public.notify_project_comment() from public, anon, authenticated;
revoke all on function public.set_comment_author_label() from public, anon, authenticated;
revoke all on function public.protect_profile_security_fields() from public, anon, authenticated;
revoke all on function public.web_referrals_stage_guard() from public, anon, authenticated;
