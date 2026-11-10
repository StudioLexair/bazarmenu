-- Bloques 1 a 3 del bot: tarjetas de alerta con botones, moderación del grupo y tareas programadas.
-- El secreto interno (telegram_internal_secret) vive en Vault; la función lo valida. Ningún token va aquí.

create extension if not exists pg_cron with schema pg_catalog;

-- Eventos para anti-flood y reenvíos masivos (solo servidor).
create table if not exists public.web_group_events (
  id          bigint generated always as identity primary key,
  user_id     bigint not null,
  kind        text not null check (kind in ('msg', 'fwd')),
  created_at  timestamptz not null default now()
);
create index if not exists web_group_events_user_idx on public.web_group_events (user_id, created_at desc);

-- Tareas programadas: anuncios, publicación de proyectos y borrado temporal de mensajes.
create table if not exists public.web_bot_jobs (
  id              bigint generated always as identity primary key,
  kind            text not null check (kind in ('anuncio', 'proyecto', 'borrar')),
  body            text not null default '' check (char_length(body) <= 4000),
  payload         jsonb not null default '{}'::jsonb,
  send_at         timestamptz not null default now(),
  delete_at       timestamptz,
  status          text not null default 'pendiente' check (status in ('pendiente', 'enviado', 'error')),
  message_id      bigint,
  message_deleted boolean not null default false,
  created_at      timestamptz not null default now()
);
create index if not exists web_bot_jobs_due_idx on public.web_bot_jobs (status, send_at);

alter table public.web_group_events enable row level security;
alter table public.web_bot_jobs enable row level security;
revoke all on public.web_group_events from anon, authenticated;
revoke all on public.web_bot_jobs from anon, authenticated;

-- Alertas: un disparador por tabla llama a la función con el tipo de tarjeta.
create or replace function public.notify_bot_card()
returns trigger
language plpgsql
security definer
set search_path = public, vault, extensions
as $$
declare
  v_secret text;
begin
  select d.decrypted_secret into v_secret from vault.decrypted_secrets d where d.name = 'telegram_internal_secret';
  if v_secret is null then
    return new;
  end if;
  perform net.http_post(
    url     := 'https://ywrspyrplgwxkwdboaiz.supabase.co/functions/v1/telegram-agent?op=notify',
    body    := jsonb_build_object('kind', tg_argv[0], 'id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', v_secret),
    timeout_milliseconds := 5000
  );
  return new;
end;
$$;

revoke all on function public.notify_bot_card() from public, anon, authenticated;

-- El disparador antiguo (un solo destino, sin botones) se sustituye por el nuevo.
drop trigger if exists web_orders_telegram on public.web_orders;
drop function if exists public.notify_web_order_telegram();

drop trigger if exists web_orders_bot_card on public.web_orders;
create trigger web_orders_bot_card after insert on public.web_orders
  for each row execute function public.notify_bot_card('pedido');

drop trigger if exists web_quotes_bot_card on public.web_quotes;
create trigger web_quotes_bot_card after insert on public.web_quotes
  for each row execute function public.notify_bot_card('cotizacion');

drop trigger if exists web_leads_bot_card on public.web_leads;
create trigger web_leads_bot_card after insert on public.web_leads
  for each row execute function public.notify_bot_card('prospecto');

-- Planificador: cada minuto la función procesa tareas vencidas y borra mensajes temporales.
select cron.schedule(
  'telegram-agent-tick',
  '* * * * *',
  $cron$
    select net.http_post(
      url     := 'https://ywrspyrplgwxkwdboaiz.supabase.co/functions/v1/telegram-agent?op=tick',
      body    := '{}'::jsonb,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-internal-secret', (select d.decrypted_secret from vault.decrypted_secrets d where d.name = 'telegram_internal_secret')
      ),
      timeout_milliseconds := 25000
    );
  $cron$
);
