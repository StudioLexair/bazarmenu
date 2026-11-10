-- Bot de Telegram (@StudioLexairAgent_Bot): estado de conversación y auditoría de acciones.
-- Solo lo lee y escribe la función de borde telegram-agent con la clave de servicio.
-- Ningún token vive aquí: los secretos están en los secretos de la función.

create table if not exists public.web_bot_state (
  chat_id     bigint primary key,
  action      text not null check (char_length(action) between 2 and 40),
  payload     jsonb not null default '{}'::jsonb,
  expires_at  timestamptz not null default (now() + interval '10 minutes'),
  updated_at  timestamptz not null default now()
);

create table if not exists public.web_bot_audit (
  id          bigint generated always as identity primary key,
  chat_id     bigint not null,
  action      text not null,
  detail      text not null default '',
  created_at  timestamptz not null default now()
);

alter table public.web_bot_state enable row level security;
alter table public.web_bot_audit enable row level security;
revoke all on public.web_bot_state from anon, authenticated;
revoke all on public.web_bot_audit from anon, authenticated;
